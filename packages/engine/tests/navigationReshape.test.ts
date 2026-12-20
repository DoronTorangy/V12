/**
 * The ground reshaped in play (`World.reshapeGround`) cuts again only the tiles of the navigation the patch reaches: the
 * navmesh that comes of it is the one a world made from the ground as it is now has, with slow ground and without, the
 * obstacles on those tiles too, put down before the patch or after; the agents walk on. Where the ground is cut on
 * another grid now (its bounds moved), it is cut whole, as it always was
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, Terrain, terrainPatch, type UnitTypeDef, type World, WATER_DEEP, WATER_SHALLOW } from '#engine/index'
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
				for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) terrain.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1.5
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
			for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) after.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1.2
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
		for (const at of [{ x: 34.5, z: 32.5 }, { x: 26.5, z: 18.5 }, { x: 70.5, z: 80.5 }]) fresh.spawn('hall', { at, owner: 1 })
		expect(triangles(world)).toEqual(triangles(fresh))
		// one taken down again, on a tile cut alone: its ground as it is now comes back, not as it was
		world.kill(second, undefined, false, 'removed')
		const freshAfter = await make(copy(world.terrain), true)
		for (const at of [{ x: 34.5, z: 32.5 }, { x: 70.5, z: 80.5 }]) freshAfter.spawn('hall', { at, owner: 1 })
		expect(triangles(world)).toEqual(triangles(freshAfter))
		for (const each of [world, fresh, freshAfter]) each.dispose()
	})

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
