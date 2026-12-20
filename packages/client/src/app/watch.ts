import type { GameClient, HudWidgetDef } from '#client/client/index'
import { prepareGame } from '#client/client/prepare'
import { asGameScene } from './gameSceneShape'
import { connect, type Rules, openSocket } from '@v12-engine/engine'
import { createWatching, type GameShare, relayUrl } from '#client/client/screens/index'
import type { Own } from '#client/client/own'
import type { GameView } from '#client/client/view'
import { drawPiece } from '#client/ui/kit/index'
import { SharePanel, type SharePanelProps, WatchWaiting, type WatchWaitingProps } from '#client/ui/screens/Share.tsx'
import type { GameScene } from './types'

/*
 * Games played in this page, watched from others: through a relay (`npm run server -- --relay`), which the page shares
 * its game with (`shareGame`, `GameShare`). A panel of the game's HUD shares it and says how many watch; a scene of its own watches
 * it from another page, and waits for the next game when one ends, like the next mission of a campaign.
 *
 * What is known and can be done is the controllers' (`GameShare`, `WatchingController`, of `@v12-engine/client`); what is
 * here are the scene and the panel, with the client's views of them, which a game puts its own in the place of.
 */

/**
 * A panel that shows whether the game is shared for watching (`GameShare`), how many watch, and starts or stops it:
 * the client's (`SharePanel`), or the game's own in its place (`own`: a component or an element, given the sharing)
 *
 * @beta
 */
export function sharePanel(share: GameShare, own?: Own<SharePanelProps>): HudWidgetDef {
	return { id: 'share', place: 'top-right', mount: (element: HTMLElement) => drawPiece(element, own, { share }, SharePanel) }
}

/**
 * Watches a game shared under `key` from another page: everything in sight, from the side of whoever plays it, their
 * lines and cinematics too; nothing to command. It waits for the game to be shared, and when it ends (a mission over),
 * for the next one. `waiting` is the screen while it waits as the game draws it: a component or an element, given what
 * is watched and what is waited for (`WatchingController`). The client's (`WatchWaiting`) when left out
 *
 * @beta
 */
export function watchScene(options: {
	id: string
	name: string
	key: string
	rules: Rules
	/** How the game looks, or what fetches it as the scene opens (`() => import('./view').then((module) => module.view)`) */
	view: GameView | (() => Promise<GameView>)
	exit?: GameScene['exit']
	waiting?: Own<WatchWaitingProps>
}): GameScene {
	const watching = createWatching(options.name)
	return asGameScene({
		id: options.id,
		name: options.name,
		exit: options.exit,
		loading: { mount: (element) => drawPiece(element, options.waiting, { watching }, WatchWaiting) },
		async load({ canvas, overlay, goTo, client: asked }) {
			const url = relayUrl()
			watching.say(`Connecting to ${url}…`)
			let transport
			try {
				transport = await openSocket(url)
			} catch {
				throw new Error(`No relay at ${url}: start one with npm run server -- --relay`)
			}
			let client: GameClient | undefined
			const joining = connect(transport, {
				rules: options.rules,
				onServer(message) {
					if (message.type === 'waiting') {
						watching.say('Waiting for the game to be shared: "Let others watch", in the game')
					} else if (message.type === 'ended' && client) {
						// the game watched is over: on to the next one shared under the key
						transport.close()
						goTo(options.id)
					}
				}
			})
			transport.send(JSON.stringify({ type: 'watch', key: options.key }))
			const session = await joining
			// the camera over what the player watched has
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			client = await assembleClient(await prepareGame({ session: () => session }), {
				...asked,
				canvas,
				overlay,
				view: typeof options.view === 'function' ? await options.view() : options.view
			})
			return client
		}
	})
}
