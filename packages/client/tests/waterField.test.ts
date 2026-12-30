/**
 * The shore's field the waves are drawn from (WT1): how far each vertex is from where the water meets the bank, and
 * which way the water flows. Against the distance worked out the slow way, after a change worked out in part as in
 * whole, and the flow of a lake, a river on level ground and one down a slope
 */
import { createMap, mapTerrain, updateMapTerrain, WATER_DEEP, type GameMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { bakeShoreField, bakingShoreField, SHORE_BELOW, SHORE_REACH, type WaterGround } from '#client/client/waterField'

/** A map of `size` with water in the cells `wet` says */
function mapWith(size: number, wet: (x: number, z: number) => boolean, ground?: (x: number, z: number) => number): GameMap {
	const map = createMap({ width: size, depth: size, tileset: [] })
	for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (wet(x, z)) map.water[z * size + x] = WATER_DEEP
	if (ground) for (let z = 0; z <= size; z++) for (let x = 0; x <= size; x++) map.ground[z * (size + 1) + x] = ground(x, z)
	return map
}

/** The distance to the nearest dry vertex (in the water) or wet one (on land), the slow way: every vertex against every other */
function slowDistance(ground: WaterGround, v: number): number {
	const { vertsX, heights, waterHeights } = ground
	const wet = (i: number) => waterHeights[i] > heights[i]
	const x = v % vertsX
	const z = (v - x) / vertsX
	let best = Infinity
	for (let i = 0; i < heights.length; i++) {
		if (wet(i) === wet(v)) continue
		const ix = i % vertsX
		const iz = (i - ix) / vertsX
		best = Math.min(best, Math.hypot(ix - x, iz - z))
	}
	return wet(v) ? Math.min(best, SHORE_REACH) : -Math.min(best, SHORE_BELOW)
}

describe('the shore’s field', () => {
	it('is how far the shore is: in the water up to its reach, a little below zero on the bank', () => {
		// a round lake in the middle of a map of 64
		const terrain = mapTerrain(mapWith(64, (x, z) => Math.hypot(x - 31.5, z - 31.5) < 20))
		const { field } = bakeShoreField(terrain)
		let wet = 0
		for (let v = 0; v < terrain.heights.length; v++) {
			// Danielsson's passes are within a part of a cell of the true distance
			expect(Math.abs(field.distance[v] - slowDistance(terrain, v))).toBeLessThan(0.1)
			if (field.distance[v] > 0) wet++
		}
		expect(wet).toBeGreaterThan(900)
		const middle = 32 * terrain.vertsX + 32
		expect(field.distance[middle]).toBeGreaterThan(15)
		// far on land: as low as it goes; at the corner of the map
		expect(field.distance[0]).toBe(-SHORE_BELOW)
		// a lake is still: nothing flows in its middle
		expect(field.flow[middle * 2]).toBe(0)
		expect(field.flow[middle * 2 + 1]).toBe(0)
	})

	it('counts no shore off the map: a sea running off its edge is open water there', () => {
		// the west half of the map is sea, to its edge
		const terrain = mapTerrain(mapWith(64, (x) => x < 32))
		const { field } = bakeShoreField(terrain)
		// at the west edge, as far from the shore (the east) as it reaches
		expect(field.distance[32 * terrain.vertsX]).toBe(SHORE_REACH)
		// and less the nearer the shore
		const row = 32 * terrain.vertsX
		for (let x = 1; x < 28; x++) expect(field.distance[row + x]).toBeLessThanOrEqual(field.distance[row + x - 1])
	})

	it('worked out again over a change gives what all of it worked out again does', () => {
		const map = mapWith(96, (x, z) => Math.hypot(x - 40, z - 50) < 30)
		const terrain = mapTerrain(map)
		const { field } = bakeShoreField(terrain)
		// an island in the lake, as the water brush leaves one: a few cells dry
		for (let cz = 45; cz < 52; cz++) for (let cx = 36; cx < 44; cx++) map.water[cz * 96 + cx] = 0
		updateMapTerrain(map, terrain, { x: 35, z: 44, width: 10, depth: 9 })
		const { field: part, area } = bakeShoreField(terrain, field, { x0: 35, z0: 44, x1: 46, z1: 54 })
		expect(part).toBe(field)
		// as far round the change as the field and a river's banks reach
		expect(area.z0).toBeLessThan(44 - SHORE_REACH)
		expect(area.x1).toBeGreaterThan(46 + SHORE_REACH)
		const whole = bakeShoreField(terrain).field
		expect(Array.from(part.distance)).toEqual(Array.from(whole.distance))
		expect(Array.from(part.flow)).toEqual(Array.from(whole.flow))
		// a step at a time it is the same, and nothing is written before the last
		const stepped = { ...whole, distance: whole.distance.slice().fill(0), flow: whole.flow.slice().fill(0) }
		const work = bakingShoreField(terrain, stepped)
		let steps = 0
		while (!work.next().done) {
			steps++
			expect(stepped.distance.every((far) => far === 0)).toBe(true)
		}
		expect(steps).toBeGreaterThan(1)
		// (the way it flowed before is told apart from a field that is new)
		expect(Array.from(stepped.distance)).toEqual(Array.from(whole.distance))
		// the island is land now, and the water round it is near a shore
		expect(part.distance[48 * terrain.vertsX + 40]).toBeLessThan(0)
		expect(part.distance[48 * terrain.vertsX + 34]).toBeLessThan(5)
	})

	it('flows along a river on level ground, one way along all of it', () => {
		// a river four cells wide winding east across the map
		const terrain = mapTerrain(mapWith(80, (x, z) => Math.abs(z - (40 + Math.sin(x / 9) * 8)) < 2))
		const { field } = bakeShoreField(terrain)
		let along = 0
		let flowing = 0
		for (let x = 4; x < 76; x++) {
			const z = Math.round(40 + Math.sin(x / 9) * 8)
			const v = z * terrain.vertsX + x
			if (field.distance[v] <= 0) continue
			const fx = field.flow[v * 2]
			const fz = field.flow[v * 2 + 1]
			expect(Math.hypot(fx, fz)).toBeCloseTo(1, 3)
			// east, with the river's bends (it never turns back west)
			expect(fx).toBeGreaterThan(0.3)
			along += fx
			flowing++
		}
		expect(flowing).toBeGreaterThan(60)
		expect(along / flowing).toBeGreaterThan(0.8)
	})

	it('flows downhill where the water’s surface falls, whichever way that is', () => {
		// a river six cells wide down a slope that falls to the west, and a wide lake on the same slope
		const fall = (x: number) => x * 0.06
		const river = mapTerrain(mapWith(80, (_, z) => Math.abs(z - 40) < 3, fall))
		const { field } = bakeShoreField(river)
		const v = 40 * river.vertsX + 40
		expect(field.flow[v * 2]).toBeLessThan(-0.9)
		const lake = mapTerrain(mapWith(80, (x, z) => Math.abs(z - 40) < 20 && x > 10 && x < 70, fall))
		const wide = bakeShoreField(lake).field
		expect(wide.flow[v * 2]).toBeLessThan(-0.9)
		expect(Math.abs(wide.flow[v * 2 + 1])).toBeLessThan(0.1)
	})

	it('keeps a level river’s way when worked out again in part', () => {
		const map = mapWith(80, (_, z) => Math.abs(z - 40) < 2)
		const terrain = mapTerrain(map)
		const { field } = bakeShoreField(terrain)
		// turned west, as a river before it had been: a part worked out again keeps it
		for (let i = 0; i < field.flow.length; i++) field.flow[i] = -field.flow[i]
		map.ground[30 * terrain.vertsX + 10] += 1
		updateMapTerrain(map, terrain, { x: 9, z: 29, width: 2, depth: 2 })
		bakeShoreField(terrain, field, { x0: 9, z0: 29, x1: 12, z1: 31 })
		const v = 40 * terrain.vertsX + 40
		expect(field.flow[v * 2]).toBeLessThan(-0.9)
	})
})
