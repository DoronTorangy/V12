/** What moves on the mountain by itself: snow the wind lifts, ash that comes down over the yards, mist on the ice, a few who live here */
import type { GameMap } from '@v12-engine/engine'
import { alive, along, both, disc, doodad, either, free, not } from '../lib'
import { kilnland, mothland } from './ground'
import { AT, lake } from './land'
import type { Ways } from './ways'

const CROWS = [
	[91.6, 92],
	[92.8, 90.4],
	[105, 116],
	[119, 114],
	[113.6, 121],
	[48, 113],
	[146, 66]
] as const
const HARES = [
	[92, 62],
	[138, 58],
	[72, 66],
	[152, 70],
	[84, 50]
] as const

export function lively(map: GameMap, laid: Ways): void {
	const roads = either(along(laid.road, 6, 3), along(laid.lakeside, 7, 3), along(laid.oldrail, 6, 3))
	alive(map, both(either(roads, lake), not(kilnland)), 'snow-drift', { every: 14, most: 26, params: { rate: 3 } })
	alive(map, lake, 'ground-mist', { every: 12, most: 9, seed: 8, params: { opacity: 0.12 } })
	alive(map, both(kilnland, not(mothland)), 'ash-fall', { every: 15, most: 22, seed: 9 })
	alive(map, disc(AT.kiln.x, AT.kiln.z, 26, 4), 'ash-fall', { every: 13, most: 10, seed: 10, params: { rate: 14 } })
	alive(map, mothland, 'moths', { every: 11, most: 14, seed: 11 })
	for (const [i, [x, z]] of CROWS.entries()) doodad(map, 'harrowfell/crow', { x, z }, { yaw: i * 2.1, scale: 1.3, animation: 'idle' })
	for (const [i, [x, z]] of HARES.entries())
		if (free(map, { x, z })) doodad(map, 'harrowfell/hare', { x, z }, { yaw: i * 1.7, scale: 1.3, animation: 'idle' })
	// Torrun's people do not leave their animals behind
	for (const [i, [x, z]] of (
		[
			[133, 53],
			[134.6, 54.4],
			[134, 51.4],
			[136, 52.8]
		] as const
	).entries())
		doodad(map, 'harrowfell/sheep', { x, z }, { yaw: i * 1.3, scale: 1.3, animation: 'idle' })
}
