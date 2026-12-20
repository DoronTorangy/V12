import type { Logger } from '#engine/log'
import type { BrainDef } from '#engine/ai/brain'
import type { Rules } from '#engine/game'
import { type Game, isGame } from '#engine/createGame'
import type { GameMap } from '#engine/map'
import type { World } from '#engine/world'
import { GameServer, type GameServerOptions } from './gameServer'
import { againstTheRest, type GameMode, mapMode, type ModeSeat, seatsOf } from './mode'

/**
 * What a game server is started with: the game, where its worlds come from, and the server's own options
 *
 * @beta
 */
export interface StartServerOptions extends Omit<GameServerOptions, 'mode' | 'port'> {
	/**
	 * The game (`createGame`): its rules, its start (`Game.onStart`) where `onStart` is left out, and its first map where
	 * `map`, `makeWorld` and `mode` are. A server never fetches a game's view. Or `rules` in its place
	 */
	game?: Game<unknown>
	/** The module of the game (`Rules`), in the place of `game`: the full API underneath, its start and map said here */
	rules?: Rules
	/** The port to listen on: 8787 when left out, 0 for any free one */
	port?: number
	/** A map of the game: each game is played on a world made from it, with a seat for each of its players with a start */
	map?: GameMap
	/** A world made in code for each game, with the lobby's settings: in the place of a map. Says its `seats` too */
	makeWorld?: (settings: Record<string, string>, context?: { log?: Logger }) => World | Promise<World>
	/** The seats a player may take. Those of the map when left out */
	seats?: ModeSeat[]
	/** What the game does once a world is made, before anyone plays: a mission given, the first wave sent */
	onStart?: (world: World, context: { map?: GameMap; settings: Record<string, string> }) => void | Promise<void>
	/**
	 * How a computer player in a seat plays (`ai` says which seats, and those nobody took are its too): its options by
	 * seat (`GameMode.ai`), or the brain that plays every seat of the computer (`defineBrain`), against everyone else's
	 * base; the first brain the game lists, against everyone else's base when left out; `null` for
	 * a game the computer does not play. `mode` for a brain by seat (`GameMode.brain`)
	 */
	computer?: GameMode['ai'] | BrainDef | null
	/** A mode put together elsewhere, in the place of all of the above but the game */
	mode?: GameMode
	/** What the mode is called. The map's name, or the game's */
	name?: string
}

/**
 * Starts a server of a game, and resolves once it listens: a lobby that seats who joins, then games of it, one after
 * the other, each on a world made anew.
 *
 *     const server = await startServer({ game })
 *     const server = await startServer({ rules, map, onStart: (world) => startMission(world) })
 *     // server.port, server.close()
 *
 * The parts are there on their own: `GameServer.start` with a `GameMode`, `mapMode`, `SessionHost`
 *
 * @public
 */
export async function startServer(options: StartServerOptions): Promise<GameServer> {
	const { game, rules: givenRules, port = 8787, map: givenMap, makeWorld, seats, onStart: givenStart, computer, mode: givenMode, name, ...server } = options
	if (game && !isGame(game)) throw new Error('startServer: `game` is a game made by createGame; a module (`Rules`) is given as `rules`')
	const rules = game ? game.toRules() : givenRules
	if (!rules) throw new Error('startServer: say the game (`game`, made by createGame) or its module (`rules`)')
	const onStart = givenStart ?? game?.toStart()
	const map = givenMap ?? (game && !makeWorld && !givenMode ? await game.loadMap() : undefined)
	return GameServer.start({ ...server, port, mode: givenMode ?? modeOf(rules, { map, makeWorld, seats, onStart, computer, name }) })
}

/** The mode a server runs, from what it was started with */
function modeOf(game: Rules, options: Pick<StartServerOptions, 'map' | 'makeWorld' | 'seats' | 'onStart' | 'computer' | 'name'>): GameMode {
	const { map, makeWorld, onStart } = options
	if (!map && !makeWorld) throw new Error('startServer: a server needs a map of the game, or a makeWorld, to make the world of each game from')
	const seats = options.seats ?? (map ? seatsOf(map) : undefined)
	if (!seats?.length) {
		throw new Error(
			map
				? `startServer: the map "${map.name}" has no player with a start. Give its players starts, or say the seats`
				: 'startServer: say the seats players may take (seats), with a world made in code'
		)
	}
	const { computer } = options
	// a brain, or the options of each seat
	const brain = computer && typeof computer === 'object' ? computer : undefined
	const ai = brain ? againstTheRest : (computer as GameMode['ai'] | null | undefined)
	const base = map && !makeWorld ? mapMode(game, map, { seats, ai, brain }) : undefined
	return {
		id: base?.id ?? game.id,
		name: options.name ?? base?.name ?? game.name,
		rules: game,
		seats,
		async makeWorld(settings, context) {
			const world = base ? await base.makeWorld(settings, context) : await makeWorld!(settings, context)
			try {
				await onStart?.(world, { map, settings })
			} catch (error) {
				world.dispose()
				throw error
			}
			return world
		},
		...(ai !== null && { ai: ai ?? againstTheRest }),
		...(brain && { brain })
	}
}
