import { type Accessor, createSignal } from 'solid-js'
import { RemoteSession } from '@v12-engine/engine'
import type { GameClient } from '#client/client/GameClient'

/**
 * A pause of the server's: by a player (their name too), until a time at most (`Date.now()`'s); an admin's says neither
 *
 * @beta
 */
export interface ServerPause {
	/** The number of the player who paused, when a player did; none for an admin's pause */
	player?: number
	/** The name of the player who paused, where the game knows it */
	name?: string
	/** The time the pause lasts until, in `Date.now()` milliseconds; none for one that lasts until it is ended */
	until?: number
}

/**
 * Giving up and pausing, in a game (`client.endings`): whether the player may give up (`canSurrender`) and does
 * (`surrender`); in a game on a server, how many pauses they have left (`pausesLeft`), whether they may ask for one
 * (`canPause`) and do (`pause`), the pause on now (`paused`, by whom and until when) and ending it (`resume`). The pause
 * menu's lines (Give up, Pause the game, Let the game go on) and the HUD's part `paused` are drawn from it. What the
 * rules allow is theirs to say (`beforeSurrender`, `beforePause`, `RuleSettings.talk.pauses.each`): this is what the player asks
 *
 * @beta
 */
export interface EndingsController {
	/** Whether the game is played on a server, where a player may pause it for everyone */
	readonly online: boolean
	/** Whether the player may give up now: in the game, not only watching, not out of it, and the game not over */
	canSurrender(): boolean
	/** Gives up: the player is defeated; the rules may refuse (`beforeSurrender`) */
	surrender(): void
	/** How many pauses the player has left in a game on a server (`RuleSettings.talk.pauses.each` at the start) */
	readonly pausesLeft: Accessor<number>
	/** Whether the player may ask for a pause now: in a game on a server, with a pause left and none on */
	canPause(): boolean
	/** Asks the server to pause the game for everyone */
	pause(): void
	/** The pause on now, or null when there is none */
	readonly paused: Accessor<ServerPause | null>
	/** Asks the server to end the pause */
	resume(): void
}

/** What the endings (surrender, a server's pause) need of the client */
export type EndingsHost = Pick<GameClient, 'session' | 'state' | 'ui' | 'stopped' | 'sounds'>

/**
 * Makes the controller of a client's endings: it answers `canSurrender`, `canPause` and the rest from the session, and follows the server's pauses
 *
 * @beta
 */
export function createEndings(client: EndingsHost): EndingsController {
	const { session } = client
	const remote = session instanceof RemoteSession ? session : undefined
	const [pausesLeft, setPausesLeft] = createSignal(session.registry.settings.talk.pauses.each)
	const [paused, setPaused] = createSignal<ServerPause | null>(null)
	if (remote) {
		remote.onPause = (pause) => {
			if (pause?.player === session.playerId) setPausesLeft((left) => Math.max(0, left - 1))
			const name = pause?.player !== undefined ? client.state.players.get(pause.player)?.name : undefined
			setPaused(pause && { ...pause, ...(name !== undefined && { name }) })
			client.sounds?.paused?.(!!pause)
		}
	}
	/** In the game: not only watching, not out of it, and the game not over */
	const playing = () =>
		!session.observer && !client.state.players.get(session.playerId)?.defeated && client.ui.outcome() === 'playing' && !client.stopped

	return {
		online: !!remote,
		canSurrender: playing,
		surrender() {
			if (playing()) session.send({ type: 'surrender' })
		},
		pausesLeft,
		canPause: () => !!remote && playing() && !paused() && pausesLeft() > 0,
		pause() {
			if (remote && playing() && !paused()) session.send({ type: 'pause' })
		},
		paused,
		resume() {
			// a pause a player asked for: anyone seated ends it. An admin's is the admin's
			if (remote && paused()?.player !== undefined) remote.tell({ type: 'resume' })
		}
	}
}
