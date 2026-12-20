import type { Entity, Rules, Logger } from '@v12-engine/engine'
import { fighting } from '@v12-engine/engine'
import { baseStats, createRegistry, createWorld, type Terrain, type World, type WorldEvents } from '@v12-engine/engine'
import { flatTerrain } from '@v12-engine/engine/testing'
import { type MessageViewer, type MessageWords, wordsFor } from '../../../packages/client/src/client/messages'
import { melee } from '#example/games/melee/index'

export const NEUTRAL = 0
export const PLAYER = 1
export const ENEMY = 2

export { flatTerrain, order, run } from '@v12-engine/engine/testing'

export function testWorld(terrain: Terrain = flatTerrain(), options: { log?: Logger; game?: Rules } = {}): Promise<World> {
	return createWorld({
		terrain,
		rules: options.game ?? melee,
		seed: 7,
		log: options.log,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 1000, lumber: 1000 } }
		]
	})
}

/**
 * The world's map unexplored, as a map that says so has it (`MapDef.explored: false`): melee's maps start explored
 * (`FogSettings.startExplored`), and a test of what exploring does starts from the dark
 */
export function unexplored(world: World): World {
	world.fog.exploreFromStart(false)
	return world
}

/** What a unit type of the melee game starts with. Tests say what they expect in terms of these, the numbers are tuned all the time */
export const base = (type: string) =>
	baseStats(
		melee.units.find((unit) => unit.id === type)!,
		meleeGame
	)

/** The melee game as built, for what is worked out from it, like base stats */
const meleeGame = createRegistry(melee)

/**
 * What a message tells the player, in the words a screen would show: the engine's English, or a game's own (`own`).
 * For tests that listen to `message` events and expect words
 */
export const words = (world: World, message: WorldEvents['messageSent'], own?: Record<string, MessageWords>, viewer?: MessageViewer) =>
	wordsFor(message.message, world.registry, own, viewer)

/** Units that take no fights of their own accord until they are given an order (`stop` alone no longer does that) */
export function standDown(world: World, units: Entity[]): void {
	for (const unit of units) {
		world.issue({ type: 'stop', player: unit.owner, entities: [unit.id] })
		const combat = unit.get(fighting)
		if (combat) combat.passive = true
	}
}
