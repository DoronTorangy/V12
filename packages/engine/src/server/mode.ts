import type { Logger } from '#engine/log'
import type { NavigationBuilds } from '#engine/navigation/builds'
import { randomSeed } from '#engine/session/seed'
import { type Game, rulesOf, startOf } from '#engine/createGame'
import type { BrainDef } from '#engine/ai/brain'
import type { AiOptions } from '#engine/ai/options'
import type { PlayerId } from '#engine/entity'
import { createWorldFromMap, type Rules, type ServerHooks, createRegistry } from '#engine/game'
import { generateMap, type GeneratorOptions, type MapGenerator } from '#engine/generate'
import { type GameMap, MAP_CREEPS, PLAYER_COLORS } from '#engine/map'
import type { Vec2 } from '#engine/math'
import type { World } from '#engine/world'
import { seatSettingsOf } from './seatSettings'

/**
 * A seat a mode has: a player of the world, by default for whoever joins, or for the computer
 *
 * @beta
 */
export interface ModeSeat {
	/** The world's player this seat plays */
	player: PlayerId
	/** The seat's default name, shown in the lobby */
	name: string
	/** Where it starts, for a computer player to know where its opponents are */
	base?: Vec2
	/** The team it plays for, shown in the lobby: the map's, for a mode made from a map */
	team?: number
	/**
	 * Settings of the seat that are not the lobby's to choose, by name (`ServerHooks.seatSettings`): the race a map gives
	 * its player (`MapPlayer.race`)
	 */
	fixed?: Record<string, string>
	/**
	 * Settings of the seat chosen for it until someone chooses otherwise, by name: its team and its colour on the map
	 * (`seatLooksOf`)
	 */
	preset?: Record<string, string>
}

/**
 * What a server runs: a game module, the seats of a game of it, and how its world is made. Each game starts from a
 * world made anew, with the lobby's settings
 *
 * @public
 */
export interface GameMode {
	/** The id of the mode, used to name the game it runs */
	id: string
	/** The mode's name as shown to players */
	name: string
	/** The game's rules each world of the mode is made with */
	rules: Rules
	/** The seats of a game of this mode, in the order the lobby lists them */
	seats: ModeSeat[]
	/**
	 * What can be chosen for each seat in the lobby, in place of what the game offers (`seatSettingsOf(game)`): the races
	 * a map offers (`GameMap.races`)
	 */
	seatSettings?: NonNullable<ServerHooks['seatSettings']>
	/**
	 * Makes the world of a game. `context.log` is the server's logger, for the world's own to be made under;
	 * `context.seats` what was chosen for each seat in the lobby, by player (`ServerHooks.seatSettings`): a race among
	 * them, in a game with races (`seatSettingsOf`), for the world to give each player (`MapWorldOptions.races`);
	 * `context.navigation` who builds its navigation (the server's worker thread: `GameServerOptions.navigationWorker`)
	 */
	makeWorld(
		settings: Record<string, string>,
		context?: { log?: Logger; seats?: Readonly<Record<PlayerId, Readonly<Record<string, string>>>>; navigation?: NavigationBuilds }
	): Promise<World>
	/**
	 * How a computer player in a seat plays: with what was chosen for that seat in the lobby (`settings`, from
	 * `ServerHooks.seatSettings`: a difficulty, a race). No computer players without
	 */
	ai?(seat: ModeSeat, seats: readonly ModeSeat[], settings: Readonly<Record<string, string>>): AiOptions
	/**
	 * Which brain plays a seat of the computer (`defineBrain`), or its id (one the game lists in `Rules.brains`, or
	 * the engine's `core.melee`): one for every seat, or one by seat, with what was chosen for it in the lobby. The first
	 * brain the game lists when left out
	 */
	brain?: ModeBrain
}

/**
 * Which brain plays a seat of the computer on a server (`GameMode.brain`): a brain, its id, or one chosen by seat
 *
 * @beta
 */
export type ModeBrain =
	BrainDef | string | ((seat: ModeSeat, seats: readonly ModeSeat[], settings: Readonly<Record<string, string>>) => BrainDef | string | undefined)

/**
 * A computer player that goes for everyone else's base: what a seat of the computer does when the server says nothing
 * else. As hard as its seat's `difficulty` says and of the `personality` it says, where the game offers them to choose
 * (`ServerHooks.seatSettings`, `seatSettingsOf`); a name the game does not have is left to the defaults
 *
 * @beta
 */
export const againstTheRest = (seat: ModeSeat, seats: readonly ModeSeat[], settings: Readonly<Record<string, string>> = {}): AiOptions => ({
	enemyBases: seats.filter((other) => other !== seat && other.base).map((other) => other.base!),
	...(settings.difficulty && { difficulty: settings.difficulty }),
	...(settings.personality && { personality: settings.personality })
})

/**
 * The race chosen for each seat in the lobby, by player: none where nobody chose one, or the game has no races
 *
 * @beta
 */
export function racesOfSeats(seats: Readonly<Record<PlayerId, Readonly<Record<string, string>>>> | undefined): Record<PlayerId, string> | undefined {
	if (!seats) return undefined
	const races: Record<PlayerId, string> = {}
	for (const [player, settings] of Object.entries(seats)) if (settings.race !== undefined) races[Number(player)] = settings.race
	return Object.keys(races).length ? races : undefined
}

/**
 * The seats a map has room for: a seat for each of its players with a start, the creeps apart
 *
 * @beta
 */
export const seatsOf = (map: GameMap): ModeSeat[] =>
	map.players
		.filter((player) => player.start && player.id !== MAP_CREEPS)
		.map((player) => ({
			player: player.id,
			name: player.name,
			base: player.start,
			team: player.team,
			// its team and colour as the map has them, until the lobby chooses others
			preset: { team: String(player.team), color: String(nearestColor(player.color) + 1) },
			...(player.race !== undefined && { fixed: { race: player.race } })
		}))

/**
 * The names of the players' colours (`PLAYER_COLORS`), in their order, as a lobby shows them
 *
 * @beta
 */
export const PLAYER_COLOR_NAMES = [
	'Blue',
	'Red',
	'Teal',
	'Purple',
	'Yellow',
	'Orange',
	'Green',
	'Pink',
	'Grey',
	'Light blue',
	'Dark green',
	'Brown',
	'Maroon',
	'Navy',
	'Turquoise',
	'Violet',
	'Wheat',
	'Peach',
	'Mint',
	'Lavender',
	'Coal',
	'Snow',
	'Emerald',
	'Peanut'
] as const

/** The colour of the players' (`PLAYER_COLORS`) nearest one, by its index */
function nearestColor(color: readonly [number, number, number]): number {
	let best = 0
	let least = Infinity
	PLAYER_COLORS.forEach((each, index) => {
		const [r, g, b] = [each[0] - color[0], each[1] - color[1], each[2] - color[2]]
		const apart = r * r + g * g + b * b
		if (apart < least) {
			least = apart
			best = index
		}
	})
	return best
}

/**
 * What a lobby offers to choose for each seat of a map's game beside the game's own: a team, of as many as there are
 * seats, and a colour of the players' (`PLAYER_COLORS`, by `PLAYER_COLOR_NAMES`), no two seats the same. Each seat has
 * the map's until chosen otherwise (`ModeSeat.preset`)
 *
 * @beta
 */
export function seatLooksOf(seats: readonly ModeSeat[]): NonNullable<ServerHooks['seatSettings']> {
	const teams = Math.max(seats.length, ...seats.map((seat) => seat.team ?? 0))
	const numbers = (count: number) => Array.from({ length: count }, (_, i) => String(i + 1))
	return {
		team: {
			label: 'Team',
			options: numbers(teams),
			labels: Object.fromEntries(numbers(teams).map((id) => [id, `Team ${id}`])),
			default: '1'
		},
		color: {
			label: 'Colour',
			options: numbers(PLAYER_COLORS.length),
			labels: Object.fromEntries(PLAYER_COLOR_NAMES.map((name, i) => [String(i + 1), name])),
			default: '1',
			unique: true
		}
	}
}

/**
 * The teams and colours chosen in the lobby (`seatLooksOf`), by player, where they are not the map's: what
 * `MapWorldOptions.teams` and `colors` take
 *
 * @beta
 */
export function looksOfSeats(
	seats: Readonly<Record<PlayerId, Readonly<Record<string, string>>>> | undefined,
	modeSeats: readonly ModeSeat[]
): { teams?: Record<PlayerId, number>; colors?: Record<PlayerId, [number, number, number]> } {
	const teams: Record<PlayerId, number> = {}
	const colors: Record<PlayerId, [number, number, number]> = {}
	for (const seat of modeSeats) {
		const chosen = seats?.[seat.player]
		if (!chosen) continue
		const team = Number(chosen.team)
		if (chosen.team !== undefined && chosen.team !== seat.preset?.team && Number.isInteger(team) && team > 0) teams[seat.player] = team
		const color = PLAYER_COLORS[Number(chosen.color) - 1]
		if (chosen.color !== undefined && chosen.color !== seat.preset?.color && color) colors[seat.player] = [...color]
	}
	return { ...(Object.keys(teams).length && { teams }), ...(Object.keys(colors).length && { colors }) }
}

/**
 * How a mode is made from a map (`mapMode`)
 *
 * @beta
 */
export interface MapModeOptions {
	/** The seats a player may take. One for each player of the map with a start when left out */
	seats?: ModeSeat[]
	/** How a computer player in a seat plays: against everyone else's base when left out, `null` for none */
	ai?: GameMode['ai'] | null
	/** Which brain plays a seat of the computer: the first the game lists when left out */
	brain?: ModeBrain
	/**
	 * What the game does once a world is made from the map, before anyone plays (the game's `start`, as a page or
	 * `startServer` runs it): the units at each start, the first wave sent. Nothing when left out
	 */
	onStart?: (world: World, context: { map: GameMap; settings: Record<string, string> }) => void | Promise<void>
}

/**
 * A game on a map of it: a seat for each player the map has a start for, and a world made from the map for each game.
 * The game (`createGame`) or its module (`Rules`): a game's start (`Game.onStart`) runs where `onStart` is left out
 *
 * @public
 */
export function mapMode(source: Game<unknown> | Rules, map: GameMap, options: MapModeOptions = {}): GameMode {
	const game = rulesOf(source)
	const onStart = options.onStart ?? startOf(source)
	const seats = options.seats ?? seatsOf(map)
	return {
		id: `map:${map.name}`,
		name: map.name,
		rules: game,
		seats,
		// the game's (a race among the map's), and a team and a colour
		seatSettings: { ...seatSettingsOf(game, map.races), ...seatLooksOf(seats) },
		async makeWorld(settings, context) {
			const made = structuredClone(map)
			const world = await createWorldFromMap({
				map: made,
				rules: game,
				seed: randomSeed(),
				log: context?.log,
				races: racesOfSeats(context?.seats),
				...looksOfSeats(context?.seats, seats),
				...(context?.navigation && { navigation: { builds: context.navigation } })
			})
			try {
				await onStart?.(world, { map: made, settings })
			} catch (error) {
				world.dispose()
				throw error
			}
			return world
		},
		...(options.ai !== null && { ai: options.ai ?? againstTheRest }),
		...(options.brain !== undefined && { brain: options.brain })
	}
}

/**
 * How a mode on a generated map is made (`generatedMode`): the generator's options (the seed a new one each time
 * when left out), and what a mode on a map takes
 *
 * @beta
 */
export interface GeneratedModeOptions extends Omit<GeneratorOptions, 'seed'>, MapModeOptions {
	/** The generator's seed; a new one each time when left out */
	seed?: number
}

/**
 * A game on a map made by a generator (`generateMap`): the map made once, with the seed given or a new one, and a
 * game of it as on any map (`mapMode`): a seat for each start, the world made from it for each game. For a room of a
 * random map (`RoomKind.room` as a function: a new map for each room made)
 *
 * @beta
 */
export function generatedMode(
	source: Game<unknown> | Rules,
	generator: MapGenerator,
	options: GeneratedModeOptions
): GameMode & { map: GameMap } {
	const game = rulesOf(source)
	const { ai, brain, seats, ...generating } = options
	const onStart = options.onStart ?? startOf(source)
	// a new map each time a seed is not said: the server's own, not the simulation's
	const seed = options.seed ?? 1 + Math.floor(Math.random() * 999999)
	const { map } = generateMap(generator, { ...generating, seed, name: options.name ?? `A random map (${seed})` }, createRegistry(game))
	const mode = mapMode(game, map, { onStart, ai, brain, seats })
	return { ...mode, id: `generated:${map.generated?.seed ?? seed}`, map }
}
