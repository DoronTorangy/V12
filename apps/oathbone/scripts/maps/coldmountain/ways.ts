/** The ways up the mountain, the two gates across the road, the lake's ice and its open water */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { blob, doodad, keep, disc, path, pond, road } from '../lib'
import { AT, thinIce, WAYS } from './land'

export interface Ways {
	road: Vec2[]
	crown: Vec2[]
	lakeside: Vec2[]
	lakehead: Vec2[]
	silkway: Vec2[]
	oldrail: Vec2[]
	yardway: Vec2[]
	court: Vec2[]
}

/** How far to each side of its middle a gate keeps the road shut */
const GATE = 4

export function ways(map: GameMap): Ways {
	const laid: Ways = {
		road: road(map, WAYS.road, {
			name: 'road',
			width: 6,
			tile: 'troddenSnow',
			others: [
				['cinder', 0.25],
				['path', 0.2]
			],
			wander: 1.2,
			grade: 0.4,
			seed: 3
		}),
		crown: road(map, WAYS.crown, {
			name: 'crown',
			width: 7,
			tile: 'cinder',
			others: [
				['ash', 0.35],
				['warmBasalt', 0.2]
			],
			wander: 1,
			grade: 0.5,
			seed: 4
		}),
		lakeside: road(map, WAYS.lakeside, { name: 'lakeside', width: 4, tile: 'troddenSnow', others: [['snowPatches', 0.3]], grade: 0.4, seed: 6 }),
		lakehead: road(map, WAYS.lakehead, {
			name: 'lakehead',
			width: 5,
			tile: 'nightSoil',
			others: [['snowPatches', 0.4]],
			wander: 1,
			grade: 0.45,
			seed: 7
		}),
		silkway: road(map, WAYS.silkway, { name: 'silkway', width: 4.5, tile: 'nightSoil', others: [['ash', 0.4]], wander: 1, grade: 0.5, seed: 8 }),
		oldrail: road(map, WAYS.oldrail, {
			name: 'oldrail',
			width: 4,
			tile: 'snowPatches',
			others: [
				['scree', 0.3],
				['troddenSnow', 0.2]
			],
			grade: 0.35,
			seed: 9
		}),
		yardway: road(map, WAYS.yardway, { name: 'yardway', width: 5, tile: 'cinder', others: [['ash', 0.35]], wander: 0.6, grade: 0.45, seed: 10 }),
		court: road(map, WAYS.court, { name: 'court', width: 5, tile: 'ash', others: [['cinder', 0.4]], wander: 1.5, grade: 0.4, seed: 11 })
	}
	for (const [name, at] of [
		['lowerGate', AT.lowerGate],
		['greatGate', AT.greatGate]
	] as const) {
		doodad(map, 'harrowfell/brick_gate', at, { scale: name === 'greatGate' ? 1.5 : 1.15, blocks: GATE, name })
		Object.assign(map.doodads.at(-1)!, { gate: true })
		keep(map, disc(at.x, at.z, 8, 1), 'bare')
	}
	for (const { x, z, radius } of thinIce) pond(map, blob(x, z, radius * 0.42, { ragged: 0.3, edge: 1.2 }), { deep: true })
	path(map, 'tunnel', WAYS.tunnel)
	path(map, 'moths', [...WAYS.lakehead].reverse())
	return laid
}
