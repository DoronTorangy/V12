/**
 * The lite twins of `waterMesh.dom.test.ts` and `waterChunks.test.ts`: the water on the renderer of our own
 * (`lite/ground/water.ts`), drawn by the test renderer (`@v12-engine/render/testing`). Its geometries are the water's
 * cells': a change of its look shades them and leaves them alone, a change of its cells makes them again; a part of the
 * map at a time, a step of a water brush making again the parts it touched, and what is drawn after is what the map's
 * water made from nothing draws.
 */
import { createMap, type GameMap, mapTerrain, updateMapTerrain, WATER_DEEP, WATER_NONE, WATER_SHALLOW } from '@v12-engine/engine'
import { createTestRenderer, type TestGeometry } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GroundWater } from '#client/lite/ground/water'

async function viewOf(map: GameMap) {
	const terrain = mapTerrain(map)
	const renderer = createTestRenderer({ map: { width: map.width, depth: map.depth } })
	const water = new GroundWater(renderer, terrain)
	await water.fit()
	water.update()
	/** The water's geometries drawn now: those of its batches not let go of */
	const waters = () => renderer.live((batch) => batch.material.kind.name.includes('water')).map((batch) => batch.geometry as TestGeometry)
	return { terrain, renderer, water, waters }
}

/** Every triangle of the water as its corners' places and normals, rounded, in an order of their own */
function triangles(geometries: readonly TestGeometry[]): string[] {
	const out: string[] = []
	for (const { data } of geometries) {
		const { positions, normals, indices } = data
		for (let i = 0; i < indices.length; i += 3) {
			const corners = [0, 1, 2].map((k) => {
				const v = indices[i + k]
				const at = [0, 1, 2].map((j) => positions[v * 3 + j].toFixed(4))
				const facing = [0, 1, 2].map((j) => normals![v * 3 + j].toFixed(4))
				return `${at.join(',')}|${facing.join(',')}`
			})
			out.push(corners.sort().join(' '))
		}
	}
	return out.sort()
}

/** A map with a lake in its middle */
function lake(size = 64): GameMap {
	const map = createMap({ width: size, depth: size, tileset: [] })
	for (let z = size / 4; z < (size * 3) / 4; z++) for (let x = size / 4; x < (size * 3) / 4; x++) map.water[z * size + x] = WATER_DEEP
	return map
}

describe('the water’s geometries (waterMesh.dom.test.ts)', () => {
	it('stay as the look of the water changes, and are made again once its cells do', async () => {
		const { terrain, renderer, water, waters } = await viewOf(lake())
		water.setLook()
		const made = waters()
		expect(made.length).toBeGreaterThan(0)
		const geometries = renderer.recorded.geometries.length
		water.setLook({ opacity: 0.5, shallow: [0.1, 0.5, 0.6] })
		water.frame(1 / 60)
		expect(waters()).toEqual(made)
		expect(renderer.recorded.geometries.length).toBe(geometries)
		// (its shading is its uniforms', written each frame)
		expect(renderer.recorded.uniforms.some((each) => each.writes > 0)).toBe(true)
		// a cell of water more: made again
		terrain.water[0] = WATER_DEEP
		water.setLook({ opacity: 0.5 })
		expect(waters()[0]).not.toBe(made[0])
		expect(made[0].disposed).toBe(true)
		expect(waters().length).toBeGreaterThan(0)
	})

	// (the old one: 26.6 ms each with the mesh made again every time, 0.14 ms after, on 2026-10-22)
	it('costs little to look another way: a hundred changes of its look on a large map', async () => {
		const { water } = await viewOf(lake(256))
		water.setLook()
		const start = performance.now()
		for (let i = 0; i < 100; i++) water.setLook({ opacity: 0.5 + (i % 10) / 100 })
		const each = (performance.now() - start) / 100
		expect(each).toBeLessThan(5)
	})
})

describe('the water a part of the map at a time (waterChunks.test.ts)', () => {
	it('makes again the parts a step of a water brush touched, and draws what all of it made again draws', async () => {
		const SIZE = 96
		const map = createMap({ width: SIZE, depth: SIZE, tileset: [] })
		for (let z = 20; z < 70; z++) for (let x = 20; x < 70; x++) map.water[z * SIZE + x] = WATER_DEEP
		// a hill under the lake, across the edge of two parts: the water lit by the heights round it
		for (let z = 25; z < 40; z++) for (let x = 25; x < 40; x++) map.ground[z * (SIZE + 1) + x] = -1 - ((x + z) % 3) * 0.3
		const { terrain, water, waters } = await viewOf(map)
		const before = new Set(waters())
		expect(before.size).toBeGreaterThan(3)
		// a stroke of the water brush across the edge between parts (at 32, 64): shallow, then dry, then deep
		const kinds = [WATER_SHALLOW, WATER_NONE, WATER_DEEP]
		for (let i = 0; i < 12; i++) {
			const cx = 26 + i * 3
			const cz = 62
			for (let z = cz - 3; z < cz + 3; z++) for (let x = cx - 3; x < cx + 3; x++) map.water[z * SIZE + x] = kinds[i % 3]
			const patch = { x: cx - 3, z: cz - 3, width: 6, depth: 6 }
			updateMapTerrain(map, terrain, patch)
			water.update(false, patch)
		}
		// a part far from the stroke stands as it was: the first, at the map's corner
		const kept = waters().filter((geometry) => before.has(geometry))
		expect(kept.length).toBeGreaterThan(0)
		expect(kept.some((geometry) => geometry.data.positions[0] < 32 && geometry.data.positions[2] < 32)).toBe(true)
		// and all of it is what the map's water made from nothing is
		const fresh = await viewOf(map)
		expect(triangles(waters())).toEqual(triangles(fresh.waters()))
	})

	it('has no geometry where there is no water, and all of it again when the map is all made again', async () => {
		const map = createMap({ width: 64, depth: 64, tileset: [] })
		const { terrain, water, waters } = await viewOf(map)
		expect(waters()).toEqual([])
		map.water[10 * 64 + 10] = WATER_DEEP
		updateMapTerrain(map, terrain)
		water.update()
		expect(waters()).toHaveLength(1)
		// the cell of water and those round it
		expect(waters()[0].indexCount).toBe(9 * 6)
		map.water[10 * 64 + 10] = WATER_NONE
		updateMapTerrain(map, terrain, { x: 10, z: 10, width: 1, depth: 1 })
		water.update(false, { x: 10, z: 10, width: 1, depth: 1 })
		expect(waters()).toEqual([])
	})
})
