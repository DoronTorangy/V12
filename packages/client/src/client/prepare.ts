import { mergePacks } from './packs'
import type { GameView } from './view'
import {
	type Component,
	createRegistry,
	createWorldFromMap,
	defineComponent,
	type GameMap,
	type Rules,
	type GameSession,
	generateMap,
	type GeneratorOptions,
	loadWorld,
	LocalSession,
	randomSeed,
	type MapEnvironment,
	type NavigationBuilds,
	type PlayerId,
	type Vec2,
	layData,
	type World,
	type WorldSave,
	workerSession,
	type WorldWorkerLike
} from '@v12-engine/engine'
import type { Logger } from '@v12-engine/engine'
import { withEnvironment } from './environments'
import type { LoadedGame } from './game'
import type { MapPack } from './assets'
import type { MapBeingEdited } from './maps/editing'

/*
 * The one assembly of a game to play (design review U1): wherever it comes from (a map, one being edited, one the
 * game's generator makes, a world made in code, a save, a seat at a game run elsewhere), `prepareGame` makes the world
 * and seats the player; `assembleClient` (`run.ts`) is the one `GameClient.create` of what it made. Every scene of the
 * client's goes through the two, and so does `launch`
 */

/**
 * Who plays at the screen, kept in the world: a game loaded from a save is played from the same seat. Its id is the one
 * the map's Play scene kept it under, so that the saves made there load. The app's, not the game's: each world made
 * here lists it (`CreateWorldOptions.components`), and a scenario made of the world leaves it out (`portable`)
 */
const seatKept = defineComponent<{ player?: PlayerId }>({ id: 'mapPlay.player', default: () => ({}), portable: false })

/**
 * What the app keeps in every world it makes here beside the game's (`CreateWorldOptions.components`): the seat. A
 * world of a save of one, a replay's among them, is loaded with them, or the save holds what its world does not know
 *
 * @internal
 */
export const APP_COMPONENTS: readonly Component<unknown>[] = [seatKept as Component<unknown>]

/**
 * Where a game to play comes from. One of, in this order: a save to go on from (`from`), the map being edited
 * (`editing`), one the game's generator makes (`generated`), a world made in code (`world`), a map (`map`), or a
 * seat at a game run elsewhere (`session`). All but the last are played in the page
 *
 * @beta
 */
export interface GameSource {
	/** The game: needed for every source but a seat at a game run elsewhere */
	game?: LoadedGame
	/** A map of the game: the world is made from it with the game's rules */
	map?: GameMap
	/**
	 * The map the editor's Play hands over, as it is being edited (`SceneArgs.editing`): played as it is, with what its
	 * Data panel changed over the game's code, from its seat, seen whole or not, the view where the editor looked, the
	 * map's own files
	 */
	editing?: MapBeingEdited
	/** A map for the game's generator to make (`SceneArgs.generated`, a random map's scene) */
	generated?: GeneratorOptions
	/** Told as the game's packs of content are fetched (`Game.packs`): for the loading screen */
	progress?: (done: number, total: number) => void
	/** A look laid over the map's (`withEnvironment`): not over a map being edited, which is played as it is */
	environment?: Partial<MapEnvironment>
	/** Where the player's view starts, over what the map says (the player's start) */
	lookAt?: Vec2
	/** The view of the map the player starts with, by name, over what the map says */
	startView?: string
	/** The files a map brings with it (`MapPack`), over those of the map being edited */
	pack?: MapPack
	/**
	 * A world made in code, for what a map does not say: generated ground, players of its own. `navigation` is who
	 * builds its navigation, for it to pass on (`CreateWorldOptions.navigation.builds`)
	 */
	world?: (context: { rules: Rules; seed: number; navigation?: NavigationBuilds }) => World | Promise<World>
	/** A seat at a game run elsewhere: `() => connect(await openSocket(url), { rules: game.rules })` */
	session?: () => GameSession | Promise<GameSession>
	/** A save to go on from, in the place of a new game: the world as it was, and `start` is not called */
	from?: WorldSave
	/** The logger the game's world is made under (`world.log`), when it is made here from a map or a save */
	log?: Logger
	/**
	 * Who builds the navigation of the world made here, and where what was built is kept: the app's worker
	 * (`LaunchOptions.navigationWorker`, `SceneContext.navigation`). This thread when left out
	 */
	navigation?: NavigationBuilds
	/**
	 * Who the player at the screen is, after the editor's seat and the one a save was played from. When left out (or a
	 * function gives none): the first player of the map with a start, else its first player; in a world made in code or
	 * loaded, the first that is neither neutral nor the creeps
	 */
	player?: PlayerId | ((world: World, map?: GameMap) => PlayerId | undefined)
	/** The seed of the world's numbers: the same seed, the same game. One of the moment when left out */
	seed?: number
	/** What the game does once a new world is made, before anyone plays: computer players, a mission given, the first wave sent */
	onStart?: (world: World, context: { player: PlayerId; map?: GameMap }) => void | Promise<void>
	/**
	 * What the game does with every world played in the page before it is played, new (after `start`) or loaded from a
	 * save (`fresh` false): what it listens to (a mission won kept), what it seats again
	 */
	beforePlay?: (world: World, context: { player: PlayerId; map?: GameMap; fresh: boolean }) => void | Promise<void>
	/** Whether the player may use the debug tools: the debug panel, cheats. No when left out */
	debug?: boolean
	/** Whether the player sees everything from the start, without fog of war */
	reveal?: boolean
	/**
	 * A worker to run the simulation in, off the page's thread (S54): a long tick is then not a late frame. A worker
	 * of the page's own, whose file calls `serveWorld(rules, { onStart })` with the same game: the game's code that runs
	 * on the world (`start`, `world`, a `player` decided in code) is given there, not here, since only data crosses.
	 * The page's thread when left out. With a map or a save, or neither for a world the worker makes in code
	 */
	worker?: WorldWorkerLike
	/** Anything the worker's own code is to know (its `start` and `world` are handed it as `args`): plain data */
	workerArgs?: unknown
}

/**
 * A game ready to be shown: the player's seat at it, and where their view starts
 *
 * @beta
 */
export interface PreparedGame {
	/** The session the game runs on: a local one in the page or a remote one on a server */
	session: GameSession
	/** The seat when the game is played in the page: what the debug tools reach through */
	local?: LocalSession
	/** The player the client plays as, whose seat the view and the commands are */
	player: PlayerId
	/**
	 * Where the player's view starts: where the editor looked or the source says, their start on the map, the middle of
	 * what they have, or the middle of the ground
	 */
	lookAt?: Vec2
	/** The view of the map the player starts with, by name, when the map says (none where the editor said where to look) */
	startView?: string
	/** The files the map brings with it: the source's, or the map being edited's */
	pack?: MapPack
	/** Whether the player may use the debug tools (`GameSource.debug`) */
	debug: boolean
	/** The game's view with its packs' looks laid over it, where it has packs of content (`mergePacks`): the client's over the page's */
	view?: GameView
}

/** The first player of a map with a start, else its first player */
const firstOfMap = (map: GameMap): PlayerId | undefined => (map.players.find((player) => player.start) ?? map.players[0])?.id

/** The first player of a world who plays: neither neutral nor the creeps */
function firstOfWorld(world: World): PlayerId {
	for (const player of world.players.values()) if (!player.neutral && !player.creeps) return player.id
	throw new Error('The world has no player to play: every one of its players is neutral')
}

/** The middle of what a player has, as far as their seat knows */
function middleOf(session: GameSession): Vec2 | undefined {
	const mine = session.snapshot().entities.filter((entity) => entity.owner === session.playerId)
	if (mine.length === 0) return undefined
	return { x: mine.reduce((sum, entity) => sum + entity.x, 0) / mine.length, z: mine.reduce((sum, entity) => sum + entity.z, 0) / mine.length }
}

/**
 * Gets a game ready to be shown, from wherever it comes (`GameSource`): the world made, loaded or joined, what the
 * game starts on it, and the player seated at it. Nothing of the screen is in it: `launch` shows what this makes, and
 * a page that shows a game its own way starts here. A world made here goes with the seat (`session.dispose()`), and
 * is disposed when anything after it fails
 *
 * @beta
 */
export async function prepareGame(asked: GameSource): Promise<PreparedGame> {
	// the game with its packs of content, fetched before its world is made (`Game.packs`)
	const packed = asked.game && asked.game.contentPacks?.length ? await mergePacks(asked.game, asked.progress) : asked.game
	const source = packed === asked.game ? asked : { ...asked, game: packed }
	const view = packed !== asked.game ? packed?.view : undefined
	const { editing } = source
	const debug = !!source.debug
	const placed = (seat?: { start?: Vec2; camera?: string }, middle?: Vec2) => ({
		lookAt: editing?.lookAt ?? source.lookAt ?? seat?.start ?? middle,
		// where the player's view starts, when the map says, unless the editor says where
		startView: editing?.lookAt ? undefined : (source.startView ?? seat?.camera),
		pack: source.pack ?? editing?.pack,
		...(view && { view })
	})
	if (!source.game) {
		if (!source.session) throw new Error('A game to play in the page needs its game (GameSource.game)')
		const session = await source.session()
		return { session, player: session.playerId, debug, ...placed(undefined, middleOf(session)) }
	}
	const game = editing?.data ? { ...source.game, rules: layData(source.game.rules, editing.data) } : source.game
	// the map, as the editor hands it over, as the game's generator makes it, or as the source says
	const given = editing
		? structuredClone(editing.map)
		: source.generated && game.rules.generator
			? generateMap(game.rules.generator, source.generated, createRegistry(game.rules)).map
			: source.map
	const map = given && source.environment && !editing ? { ...given, environment: withEnvironment(given.environment, source.environment) } : given
	const reveal = editing?.reveal || source.reveal
	if (source.worker) {
		// what runs on the world runs where the world is: said, not left to do nothing
		for (const key of ['world', 'onStart', 'beforePlay'] as const)
			if (source[key])
				throw new Error(`A game in a worker has its \`${key}\` in the worker's file (serveWorld(rules, { ${key} })): a function does not cross to it`)
		if (typeof source.player === 'function')
			throw new Error("A game in a worker has its player decided in the worker's file (serveWorld(rules, { player })), or said as an id")
		const session = await workerSession(source.worker, {
			rules: game.rules,
			map,
			from: source.from,
			player: editing?.player ?? source.player,
			seed: source.seed ?? randomSeed(),
			debug: source.debug,
			reveal,
			args: source.workerArgs,
			log: source.log
		})
		const seat = map?.players.find((other) => other.id === session.playerId)
		return { session, player: session.playerId, debug, ...placed(seat, middleOf(session)) }
	}
	if (!source.from && !source.world && !map) {
		if (!source.session) throw new Error('A game to play needs a map, a world, a save to go on from, or a session of a game run elsewhere')
		const session = await source.session()
		return { session, player: session.playerId, debug, ...placed(undefined, middleOf(session)) }
	}
	const seed = source.seed ?? randomSeed()
	// a world made in code goes before the source's map, not before the map being edited or one generated
	const inCode = !!source.world && !editing && !(source.generated && game.rules.generator)
	// the world knows the app's own component as its game's (`seatKept`), and builds as the app says
	const own = { components: APP_COMPONENTS, ...(source.navigation && { navigation: { builds: source.navigation } }) }
	const world = source.from
		? await loadWorld(source.from, { rules: game.rules, log: source.log, ...own })
		: inCode
			? await source.world!({ rules: game.rules, seed, ...(source.navigation && { navigation: source.navigation }) })
			: await createWorldFromMap({ map: structuredClone(map!), rules: game.rules, seed, log: source.log, ...own })
	// a part of the game that throws ends the game, with the player told, unless the game says otherwise
	// (`Rules.onError`): a frozen picture is not an answer
	world.errorPolicy ??= 'end'
	// a world made in code was made without it: listed now, before anything keeps it
	if (!world.registry.lists('component', seatKept.id)) world.registry.defineParts([seatKept as Component<unknown>], [])
	try {
		// the seat: the editor's, the one a save was played from, the source's, the map's first with a start
		const player =
			editing?.player ??
			(source.from ? world.state(seatKept).player : undefined) ??
			(typeof source.player === 'function' ? source.player(world, map) : source.player) ??
			(map && !inCode ? firstOfMap(map) : undefined) ??
			firstOfWorld(world)
		world.setState(seatKept, { player })
		const fresh = !source.from
		// only a new game is started: one loaded goes on as it was
		if (fresh) await source.onStart?.(world, { player, map })
		await source.beforePlay?.(world, { player, map, fresh })
		if (reveal) world.fog.setRevealed(world.player(player).team, true)
		const local = new LocalSession(world, player, { debug, ownsWorld: true })
		const seat = map?.players.find((other) => other.id === player)
		return { session: local, local, player, debug, ...placed(seat, middleOf(local) ?? { x: world.terrain.width / 2, z: world.terrain.depth / 2 }) }
	} catch (error) {
		world.dispose()
		throw error
	}
}
