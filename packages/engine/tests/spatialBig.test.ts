/**
 * Big units in the spatial grid (architecture plan E4): a boss or a siege engine is still found by every query its edge
 * reaches, but one on the map does not make the queries around small units look further. An answer keeps the order it
 * always had: by cell, then as filed, so ties broken by it break the same
 */
import { describe, expect, it } from 'vitest'
import type { Entity } from '@v12-engine/engine'
import { Rng } from '@v12-engine/engine'
import { SpatialIndex } from '#engine/spatial'

const CELL = 4
const SIZE = 64

const unit = (id: number, x: number, z: number, radius: number, owner = 1): Entity =>
	({ id, alive: true, hidden: false, isStructure: false, owner, pos: { x, z }, def: { radius } }) as unknown as Entity

const cellOf = (value: number) => Math.min(Math.max(Math.floor(value / CELL), 0), SIZE / CELL - 1)

/** What a query answered before big units were kept apart: every unit whose cell is within the radius and the biggest radius, by cell then as filed */
function padded(units: Entity[], x: number, z: number, radius: number): Entity[] {
	const r = radius + Math.max(0, ...units.map((each) => each.def.radius))
	const at = (each: Entity) => cellOf(each.pos.z) * (SIZE / CELL) + cellOf(each.pos.x)
	return units
		.filter((each) => {
			const cx = cellOf(each.pos.x)
			const cz = cellOf(each.pos.z)
			return cx >= cellOf(x - r) && cx <= cellOf(x + r) && cz >= cellOf(z - r) && cz <= cellOf(z + r)
		})
		.map((each, filed) => ({ each, filed }))
		.sort((a, b) => at(a.each) - at(b.each) || a.filed - b.filed)
		.map(({ each }) => each)
}

/** Whether the unit's edge is within `radius` of the point: what callers check */
const reaches = (each: Entity, x: number, z: number, radius: number) => Math.hypot(each.pos.x - x, each.pos.z - z) <= radius + each.def.radius

describe('big units in the grid', () => {
	it('a big unit is found by a query its edge reaches, from cells the small ones would not reach', () => {
		const index = new SpatialIndex(SIZE, SIZE, CELL)
		const giant = unit(1, 40, 10, 6)
		const small = unit(2, 10, 10, 0.5)
		index.rebuild([giant, small])
		// 29 away from the giant's center: 29 <= 1 + 6? no. 34.5 away: found by its edge
		expect(index.query(34.5, 10, 1).map((each) => each.id)).toEqual([1])
		expect(index.query(20, 10, 1).map((each) => each.id)).toEqual([])
	})

	it('a big unit does not make queries around small ones look further', () => {
		const index = new SpatialIndex(SIZE, SIZE, CELL)
		const units = [unit(1, 50, 50, 8)]
		// small ones a cell apart, along a row
		for (let i = 0; i < 10; i++) units.push(unit(2 + i, 2 + i * CELL, 10, 0.5))
		index.rebuild(units)
		// its own cell alone (16 to 20, the query and a small one's radius within it), not two more either side for the giant
		expect(index.query(18, 10, 1).map((each) => each.id)).toEqual([6])
		expect(padded(units, 18, 10, 1).map((each) => each.id)).toEqual([4, 5, 6, 7, 8])
	})

	for (const bigs of [0, 3, 40])
		it(`answers the same units in the same order as a query padded by the biggest, ${bigs} big`, () => {
			const rng = new Rng(11 + bigs)
			const units: Entity[] = []
			for (let i = 0; i < 400; i++) units.push(unit(i + 1, rng.range(0, SIZE), rng.range(0, SIZE), rng.range(0.3, 0.8), 1 + (i % 3)))
			for (let i = 0; i < bigs; i++)
				units.splice(rng.int(0, units.length), 0, unit(1000 + i, rng.range(0, SIZE), rng.range(0, SIZE), rng.range(1.5, 9), 2))
			const index = new SpatialIndex(SIZE, SIZE, CELL)
			index.rebuild(units)
			for (let q = 0; q < 300; q++) {
				const x = rng.range(-4, SIZE + 4)
				const z = rng.range(-4, SIZE + 4)
				const radius = rng.range(0, 10)
				const before = padded(units, x, z, radius)
				const now = [...index.query(x, z, radius)]
				// fewer looked at, in the same order: a part of what it was
				let i = 0
				for (const each of now) {
					while (i < before.length && before[i] !== each) i++
					expect(i < before.length).toBe(true)
					i++
				}
				// and what callers keep, the same
				expect(now.filter((each) => reaches(each, x, z, radius))).toEqual(before.filter((each) => reaches(each, x, z, radius)))
				if (bigs === 0) expect(now).toEqual(before)
				// passing over a side's own leaves only some of theirs out
				const theirs = (owner: number) => owner === 2
				const others = index.query(x, z, radius, [], theirs).filter((each) => each.owner !== 2)
				expect(others).toEqual(now.filter((each) => each.owner !== 2))
			}
		})
})
