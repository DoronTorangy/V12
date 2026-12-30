/**
 * The warm bay south of the lamp, in the corner of the map where the mountain comes down to the sea. Nobody plays there: it is what Orsen gives
 * the kilns' people, and the ending goes there with them (`cinematics/coldmountain/ending.ts`)
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { both, disc, doodad, ease, type Field, not, paint, rough, scatter, sculpt, sea } from '../lib'

export const BAY: Vec2 = { x: 203, z: 15 }
/** How high the sea stands, here and out to the horizon (`horizon.sea` in the ending) */
const SEA = 1

const coast = rough(83, 18, 3)
/** All of it, beach and water */
export const shore: Field = (x, z) => ease(27, 21, Math.hypot(x - BAY.x, z - BAY.z + 4) + (coast(x, z) - 0.5) * 8)
/** The water, over a half where one gets one's feet wet: a soft edge, for a flat beach */
const water: Field = both(shore, (x, z) => ease(17, 1, z + (coast(x, z) - 0.5) * 9 + Math.abs(x - BAY.x) * -0.16))

export function bay(map: GameMap): void {
	sculpt(map, shore, (x, z, was) => Math.min(was, SEA + 0.5 + ease(12, 34, z) * 2.4 + coast(x, z) * 0.3))
	sea(map, water, SEA, { deepFrom: 0.86 })
	paint(map, shore, 'seaSand', ['shingle', 0.25, 5], ['wetSand', 0.15, 4])
	paint(map, both(shore, disc(BAY.x, BAY.z + 12, 9, 5)), 'meadow', ['seaSand', 0.4, 4], ['lushGrass', 0.25, 4])
	paint(map, water, 'wetSand', ['seaSand', 0.4])
	for (const [model, dx, dz, turn] of [
		['rowboat', -13, -1, 60],
		['rowboat_broken', 14, 0, 200],
		['driftwood_1', -8, 1, 20],
		['driftwood_2', 9, 2.6, 110],
		['shell_1', -3, 0.4, 0],
		['shell_2', 4.4, 0, 70],
		['flat_tree_1', -15, 9, 30],
		['flat_tree_2', 16, 8, 200]
	] as const)
		doodad(map, `harrowfell/${model}`, { x: BAY.x + dx, z: BAY.z + dz }, { yaw: (turn * Math.PI) / 180 })
	scatter(
		map,
		both(shore, not(water), (_x, z) => ease(20, 26, z)),
		'meadow',
		{ density: 0.12, seed: 9 }
	)
}
