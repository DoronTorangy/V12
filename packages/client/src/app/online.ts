import { gameById, knownRules } from '#client/client/game'
import { prepareGame } from '#client/client/prepare'
import { asGameScene } from './gameSceneShape'
import type { Rules } from '@v12-engine/engine'
import { createLobby, type LobbyController } from '#client/client/screens/index'
import type { Own } from '#client/client/own'
import type { SettingsStore } from '#client/client/settings'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import { drawPiece } from '#client/ui/kit/index'
import { LobbyScreen, type LobbyProps } from '#client/ui/screens/Lobby.tsx'
import type { GameScene } from './types'

/*
 * A game on a server (`npm run server`): the lobby while it waits for players, then the game as the server sends it,
 * and the same seat again when the connection drops. What is known and can be done in the lobby is its controller's
 * (`LobbyController`, `createLobby`); what is here is the scene, with the client's view of the lobby, which a game puts
 * its own in the place of.
 */

/**
 * What an online scene is made with (`onlineScene`): its id, name, server, games, lobby, settings store and exit
 *
 * @beta
 */
export interface OnlineSceneOptions {
	/** The scene's id; a default for the game when left out */
	id?: string
	/** What the scene is called in the list of scenes */
	name?: string
	/** The server's address: `url` the scene is opened with (`OnlineArgs`), `?server=` of the page, or port 8787 of this machine when left out */
	url?: string
	/** The games the page has, for the one the server runs: every game the page knows when left out */
	rules?: Rules | Record<string, Rules>
	/** The lobby as the game draws it: a component or an element, given the lobby (`LobbyController`). The client's (`LobbyScreen`) when left out */
	lobby?: Own<LobbyProps>
	/** Where the player's name is kept, and their settings: the browser's when left out */
	settingsStore?: SettingsStore
	/** Where the HUD's way out of the game goes, as `GameScene.exit` takes it */
	exit?: GameScene['exit']
}

/**
 * What an online scene is opened with: the server's address, a ticket its `seat` lets players in by, to watch rather
 * than play, the name to join by
 *
 * @beta
 */
export interface OnlineArgs {
	/** The server's websocket address; the scene's own `url` option when left out */
	url?: string
	/** A ticket the server's `seat` lets players in by, to join a game already made */
	ticket?: string
	/** Whether to watch the game rather than play it */
	watch?: boolean
	/** The name to join the game by */
	name?: string
}

/**
 * A scene of a game on a server: its lobby, seen while it waits for the players (`lobby`, the client's `LobbyScreen` or
 * the game's own, on a `LobbyController`), then the game. A dropped connection is tried again, back in the same seat,
 * and the HUD says so (`client.connection`, the part `connection`). The server's address is `url` (`OnlineArgs`), or `?server=`
 * in the page's address, or the scene's `url`, or port 8787 of the machine the page came from; `name` the name to
 * join by (the one kept otherwise), and `ticket` (or `?ticket=`) what the server's `seat` lets players in by
 *
 * @beta
 */
export function onlineScene(options: OnlineSceneOptions = {}): GameScene<OnlineArgs> & { lobby: LobbyController } {
	// the app's storage, once the scene opens in one
	let storage: KeptStorage = pageStorage
	const lobby = createLobby({ settingsStore: options.settingsStore, storage: () => storage })
	return asGameScene<OnlineArgs, { lobby: LobbyController }>({
		id: options.id ?? 'online',
		name: options.name ?? 'Online game',
		exit: options.exit,
		lobby,
		loading: { mount: (element) => drawPiece(element, options.lobby, { lobby }, LobbyScreen) },
		async load({ canvas, overlay, args, runtime, client: asked }) {
			storage = runtime.storage
			const query = new URLSearchParams(location.search)
			// as the scene was opened with, as the page's address says (`?server=ws://...`), or this machine's port 8787
			const url = String(args.url ?? query.get('server') ?? options.url ?? `ws://${location.hostname || 'localhost'}:8787`)
			const ticket = args.ticket ?? query.get('ticket') ?? undefined
			const session = await lobby.join({
				url,
				// whichever of the page's games the server says it runs
				rules: options.rules ?? knownRules(),
				...(ticket !== undefined && ticket !== null && { ticket: String(ticket) }),
				...(args.watch === true && { watch: true }),
				...(args.name !== undefined && { name: args.name })
			})
			// the camera over what the player has
			const prepared = await prepareGame({ session: () => session })
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			return await assembleClient(prepared, {
				...asked,
				canvas,
				overlay,
				view: gameById(session.registry.game)!.view,
				settingsStore: options.settingsStore,
				runtime,
				// a dropped connection: back in the same seat, by its token
				reconnect: (dropped) => lobby.reconnect(dropped)
			})
		}
	})
}
