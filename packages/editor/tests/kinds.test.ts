/**
 * Kinds of thing of a game's own (S33e): what a game's editor puts down that the engine's kinds do not say, kept in the
 * map's data for its rules to read. The map's editor puts them down, changes them and takes them away as steps of the
 * history, names them among everything else, copies them and moves them with the rest; the engine hands them to the
 * rules as they are. A clearing is the example: ground where no tower is built, as a tower defense has it
 */
import { describe, expect, it } from 'vitest'
import { cloneMap, createMap, createRegistry, createWorldFromMap, mapThings, parseMap, serializeMap } from '@v12-engine/engine'
import type { MapKindDef } from '@v12-engine/editor'
import { kindCollection, MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const CLEARINGS = 'test.clearings'
const CLEARING_REACH = 3
const KINDS: MapKindDef[] = [
	{ id: CLEARINGS, name: 'Clearing', fields: [{ id: 'radius', name: 'Reach', kind: 'number', default: CLEARING_REACH }], reach: 'radius' }
]
const make = () => new MapEditor(createMap({ width: 64, depth: 64, game: 'fixture' }), registry, undefined, { ids: 'inRow', kinds: KINDS })

describe('things of a game’s own kind, in the map’s editor', () => {
	it('are put down, changed and taken away as steps of the history, and kept in the map’s data', () => {
		const editor = make()
		const first = editor.things.addThing(CLEARINGS, { x: 10.123, z: 200 }, { facing: Math.PI * 2.5, data: { radius: 5 } })!
		// on the map, to a hundredth; facing within a turn
		expect(first).toEqual({ id: 1, x: 10.12, z: 64, facing: 1.57, data: { radius: 5 } })
		const second = editor.things.addThing(CLEARINGS, { x: 30, z: 30 })!
		expect(second).toEqual({ id: 2, x: 30, z: 30 })
		expect(editor.map.data[CLEARINGS]).toEqual([first, second])
		expect(editor.steps.undo.slice(0, 2)).toEqual(['Put down a clearing', 'Put down a clearing'])

		editor.things.setThing(CLEARINGS, 2, { x: 31, z: 29 })
		editor.things.setThingData(CLEARINGS, [1, 2], 'radius', 7)
		expect(editor.things.of(CLEARINGS).map((thing) => thing.data)).toEqual([{ radius: 7 }, { radius: 7 }])
		// taken out again: nothing empty is kept
		editor.things.setThingData(CLEARINGS, [2], 'radius', undefined)
		expect(editor.things.thing(CLEARINGS, 2)).toEqual({ id: 2, x: 31, z: 29 })
		expect(editor.steps.undo[0]).toBe('Set the radius of a clearing')

		editor.things.removeThings(CLEARINGS, [1])
		expect(editor.things.of(CLEARINGS).map((thing) => thing.id)).toEqual([2])
		editor.undo()
		expect(editor.things.of(CLEARINGS).map((thing) => thing.id)).toEqual([1, 2])
		// the last of a kind leaves nothing of it in the file
		editor.things.removeThings(CLEARINGS, [1, 2])
		expect(CLEARINGS in editor.map.data).toBe(false)
		expect(editor.steps.undo[0]).toBe('Delete 2 clearings')
		editor.undo()
		// through a file and back
		const read = parseMap(serializeMap(cloneMap(editor.map)))
		expect(mapThings(read, CLEARINGS)).toHaveLength(2)
	})

	it('have names among everything on the map: no two things the same, whatever they are', () => {
		const editor = make()
		const point = editor.markers.addPoint({ x: 5, z: 5 }, 0, 'gate')!
		expect(editor.things.addThing(CLEARINGS, { x: 8, z: 8 }, { name: 'gate' })).toBeNull()
		const clearing = editor.things.addThing(CLEARINGS, { x: 8, z: 8 }, { name: 'glade' })!
		expect(editor.names.all().get('glade')).toEqual({ thing: clearing.id, kind: CLEARINGS })
		// the other way round too, and its own name is its own to keep
		expect(editor.names.setName({ point: point.id }, 'glade')).toMatch(/something else/)
		expect(editor.names.setName({ thing: clearing.id, kind: CLEARINGS }, 'glade')).toBeNull()
		expect(editor.names.setName({ thing: clearing.id, kind: CLEARINGS }, 'meadow')).toBeNull()
		expect(editor.things.thing(CLEARINGS, clearing.id)?.name).toBe('meadow')
		// a thing can be without a name, as an object can
		expect(editor.names.setName({ thing: clearing.id, kind: CLEARINGS }, undefined)).toBeNull()
		expect(editor.things.thing(CLEARINGS, clearing.id)).toEqual({ id: clearing.id, x: 8, z: 8 })
		editor.undo()
		expect(editor.things.thing(CLEARINGS, clearing.id)?.name).toBe('meadow')
	})

	it('are copied and pasted with the rest, with names of their own', () => {
		const editor = make()
		const clearing = editor.things.addThing(CLEARINGS, { x: 10, z: 10 }, { name: 'glade', data: { radius: 4 } })!
		const point = editor.markers.addPoint({ x: 14, z: 10 }, 0, 'post')!
		const clip = editor.batch.copy({ points: [point.id], [kindCollection(CLEARINGS)]: [clearing.id] })
		// around the middle of what was copied
		expect(clip.things?.[CLEARINGS]).toEqual([{ id: clearing.id, x: -2, z: 0, name: 'glade', data: { radius: 4 } }])
		const made = editor.batch.paste(clip, { x: 40, z: 40 })
		expect(made[kindCollection(CLEARINGS)]).toHaveLength(1)
		expect(editor.things.thing(CLEARINGS, made[kindCollection(CLEARINGS)]![0])).toEqual({ id: 2, x: 38, z: 40, name: 'glade-2', data: { radius: 4 } })
		expect(editor.steps.undo[0]).toBe('Paste 2 copies')
		// one step back takes all of it
		editor.undo()
		expect(editor.things.of(CLEARINGS)).toHaveLength(1)
		expect(editor.map.points).toHaveLength(1)
	})

	it('are moved, turned and taken away with what else is selected, and lined up', () => {
		const editor = make()
		const a = editor.things.addThing(CLEARINGS, { x: 10, z: 10 })!
		const b = editor.things.addThing(CLEARINGS, { x: 20, z: 14 })!
		const point = editor.markers.addPoint({ x: 30, z: 12 })!
		const things = { [kindCollection(CLEARINGS)]: [a.id, b.id] }
		const poses = editor.batch.markersOf({ points: [point.id], ...things })
		expect(poses.filter(({ kind }) => kind === kindCollection(CLEARINGS)).map(({ item }) => item)).toEqual([
			{ id: a.id, x: 10, z: 10 },
			{ id: b.id, x: 20, z: 14 }
		])
		expect(editor.batch.placesOf(poses)).toHaveLength(3)
		// a quarter turn about a place: where each is, and the way it faces
		editor.batch.transformMarkers(poses, { x: 10, z: 10 }, { turn: Math.PI / 2 })
		expect(editor.things.thing(CLEARINGS, b.id)).toMatchObject({ x: 14, z: 0, facing: 1.57 })
		expect(editor.steps.undo[0]).toBe('Turn 1 point and 2 Clearings')
		editor.undo()
		editor.batch.arrange(things, 'alignX')
		expect(editor.things.of(CLEARINGS).map((thing) => thing.z)).toEqual([12, 12])
		editor.batch.removeSelected({ points: [point.id], ...things })
		expect(editor.things.of(CLEARINGS)).toEqual([])
		expect(editor.map.points).toEqual([])
		expect(editor.steps.undo[0]).toBe('Delete 1 point and 2 Clearings')
	})
})

describe('a kind of a game’s own: the clearing', () => {
	it('is handed to the rules as the map has it, with what was not set at its default', async () => {
		const editor = make()
		editor.things.addThing(CLEARINGS, { x: 30, z: 12 }, { data: { radius: 2 } })
		editor.things.addThing(CLEARINGS, { x: 10, z: 30 })
		const world = await createWorldFromMap({ map: parseMap(serializeMap(cloneMap(editor.map))), rules: fixture, seed: 1 })
		expect(world.map.things(CLEARINGS)).toEqual([
			{ id: 1, x: 30, z: 12, data: { radius: 2 } },
			{ id: 2, x: 10, z: 30 }
		])
		expect(world.map.things(CLEARINGS, KINDS[0].fields)[1].data).toEqual({ radius: CLEARING_REACH })
		// a kind the map has nothing of
		expect(world.map.things('test.nothing')).toEqual([])
		world.dispose()
	})

	it('is read from a file changed by hand without breaking: what is no thing is left out', () => {
		expect(
			mapThings({ data: { [CLEARINGS]: [{ id: 1, x: 2, z: 3 }, { id: 'two', x: 0, z: 0 }, 'a clearing', null, { id: 3, x: 4 }] } }, CLEARINGS)
		).toEqual([{ id: 1, x: 2, z: 3 }])
		expect(mapThings({ data: { [CLEARINGS]: 'none' } }, CLEARINGS)).toEqual([])
	})
})
