/**
 * The ground reshaped in play (`World.reshapeGround`) cuts again only the tiles of the navigation the patch reaches: the
 * navmesh that comes of it is the one a world made from the ground as it is now has, with slow ground and without, the
 * obstacles on those tiles too, put down before the patch or after; the agents walk on. Where the ground is cut on
 * another grid now (its bounds moved), it is cut whole, as it always was
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, Terrain, terrainPatch, type UnitTypeDef, type World, WATER_DEEP, WATER_SHALLOW } from '#engine/index'
import { RecastNavigation } from '#engine/navigation/recast'
import { order } from '@v12-engine/engine/testing'

const SIZE = 96
const knight = { id: 'knight', name: 'Knight', kind: 'unit' as const, radius: 0.5, stats: { health: 400, moveSpeed: 4 }, sight: 12 }
const hall = {
	id: 'hall',
	name: 'Hall',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000 },
	sight: 4
} as UnitTypeDef
const players = [{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] }]
const rules = (slow: boolean): Rules => ({
	id: 'reshape',
	name: 'Reshape',
	units: [knight, hall],
	tiles: [
		{ id: 'grass', name: 'Grass' },
		{ id: 'mud', name: 'Mud', speed: slow ? 0.4 : 1 }
	]
})

/** Rolling ground with a pond of deep water in its middle and a band of mud: a map of 8 by 8 tiles */
function ground(): Terrain {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = Math.sin(x / 9) * 0.8 + Math.cos(z / 13) * 0.6
	const terrain = new Terrain(SIZE, SIZE, heights)
	for (let z = 0; z < SIZE; z++) {
		for (let x = 0; x < SIZE; x++) {
			if ((x - 48) ** 2 + (z - 48) ** 2 < 36) {
				terrain.water[z * SIZE + x] = WATER_DEEP
				for (const [dx, dz] of [
					[0, 0],
					[1, 0],
					[0, 1],
					[1, 1]
				])
					terrain.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1.5
			}
			if (z >= 60 && z < 70) terrain.tiles[z * SIZE + x] = 2
		}
	}
	return terrain
}

/** The patch: a field flooded shallow, its middle deep, beside the pond; and a mound raised a little off it */
function reshaped(from: Terrain): { after: Terrain; rect: { x: number; z: number; width: number; depth: number } } {
	const after = ground()
	after.heights.set(from.heights)
	after.water.set(from.water)
	after.waterHeights.set(from.waterHeights)
	after.tiles.set(from.tiles)
	const rect = { x: 30, z: 20, width: 10, depth: 9 }
	for (let z = rect.z; z < rect.z + rect.depth; z++) {
		for (let x = rect.x; x < rect.x + rect.width; x++) {
			after.water[z * SIZE + x] = x > 33 && x < 37 && z > 22 && z < 26 ? WATER_DEEP : WATER_SHALLOW
			for (const [dx, dz] of [
				[0, 0],
				[1, 0],
				[0, 1],
				[1, 1]
			])
				after.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1.2
		}
	}
	after.heights[(rect.z + 7) * (SIZE + 1) + rect.x + 1] += 1.5
	return { after, rect }
}

const copy = (terrain: Terrain): Terrain => {
	const out = ground()
	out.heights.set(terrain.heights)
	out.water.set(terrain.water)
	out.waterHeights.set(terrain.waterHeights)
	out.tiles.set(terrain.tiles)
	out.blocked.set(terrain.blocked)
	return out
}

/**
 * The navmesh's triangles, each as its corners rounded, in an order of their own: the same navmesh, the same list. A
 * few ticks first: Detour makes one tile an update of those an obstacle put down touches, the rest as the world goes on
 */
function triangles(world: World): string[] {
	for (let i = 0; i < 4; i++) world.step()
	const { triangles } = world.nav.debugGeometry()
	const out: string[] = []
	for (let i = 0; i < triangles.length; i += 9) {
		const corners: string[] = []
		for (let k = 0; k < 9; k += 3) corners.push([triangles[i + k], triangles[i + k + 1], triangles[i + k + 2]].map((v) => v.toFixed(3)).join(','))
		out.push(corners.sort().join(' '))
	}
	return out.sort()
}

/**
 * Whether a Recast navigation of the world has tiles made alone (its ground's, through the layers the world keeps), once
 * what the reshape asked is done (it waits for the next thing asked of the navigation, or the tick's end)
 */
function cutInPart(world: World): boolean {
	world.nav.settleGround?.()
	const seen = new Set<unknown>()
	const look = (value: unknown, depth: number): boolean => {
		if (!value || typeof value !== 'object' || seen.has(value) || depth > 4) return false
		seen.add(value)
		if (value.constructor?.name === 'RecastNavigation') return !!(value as { overridden?: unknown }).overridden
		for (const each of Object.values(value)) if (look(each, depth + 1)) return true
		return false
	}
	return look(world.nav, 0)
}

const make = (terrain: Terrain, slow: boolean) => createWorld({ terrain, rules: rules(slow), players })

describe('reshaping the ground cuts again only what it reaches', () => {
	for (const slow of [false, true]) {
		it(`gives the navmesh a world of the ground as it is now has (${slow ? 'slow ground' : 'no slow ground'})`, async () => {
			const world = await make(ground(), slow)
			const { after, rect } = reshaped(world.terrain)
			world.reshapeGround(terrainPatch(after, rect))
			expect(cutInPart(world)).toBe(true)
			const fresh = await make(copy(world.terrain), slow)
			expect(triangles(world)).toEqual(triangles(fresh))
			// and again, over the tiles cut alone before and beside them
			const again = copy(world.terrain)
			for (let z = 24; z < 34; z++) for (let x = 36; x < 46; x++) again.water[z * SIZE + x] = WATER_SHALLOW
			world.reshapeGround(terrainPatch(again, { x: 36, z: 24, width: 10, depth: 10 }))
			const freshAgain = await make(copy(world.terrain), slow)
			expect(triangles(world)).toEqual(triangles(freshAgain))
			for (const each of [world, fresh, freshAgain]) each.dispose()
		})
	}

	it('keeps the obstacles on the tiles cut alone, those put down before the patch and after', async () => {
		const world = await make(ground(), true)
		world.spawn('hall', { at: { x: 34.5, z: 32.5 }, owner: 1 })
		const { after, rect } = reshaped(world.terrain)
		world.reshapeGround(terrainPatch(after, rect))
		// one on a tile cut alone, after it was; and one on another
		const second = world.spawn('hall', { at: { x: 26.5, z: 18.5 }, owner: 1 })
		world.spawn('hall', { at: { x: 70.5, z: 80.5 }, owner: 1 })
		const fresh = await make(copy(world.terrain), true)
		for (const at of [
			{ x: 34.5, z: 32.5 },
			{ x: 26.5, z: 18.5 },
			{ x: 70.5, z: 80.5 }
		])
			fresh.spawn('hall', { at, owner: 1 })
		expect(triangles(world)).toEqual(triangles(fresh))
		// one taken down again, on a tile cut alone: its ground as it is now comes back, not as it was
		world.kill(second, undefined, false, 'removed')
		const freshAfter = await make(copy(world.terrain), true)
		for (const at of [
			{ x: 34.5, z: 32.5 },
			{ x: 70.5, z: 80.5 }
		])
			freshAfter.spawn('hall', { at, owner: 1 })
		expect(triangles(world)).toEqual(triangles(freshAfter))
		for (const each of [world, fresh, freshAfter]) each.dispose()
	})

	for (const slow of [false, true]) {
		it(`weighs again only the cells walked at another speed where the patch only paints (${slow ? 'slow ground' : 'no slow ground'})`, async () => {
			const world = await make(ground(), slow)
			const { version } = world.nav
			const painted = copy(world.terrain)
			// mud over the corner of four tiles, and the band of it that is there washed away in part
			for (let z = 42; z < 66; z++) for (let x = 6; x < 30; x++) painted.tiles[z * SIZE + x] = z < 52 ? 2 : 1
			const rect = { x: 4, z: 40, width: 30, depth: 28 }
			world.reshapeGround(terrainPatch(painted, rect))
			expect(world.terrain.tiles[45 * SIZE + 10]).toBe(2)
			// where no tile is slow, nobody's way is touched
			expect(cutInPart(world)).toBe(slow)
			expect(world.nav.version === version).toBe(!slow)
			const fresh = await make(copy(world.terrain), slow)
			expect(triangles(world)).toEqual(triangles(fresh))
			for (const each of [world, fresh]) each.dispose()
		})
	}

	it('lets the agents walk on, as they were', async () => {
		const world = await make(ground(), false)
		const knightOf = world.spawn('knight', { at: { x: 10, z: 80 }, owner: 1 })
		order(world, [knightOf], { type: 'move', point: { x: 80, z: 80 } })
		for (let i = 0; i < 20; i++) world.step()
		const before = knightOf.pos.x
		const { after, rect } = reshaped(world.terrain)
		world.reshapeGround(terrainPatch(after, rect))
		for (let i = 0; i < 20; i++) world.step()
		expect(knightOf.pos.x).toBeGreaterThan(before + 1)
		world.dispose()
	})

	it('cuts the ground whole where its bounds moved, as it always did', async () => {
		const world = await make(ground(), false)
		// the whole west edge under deep water: the ground on foot no longer reaches it
		const after = copy(world.terrain)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x < 2; x++) after.water[z * SIZE + x] = WATER_DEEP
		world.reshapeGround(terrainPatch(after, { x: 0, z: 0, width: 2, depth: SIZE }))
		expect(cutInPart(world)).toBe(false)
		const fresh = await make(copy(world.terrain), false)
		expect(triangles(world)).toEqual(triangles(fresh))
		for (const each of [world, fresh]) each.dispose()
	})
})

/** A navigation's triangles in an order of their own */
function trianglesOf(navigation: RecastNavigation): string[] {
	const { triangles } = navigation.debugGeometry()
	const out: string[] = []
	for (let i = 0; i < triangles.length; i += 9) out.push(Array.from(triangles.slice(i, i + 9), (v) => v.toFixed(3)).join(','))
	return out.sort()
}

/** The ground with two lakes in its corners that nothing touches: the water keeps its bounds, and is cut in parts */
function lakes(): Terrain {
	const terrain = ground()
	for (const corner of [2, 88])
		for (let z = corner; z < corner + 5; z++) for (let x = corner; x < corner + 5; x++) terrain.water[z * SIZE + x] = WATER_DEEP
	return terrain
}

describe('a navigation cut in parts again and again', () => {
	for (const how of ['ground', 'slow ground', 'water'] as const) {
		it(`is the one cut whole of what is there at last (${how})`, async () => {
			const terrain = lakes()
			terrain.waterHeights[4 * (SIZE + 1) + 4] = 1.5
			const speeds = new Float32Array(SIZE * SIZE).fill(1)
			const options = {
				surface: how === 'water' ? ('water' as const) : ('ground' as const),
				...(how === 'slow ground' && { speedAt: (x: number, z: number) => speeds[Math.floor(z) * SIZE + Math.floor(x)] ?? 1 })
			}
			const navigation = await RecastNavigation.create(terrain, options)
			// houses that come and go, ponds dug and filled, slow ground laid: a hundred times, by a dice that is always the same
			let seed = 7
			// (by its higher bits: the lowest go round in fours)
			const dice = (below: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 12) % below
			for (let i = 0; i < 100; i++) {
				const area = { x: 14 + dice(62), z: 14 + dice(62), width: 2 + dice(6), depth: 2 + dice(6) }
				const kind = dice(4)
				for (let z = area.z; z < area.z + area.depth; z++)
					for (let x = area.x; x < area.x + area.width; x++) {
						const cell = z * SIZE + x
						if (kind === 0) terrain.blocked[cell] = 2
						else if (kind === 1) terrain.blocked[cell] = 0
						else if (kind === 2) terrain.water[cell] = dice(2) ? WATER_DEEP : 0
						else speeds[cell] = 0.5
					}
				navigation.reshape(area)
				if (i % 3 === 0) navigation.settleGround()
			}
			expect(navigation.version).toBeGreaterThan(0)
			expect((navigation as unknown as { overridden?: unknown }).overridden).toBeTruthy()
			const whole = await RecastNavigation.create(terrain, options)
			expect(trianglesOf(navigation)).toEqual(trianglesOf(whole))
			for (const each of [navigation, whole]) each.dispose()
		})

		it(`leaves a tile alone whose ground is what it was (${how})`, async () => {
			const terrain = lakes()
			const speeds = new Float32Array(SIZE * SIZE).fill(1)
			const options = {
				surface: how === 'water' ? ('water' as const) : ('ground' as const),
				...(how === 'slow ground' && { speedAt: (x: number, z: number) => speeds[Math.floor(z) * SIZE + Math.floor(x)] ?? 1 })
			}
			const navigation = await RecastNavigation.create(terrain, options)
			const cut = () => [...((navigation as unknown as { overridden?: Map<number, unknown> }).overridden?.keys() ?? [])]
			// a patch laid as it was: as many asks as ever, and no tile cut
			const { version } = navigation
			navigation.reshape({ x: 30, z: 30, width: 8, depth: 8 })
			expect(navigation.version).toBe(version + 1)
			expect(cut()).toEqual([])
			// one cell, asked with a wide patch: the tiles it is in or beside, not all the patch reaches
			const cell = 34 * SIZE + 34
			if (how === 'water') terrain.water[cell] = WATER_DEEP
			else if (how === 'ground') terrain.blocked[cell] = 2
			else speeds[cell] = 0.5
			navigation.reshape({ x: 20, z: 20, width: 28, depth: 28 })
			navigation.settleGround()
			expect(cut().length).toBeGreaterThan(0)
			expect(cut().length).toBeLessThan(5)
			navigation.dispose()
		})
	}

	it('leaves nothing to walk on where all of a tile and all about it is shut, and opens it again', async () => {
		const terrain = ground()
		const navigation = await RecastNavigation.create(terrain)
		const shut = { x: 40, z: 40, width: 40, depth: 40 }
		const fill = (value: number) => {
			for (let z = shut.z; z < shut.z + shut.depth; z++) for (let x = shut.x; x < shut.x + shut.width; x++) terrain.blocked[z * SIZE + x] = value
			navigation.reshape(shut)
			navigation.settleGround()
		}
		fill(2)
		// (a change in the midst of it: no ground about any of its tiles)
		terrain.heights[60 * (SIZE + 1) + 60] += 0.1
		navigation.reshape({ x: 59, z: 59, width: 2, depth: 2 })
		navigation.settleGround()
		const whole = await RecastNavigation.create(terrain)
		expect(trianglesOf(navigation)).toEqual(trianglesOf(whole))
		fill(0)
		const again = await RecastNavigation.create(terrain)
		expect(trianglesOf(navigation)).toEqual(trianglesOf(again))
		for (const each of [navigation, whole, again]) each.dispose()
	})
})
