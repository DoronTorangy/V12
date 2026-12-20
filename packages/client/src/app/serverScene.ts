/*
 * A seat at a game of one server (`npm run server`): its scene, and the join it makes. A module of its own, fetched as
 * the scene opens (`appScenes` makes it a `lazyScene`), so that a start screen carries none of a game's code
 */
import { connect, type GameSession, openSocket, PROTOCOL_VERSION } from '@v12-engine/engine'
import type { LoadedGame } from '#client/client/game'
import { browserSettings, readSettings } from '#client/client/settings'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import { gameScene } from './gameScene'
import { serverAddress } from './serverAddress'
import type { GameScene } from './types'

/**
 * What a seat at a server is asked for
 *
 * @beta
 */
export interface ServerSceneOptions {
	/** The scene's id; a default for the game when left out */
	id?: string
	/** What the scene is called. "<the game> on the server" when left out */
	name?: string
	/** The game played at the server, whose rules and view the client uses */
	game: LoadedGame
	/**
	 * The server's address. When left out, `/?server=ws://host:port` in the page's address says it, else port 8787 of
	 * the machine the page came from (`npm run server`)
	 */
	url?: string
	/** Where the HUD's way out of the game goes, as `GameScene.exit` takes it */
	exit?: GameScene['exit']
}

/**
 * A seat at a game of one server (`npm run server`, `startServer`): the scene joins it as it opens, and the game
 * starts once the seats are taken, the computer playing the rest. For a server of many games, `findGameScene` and
 * `onlineScene`
 *
 * @beta
 */
export function serverScene(options: ServerSceneOptions): GameScene & { url: string } {
	const url = serverAddress(options.url)
	// the player's name read where the app keeps its settings: the runtime of the app it opens in
	let storage: KeptStorage = pageStorage
	const scene = gameScene({
		id: options.id ?? 'server',
		name: options.name ?? `${options.game.rules.name} on the server`,
		game: options.game,
		session: () => joinServer(url, options.game, undefined, storage),
		exit: options.exit
	})
	const load = scene.load.bind(scene)
	return Object.assign(scene, {
		url,
		load: (context: Parameters<typeof load>[0]) => {
			storage = context.runtime.storage
			return load(context)
		}
	})
}

/**
 * A seat at a server of one game: the socket opened, the game's session connected, the seat asked for under the
 * player's name (the `playerName` setting, or "Player"). What `serverScene` does; for a scene of one's own
 *
 * @beta
 */
export async function joinServer(url: string, game: LoadedGame, name?: string, storage: KeptStorage = pageStorage): Promise<GameSession> {
	const transport = await openSocket(url)
	const joining = connect(transport, { rules: game.rules })
	const kept = name ?? (await readSettings(browserSettings(storage)).catch(() => undefined))?.playerName
	transport.send(
		JSON.stringify({ type: 'join', protocol: PROTOCOL_VERSION, name: typeof kept === 'string' && kept.trim() ? kept.trim().slice(0, 24) : 'Player' })
	)
	return joining
}
