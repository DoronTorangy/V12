/**
 * More kinds of field (S32): a region, a point or a path of the map (kept by id, handed to the game by name), a colour,
 * a list of words, a place on the ground; the names file gives the ids by name, and a field that names what the map
 * no longer has is a problem
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createMap,
	createRegistry,
	createWorldFromMap,
	defineHook,
	defineMapField,
	type GameMap,
	type Rules,
	mapNamesSource,
	mapText,
	parseMap
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x, z, width, depth })

/** A game with a field of each new kind on its regions, and what it was handed of each region */
function game(handed: Record<string, Record<string, unknown>>): Rules {
	return {
		...fixture,
		editor: {
			...fixture.editor,
			fields: [
				defineMapField({ id: 'leadsTo', name: 'Leads to', kind: 'region', for: 'region' }),
				defineMapField({ id: 'exit', name: 'Exit', kind: 'point', for: 'region' }),
				defineMapField({ id: 'road', name: 'Road', kind: 'path', for: 'region' }),
				defineMapField({ id: 'tint', name: 'Tint', kind: 'color', for: 'region' }),
				defineMapField({ id: 'waves', name: 'Waves', kind: 'list', for: 'region' }),
				defineMapField({ id: 'wind', name: 'Wind', kind: 'vector', for: 'region' })
			]
		},
		hooks: [
			...(fixture.hooks ?? []),
			defineHook({ hook: 'mapRegion', id: 'test.kinds', run: (_world, { area, data }) => void (handed[area.id] = data) })
		]
	}
}

/** The map through its file, as a game is given it */
const reread = (map: GameMap) => parseMap(JSON.parse(mapText(map)))

describe('fields that name a region, a point or a path', () => {
	it('keep its id, so a new name does not lose it, and hand the game its name', async () => {
		const handed: Record<string, Record<string, unknown>> = {}
		const module = game(handed)
		const editor = new MapEditor(createMap({ width: 64, depth: 48 }), createRegistry(module), undefined, { ids: 'inRow' })
		const gate = editor.markers.addRegion(rect(10, 10, 4, 4), 'gate')!
		const keep = editor.markers.addRegion(rect(30, 30, 4, 4), 'keep')!
		const exit = editor.markers.addPoint({ x: 40, z: 20 }, 0, 'exit')!
		const road = editor.markers.addPath(
			[
				{ x: 2, z: 2 },
				{ x: 20, z: 2 }
			],
			'road'
		)!
		expect(editor.names.setField({ regions: [gate.id] }, 'leadsTo', keep.id)).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'exit', exit.id)).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'road', String(road.id))).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'leadsTo', 'somewhere')).toMatch(/is a region of the map/)
		keep.name = 'castle'
		await createWorldFromMap({ map: reread(editor.map), rules: module, seed: 1 })
		expect(handed.gate).toMatchObject({ leadsTo: 'castle', exit: 'exit', road: 'road' })
	})

	it('are a problem when what they name was taken away', () => {
		const module = game({})
		const registry = createRegistry(module)
		const editor = new MapEditor(createMap({ width: 64, depth: 48 }), registry, undefined, { ids: 'inRow' })
		const gate = editor.markers.addRegion(rect(10, 10, 4, 4), 'gate')!
		const exit = editor.markers.addPoint({ x: 40, z: 20 }, 0, 'exit')!
		editor.names.setField({ regions: [gate.id] }, 'exit', exit.id)
		expect(checkMap(editor.map, registry).map((problem) => problem.rule)).not.toContain('missing-target')
		editor.markers.removePoints([exit.id])
		const problem = checkMap(editor.map, registry).find((problem) => problem.rule === 'missing-target')
		expect(problem).toMatchObject({ message: 'Exit names a point the map does not have', error: true, about: { region: gate.id } })
	})

	it('have the ids of what they name in the names file, by name', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.regions.push({ id: 4, name: 'gate', shape: rect(1, 1, 2, 2) })
		map.points.push({ id: 9, name: 'exit', x: 3, z: 3, facing: 0 })
		expect(mapNamesSource('field', map)).toContain('export const FieldIds = { regions: { "gate": 4 }, points: { "exit": 9 }, paths: {  } } as const')
	})
})

describe('a colour, a list and a place on the ground', () => {
	it('are made to fit as they are set, and kept in the file', async () => {
		const handed: Record<string, Record<string, unknown>> = {}
		const module = game(handed)
		const editor = new MapEditor(createMap({ width: 64, depth: 48 }), createRegistry(module), undefined, { ids: 'inRow' })
		const gate = editor.markers.addRegion(rect(10, 10, 4, 4), 'gate')!
		expect(editor.names.setField({ regions: [gate.id] }, 'tint', [1.4, 0.5, -1])).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'waves', 'wolves, , ogres ')).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'wind', { x: 1.234, z: '-2' })).toBeNull()
		expect(editor.names.setField({ regions: [gate.id] }, 'tint', 'red')).toMatch(/is a colour/)
		expect(editor.names.setField({ regions: [gate.id] }, 'wind', { x: 1 })).toMatch(/is a place/)
		await createWorldFromMap({ map: reread(editor.map), rules: module, seed: 1 })
		expect(handed.gate).toMatchObject({ tint: [1, 0.5, 0], waves: ['wolves', 'ogres'], wind: { x: 1.23, z: -2 } })
	})
})
