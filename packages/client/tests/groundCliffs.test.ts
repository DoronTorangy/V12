/**
 * A cliff's lip and walls (LK9): which cells are the walls of cliffs and which of their corners stand on the top (a
 * level unlike a neighbour's, so that hills and ramps keep their paint), how far up its wall a point is, which way its
 * top is, and the walls of their own of the tiles on the top, as the shader is handed them
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, mapTerrain, presetTiles, Terrain, updateMapTerrain } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { CLIFF_RISE, cliffCells, cliffTop, cliffUp } from '#client/client/groundCliffs'
import { groundLooks, repeatTexel, withMapCliff } from '#client/client/groundLooks'

const SIZE = 10

/** A map of `SIZE` cells across, with the cells of a block a level up */
function plateau(x0 = 3, z0 = 3, x1 = 5, z1 = 5) {
	const map = createMap({ width: SIZE, depth: SIZE })
	for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) map.levels[z * SIZE + x] = 1
	return map
}
const at = (cells: Uint8Array, x: number, z: number) => cells[z * SIZE + x]

describe('the walls of cliffs', () => {
	it('are the cells below a level’s edge, with the corners on the top', () => {
		const cells = cliffCells(mapTerrain(plateau()))
		// the top and the ground away from it are no walls
		expect(at(cells, 4, 4)).toBe(0)
		expect(at(cells, 3, 3)).toBe(0)
		expect(at(cells, 0, 0)).toBe(0)
		// west of the block: its corners at x + 1 (2 and 8); south: those at z + 1 (4 and 8)
		expect(at(cells, 2, 4)).toBe(2 | 8)
		expect(at(cells, 4, 2)).toBe(4 | 8)
		expect(at(cells, 6, 4)).toBe(1 | 4)
		expect(at(cells, 4, 6)).toBe(1 | 2)
		// a corner of the block, diagonally: one corner on the top
		expect(at(cells, 2, 2)).toBe(8)
		expect(at(cells, 6, 6)).toBe(1)
		// as many walls as there are cells around the block
		expect(cells.filter((bits) => bits > 0).length).toBe(16)
	})

	it('leave out a cell sunk between cliffs, all four corners up and flat, and a hill', () => {
		const map = plateau(2, 2, 6, 6)
		map.levels[4 * SIZE + 4] = 0
		expect(at(cliffCells(mapTerrain(map)), 4, 4)).toBe(0)
		// a hill steeper than a cliff's rise a cell, of no level
		const hill = createMap({ width: SIZE, depth: SIZE })
		for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) hill.ground[z * (SIZE + 1) + x] = x * CLIFF_RISE * 2
		expect(cliffCells(mapTerrain(hill)).every((bits) => bits === 0)).toBe(true)
	})

	it('leave out a ramp: it rises a level over cells, not in one', () => {
		const map = createMap({ width: SIZE, depth: SIZE })
		for (let z = 0; z < SIZE; z++) for (let x = 5; x < SIZE; x++) map.levels[z * SIZE + x] = 1
		for (let z = 3; z <= 6; z++) for (let x = 2; x <= 7; x++) map.ramps[z * SIZE + x] = 1
		const cells = cliffCells(mapTerrain(map))
		// beside the ramp, the step is a wall; on it, none
		expect(at(cells, 4, 0)).toBe(2 | 8)
		for (let z = 4; z <= 5; z++) for (let x = 0; x < SIZE; x++) expect(at(cells, x, z)).toBe(0)
	})

	it('are worked out again where the levels changed, as the whole is', () => {
		const map = plateau()
		const terrain = mapTerrain(map)
		const cells = cliffCells(terrain)
		map.levels[8 * SIZE + 8] = 2
		const area = updateMapTerrain(map, terrain, { x: 8, z: 8, width: 1, depth: 1 })
		cliffCells(terrain, cells, area)
		expect(cells).toEqual(cliffCells(terrain))
		expect(at(cells, 7, 7)).toBe(8)
	})
})

describe('a point of a wall', () => {
	it('is as far up it as the ground’s triangles are between its foot and its top', () => {
		for (let bits = 1; bits < 16; bits++) {
			const heights = new Float32Array([0, 1, 2, 3].map((k) => ((bits >> k) & 1) * 3))
			const terrain = new Terrain(1, 1, heights)
			for (const [x, z] of [
				[0.1, 0.2],
				[0.5, 0.5],
				[0.9, 0.3],
				[0.7, 0.8],
				[0, 1]
			])
				expect(cliffUp(bits, x, z)).toBeCloseTo(terrain.heightAt(x, z) / 3, 5)
		}
	})

	it('has its top the way the corners on the top lean', () => {
		expect(cliffTop(2 | 8)).toEqual({ x: 1, z: 0 })
		expect(cliffTop(1 | 2)).toEqual({ x: 0, z: -1 })
		expect(cliffTop(8)).toEqual({ x: 1, z: 1 })
		// an inner corner: the cell at its middle
		expect(cliffTop(1 | 2 | 4)).toEqual({ x: -1, z: -1 })
		// opposite corners: none
		expect(cliffTop(1 | 8)).toEqual({ x: 0, z: 0 })
	})
})

describe('the walls of a tile', () => {
	const registry = createRegistry({ ...fixtureGame(), tiles: [...presetTiles] })
	const index = (id: string) => registry.tileIds.indexOf(id) + 1

	it('are its look’s, the map’s over them, and the ground’s rock for a tile with none', () => {
		const looks = groundLooks(registry, {
			looks: { snow: { color: [1, 1, 1], cliff: { color: [0.7, 0.75, 0.8], pattern: 'ice', scale: 6 } } },
			cliff: { color: [0.5, 0.48, 0.45] },
			cliffs: { grass: { pattern: 'cobbles' }, snow: { color: [0.6, 0.6, 0.7] } }
		})
		expect(looks.walls).toEqual([
			{ tile: index('grass'), texture: expect.objectContaining({ pattern: 'cobbles', color: [0.5, 0.48, 0.45] }) },
			{ tile: index('snow'), texture: expect.objectContaining({ pattern: 'ice', color: [0.6, 0.6, 0.7] }), repeat: { scale: 6, turn: 0 } }
		])
		expect(groundLooks(registry).walls).toBeUndefined()
	})

	it('are told the shader in the alpha of the tile’s repeat; every cliff’s, the first layer’s rock', () => {
		expect(repeatTexel(undefined)[3]).toBe(0)
		expect(repeatTexel({ scale: 4, turn: 0 }, 12)[3]).toBe(12)
	})

	it('of a map are left out of its every cliff’s look', () => {
		expect(withMapCliff(undefined, { cliff: { tiles: { grass: { pattern: 'cobbles' } } } })).toEqual({ color: [0.5, 0.48, 0.45] })
	})
})
