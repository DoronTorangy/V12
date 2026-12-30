/** The small things that say somebody lives here, or did: beside roads, at trees' feet, round what stands */
import type { MapLightSource } from '@v12-engine/client'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { placesAlong } from './fields'
import { keptOf, roomOf } from './keep'
import { slopeAt } from './land'
import { doodad, type DoodadOptions, light } from './map'
import { hashOf } from './noise'

/** Whether a thing `radius` wide fits a place: on land, not steep, not on what is kept free, not in another thing's room */
export function free(map: GameMap, at: Vec2, radius = 0.5): boolean {
	const [x, z] = [Math.floor(at.x), Math.floor(at.z)]
	if (x < 1 || z < 1 || x >= map.width - 1 || z >= map.depth - 1) return false
	const cell = z * map.width + x
	return !map.water[cell] && !keptOf(map)[cell] && slopeAt(map, at.x, at.z) < 0.6 && roomOf(map).fits(at.x, at.z, radius)
}

export interface Beside extends Omit<DoodadOptions, 'scale'> {
	/** Cells from one to the next */
	every: number
	/** Cells from the middle of the line: both sides when `sides` is 2 */
	aside: number
	sides?: 1 | 2
	/** How often a place has one: 1 when left out, a broken fence 0.7 */
	share?: number
	scale?: [number, number]
	/** Turned from the line's own way, in radians */
	turn?: number
	/** How far each stands out of line, in cells and in radians: old posts */
	uneven?: number
	/** A light over each: a road's lanterns */
	lamp?: Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>> & { height: number; color?: [number, number, number]; range?: number; intensity?: number }
	seed?: number
}

/** Things beside a road, in a row along it: posts, lanterns, milestones, a fence */
export function beside(map: GameMap, line: readonly Vec2[], models: string | readonly string[], options: Beside): Vec2[] {
	const { every, aside, sides = 1, share = 1, scale = [0.95, 1.05], turn = 0, uneven = 0.1, lamp, seed = 7, ...rest } = options
	const list = typeof models === 'string' ? [models] : models
	const placed: Vec2[] = []
	for (const side of sides === 2 ? [aside, -aside] : [aside])
		for (const [i, at] of placesAlong(line, every, side).entries()) {
			const dice = (n: number) => hashOf(i, side * 10, seed * 17 + n)
			if (dice(0) >= share || !free(map, at, 0.3)) continue
			const spot = { x: at.x + (dice(1) - 0.5) * uneven, z: at.z + (dice(2) - 0.5) * uneven }
			doodad(map, list[Math.floor(dice(3) * list.length)], spot, {
				...rest,
				scale: scale[0] + dice(4) * (scale[1] - scale[0]),
				// the left side looks at the road as the right one does
				yaw: at.facing + turn + (side < 0 ? Math.PI : 0) + (dice(5) - 0.5) * uneven,
				pitch: (dice(6) - 0.5) * uneven * 0.6,
				roll: (dice(7) - 0.5) * uneven * 0.6
			})
			roomOf(map).take(spot.x, spot.z, 0.3)
			if (lamp) light(map, spot, { color: [1, 0.72, 0.4], range: 8, intensity: 1.2, flicker: 0.12, ...lamp })
			placed.push(spot)
		}
	return placed
}

export interface Around extends Omit<DoodadOptions, 'scale'> {
	/** How many round each place, at most */
	count: number
	/** From how near to how far */
	from: number
	to: number
	share?: number
	scale?: [number, number]
	seed?: number
}

/** Things round places: mushrooms at trees' feet, barrels at a hut, stones at a ring's */
export function around(map: GameMap, places: readonly Vec2[], models: string | readonly string[], options: Around): void {
	const { count, from, to, share = 0.6, scale = [0.85, 1.15], seed = 9, ...rest } = options
	const list = typeof models === 'string' ? [models] : models
	for (const [p, place] of places.entries())
		for (let i = 0; i < count; i++) {
			const dice = (n: number) => hashOf(p, i, seed * 23 + n)
			if (dice(0) >= share) continue
			const [turn, away] = [dice(1) * Math.PI * 2, from + dice(2) * (to - from)]
			const at = { x: place.x + Math.cos(turn) * away, z: place.z + Math.sin(turn) * away }
			if (rest.blocks && !free(map, at, rest.blocks)) continue
			doodad(map, list[Math.floor(dice(3) * list.length)], at, {
				...rest,
				scale: scale[0] + dice(4) * (scale[1] - scale[0]),
				yaw: dice(5) * Math.PI * 2
			})
			if (rest.blocks) roomOf(map).take(at.x, at.z, rest.blocks)
		}
}

/** Things on a circle, each looking at its middle: standing stones, torches, a council's seats */
export function ring(
	map: GameMap,
	middle: Vec2,
	radius: number,
	count: number,
	models: string | readonly string[],
	options: DoodadOptions & { from?: number; uneven?: number } = {}
): Vec2[] {
	const { from = 0, uneven = 0, ...rest } = options
	const list = typeof models === 'string' ? [models] : models
	return Array.from({ length: count }, (_, i) => {
		const dice = (n: number) => hashOf(i, n, 61) - 0.5
		const turn = from + (i / count) * Math.PI * 2 + dice(1) * uneven
		const away = radius + dice(2) * uneven * radius
		const at = { x: middle.x + Math.sin(turn) * away, z: middle.z + Math.cos(turn) * away }
		doodad(map, list[i % list.length], at, { yaw: turn + Math.PI + dice(3) * uneven, pitch: dice(4) * uneven * 0.4, ...rest })
		roomOf(map).take(at.x, at.z, rest.blocks ?? 0.6)
		return at
	})
}
