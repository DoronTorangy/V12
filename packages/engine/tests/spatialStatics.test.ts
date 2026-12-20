/**
 * The structures filed in the spatial grid keep their order when one is removed (RV3): a game loaded from a save files
 * them again in id order, and a target tie broken by the order of a cell must break the same in both
 */
import { describe, expect, it } from 'vitest'
import type { Entity } from '@v12-engine/engine'
import { SpatialIndex } from '#engine/spatial'

const structure = (id: number): Entity => ({ id, rect: { x: 10, z: 10, hw: 1, hd: 1 } }) as unknown as Entity

describe('static cells', () => {
	it('keep the order of insertion when one is removed, as a load files them again', () => {
		const [a, ...rest] = [1, 2, 3, 4].map(structure)
		const played = new SpatialIndex(32, 32)
		for (const each of [a, ...rest]) played.insertStatic(each)
		played.removeStatic(a)
		const loaded = new SpatialIndex(32, 32)
		for (const each of [2, 3, 4].map(structure)) loaded.insertStatic(each)
		expect(played.query(10, 10, 2).map((each) => each.id)).toEqual([2, 3, 4])
		expect(loaded.query(10, 10, 2).map((each) => each.id)).toEqual([2, 3, 4])
	})

	it('answer into a list handed again, cut to the new answer', () => {
		const index = new SpatialIndex(32, 32)
		for (const each of [1, 2, 3].map(structure)) index.insertStatic(each)
		const far = { ...structure(4), rect: { x: 24, z: 24, hw: 1, hd: 1 } } as Entity
		index.insertStatic(far)
		const out: Entity[] = []
		expect(index.query(16, 16, 12, out).map((each) => each.id)).toEqual([1, 2, 3, 4])
		expect(index.query(24, 24, 1, out)).toBe(out)
		expect(out.map((each) => each.id)).toEqual([4])
		expect(index.queryStatic(10, 10, 1, out).map((each) => each.id)).toEqual([1, 2, 3])
		expect(index.queryStatic(2, 2, 1, out)).toEqual([])
	})
})
