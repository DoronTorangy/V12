import type { MapPack } from '@v12-engine/client'
import { isPackPath } from '@v12-engine/client/common'
import {
	decodeSave,
	encodeSave,
	isGroundChanges,
	type PlayerId,
	type Registry,
	saveHeader,
	saveProblem,
	saveTerrain,
	type World,
	type WorldSave
} from '@v12-engine/engine'
import { Brain, evaluate } from '@v12-engine/engine/ai'
import { isReplayPath } from './mapReplays'

/*
 * Test points (EQ2): a game state saved from Play here into the map's own files, `tests/<name>.save.json` beside the
 * map (`<map>.files/tests/`, a `.vgmap`'s `assets/tests/`, the browser's pack of the map), to play from again with
 * Play from; and "Play to", which runs the game played here on as fast as the page can until a moment the person
 * names (`PlayTo`). The save is the engine's (`saveWorld`), with the whole ground in it: a test point plays on after
 * the map's ground was edited.
 */

/** Where in a map's files its test points are */
const TESTS = 'tests/'
const SAVE_FILE = '.save.json'
const TEST_POINT = /^tests\/[a-z0-9_][a-z0-9_.-]*\.save\.json$/i

/**
 * The path of a test point in the map's files, by its name: `tests/<name>.save.json`
 *
 * @beta
 */
export const testPointPath = (name: string): string => `${TESTS}${name}${SAVE_FILE}`

/**
 * Whether a path of the map's files is a test point's
 *
 * @beta
 */
export const isTestPointPath = (path: string): boolean => TEST_POINT.test(path)

/**
 * Whether a path is one the map's own files may hold: a file the map brings (a model, a sound, a picture: `isPackPath`),
 * a test point or a replay of Play here (`isReplayPath`)
 *
 * @beta
 */
export const isMapFilePath = (path: string): boolean => isPackPath(path) || isTestPointPath(path) || isReplayPath(path)

/**
 * The names of the test points in a map's files, in order
 *
 * @beta
 */
export const testPointsIn = (pack: MapPack): string[] =>
	Object.keys(pack)
		.filter(isTestPointPath)
		.map((path) => path.slice(TESTS.length, -SAVE_FILE.length))
		.sort()

/**
 * A name a test point may have: letters, numbers and dashes, as a map file's stem is made of words
 *
 * @beta
 */
export const testPointName = (words: string): string =>
	words
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')

/**
 * A moment of a game as the test point made then is called by default: `2m05s`
 *
 * @internal
 */
export const momentName = (seconds: number): string => `${Math.floor(seconds / 60)}m${String(Math.floor(seconds % 60)).padStart(2, '0')}s`

/**
 * A name not yet among `taken`: the name, or the name and a number
 *
 * @internal
 */
export function freeName(name: string, taken: readonly string[]): string {
	if (!taken.includes(name)) return name
	let n = 2
	while (taken.includes(`${name}-${n}`)) n++
	return `${name}-${n}`
}

/**
 * The world as a test point keeps it: its save (`saveWorld`, through the seat's `save`), with all of the ground in it
 * rather than the changes from the map it was made of, which the map being edited may no longer be
 *
 * @beta
 */
export function testPointOf(save: WorldSave, world: Pick<World, 'terrain'>): WorldSave {
	return isGroundChanges(save.terrain) ? { ...save, terrain: saveTerrain(world.terrain) } : save
}

/**
 * A test point as the bytes of its file (`encodeSave`)
 *
 * @beta
 */
export const testPointBytes = (save: WorldSave): Uint8Array => new TextEncoder().encode(encodeSave(save))

/**
 * A test point's save, from the bytes of its file (`decodeSave`). Throws for what is not JSON
 *
 * @beta
 */
export const readTestPoint = (bytes: Uint8Array): WorldSave => decodeSave(new TextDecoder().decode(bytes))

/**
 * Why a test point is not one this game plays from, as far as its header says (another game's, a format or a version of
 * saves the game does not read): nothing where it is. Whether it was made with the same rules (the Data panel, the
 * game's code) is found as it is loaded: a save of other rules is the game's to refuse (`Rules.saves.onMismatch`)
 *
 * @beta
 */
export function testPointProblem(save: unknown, registry: Registry): string | undefined {
	if (!save || typeof save !== 'object' || typeof (save as WorldSave).hash !== 'string') return 'It is not a save'
	// (the rules are the played game's, which the Data panel's changes are laid over: not the editor's to say here)
	return saveProblem({ ...saveHeader(save as WorldSave), hash: registry.hash }, registry)?.message
}

/**
 * A moment of the game played here to run on to (Play to): `time`, seconds into the game; `objective`, an objective of
 * a player (the one played, when left out) given, done or failed (`status`: given when left out); `wave`, a computer
 * player (any, when left out) having sent so many waves (its brain's `{ wave }` condition: the index of the wave whose
 * turn it is). Plain data, as a mission brain's conditions are
 *
 * @beta
 */
export type PlayTo =
	{ time: number } | { objective: string; status?: 'given' | 'done' | 'failed'; player?: PlayerId } | { wave: number; player?: PlayerId }

/**
 * Whether the moment is there in a world, for the player played (`player`)
 *
 * @beta
 */
export function playToHolds(until: PlayTo, world: World, player: PlayerId): boolean {
	if ('time' in until) return world.tick * world.dt >= until.time
	if ('objective' in until) {
		const whose = until.player ?? player
		if (!world.players.has(whose)) return false
		const objective = world.objectives.of(whose).find((each) => each.id === until.objective)
		if (!objective) return false
		const status = until.status ?? 'given'
		return status === 'given' || objective.status === status
	}
	const seats = until.player === undefined ? world.computers.list() : [until.player]
	return seats.some((seat) => {
		const computer = world.computers.get(seat)?.computer
		return computer instanceof Brain && evaluate({ wave: { min: until.wave } }, computer)
	})
}

/**
 * What a moment is called, for what the editor says
 *
 * @beta
 */
export function playToWords(until: PlayTo): string {
	if ('time' in until) return momentWords(until.time)
	if ('objective' in until) return `the objective ${until.objective} ${until.status ?? 'given'}`
	return `wave ${until.wave}${until.player === undefined ? '' : ` of player ${until.player}`}`
}

/**
 * Seconds as the clock of a game says them: `2:05`
 *
 * @internal
 */
export const momentWords = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
