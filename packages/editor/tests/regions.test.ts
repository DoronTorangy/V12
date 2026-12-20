/**
 * Regions: parts of a map marked out in the editor, which become areas of the world made from it. The rules hear who
 * walks in and out by the region's name, and never see a coordinate
 */
import { enteredArea, leftArea } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createRegistry,
	createWorldFromMap,
	decodeSave,
	defineHook,
	defineMapField,
	encodeSave,
	type Rules,
	loadWorld,
	mapNamesSource,
	mapText,
	parseMap,
	saveWorld,
	serializeMap
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { edgesAt, resized } from '#editor/editor/tools/region'
import { order, run } from '@v12-engine/engine/testing'
import { editedGame } from './game'
import { defineArea } from '@v12-engine/engine'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

/** Melee with an area of its own, given in code */
const withArena: Rules = { ...fixture, areas: [defineArea({ id: 'arena', shape: { kind: 'circle', x: 20, z: 20, radius: 4 } })] }
const editorFor = (game: Rules = fixture) =>
	new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(game), undefined, { ids: 'inRow' })
const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x, z, width, depth })
/** Through a file, as a game would have it */
const reread = (editor: MapEditor) => parseMap(JSON.parse(mapText(editor.map)))

describe('regions in the editor', () => {
	it('are marked out, named, moved, resized and taken away, each a step of the history', () => {
		const editor = editorFor()
		const a = editor.markers.addRegion(rect(10, 10, 6, 4))!
		const b = editor.markers.addRegion({ kind: 'circle', x: 30, z: 30, radius: 3 })!
		expect([a.name, b.name]).toEqual(['region-1', 'region-2'])
		expect(a.color).not.toEqual(b.color)
		expect(editor.names.setName({ region: a.id }, 'gate')).toBeNull()
		editor.markers.setRegionShape(a.id, rect(12, 10, 6, 4))
		editor.markers.setRegionShape(b.id, { kind: 'circle', x: 30, z: 30, radius: 5 })
		editor.markers.removeRegions([b.id])
		expect(editor.steps.undo).toEqual(['Delete region-2', 'Resize region-2', 'Move gate', 'Name it gate', 'Mark out region-2', 'Mark out region-1'])
		editor.undo()
		editor.undo()
		expect(editor.markers.region(b.id)!.shape).toEqual({ kind: 'circle', x: 30, z: 30, radius: 3 })
		expect(editor.markers.region(a.id)!.shape.x).toBe(12)
	})

	it('are kept on the map, at least a cell across', () => {
		const editor = editorFor()
		const region = editor.markers.addRegion(rect(-10, 60, 0.2, 0))!
		expect(region.shape).toEqual(rect(0, 48, 1, 1))
		editor.markers.setRegionShape(region.id, { kind: 'circle', x: 20.123456, z: 20, radius: 0 })
		expect(region.shape).toEqual({ kind: 'circle', x: 20.12, z: 20, radius: 0.5 })
	})

	it('have names of their own, which nothing else on the map and no area of the game has', () => {
		const editor = editorFor()
		const tower = editor.objects.place('tower', 1, { x: 30, z: 30 })!
		editor.names.setName({ object: tower.id }, 'gate')
		const region = editor.markers.addRegion(rect(10, 10, 4, 4))!
		expect(editor.names.setName({ region: region.id }, 'gate')).toMatch(/something else/)
		expect(editor.markers.addRegion(rect(20, 20, 4, 4), 'gate')).toBeNull()
		// a region is its name to the rules: it always has one
		expect(editor.names.setName({ region: region.id }, undefined)).toMatch(/has a name/)
		expect([...editor.names.all().keys()]).toEqual(['gate', 'region-1'])
		// a game with an area of its own, in its code
		const td = editorFor(withArena)
		expect(td.markers.addRegion(rect(10, 10, 4, 4), 'arena')).toBeNull()
		const other = td.markers.addRegion(rect(10, 10, 4, 4))!
		expect(td.names.setName({ region: other.id }, 'arena')).toMatch(/an area of the game's own/)
	})

	it('are picked by a click inside: the smallest of those the point is in', () => {
		const editor = editorFor()
		const big = editor.markers.addRegion(rect(20, 20, 20, 20))!
		const small = editor.markers.addRegion({ kind: 'circle', x: 22, z: 22, radius: 2 })!
		expect(editor.markers.regionAt({ x: 22, z: 22 })?.id).toBe(small.id)
		expect(editor.markers.regionAt({ x: 12, z: 12 })?.id).toBe(big.id)
		expect(editor.markers.regionAt({ x: 40, z: 40 })).toBeUndefined()
	})

	it('are taken by their edges to make them bigger or smaller', () => {
		const shape = rect(10, 10, 4, 4)
		expect(edgesAt(shape, { x: 8, z: 10 })).toEqual({ x: -1, z: 0 })
		expect(edgesAt(shape, { x: 12.3, z: 12.2 })).toEqual({ x: 1, z: 1 })
		expect(edgesAt(shape, { x: 10, z: 10 })).toBeUndefined()
		expect(edgesAt(shape, { x: 20, z: 10 })).toBeUndefined()
		// the left edge dragged out, the right where it was
		expect(resized(shape, { x: -1, z: 0 }, { x: 4, z: 99 })).toEqual(rect(8, 10, 8, 4))
		const circle = { kind: 'circle' as const, x: 0, z: 0, radius: 3 }
		expect(edgesAt(circle, { x: 3.5, z: 0 })).toBeDefined()
		expect(resized(circle, { x: 1, z: 1 }, { x: 0, z: 5 })).toEqual({ ...circle, radius: 5 })
	})

	it('are in the file, one to a line, and in the names of the map', () => {
		const editor = editorFor()
		editor.markers.addRegion(rect(10, 10, 6, 4), 'gate')
		editor.markers.addRegion({ kind: 'circle', x: 30, z: 30, radius: 3 }, 'spawn')
		const text = mapText(editor.map)
		expect(text).toContain('\t\t{ "id": 1, "name": "gate", "color": [0.3,0.75,1], "shape": {"kind":"rect","x":10,"z":10,"width":6,"depth":4} }')
		expect(reread(editor).regions).toEqual(editor.map.regions)
		expect(mapNamesSource('pass', editor.map)).toContain("export type PassRegions =\n\t| 'gate'\n\t| 'spawn'\n")
		// none, nothing in the file
		expect(serializeMap(createMap({ width: 16, depth: 16 }))).not.toHaveProperty('regions')
	})
})

describe('regions in a world', () => {
	it('are areas the rules hear who walks in and out of, by name', async () => {
		const editor = editorFor()
		editor.markers.addRegion(rect(30, 10, 6, 6), 'gate')
		const scout = editor.objects.place('soldier', 1, { x: 10, z: 10 })!
		editor.names.setName({ object: scout.id }, 'scout')
		const world = await createWorldFromMap({ map: reread(editor), rules: fixture, seed: 1 })
		const heard: string[] = []
		world.events.on(enteredArea, ({ area, entity }) => heard.push(`in ${area} ${entity.def.id}`))
		world.events.on(leftArea, ({ area, entity }) => heard.push(`out ${area} ${entity.def.id}`))
		expect(world.areas.get('gate').shape).toEqual(rect(30, 10, 6, 6))
		const unit = world.named('scout')!
		order(world, [unit], { type: 'move', point: { x: 30, z: 10 } })
		run(world, 15, () => heard.length > 0)
		expect(heard).toEqual(['in gate soldier'])
		expect(world.areas.contains('gate', unit)).toBe(true)
		order(world, [unit], { type: 'move', point: { x: 10, z: 40 } })
		run(world, 15, () => heard.length > 1)
		expect(heard).toEqual(['in gate soldier', 'out gate soldier'])
		// a save has them
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixture })
		expect(loaded.areas.get('gate').shape).toEqual(rect(30, 10, 6, 6))
	})

	it("hand the game its own fields for them, and are refused over one of the game's areas", async () => {
		const handed: Record<string, unknown> = {}
		const game: Rules = {
			...fixture,
			editor: {
				fields: [defineMapField({ id: 'weather', name: 'Weather', kind: 'choice', for: 'region', options: ['clear', 'rain'], default: 'clear' })]
			},
			hooks: [
				...(fixture.hooks ?? []),
				defineHook({ hook: 'mapRegion', id: 'test.regions', run: (_world, { area, data }) => void (handed[area.id] = data.weather) })
			]
		}
		const editor = editorFor(game)
		const wet = editor.markers.addRegion(rect(10, 10, 4, 4), 'marsh')!
		editor.markers.addRegion(rect(30, 30, 4, 4), 'field')
		expect(editor.names.fields({ region: wet.id }).map((field) => field.id)).toEqual(['weather'])
		expect(editor.names.setField({ regions: [wet.id] }, 'weather', 'rain')).toBeNull()
		expect(editor.steps.undo[0]).toBe('Set the weather of 1 region')
		await createWorldFromMap({ map: reread(editor), rules: game, seed: 1 })
		expect(handed).toEqual({ marsh: 'rain', field: 'clear' })
		// written by hand, or by another editor: the world will not have it
		const map = createMap({ width: 64, depth: 48 })
		map.regions.push({ id: 1, name: 'arena', shape: rect(10, 10, 4, 4) })
		await expect(createWorldFromMap({ map, rules: withArena, seed: 1 })).rejects.toThrow(/has the name of an area of the game/)
	})
})
