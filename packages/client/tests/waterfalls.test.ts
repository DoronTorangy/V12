/**
 * Where the waterfalls are (WT2): found where a river spills over a cliff and down a ramp between two levels, not on
 * still water or a river on a gentle slope, and the line its water takes from the pool above to where it lands; one
 * placed by hand, falling as far as the ground ahead of it does
 */
import { createMap, mapTerrain, WATER_DEEP, type GameMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { bakeShoreField } from '#client/client/waterField'
import { fallShape, findWaterfalls, placedWaterfall, surfaceAt, WIDEST_FALL } from '#client/client/waterfalls'

/** A map of 24 whose west (x < 10) is a level up, with a river running east across it at `rows`, down a ramp where `ramp` */
function riverMap(options: { rows: [number, number]; ramp?: boolean; north?: [number, number] }): GameMap {
	const size = 24
	const map = createMap({ width: size, depth: size, tileset: [] })
	for (let z = 0; z < size; z++)
		for (let x = 0; x < size; x++) {
			const c = z * size + x
			if (x < 10) map.levels[c] = 1
			const inRiver = z >= options.rows[0] && z < options.rows[1]
			if (options.ramp && inRiver && x >= 7 && x < 13) map.ramps[c] = 1
			if (inRiver) map.water[c] = WATER_DEEP
			// a still lake on the low ground
			if (options.north && z >= options.north[0] && z < options.north[1] && x >= 14) map.water[c] = WATER_DEEP
		}
	return map
}

describe('the waterfalls found', () => {
	it('stand where a river spills over a cliff: one fall at the edge, as wide as the river, falling a level', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12], north: [16, 22] }))
		const falls = findWaterfalls(terrain, { width: 1 })
		expect(falls).toHaveLength(1)
		const [fall] = falls
		expect(fall.x).toBe(10)
		expect(fall.z).toBe(10)
		expect(fall.width).toBe(4)
		expect(fall.facing).toBeCloseTo(Math.PI / 2)
		// a level is 3 high
		expect(fall.top - fall.bottom).toBeCloseTo(3, 1)
		// narrower by the look's share of the edge
		expect(findWaterfalls(terrain, { width: 0.5 })[0].width).toBe(2)
	})

	it('stand where a river runs down a ramp between two levels', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12], ramp: true }))
		const falls = findWaterfalls(terrain)
		expect(falls).toHaveLength(1)
		expect(falls[0].facing).toBeCloseTo(Math.PI / 2)
		expect(falls[0].top - falls[0].bottom).toBeGreaterThan(1.5)
	})

	it('are none on still water, on a river down a gentle slope, or where the look wants a bigger step', () => {
		const flat = createMap({ width: 24, depth: 24, tileset: [] })
		for (let c = 0; c < flat.water.length; c++) if (c % 24 > 4 && c % 24 < 20) flat.water[c] = WATER_DEEP
		expect(findWaterfalls(mapTerrain(flat))).toEqual([])
		// a river whose bed falls half a height a cell: it flows (WT1), it does not fall
		const slope = createMap({ width: 24, depth: 24, tileset: [] })
		for (let z = 0; z <= 24; z++) for (let x = 0; x <= 24; x++) slope.ground[z * 25 + x] = 12 - x * 0.5
		for (let z = 8; z < 12; z++) for (let x = 0; x < 24; x++) slope.water[z * 24 + x] = WATER_DEEP
		expect(findWaterfalls(mapTerrain(slope))).toEqual([])
		// a step of the ground of 2 is one where the least is 1, not where it is 3
		const step = createMap({ width: 24, depth: 24, tileset: [] })
		for (let z = 0; z <= 24; z++) for (let x = 0; x <= 24; x++) step.ground[z * 25 + x] = x <= 12 ? 2 : 0
		for (let z = 8; z < 12; z++) for (let x = 0; x < 24; x++) step.water[z * 24 + x] = WATER_DEEP
		expect(findWaterfalls(mapTerrain(step), { least: 1 }).length).toBeGreaterThan(0)
		expect(findWaterfalls(mapTerrain(step), { least: 3 })).toEqual([])
	})

	it('are at most eight cells across: a wider edge is more than one', () => {
		const terrain = mapTerrain(riverMap({ rows: [2, 22] }))
		const falls = findWaterfalls(terrain, { width: 1 })
		expect(falls.length).toBe(3)
		expect(falls.every((fall) => fall.width <= WIDEST_FALL)).toBe(true)
		expect(falls.reduce((sum, fall) => sum + fall.width, 0)).toBe(20)
	})
})

describe('the river at the top of a fall', () => {
	it('flows over the edge: its ripples run the way the fall faces (WT1’s flow)', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12] }))
		const { field } = bakeShoreField(terrain)
		const [fall] = findWaterfalls(terrain)
		// the vertices up to a cell back from the lip, in the middle of the river: over it, and not across it (slower as
		// it nears the lip, where the bank's distance is the cliff's)
		for (const x of [5, 7, 8, 9]) {
			const v = 10 * terrain.vertsX + x
			const ahead = field.flow[v * 2] * Math.sin(fall.facing) + field.flow[v * 2 + 1] * Math.cos(fall.facing)
			const across = field.flow[v * 2] * Math.cos(fall.facing) - field.flow[v * 2 + 1] * Math.sin(fall.facing)
			expect(ahead).toBeGreaterThan(0.3)
			expect(Math.abs(across)).toBeLessThan(0.05)
		}
	})
})

describe('the line a fall’s water takes', () => {
	it('over a cliff: from the pool above, over the edge, through the air clear of the rock, down to the water below', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12] }))
		const [fall] = findWaterfalls(terrain)
		const line = fallShape(terrain, fall)
		expect(line[0].s).toBeLessThan(0)
		expect(line[0].y).toBeGreaterThan(fall.top - 1.5)
		const last = line[line.length - 1]
		expect(last.y).toBeCloseTo(fall.bottom + 0.05, 1)
		// it lands within two cells of the edge
		expect(last.s).toBeGreaterThan(0.3)
		expect(last.s).toBeLessThan(2)
		// never under the ground or the water, and only ever down
		for (const point of line) expect(point.y).toBeGreaterThanOrEqual(surfaceAt(terrain, fall.x + point.s, fall.z) + 0.05 - 1e-4)
		for (let i = 1; i < line.length; i++) expect(line[i].y).toBeLessThanOrEqual(line[i - 1].y + 1e-4)
	})

	it('down a ramp: over the water and the ramp as they fall', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12], ramp: true }))
		const [fall] = findWaterfalls(terrain)
		const line = fallShape(terrain, fall)
		const last = line[line.length - 1]
		expect(line[0].y - last.y).toBeGreaterThan(1.5)
		for (const point of line) expect(point.y).toBeGreaterThanOrEqual(surfaceAt(terrain, fall.x + point.s, fall.z) + 0.05 - 1e-4)
	})
})

describe('a waterfall placed by hand', () => {
	it('falls from its lip as far as the ground ahead of it does, or as far as it says', () => {
		const terrain = mapTerrain(riverMap({ rows: [8, 12] }))
		// at the cliff's edge, south of the river, falling east
		const fall = placedWaterfall(terrain, { id: 4, x: 10, z: 15, facing: Math.PI / 2, width: 3 })
		expect(fall.placed).toBe(4)
		expect(fall.width).toBe(3)
		expect(fall.top - fall.bottom).toBeGreaterThan(2.5)
		expect(fall.length).toBeGreaterThan(0.5)
		expect(fall.length).toBeLessThan(2.5)
		const said = placedWaterfall(terrain, { id: 5, x: 10, z: 15, facing: Math.PI / 2, drop: 1 })
		expect(said.top - said.bottom).toBeCloseTo(1)
		expect(said.width).toBe(2)
	})
})
