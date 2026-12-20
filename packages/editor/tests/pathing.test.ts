/**
 * What is kept off the ground by hand (`GameMap.pathing`): no-build zones and invisible walls, painted with the editor's
 * pathing brush, kept in the map file and with it as it is resized, and in the terrain of a game made from it
 */
import { describe, expect, it } from 'vitest'
import {
	BLOCKS_BUILD,
	BLOCKS_WALK,
	BRIDGE,
	canPlaceStructure,
	createMap,
	createRegistry,
	createWorldFromMap,
	mapTerrain,
	mapText,
	parseMap,
	resizeMap
} from '@v12-engine/engine'
import { MapEditor, type BrushOptions } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

/** A map of 32 by 32 with a wall down x 10 and a field kept from building at 20..23 */
function painted() {
	const map = createMap({ width: 32, depth: 32 })
	map.pathing = new Uint8Array(32 * 32)
	for (let z = 0; z < 32; z++) map.pathing[z * 32 + 10] = BLOCKS_WALK
	for (let z = 20; z < 24; z++) for (let x = 20; x < 24; x++) map.pathing[z * 32 + x] = BLOCKS_BUILD
	return map
}

describe('pathing painted by hand', () => {
	it('is kept in the map file, and left out of it when nothing is painted', () => {
		const empty = createMap({ width: 32, depth: 32 })
		empty.pathing = new Uint8Array(32 * 32)
		expect(JSON.parse(mapText(empty))).not.toHaveProperty('pathing')
		const map = painted()
		expect([...parseMap(JSON.parse(mapText(map))).pathing!]).toEqual([...map.pathing!])
	})

	it('keeps walking or building off the cells, with what doodads keep off: a bridge over a wall painted is no way over', () => {
		const map = painted()
		map.doodads.push({ id: 1, model: 'props/bridge.glb', x: 10.5, z: 5.5, yaw: 0, scale: [1, 1, 1], bridge: true, radius: 0.6 })
		map.doodads.push({ id: 2, model: 'props/bridge.glb', x: 21.5, z: 21.5, yaw: 0, scale: [1, 1, 1], bridge: true, radius: 0.6 })
		const terrain = mapTerrain(map)
		const at = (x: number, z: number) => terrain.blocked[z * 32 + x]
		expect(at(10, 15)).toBe(BLOCKS_WALK)
		expect(at(10, 5)).toBe(BLOCKS_WALK)
		expect(at(21, 22)).toBe(BLOCKS_BUILD)
		expect(at(21, 21)).toBe(BRIDGE)
		expect(at(5, 5)).toBe(0)
	})

	it('moves along when the map is resized', () => {
		const grown = resizeMap(painted(), { left: 2, right: 0, top: 0, bottom: 0 })
		expect(grown.pathing![5 * 34 + 12]).toBe(BLOCKS_WALK)
		expect(grown.pathing![5 * 34 + 10]).toBe(0)
	})

	it('keeps buildings off in a game made from the map, and nothing walks across a wall', async () => {
		const world = await createWorldFromMap({ map: painted(), rules: fixture, seed: 1 })
		const supply = world.registry.unit('supply')
		expect(canPlaceStructure(world, supply, { x: 22, z: 22 })).toBe(false)
		expect(canPlaceStructure(world, supply, { x: 26, z: 26 })).toBe(true)
		expect(canPlaceStructure(world, supply, { x: 10, z: 16 })).toBe(false)
		// the wall runs the whole depth of the map: no way from one side to the other
		// (a way that cannot be had goes as near as it can: to the wall's near side)
		expect(world.nav.findPath({ x: 5, z: 16 }, { x: 15, z: 16 })!.at(-1)!.x).toBeLessThan(10)
		expect(world.nav.findPath({ x: 15, z: 16 }, { x: 25, z: 16 })!.at(-1)).toEqual({ x: 25, z: 16 })
	})
})

describe('the editor’s pathing brush', () => {
	const brush: BrushOptions = { radius: 1, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0, shape: 'square' }

	it('paints a wall and a field kept from building, clears them, and each stroke is one step', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture))
		editor.brushes.beginStroke('pathing', { x: 10, z: 10 }, { ...brush, pathing: BLOCKS_WALK })
		editor.brushes.endStroke()
		expect(editor.map.pathing![10 * 32 + 10]).toBe(BLOCKS_WALK)
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(BLOCKS_WALK)
		editor.brushes.beginStroke('pathing', { x: 20, z: 20 }, { ...brush, pathing: BLOCKS_BUILD })
		editor.brushes.endStroke()
		expect(editor.terrain.blocked[20 * 32 + 20]).toBe(BLOCKS_BUILD)
		editor.brushes.beginStroke('pathing', { x: 10, z: 10 }, { ...brush, pathing: 0 })
		editor.brushes.endStroke()
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(0)
		expect(editor.steps.undo).toEqual(['Paint what is kept off the ground', 'Paint what is kept off the ground', 'Paint what is kept off the ground'])
		editor.undo()
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(BLOCKS_WALK)
		editor.undo()
		editor.undo()
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(0)
		expect(editor.terrain.blocked[20 * 32 + 20]).toBe(0)
	})
})
