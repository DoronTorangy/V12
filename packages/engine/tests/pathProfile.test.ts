/**
 * Roads and rivers carved as the terrain is worked out (EQ19): a path with a profile lowers and levels the ground
 * under it from the map's own land, paints its bed and fills it with water, the land itself left as it is; a few cells
 * worked out again come out as the whole map does
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createMap,
	createRegistry,
	type GameMap,
	mapTerrain,
	profileReach,
	updateMapTerrain,
	WATER_DEEP,
	WATER_NONE,
	WATER_SHALLOW
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/** A map 64 across with a hill in its middle, and a road over it from west to east */
function hilly(): GameMap {
	const map = createMap({ width: 64, depth: 64 })
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++)
		for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = 3 * Math.exp(-((x - 32) ** 2 + (z - 32) ** 2) / 60)
	map.paths.push({
		id: 1,
		name: 'road',
		points: [
			{ x: 8, z: 30 },
			{ x: 32, z: 32 },
			{ x: 56, z: 30 }
		],
		width: 2
	})
	return map
}

const heightAt = (map: GameMap, terrain: ReturnType<typeof mapTerrain>, x: number, z: number) => terrain.heights[z * (map.width + 1) + x]

describe('a path with a profile', () => {
	it('carves its bed from the land, level across it and eased into the land beside; the land itself as it was', () => {
		const map = hilly()
		const land = Float32Array.from(map.ground)
		const plain = mapTerrain(map)
		map.paths[0].profile = { width: 4, banks: 3 }
		const carved = mapTerrain(map)
		// across the road at the hill's top: level over its bed, the land beside it untouched far out
		const across = [30, 31, 32, 33].map((z) => heightAt(map, carved, 32, z))
		for (const height of across) expect(height).toBeCloseTo(across[0], 1)
		expect(heightAt(map, carved, 32, 44)).toBeCloseTo(heightAt(map, plain, 32, 44), 5)
		// smoothed along it: the top of the hill is lower than it was, its foot higher
		expect(heightAt(map, carved, 32, 32)).toBeLessThan(heightAt(map, plain, 32, 32))
		expect(map.ground).toEqual(land)
		expect(profileReach(map.paths[0])).toBe(5)
	})

	it('is lowered by its depth, with water in it for a river: deep from a depth of 1, else shallow', () => {
		const map = hilly()
		map.paths[0].profile = { width: 4, depth: 0.5 }
		const road = mapTerrain(map)
		map.paths[0].profile = { width: 4, depth: 2, water: true }
		const river = mapTerrain(map)
		const cell = (x: number, z: number) => z * map.width + x
		expect(heightAt(map, river, 20, 31)).toBeLessThan(heightAt(map, road, 20, 31))
		expect(river.water[cell(20, 30)]).toBe(WATER_DEEP)
		expect(river.water[cell(20, 40)]).toBe(WATER_NONE)
		expect(road.water[cell(20, 30)]).toBe(WATER_NONE)
		map.paths[0].profile = { width: 4, depth: 0.5, water: true }
		expect(mapTerrain(map).water[cell(20, 30)]).toBe(WATER_SHALLOW)
		// the map's own water is left as it is
		expect(map.water.every((kind) => kind === WATER_NONE)).toBe(true)
	})

	it('paints its bed with its ground, as wide as its bed, over the path’s paint', () => {
		const map = hilly()
		map.tileset = ['grass', 'dirt', 'stone']
		map.paths[0].paint = 'dirt'
		map.paths[0].profile = { width: 6, ground: 'stone' }
		const terrain = mapTerrain(map)
		expect(terrain.tiles[30 * map.width + 20]).toBe(3)
		expect(terrain.tiles[33 * map.width + 20]).toBe(3)
		expect(map.tiles[30 * map.width + 20]).toBe(0)
	})

	it('is worked out again around a moved point as the whole map would be, in a few cells', () => {
		const map = hilly()
		map.paths[0].profile = { width: 4, depth: 1, water: true, banks: 2 }
		const terrain = mapTerrain(map)
		// the middle point moved south: the cells around it and where it was, and no more
		const was = { ...map.paths[0].points[1] }
		map.paths[0].points[1] = { x: 32, z: 38 }
		const reach = profileReach(map.paths[0]) + 5
		const x = Math.min(was.x, 32) - reach
		const z = Math.min(was.z, 38) - reach
		updateMapTerrain(map, terrain, { x: Math.floor(x - 24), z: Math.floor(z), width: Math.ceil(48 + 2 * reach), depth: Math.ceil(6 + 2 * reach) })
		const whole = mapTerrain(map)
		for (let i = 0; i < whole.heights.length; i++) expect(terrain.heights[i]).toBeCloseTo(whole.heights[i], 9)
		expect([...terrain.water]).toEqual([...whole.water])
	})

	it('is checked: a tile the map has not, and a bed of one point', () => {
		const map = hilly()
		map.tileset = ['grass']
		map.paths[0].profile = { ground: 'mud' }
		map.paths.push({ id: 2, name: 'stub', points: [{ x: 4, z: 4 }], width: 2, profile: {} })
		const rules = checkMap(map, createRegistry(fixtureGame())).map((problem) => problem.rule)
		expect(rules).toContain('path-tile-missing')
		expect(rules).toContain('path-profile-short')
	})
})
