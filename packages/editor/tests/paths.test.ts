/**
 * Points and paths: spots and lines of a map the rules know by name (`world.map.point('spawn')`,
 * `world.map.path('road')`), laid out in the editor; a path can paint the ground under it, and keep buildings off it
 */
import { describe, expect, it } from 'vitest'
import {
	canPlaceStructure,
	createMap,
	createRegistry,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	loadWorld,
	mapNamesSource,
	mapText,
	parseMap,
	Path,
	saveWorld,
	serializeMap
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { insertionIndex } from '#editor/editor/tools/markers'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const editorFor = () => new MapEditor(createMap({ width: 48, depth: 48 }), registry, undefined, { ids: 'inRow' })
const reread = (editor: MapEditor) => parseMap(JSON.parse(mapText(editor.map)))

describe('a path', () => {
	// an L: 10 along x, then 5 along z
	const path = new Path(
		[
			{ x: 0, z: 0 },
			{ x: 10, z: 0 },
			{ x: 10, z: 5 }
		],
		2
	)

	it('is as long as its stretches', () => {
		expect(path.length).toBe(15)
		expect(path.start).toEqual({ x: 0, z: 0 })
		expect(path.end).toEqual({ x: 10, z: 5 })
	})

	it('says where something is that has gone so far along it, facing the way it goes', () => {
		expect(path.at(5)).toEqual({ x: 5, z: 0, facing: Math.PI / 2 })
		expect(path.at(12)).toEqual({ x: 10, z: 2, facing: 0 })
		expect(path.at(-3)).toMatchObject({ x: 0, z: 0 })
		expect(path.at(99)).toMatchObject({ x: 10, z: 5 })
	})

	it('says how far a point is from it, and what of it is nearest', () => {
		expect(path.nearest({ x: 4, z: 3 })).toEqual({ at: { x: 4, z: 0 }, distance: 3, along: 4 })
		expect(path.distanceTo({ x: 12, z: 4 })).toBe(2)
		expect(path.contains({ x: 4, z: 0.9 })).toBe(true)
		expect(path.contains({ x: 4, z: 1.1 })).toBe(false)
		// the cell from (4, 0) to (5, 1) has its middle half a cell off the line
		expect(path.containsCell(4, 0)).toBe(true)
		expect(path.containsCell(4, 2)).toBe(false)
	})

	it('of one point is that point', () => {
		const one = new Path([{ x: 3, z: 4 }], 2)
		expect(one.length).toBe(0)
		expect(one.at(5)).toEqual({ x: 3, z: 4, facing: 0 })
		expect(one.distanceTo({ x: 3, z: 7 })).toBe(3)
	})

	it('takes a new point between the two it falls between', () => {
		const points = [
			{ x: 0, z: 0 },
			{ x: 10, z: 0 },
			{ x: 10, z: 10 }
		]
		expect(insertionIndex(points, 4)).toBe(1)
		expect(insertionIndex(points, 12)).toBe(2)
	})
})

describe('points and paths in the editor', () => {
	it('are put down, moved, turned, laid out and taken away, each a step of the history', () => {
		const editor = editorFor()
		const spawn = editor.markers.addPoint({ x: 5, z: 5 }, 1)!
		const road = editor.markers.addPath([{ x: 2, z: 2 }])!
		expect([spawn.name, road.name, road.width]).toEqual(['point-1', 'path-1', 2])
		editor.names.setName({ point: spawn.id }, 'spawn')
		editor.names.setName({ path: road.id }, 'road')
		editor.markers.setPoint(spawn.id, { x: 6 })
		editor.markers.setPoint(spawn.id, { facing: -Math.PI / 2 })
		editor.markers.setPath(road.id, { points: [...road.points, { x: 20, z: 2 }, { x: 20, z: 20 }] }, 'Add a point to road')
		editor.markers.reversePath(road.id)
		expect(editor.markers.path(road.id)!.points[0]).toEqual({ x: 20, z: 20 })
		expect(editor.markers.point(spawn.id)).toMatchObject({ x: 6, z: 5, facing: 4.71 })
		expect(editor.steps.undo).toEqual([
			'Reverse road',
			'Add a point to road',
			'Turn spawn',
			'Move spawn',
			'Name it road',
			'Name it spawn',
			'Start path-1',
			'Put down point-1'
		])
		editor.markers.removePoints([spawn.id])
		editor.markers.removePaths([road.id])
		editor.undo()
		editor.undo()
		expect(editor.map.points.map((point) => point.name)).toEqual(['spawn'])
		expect(editor.markers.path(road.id)!.points).toHaveLength(3)
	})

	it('are kept on the map, a path at a width it can have', () => {
		const editor = editorFor()
		const point = editor.markers.addPoint({ x: -5, z: 99.123 })!
		expect([point.x, point.z]).toEqual([0, 48])
		const path = editor.markers.addPath([{ x: 60, z: 1 }])!
		editor.markers.setPath(path.id, { width: 0 })
		expect(editor.markers.path(path.id)).toMatchObject({ points: [{ x: 48, z: 1 }], width: 0.5 })
		// a path of no points is no path
		expect(editor.markers.addPath([])).toBeNull()
		editor.markers.setPath(path.id, { points: [] })
		expect(editor.markers.path(path.id)!.points).toHaveLength(1)
	})

	it('have names of their own, which nothing else on the map has, and always one', () => {
		const editor = editorFor()
		editor.markers.addRegion({ kind: 'rect', x: 10, z: 10, width: 4, depth: 4 }, 'gate')
		expect(editor.markers.addPoint({ x: 5, z: 5 }, 0, 'gate')).toBeNull()
		const path = editor.markers.addPath([{ x: 5, z: 5 }], 'road')!
		expect(editor.markers.addPoint({ x: 5, z: 5 }, 0, 'road')).toBeNull()
		expect(editor.names.setName({ path: path.id }, undefined)).toMatch(/has a name/)
		expect([...editor.names.all().keys()]).toEqual(['gate', 'road'])
	})

	it('paint the ground under a path, over the paint of the map, which is kept as it was', () => {
		const editor = editorFor()
		const road = registry.tile('road')
		const path = editor.markers.addPath(
			[
				{ x: 5, z: 10 },
				{ x: 30, z: 10 }
			],
			'road'
		)!
		const cell = 10 * 48 + 15
		expect(editor.terrain.tiles[cell]).toBe(0)
		editor.markers.setPath(path.id, { paint: 'road', width: 3 })
		expect(editor.terrain.tiles[cell]).toBe(road)
		expect(editor.terrain.tiles[cell - 48]).toBe(road)
		expect(editor.terrain.tiles[cell - 48 * 3]).toBe(0)
		// the paint of the map itself is untouched: take the path away, and the ground is as it was
		expect(editor.map.tiles[cell]).toBe(0)
		editor.markers.removePaths([path.id])
		expect(editor.terrain.tiles[cell]).toBe(0)
		editor.undo()
		expect(editor.terrain.tiles[cell]).toBe(road)
	})

	it('are in the file, one to a line, and in the names of the map', () => {
		const editor = editorFor()
		editor.markers.addPoint({ x: 5, z: 5 }, 0, 'spawn')
		const path = editor.markers.addPath([{ x: 1, z: 2 }], 'road')!
		editor.markers.setPath(path.id, { points: [...path.points, { x: 9, z: 2 }], paint: 'road', keepClear: true })
		const text = mapText(editor.map)
		const color = (of: { color?: number[] }) => JSON.stringify(of.color)
		expect(text).toContain(`\t\t{ "id": 1, "name": "spawn", "color": ${color(editor.map.points[0])}, "x": 5, "z": 5, "facing": 0 }`)
		expect(text).toContain(
			`\t\t{ "id": 1, "name": "road", "color": ${color(editor.map.paths[0])}, "points": [{"x":1,"z":2},{"x":9,"z":2}], "width": 2, "paint": "road", "keepClear": true }`
		)
		expect(reread(editor).paths).toEqual(editor.map.paths)
		const names = mapNamesSource('pass', editor.map)
		expect(names).toContain("export type PassPoints =\n\t| 'spawn'\n")
		expect(names).toContain("export type PassPaths =\n\t| 'road'\n")
		expect(serializeMap(createMap({ width: 16, depth: 16 }))).not.toHaveProperty('paths')
	})
})

describe('points and paths in a world', () => {
	it('are what the rules ask the map for by name', async () => {
		const editor = editorFor()
		editor.markers.addPoint({ x: 5, z: 6 }, Math.PI, 'spawn')
		editor.markers.addPath(
			[
				{ x: 2, z: 30 },
				{ x: 42, z: 30 }
			],
			'road'
		)
		const world = await createWorldFromMap({ map: reread(editor), rules: fixture, seed: 1 })
		expect(world.map.point('spawn')).toEqual({ x: 5, z: 6, facing: 3.14 })
		const road = world.map.path('road')
		expect(road.length).toBe(40)
		expect(road.at(10)).toMatchObject({ x: 12, z: 30 })
		expect(world.map.has('road')).toBe(true)
		expect(() => world.map.point('gate')).toThrow(/has no point "gate"/)
		expect(() => world.map.path('spawn')).toThrow(/has no path "spawn"/)
		// a save has them
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixture })
		expect(loaded.map.path('road').length).toBe(40)
	})

	it("paint the ground of the world, by the game's tiles, and keep buildings off a path that says so", async () => {
		const editor = editorFor()
		const path = editor.markers.addPath(
			[
				{ x: 2, z: 20 },
				{ x: 46, z: 20 }
			],
			'road'
		)!
		editor.markers.setPath(path.id, { paint: 'road', width: 4, keepClear: true })
		const world = await createWorldFromMap({ map: reread(editor), rules: fixture, seed: 1 })
		expect(world.terrain.tiles[20 * 48 + 20]).toBe(world.registry.tile('road'))
		const supply = world.registry.unit('supply')
		expect(canPlaceStructure(world, supply, { x: 20, z: 20 }, 1)).toBe(false)
		expect(canPlaceStructure(world, supply, { x: 20, z: 30 }, 1)).toBe(true)
	})
})
