/** The water the game draws itself (`src/look/horizon/water.ts`), on a renderer that draws nothing */
import { mapTerrain, type Terrain } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it, vi } from 'vitest'
import { fresh, river } from '../scripts/maps/lib'
import { environments } from '../src/look/environments'
import { alongPath, crest, Flood, flood as theFlood, type FloodLook, pathPoint, reaches } from '../src/look/horizon/flood'
import { KINDS } from '../src/look/horizon/kinds'
import { overwashShape } from '../src/look/horizon/overwash'
import { sheetShape } from '../src/look/horizon/seaSheet'
import { MapWater } from '../src/look/horizon/water'
import { levelAt, pieces, WaterSurface } from '../src/look/horizon/waterSurface'

/** A river from west to east through a flat meadow, 70 cells across with its margin */
function valley(): Terrain {
	const map = fresh({ id: 'valley', name: 'Valley', played: { width: 62, depth: 62 }, margin: 4, tile: 'meadow', environment: environments.meeting })
	const line = [0, 70].map((x) => ({ x, z: 20 }))
	river(map, line, { width: 6, deep: true })
	return mapTerrain(map)
}
/** The water risen over some cells, as a tide does it */
function rise({ water, waterHeights, width, vertsX, heights }: Terrain, x0: number, z0: number, size: number): void {
	for (let z = z0; z < z0 + size; z++) for (let x = x0; x < x0 + size; x++) water[z * width + x] = 2
	for (let z = z0; z <= z0 + size; z++) for (let x = x0; x <= x0 + size; x++) waterHeights[z * vertsX + x] = heights[z * vertsX + x] + 1
}

describe('how the water lies', () => {
	it('is deep in the middle of a river, and is under nothing on land', () => {
		const terrain = valley()
		const surface = new WaterSurface(terrain)
		surface.bake()
		surface.settle()
		const at = (x: number, z: number) => z * terrain.vertsX + x
		expect(surface.depths[at(35, 20)]).toBeGreaterThan(1)
		expect(surface.depths[at(35, 50)]).toBeLessThan(0)
		expect(surface.field!.distance[at(35, 20)]).toBeGreaterThan(surface.field!.distance[at(35, 18)])
	})

	it('goes on level into a wall, and does not climb it', () => {
		// a row of cells: two of water at the foot of a quay, two of the quay
		const [width, depth, vertsX] = [4, 1, 5]
		const row = [1, 1, 1, 2.8, 2.8]
		const quay = { width, depth, vertsX, water: new Uint8Array([1, 1, 0, 0]), waterHeights: new Float32Array([...row, ...row]) }
		// the corner by the water is as high as the water; further in nothing is changed
		expect(row.map((_, x) => +levelAt(quay, x, 0).toFixed(2))).toEqual([1, 1, 1, 1, 2.8])
	})

	it('runs downhill as it runs', () => {
		const falling = { width: 2, depth: 1, vertsX: 3, water: new Uint8Array([1, 1]), waterHeights: new Float32Array([3, 2, 1, 3, 2, 1]) }
		expect([0, 1, 2].map((x) => levelAt(falling, x, 0))).toEqual([3, 2, 1])
	})

	it('is the same worked out where it changed as all of it again', () => {
		const terrain = valley()
		const surface = new WaterSurface(terrain)
		surface.settle()
		rise(terrain, 40, 38, 5)
		surface.settle({ x0: 40, z0: 38, x1: 46, z1: 44 })
		const whole = new WaterSurface(terrain)
		whole.settle()
		for (const what of ['heights', 'depths'] as const) expect(surface[what]).toEqual(whole[what])
		// (how high the nearest water stands: as far from it as anybody looks)
		const near = (levels: Float32Array) => levels.map((level, i) => (whole.near(i) < 9 ? level : 0))
		expect(near(surface.levels)).toEqual(near(whole.levels))
	})

	it('tells what is new of it, and keeps far changes apart', () => {
		const terrain = valley()
		const surface = new WaterSurface(terrain)
		surface.bake()
		surface.settle()
		expect(surface.news()).toEqual([])
		rise(terrain, 8, 42, 3)
		rise(terrain, 55, 42, 3)
		const news = surface.news()
		expect(news).toEqual([
			{ x0: 8, z0: 42, x1: 12, z1: 46 },
			{ x0: 55, z0: 42, x1: 59, z1: 46 }
		])
		expect(surface.news()).toEqual([])
		// ground by the water is news too
		terrain.heights[24 * terrain.vertsX + 30] += 1
		expect(surface.news()).toEqual([{ x0: 30, z0: 24, x1: 31, z1: 25 }])
	})

	it('is the same worked out in pieces as in one', () => {
		const terrain = valley()
		const [one, many] = [new WaterSurface(terrain), new WaterSurface(terrain)]
		for (const surface of [one, many]) {
			surface.bake()
			surface.settle()
		}
		const box = { x0: 6, z0: 28, x1: 66, z1: 66 }
		rise(terrain, 6, 28, 37)
		rise(terrain, 30, 28, 36)
		one.settle(box)
		one.bake()
		for (const piece of pieces([box])) many.settle(piece)
		for (const _ of many.baking([box], []));
		expect(many.levels).toEqual(one.levels)
		expect(many.field!.distance).toEqual(one.field!.distance)
		// what the shader is told of a part is what it is told of the whole there, up to the part's own edge
		const row = terrain.vertsX
		const whole = one.lie(one.all)
		const part = many.lie({ x0: 32, z0: 32, x1: 64, z1: 64 })
		for (let z = 32; z < 64; z++) {
			for (let x = 32; x < 64; x++) {
				for (let k = 0; k < 4; k++) expect(part[((z - 32) * 32 + x - 32) * 4 + k]).toBeCloseTo(whole[(z * row + x) * 4 + k], 3)
			}
		}
	})
})

/** A sea along the north, and before it either a dyke with fields lower than the sea behind it, or a beach */
function coast(dyke: boolean): Terrain {
	const map = fresh({ id: 'coast', name: 'Coast', played: { width: 62, depth: 62 }, margin: 4, tile: 'meadow', environment: environments.meeting })
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++) {
		for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = z > 40 ? 6 : dyke ? (z > 34 ? 7.4 : 2) : 6 + (41 - z) * 0.1
	}
	for (let z = 41; z < map.depth; z++) for (let x = 0; x < map.width; x++) map.water[z * map.width + x] = 2
	return mapTerrain(map)
}

describe('the sea at its shores', () => {
	const surfaceOf = (terrain: Terrain) => {
		const surface = new WaterSurface(terrain)
		surface.settle()
		surface.bake()
		return surface
	}
	/** What the shader is told of a place: how far the shore is, how much surf there is */
	const told = (terrain: Terrain, x: number, z: number) => {
		const [, , shore, surf] = surfaceOf(terrain)
			.lie({ x0: x - 4, z0: z - 4, x1: x + 5, z1: z + 5 })
			.slice((4 * 9 + 4) * 4)
		return { shore, surf }
	}

	it('runs on into a wall, and breaks before a beach', () => {
		const [wall, beach] = [told(coast(true), 35, 46), told(coast(false), 35, 46)]
		expect(wall.shore).toBeGreaterThan(beach.shore + 8)
		expect(wall.surf).toBe(0)
		expect(beach.surf).toBeGreaterThan(0.5)
	})

	it('has no swell on a pool', () => {
		const terrain = coast(false)
		expect(surfaceOf(terrain).exposed[52 * terrain.vertsX + 35]).toBe(1)
		const inland = valley()
		rise(inland, 25, 34, 18)
		expect(surfaceOf(inland).exposed[43 * inland.vertsX + 34]).toBe(0)
	})

	it('comes over a dyke down to its foot, and over nothing else', () => {
		const struck = [{ x: 35, y: 6.4, z: 41, wayX: 0, wayZ: 1, size: 1.4 }]
		const { positions, indices } = overwashShape(coast(true), struck)
		const heights = positions.filter((_, i) => i % 3 === 1)
		expect(indices.length).toBeGreaterThan(0)
		expect(Math.max(...heights)).toBeGreaterThan(7.4)
		expect(Math.min(...heights)).toBeLessThan(2.6)
		expect(overwashShape(coast(false), struck).indices).toEqual([])
	})
})

describe('the shaders of the water', () => {
	it.each(Object.entries(KINDS))('%s has its brackets and holds nothing that was not filled in', (_, code) => {
		const count = (sign: string) => code.split(sign).length
		expect(count('{')).toBe(count('}'))
		expect(count('(')).toBe(count(')'))
		expect(code).not.toMatch(/undefined|NaN|\$\{|\bTHROUGH\b/)
	})
})

/** A map's water on a renderer that draws nothing, once its textures are there */
async function drawn(terrain: Terrain) {
	const test = createTestRenderer()
	const water = new MapWater(test, terrain, {})
	await new Promise((done) => setTimeout(done, 0))
	return { test, water }
}

describe('the water as it is drawn', () => {
	it('follows the tide a part a frame', async () => {
		const terrain = valley()
		const { test, water } = await drawn(terrain)
		const { geometries } = test.recorded
		expect(geometries.length).toBeGreaterThan(0)
		rise(terrain, 40, 50, 5)
		water.groundChanged({ x: 40, z: 50, width: 5, depth: 5 })
		const each = Array.from({ length: 40 }, () => {
			const before = geometries.length
			water.frame(1)
			return geometries.length - before
		})
		expect(each.some((count) => count > 0)).toBe(true)
		expect(Math.max(...each)).toBeLessThanOrEqual(1)
		expect(each.at(-1)).toBe(0)
		water.dispose()
		expect(geometries.every(({ disposed }) => disposed)).toBe(true)
	})

	it('does nothing where the ground was painted, a house fell or a cell was shut, however near the water', async () => {
		const terrain = valley()
		const { test, water } = await drawn(terrain)
		const settles = vi.spyOn(WaterSurface.prototype, 'settle')
		const bakes = vi.spyOn(WaterSurface.prototype, 'baking')
		const before = test.recorded.geometries.length
		terrain.tiles[50 * terrain.width + 50] ^= 1
		// (a scorched house far from the river, one on its bank, all of the map told of at once; a crater no water is near)
		water.groundChanged({ x: 48, z: 48, width: 6, depth: 6 })
		water.groundChanged({ x: 30, z: 20, width: 6, depth: 6 })
		water.groundChanged()
		terrain.heights[56 * terrain.vertsX + 50] -= 0.5
		water.groundChanged({ x: 48, z: 54, width: 6, depth: 6 })
		for (let i = 0; i < 12; i++) water.frame(1)
		expect(settles).not.toHaveBeenCalled()
		expect(bakes).not.toHaveBeenCalled()
		expect(test.recorded.geometries.length).toBe(before)
		vi.restoreAllMocks()
		water.dispose()
	})

	it('is a coarser sheet where the quality is low', async () => {
		const { test, water } = await drawn(valley())
		const size = () => Math.max(...test.recorded.geometries.filter(({ disposed }) => !disposed).map(({ data }) => data.positions.length))
		const fine = size()
		water.setDetail(0.3)
		expect(size()).toBeLessThan(fine / 3)
		water.dispose()
	})

	it('has no hole between a ring and the next', () => {
		const half = 8
		const { positions, indices } = sheetShape({ half, spacing: 1, rings: 3 })
		// how often each square of the outermost ring's size is covered, by the middles of the triangles
		const covered = new Set<string>()
		for (let i = 0; i < indices.length; i += 3) {
			const [x, ring, z] = [0, 1, 2].map((part) => [0, 1, 2].reduce((sum, k) => sum + positions[indices[i + k] * 3 + part], 0) / 3)
			covered.add(`${Math.floor((x * 2 ** ring) / 4)},${Math.floor((z * 2 ** ring) / 4)}`)
		}
		expect(covered.size).toBe((half * 2) ** 2)
	})
})

describe('a flood', () => {
	const look: FloodLook = {
		path: [
			{ x: 10, z: 0 },
			{ x: 10, z: 40 },
			{ x: 50, z: 40 }
		],
		width: 20,
		surface: 4,
		front: 3
	}

	it('goes along its way, round its corner', () => {
		expect(alongPath(look.path, 13, 20)).toEqual({ along: 20, aside: 3 })
		expect(alongPath(look.path, 30, 38)).toEqual({ along: 60, aside: 2 })
		expect(pathPoint(look.path, 60)).toEqual({ x: 30, z: 40, wayX: 1, wayZ: 0 })
	})

	it('stands high at its front, settles behind it, and has not come before it', () => {
		const flood = new Flood()
		flood.lay(look, reaches(look, 10, 30))
		expect(flood.heightAt(10, 30.5, 2)).toBeUndefined()
		const front = flood.heightAt(10, 29.9, 2)!
		expect(front).toBeGreaterThan(4.6)
		expect(front).toBeLessThan(8)
		flood.lay(look, 45)
		expect(flood.heightAt(10, 1, 2)).toBeCloseTo(4)
		// (what is higher stays dry, and so does what lies past its side)
		expect(flood.heightAt(10, 1, 6)).toBeUndefined()
		expect(flood.heightAt(28, 20, 2)).toBeUndefined()
		flood.lay()
		expect(flood.heightAt(10, 1, 2)).toBeUndefined()
	})

	it('has a front that is no line, and is highest in the middle of it', () => {
		const wide = {
			...look,
			width: 120,
			path: [
				{ x: 100, z: 0 },
				{ x: 100, z: 200 }
			]
		}
		const across = Array.from({ length: 81 }, (_, i) => 60 + i)
		// (less what it is later by at its sides)
		const late = across.map((x) => reaches(wide, x, 80) - (x - 100) ** 2 * 0.0012)
		expect(Math.max(...late) - Math.min(...late)).toBeGreaterThan(5)
		expect(Math.max(...late) - Math.min(...late)).toBeLessThan(11)
		// it only ever goes forward, wherever it is
		for (const x of across) for (let z = 1; z < 200; z++) expect(reaches(wide, x, z)).toBeGreaterThan(reaches(wide, x, z - 1))
		const mean = (from: number, to: number) =>
			Array.from({ length: to - from }, (_, i) => crest(from + i, 120, 80)).reduce((sum, n) => sum + n, 0) / (to - from)
		expect(mean(-15, 15)).toBeGreaterThan(mean(35, 58) * 1.5)
	})

	it('comes through a mouth and opens', () => {
		const flood = new Flood()
		flood.lay({ ...look, mouth: { width: 6, opens: 30 } }, 40)
		expect([0, 30, 40].map((along) => flood.widthAt(along))).toEqual([6, 20, 20])
	})

	it('is another only where another is laid', () => {
		const flood = new Flood()
		flood.lay(look, 1)
		flood.lay(look, 2)
		expect(flood.version).toBe(1)
		flood.lay()
		expect(flood.version).toBe(2)
	})

	it('carries its wreck with it', async () => {
		const { test, water } = await drawn(valley())
		const floating = () => test.recorded.batches.filter(({ options }) => options.moving).reduce((sum, { count }) => sum + count, 0)
		water.frame(0.1)
		expect(floating()).toBe(0)
		theFlood.lay(
			{
				path: [
					{ x: 4, z: 40 },
					{ x: 66, z: 40 }
				],
				width: 30,
				surface: 3,
				front: 3
			},
			12
		)
		water.frame(0.1)
		water.frame(0.1)
		expect(floating()).toBeGreaterThan(0)
		const middle = () => {
			const { matrices, count } = test.recorded.batches.find(({ options }) => options.moving)!
			return Array.from({ length: count }, (_, i) => matrices[i * 16 + 12]).reduce((sum, x) => sum + x, 0) / count
		}
		const was = middle()
		theFlood.lay(theFlood.look, 50)
		water.frame(0.1)
		expect(middle()).toBeGreaterThan(was + 10)
		theFlood.lay()
		water.frame(0.1)
		expect(floating()).toBe(0)
		water.dispose()
	})
})
