/**
 * `@v12-engine/engine/testing`: what a game's tests are written with. A world runs in a test as it does in a page, with no
 * screen: these make one, step it and give its units orders, so that a test says what happens in the game and little
 * else.
 *
 *     const world = await testWorld(myGame.rules)
 *     const knight = world.spawn('knight', 1, { x: 10, z: 10 })
 *     order(world, [knight], { type: 'move', point: { x: 30, z: 10 } })
 *     run(world, 5, () => knight.pos.x > 29)
 */
import type { Entity } from './entity'
import { createWorld, type Rules } from './game'
import { type Game, rulesOf } from './createGame'
import type { PlayerInit } from './player'
import type { Logger } from './log'
import type { OrderInit } from './registry'
import { Terrain } from './terrain'
import type { World } from './world'

/**
 * Flat ground, `size` cells a side: 48 when left out
 *
 * @beta
 */
export const flatTerrain = (size = 48): Terrain => new Terrain(size, size, new Float32Array((size + 1) * (size + 1)))

/**
 * The players of a test world, when a test says none: a neutral one, and two who are enemies
 *
 * @beta
 */
export const TEST_PLAYERS: PlayerInit[] = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: 1, name: 'Player', team: 1, color: [0, 0, 1] },
	{ id: 2, name: 'Enemy', team: 2, color: [1, 0, 0] }
]

/**
 * A small world of a game for a test (the game, `createGame`, or its module, `Rules`): flat ground, a neutral player and two enemies (`TEST_PLAYERS`), the same every
 * time (seed 7). Each of them is the test's to say otherwise
 *
 * @public
 */
export function testWorld(
	game: Game<unknown> | Rules,
	options: { terrain?: Terrain; size?: number; players?: PlayerInit[]; seed?: number; log?: Logger } = {}
): Promise<World> {
	return createWorld({
		terrain: options.terrain ?? flatTerrain(options.size),
		rules: rulesOf(game),
		seed: options.seed ?? 7,
		players: options.players ?? TEST_PLAYERS.map((player) => ({ ...player })),
		log: options.log
	})
}

/**
 * Steps the world for up to `seconds`, stopping early once `until` holds. Returns the time that went by in it
 *
 * @public
 */
export function run(world: World, seconds: number, until?: () => boolean): number {
	const ticks = Math.ceil(seconds * world.tickRate)
	for (let i = 0; i < ticks; i++) {
		world.step()
		if (until?.()) return (i + 1) / world.tickRate
	}
	return seconds
}

/**
 * Gives units an order, as their owner would: taken up at the next tick. `queue` adds it after what they are doing
 *
 * @public
 */
export const order = (world: World, entities: Entity[], init: OrderInit, queue = false): void =>
	world.issue({ type: 'order', player: entities[0].owner, entities: entities.map((entity) => entity.id), order: init, queue })

// the fixture game, every role of the kit with round numbers: see `fixture.ts`
export { fixtureGame, fixtureMap } from './fixture'
// many games at once, for balance: see `simulate.ts`
export {
	type BrainResults,
	type ComputerMeasures,
	playGame,
	type Counted,
	type SimulatedGame,
	type SimulateOptions,
	simulate,
	type Simulation,
	winRates
} from './simulate'
// a computer player under test: see `aiTesting.ts`
export {
	brainOf,
	checkComputerSave,
	type ComputerWatch,
	type DecisionRecorder,
	type DecisionsApart,
	expectDecision,
	type FairPlay,
	fairPlay,
	type RecordedDecision,
	recordDecisions,
	thinkOnce,
	watchComputer,
	type WatchOptions
} from './aiTesting'

export {
	type Apart,
	checkDeterminism,
	type DeterminismOptions,
	type DeterminismReport,
	type Difference,
	firstDifference,
	worldFingerprint,
	worldHash,
	worldState
} from './determinism'
