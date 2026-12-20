import { type Logger, RemoteSession, SessionRefused } from '@v12-engine/engine'
import type { GameClient } from '#client/client/GameClient'
import type { PauseMenu } from '#client/client/screens/menu'
import type { ConnectionState } from '#client/client/ui'

/**
 * Seconds waited before each try to get a dropped connection back: half a minute in all, then it is lost
 *
 * @beta
 */
export const RETRY_WAITS: readonly number[] = [0.5, 1, 2, 4, 8, 8, 8]

/**
 * The connection to a server, in a game (`client.connection`): how it is (`state`, the same as `client.ui.connection()`),
 * and what can be done once it is lost: try again (`retry`), or leave (`leave`). A dropped connection is tried again by
 * itself, with longer and longer waits (`RETRY_WAITS`), back in the same seat once it comes back; a server that says no
 * (the game is over, the player let go) is lost at once. A game played in the page is always connected
 *
 * @beta
 */
export interface ConnectionController {
	/** How the connection is now: the same as `client.ui.connection()` */
	state(): ConnectionState
	/** Tries again now: from `lost`, the waits over again */
	retry(): void
	/** Out of the game, where the place it is played in has a way out (the pause menu's Leave) */
	leave(): void
	/** Stops trying: the client does, as the game goes */
	dispose(): void
}

/**
 * How a dropped connection is got back: a new connection to the server, the seat asked for again with its token, and
 * the session resumed on it (`RemoteSession.resume`). Said by what made the session: the lobby (`LobbyController.reconnect`)
 *
 * @beta
 */
export type Reconnect = (session: RemoteSession) => Promise<void>

/** What a dropped connection's way back needs of the client */
export type ConnectionHost = Pick<GameClient, 'session' | 'ui' | 'onStop'> & {
	menu: Pick<PauseMenu, 'leave'>
	log: Pick<Logger, 'info' | 'warn' | 'debug'>
}

/**
 * Makes the connection controller of a client: it tries a dropped connection again with growing waits (`options.waits`, `RETRY_WAITS` by default) through `reconnect`, and gives the controller
 *
 * @beta
 */
export function createConnection(
	client: ConnectionHost,
	reconnect: Reconnect | undefined,
	options: { waits?: readonly number[]; wait?: (seconds: number) => Promise<void> } = {}
): ConnectionController {
	const { session, ui } = client
	const waits = options.waits ?? RETRY_WAITS
	const wait = options.wait ?? ((seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000)))
	/** The tries under way: a newer one, or the game gone, stops an older one */
	let run = 0
	let gone = false

	const tryAgain = async () => {
		if (!(session instanceof RemoteSession) || !reconnect) {
			ui.setConnection({ state: 'lost' })
			return
		}
		const mine = ++run
		for (let attempt = 1; attempt <= waits.length; attempt++) {
			ui.setConnection({ state: 'trying', attempt, next: Date.now() + waits[attempt - 1] * 1000 })
			await wait(waits[attempt - 1])
			if (mine !== run || gone) return
			try {
				await reconnect(session)
				if (mine !== run || gone) return
				client.log.info('client', `the connection is back, on try ${attempt}`)
				ui.setConnection({ state: 'connected' })
				return
			} catch (error) {
				if (mine !== run || gone) return
				if (error instanceof SessionRefused) {
					client.log.warn('client', `the server did not take the player back: ${error.reason}`)
					ui.setConnection({ state: 'lost', reason: error.reason })
					return
				}
				client.log.debug('client', `try ${attempt} to get the connection back failed`, { error: String(error) })
			}
		}
		client.log.warn('client', 'the connection is lost')
		ui.setConnection({ state: 'lost' })
	}

	if (session instanceof RemoteSession) {
		session.onDisconnect = () => {
			if (gone) return
			client.log.warn('client', 'the connection dropped: trying again')
			void tryAgain()
		}
	}
	client.onStop(() => (gone = true))

	return {
		state: ui.connection,
		retry() {
			if (ui.connection().state === 'connected') return
			void tryAgain()
		},
		leave() {
			gone = true
			client.menu.leave()
		},
		dispose: () => void (gone = true)
	}
}
