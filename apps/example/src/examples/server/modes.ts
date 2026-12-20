import { createWorld, type GameMap, generateTerrain, spawnStartingBase, type Vec2 } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { againstTheRest, type GameMode, mapMode } from '@v12-engine/engine/server'

/*
 * The modes of the example's server (`main.ts`): melee for two. What a mode is, and a mode
 * for any game on a map of it, are the library's (`@v12-engine/engine/server`)
 */

const NEUTRAL = 0
const BASES: Vec2[] = [
	{ x: 26, z: 26 },
	{ x: 102, z: 102 }
]

/**
 * Melee for two, on even ground: the same base and the same mine on either side of a map with a hill in the
 * middle, and what the game starts everyone with
 */
export const arenaMode: GameMode = {
	id: 'arena',
	name: 'Arena',
	rules: melee,
	seats: [
		{ player: 1, name: 'North', base: BASES[0] },
		{ player: 2, name: 'South', base: BASES[1] }
	],
	async makeWorld() {
		const terrain = generateTerrain({
			width: 128,
			depth: 128,
			seed: 7,
			hillHeight: 2.5,
			flats: BASES.map((base) => ({ ...base, radius: 16 })),
			plateaus: [{ x: 64, z: 64, radius: 12, ramps: [{ towards: BASES[0] }, { towards: BASES[1] }] }]
		})
		const world = await createWorld({
			terrain,
			rules: melee,
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [0.8, 0.75, 0.4], neutral: true },
				{ id: 1, name: 'North', team: 1, color: [0.16, 0.38, 0.95] },
				{ id: 2, name: 'South', team: 2, color: [0.85, 0.14, 0.12] }
			]
		})
		for (const [i, base] of BASES.entries()) {
			// the mine on the side away from the middle, the same for both
			const away = i === 0 ? -1 : 1
			world.spawn('goldmine', NEUTRAL, { x: base.x + away * 10, z: base.z + away * 2 })
			spawnStartingBase(world, melee.startingBase, i + 1, base)
		}
		return world
	},
	ai: againstTheRest
}

/** Melee on a map of the editor's (exported to a file): a seat for each player the map has a start for */
export const meleeOnMap = (map: GameMap): GameMode => mapMode(melee, map)

export const modes: Record<string, GameMode> = { arena: arenaMode }
