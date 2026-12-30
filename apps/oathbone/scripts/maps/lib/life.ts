/** What moves on a map that nobody plays: leaves, petals, moths, mist, over the ground they belong to */
import type { MapFx } from '@v12-engine/client'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { LandLife } from '../../../src/look/effects'
import type { Field } from './fields'
import { effect } from './map'
import { hashOf } from './noise'

export interface LifeOptions extends Partial<Omit<MapFx, 'id' | 'fx' | 'x' | 'z'>> {
	/** One about every so many cells: 13 when left out */
	every?: number
	/** How many at most */
	most?: number
	seed?: number
}

/**
 * The land's life over a field: one effect every so many cells, never two together. Gives back where they are.
 *
 *	alive(map, wood, 'fireflies', { when: 'night' })
 *	alive(map, hollow, 'ground-mist', { every: 10, params: { opacity: 0.2 } })
 */
export function alive(map: GameMap, field: Field, fx: LandLife, options: LifeOptions = {}): Vec2[] {
	const { every = 13, most = 40, seed = 7, ...rest } = options
	const places: Vec2[] = []
	for (let row = 0; row * every < map.depth; row++)
		for (let column = 0; column * every < map.width; column++) {
			const dice = (n: number) => hashOf(column, row, seed * 57 + n)
			const at = { x: (column + 0.15 + dice(0) * 0.7) * every, z: (row + 0.15 + dice(1) * 0.7) * every }
			if (at.x < map.width && at.z < map.depth && field(at.x, at.z) > dice(2) * 0.9 + 0.1) places.push(at)
		}
	// too many: those that stay are spread over the whole field, not cut off at its end
	const kept =
		places.length > most ? places.filter((_, i) => Math.floor((i * most) / places.length) !== Math.floor(((i - 1) * most) / places.length)) : places
	for (const at of kept) effect(map, fx, at, rest)
	return kept
}
