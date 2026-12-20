/**
 * Doodads: scenery that is no entity. Kept in the map file, handed to every screen, blocking the cells under it for
 * walking or building where it says so, and edited as a step of the history with the rest of a selection
 */
import { describe, expect, it } from 'vitest'
import {
	BLOCKS_BUILD,
	BLOCKS_WALK,
	createMap,
	createRegistry,
	createWorldFromMap,
	LocalSession,
	loadTerrain,
	type MapDoodad,
	mapTerrain,
	mapText,
	parseMap,
	resizeMap,
	saveTerrain
} from '@v12-engine/engine'
import { BuildGrid } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const rock: MapDoodad = {
	id: 1,
	model: 'props/rock.glb',
	x: 10,
	z: 10,
	yaw: 0.5,
	pitch: 0.1,
	scale: [1, 2, 1],
	tint: [0.8, 0.7, 0.6],
	name: 'big-rock',
	blocks: 'walk',
	radius: 2
}

describe('doodads on a map', () => {
	it('are kept in its file, and left out when there are none', () => {
		const map = createMap({ width: 32, depth: 32 })
		expect(JSON.parse(mapText(map))).not.toHaveProperty('doodads')
		map.doodads.push(rock)
		expect(parseMap(JSON.parse(mapText(map))).doodads).toEqual([rock])
	})

	it('keep walking or building off the cells under them, as the terrain has it', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.doodads.push(rock, { ...rock, id: 2, x: 20, z: 20, blocks: 'build', radius: 1 }, { ...rock, id: 3, x: 5, z: 25, blocks: undefined })
		const terrain = mapTerrain(map)
		const at = (x: number, z: number) => terrain.blocked[z * 32 + x]
		expect(at(10, 10)).toBe(BLOCKS_WALK)
		expect(at(11, 9)).toBe(BLOCKS_WALK)
		expect(at(13, 10)).toBe(0)
		expect(at(20, 20)).toBe(BLOCKS_BUILD)
		expect(at(5, 25)).toBe(0)
		const grid = new BuildGrid(terrain)
		expect(grid.isBuildable(10, 10)).toBe(false)
		expect(grid.isBuildable(20, 20)).toBe(false)
		expect(grid.isBuildable(15, 15)).toBe(true)
		// nothing on foot crosses where it blocks walking, and a building is only kept off
		const cells = new Set<number>()
		const { indices } = terrain.buildMesh(true)
		for (let i = 0; i < indices.length; i += 6) {
			const corner = indices[i]
			cells.add(Math.floor(corner / 33) * 32 + (corner % 33))
		}
		expect(cells.has(10 * 32 + 10)).toBe(false)
		expect(cells.has(20 * 32 + 20)).toBe(true)
		// and a screen far away gets it with the terrain
		expect([...loadTerrain(saveTerrain(terrain)).blocked]).toEqual([...terrain.blocked])
	})

	it('move along when the map is resized, and go when they are cut off', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.doodads.push(rock, { ...rock, id: 2, x: 2, z: 2 })
		const grown = resizeMap(map, { left: 4, right: 0, top: -4, bottom: 0 })
		expect(grown.doodads.map((doodad) => [doodad.id, doodad.x, doodad.z])).toEqual([[1, 14, 6]])
	})

	it('reach the screen of a game, as scenery the rules do not see', async () => {
		const map = createMap({ width: 32, depth: 32 })
		map.doodads.push(rock)
		const world = await createWorldFromMap({ map, rules: fixture, seed: 1 })
		expect(new LocalSession(world, 1).doodads).toEqual([rock])
		expect(world.terrain.blocked[10 * 32 + 10]).toBe(BLOCKS_WALK)
		// no entity was made for it
		expect([...world.entities.values()].some((entity) => entity.pos.x === 10 && entity.pos.z === 10)).toBe(false)
	})
})

describe('doodads in the editor', () => {
	it('are put down, changed and taken away, each a step, and what they block follows', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const doodad = editor.markers.addDoodad('props/rock.glb', { x: 10.123, z: 40 }, { yaw: 1 })
		expect(doodad).toMatchObject({ x: 10.12, z: 32, yaw: 1, scale: [1, 1, 1] })
		editor.markers.setDoodad(doodad.id, { z: 10, blocks: 'walk', radius: 1.5, scale: [2, -1, 1], pitch: 0.2 })
		expect(editor.markers.doodad(doodad.id)).toMatchObject({ z: 10, scale: [2, 0.01, 1], pitch: 0.2 })
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(BLOCKS_WALK)
		editor.markers.setDoodad(doodad.id, { pitch: undefined })
		expect(editor.markers.doodad(doodad.id)).not.toHaveProperty('pitch')
		editor.undo()
		editor.undo()
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(0)
		editor.redo()
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(BLOCKS_WALK)
		editor.markers.removeDoodads([doodad.id])
		expect(editor.map.doodads).toEqual([])
		expect(editor.terrain.blocked[10 * 32 + 10]).toBe(0)
		expect(editor.steps.undo[0]).toBe('Delete 1 doodad')
	})

	it('are dragged many at a time with one pass over the map’s, one step to undo (RV53)', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const all = Array.from({ length: 400 }, (_, i) => editor.markers.addDoodad('props/rock.glb', { x: 2 + (i % 20) * 3, z: 2 + Math.floor(i / 20) * 3 }))
		const held = all.filter((_, i) => i % 4 === 0)
		const blocking = editor.markers.addDoodad('props/rock.glb', { x: 10.5, z: 10.5 }, { blocks: 'walk', radius: 0.5 })
		// how often the list is written: once a move, not once a doodad
		const { map } = editor
		let list = map.doodads
		let writes = 0
		Object.defineProperty(map, 'doodads', {
			get: () => list,
			set: (next) => (writes++, (list = next)),
			configurable: true,
			enumerable: true
		})
		const from = editor.batch.markersOf({ doodads: [...held.map((doodad) => doodad.id), blocking.id] })
		editor.batch.transformMarkers(from, { x: 0, z: 0 }, { dx: 1, dz: 0.5 })
		editor.batch.transformMarkers(from, { x: 0, z: 0 }, { dx: 2, dz: 1 })
		expect(writes).toBe(2)
		for (const doodad of held) expect(editor.markers.doodad(doodad.id)).toMatchObject({ x: doodad.x + 2, z: doodad.z + 1 })
		expect(editor.markers.doodad(all[1].id)).toMatchObject({ x: all[1].x, z: all[1].z })
		// what it blocks went with it
		expect(editor.terrain.blocked[10 * 64 + 10]).toBe(0)
		expect(editor.terrain.blocked[11 * 64 + 12]).not.toBe(0)
		editor.undo()
		for (const doodad of held) expect(editor.markers.doodad(doodad.id)).toMatchObject({ x: doodad.x + 1, z: doodad.z + 0.5 })
	})

	it('move, turn and resize with the rest of a selection, and are named for code apart from the rules', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const a = editor.markers.addDoodad('props/rock.glb', { x: 20, z: 20 })
		const b = editor.markers.addDoodad('props/rock.glb', { x: 24, z: 20 }, { scale: [1, 2, 1], radius: 1 })
		const point = editor.markers.addPoint({ x: 22, z: 24 })!
		const from = editor.batch.markersOf({ doodads: [a.id, b.id], points: [point.id] })
		editor.batch.transformMarkers(from, { x: 22, z: 20 }, { turn: Math.PI / 2, scale: 2 })
		expect(editor.steps.undo[0]).toBe('Turn 1 point and 2 doodads')
		expect(editor.markers.doodad(a.id)!.x).toBeCloseTo(22)
		expect(editor.markers.doodad(a.id)!.z).toBeCloseTo(24)
		expect(editor.markers.doodad(a.id)!.yaw).toBeCloseTo(Math.PI / 2)
		expect(editor.markers.doodad(b.id)).toMatchObject({ scale: [2, 4, 2], radius: 2 })
		expect(editor.names.setName({ doodad: a.id }, 'gate-rock')).toBeNull()
		// one name for one thing on the map
		expect(editor.names.setName({ point: point.id }, 'gate-rock')).toMatch(/something else/)
		expect(editor.names.setName({ doodad: a.id }, undefined)).toBeNull()
		editor.batch.removeSelected({ doodads: [a.id, b.id] })
		expect(editor.map.doodads).toEqual([])
	})
})
