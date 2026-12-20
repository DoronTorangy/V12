/**
 * The kinds of thing on the map as one registry (design review D2): every kind, the editor's own and the game's, is a
 * collection that says where its things are kept, what they are called, where each stands and which row of the
 * Hierarchy it is under; what goes between a `Named` and a collection's id; and the selection, which holds a set of
 * ids a kind and treats every kind the same way: selected, counted, read back, framed, let go of when gone
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	BUILT_IN_COLLECTIONS,
	type CollectionId,
	byCollectionEntries,
	idOf,
	keepIn,
	keptEntries,
	type KeptByKind,
	keptOf,
	kindCollection,
	kindOf,
	type MapCollection,
	named,
	sameTarget,
	thingKindOf
} from '#editor/editor/map/collections'
import { targetFromKey, targetKey } from '#editor/editor/map/editorData'
import { MapEditor, type Named } from '#editor/editor/MapEditor'
import { EditorSelection, type SelectionHost } from '#editor/editor/parts/selection'
import { editedGame } from './game'

const registry = createRegistry(editedGame())
const SPAWNERS = 'test.spawners'
const KINDS = [{ id: SPAWNERS, name: 'Spawner' }]
const make = () => new MapEditor(createMap({ width: 64, depth: 64, game: 'fixture' }), registry, undefined, { ids: 'inRow', kinds: KINDS })

/** One of each kind put down on a map, the same way the editor's tools do, by the kind's collection */
const PUT: Record<CollectionId, (editor: MapEditor) => { id: number }> = {
	objects: (editor) => editor.objects.place('tower', 1, { x: 10, z: 10 })!,
	camps: (editor) => editor.objects.addCamp({ x: 20, z: 10 }, ['creep'])!,
	regions: (editor) => editor.markers.addRegion({ kind: 'circle', x: 30, z: 10, radius: 2 }, 'ring')!,
	points: (editor) => editor.markers.addPoint({ x: 40, z: 10 }, 0, 'spot')!,
	paths: (editor) =>
		editor.markers.addPath(
			[
				{ x: 10, z: 20 },
				{ x: 14, z: 20 }
			],
			'road'
		)!,
	doodads: (editor) => editor.markers.addDoodad('props/flag.glb', { x: 20, z: 20 }),
	lights: (editor) => editor.look.addLight({ x: 30, z: 20 }),
	fx: (editor) => editor.look.addFx({ x: 40, z: 20 }, { fx: 'fire' }),
	decals: (editor) => editor.look.addDecal({ x: 40, z: 30 }, { look: 'scorch', size: 3 }),
	sounds: (editor) => editor.look.add('sounds', { sound: 'river', x: 50, z: 20, reach: 6, volume: 0.8 }),
	waterfalls: (editor) => editor.look.add('waterfalls', { x: 30, z: 40, facing: 0, width: 3 }),
	mistAreas: (editor) => editor.look.add('mistAreas', { shape: { kind: 'circle', x: 50, z: 30, radius: 2 }, density: 0.5 }),
	weatherAreas: (editor) => editor.look.add('weatherAreas', { shape: { kind: 'rect', x: 50, z: 40, width: 4, depth: 4 } }),
	cloudPatches: (editor) => editor.look.add('cloudPatches', { shape: { kind: 'circle', x: 50, z: 50, radius: 3 } }),
	pictureZones: (editor) => editor.look.add('pictureZones', { shape: { kind: 'rect', x: 20, z: 50, width: 6, depth: 6 }, look: { saturation: 0.6 } }),
	[kindCollection(SPAWNERS)]: (editor: MapEditor) => editor.things.addThing(SPAWNERS, { x: 10, z: 30 })!
}

/** A map with one of every kind on it, each by its collection */
function oneOfEach() {
	const editor = make()
	const put = new Map<CollectionId, { id: number }>()
	for (const collection of editor.collections.all()) put.set(collection.id, PUT[collection.id](editor))
	return { editor, put }
}

describe('the kinds of thing on the map, as collections', () => {
	it('are the editor’s own in their order, then the game’s kinds as the editor is told them', () => {
		const editor = make()
		expect(editor.collections.all().map((collection) => collection.id)).toEqual([...BUILT_IN_COLLECTIONS, kindCollection(SPAWNERS)])
		// a kind told of later is one too; one the editor was never told of is all the same, called by its id
		editor.kinds = [...KINDS, { id: 'test.waypoints', name: 'Waypoint', plural: 'Waypoints' }]
		expect(editor.collections.all().at(-1)?.words).toEqual({ one: 'Waypoint', many: 'Waypoints' })
		expect(editor.collections.get(kindCollection('test.unknown')).words).toEqual({ one: 'test.unknown', many: 'test.unknowns' })
		expect(() => editor.collections.get('nothing' as CollectionId)).toThrow(/no kind of thing/)
		expect(editor.collections.get('lights').words).toEqual({ one: 'light', many: 'lights' })
	})

	it('each list their things, find one by its id and say where it stands, the same way', () => {
		const { editor, put } = oneOfEach()
		for (const collection of editor.collections.all()) {
			const item = put.get(collection.id)!
			expect(
				collection.list(editor.map).map((each) => each.id),
				collection.id
			).toEqual([item.id])
			expect(editor.collections.find(editor.map, collection, item.id), collection.id).toBe(collection.list(editor.map)[0])
			expect(editor.collections.find(editor.map, collection, item.id + 1000), collection.id).toBeUndefined()
			const at = collection.placeOf(item as never)
			expect(at && Number.isFinite(at.x) && Number.isFinite(at.z), `${collection.id} stands somewhere`).toBe(true)
			for (const place of collection.placesOf?.(item as never) ?? [at]) expect(place, collection.id).toBeDefined()
			expect(collection.groups, collection.id).toContain(collection.groupOf(item as never))
			expect(collection.words.one.length && collection.words.many.length, collection.id).toBeTruthy()
		}
		// a path stands at its first point and reaches every one of them; a region as far as it is wide; a camp its ring
		const paths = editor.collections.get('paths') as MapCollection<{ id: number; points: { x: number; z: number }[] }>
		expect(paths.placeOf(put.get('paths') as never)).toEqual({ x: 10, z: 20 })
		expect(paths.placesOf!(put.get('paths') as never)).toHaveLength(2)
		expect(editor.collections.get('regions').reach!(put.get('regions') as never)).toBe(2)
		expect(editor.collections.get('camps').reach!(put.get('camps') as never)).toBe(3)
		// an object's row of the Hierarchy is what the game says its type is
		expect(editor.collections.get('objects').groupOf(put.get('objects') as never)).toBe('buildings')
	})

	it('go between a target and a collection, one way and back', () => {
		const { editor, put } = oneOfEach()
		for (const collection of editor.collections.all()) {
			const item = put.get(collection.id)!
			const target = named(collection.id, item.id)
			expect(kindOf(target), collection.id).toBe(collection.id)
			expect(idOf(target), collection.id).toBe(item.id)
			expect(targetFromKey(targetKey(target)), collection.id).toEqual(target)
			expect(sameTarget(target, named(collection.id, item.id)), collection.id).toBe(true)
			expect(sameTarget(target, named(collection.id, item.id + 1)), collection.id).toBe(false)
			expect(editor.collections.of(target), collection.id).toBe(collection)
			expect(editor.collections.item(editor.map, target), collection.id).toBe(collection.list(editor.map)[0])
			expect(editor.collections.placeOf(editor.map, target), collection.id).toEqual(collection.placeOf(item as never))
		}
		expect(named('objects', 3)).toEqual({ object: 3 })
		expect(named(kindCollection(SPAWNERS), 3)).toEqual({ thing: 3, kind: SPAWNERS })
		expect(thingKindOf('objects')).toBeUndefined()
		expect(thingKindOf(kindCollection(SPAWNERS))).toBe(SPAWNERS)
		expect(sameTarget({ object: 3 }, { doodad: 3 })).toBe(false)
		expect(() => kindOf({ nothing: 3 } as unknown as Named)).toThrow(/named/)
	})

	it('name their things among everything on the map, each kind the same way; what the rules know by name keeps it', () => {
		const { editor, put } = oneOfEach()
		for (const collection of editor.collections.all()) {
			const target = named(collection.id, put.get(collection.id)!.id)
			const name = `named-${collection.id.replace(':', '-')}`
			expect(editor.names.setName(target, name), collection.id).toBeNull()
			expect(editor.names.all().get(name), collection.id).toEqual(target)
			expect(collection.nameOf(editor.collections.item(editor.map, target) as never), collection.id).toBe(name)
			// the same name again is its own; on anything else, refused
			expect(editor.names.whyNotName(target, name), collection.id).toBeNull()
			expect(editor.names.whyNotName({ object: 999 }, name), collection.id).toMatch(/something else/)
		}
		for (const collection of editor.collections.all()) {
			const target = named(collection.id, put.get(collection.id)!.id)
			const refusal = editor.names.setName(target, undefined)
			if (collection.alwaysNamed) expect(refusal, collection.id).toMatch(/what the rules know it by/)
			else {
				expect(refusal, collection.id).toBeNull()
				expect(collection.nameOf(editor.collections.item(editor.map, target) as never), collection.id).toBeUndefined()
			}
		}
		expect([...editor.collections.all()].filter((collection) => collection.alwaysNamed).map((collection) => collection.id)).toEqual([
			'regions',
			'points',
			'paths'
		])
	})

	it('read and write what a file keeps by kind, the game’s kinds under `things`, and say anything by kind in the registry’s order', () => {
		const kept: KeptByKind<number[]> = { lights: [3], objects: [1, 2] }
		keepIn(kept, kindCollection(SPAWNERS), [4])
		expect(kept).toEqual({ objects: [1, 2], lights: [3], things: { [SPAWNERS]: [4] } })
		expect(keptOf(kept, 'objects')).toEqual([1, 2])
		expect(keptOf(kept, kindCollection(SPAWNERS))).toEqual([4])
		expect(keptOf(kept, 'camps')).toBeUndefined()
		// the editor's own kinds first, in their order, then the game's
		expect(keptEntries(kept)).toEqual([
			['objects', [1, 2]],
			['lights', [3]],
			[kindCollection(SPAWNERS), [4]]
		])
		keepIn(kept, kindCollection(SPAWNERS), undefined)
		keepIn(kept, 'lights', undefined)
		expect(kept).toEqual({ objects: [1, 2] })
		expect(byCollectionEntries({ [kindCollection(SPAWNERS)]: [4], lights: [3], objects: [1] })).toEqual([
			['objects', [1]],
			['lights', [3]],
			[kindCollection(SPAWNERS), [4]]
		])
	})
})

/** The selection over a map's editor, with as much of the client as it reads */
function selectionOver(editor: MapEditor) {
	let changes = 0
	const host = {
		doc: editor,
		map: editor.map,
		tool: { picked: { kind: 'select' }, region: null },
		hidden: new Set<string>(),
		locked: new Set<string>(),
		editorState: { isHidden: () => false, isLocked: () => false },
		inspectedModel: undefined,
		inspected: undefined,
		drawing: { renderer: { setSelection() {} }, renderIds: () => [], updateStrangers() {} },
		bus: { listens: () => false },
		changes: { mark: () => changes++ },
		changed() {},
		say() {},
		toasts: [] as [string, unknown][],
		toast(text: string, options: unknown) {
			this.toasts.push([text, options])
		}
	}
	return { selection: new EditorSelection(host as unknown as SelectionHost), host, changes: () => changes }
}

describe('the selection, over every kind', () => {
	it('holds a set of ids a kind for good, changed only through it, each change told (D8)', () => {
		const { editor, put } = oneOfEach()
		const { selection, changes } = selectionOver(editor)
		const objects = selection.ids('objects')
		expect(selection.ids('objects')).toBe(objects)
		const spawners = selection.ids(kindCollection(SPAWNERS))
		expect(selection.ids(kindCollection(SPAWNERS))).toBe(spawners)
		expect(selection.count()).toBe(0)
		const [object, light] = [put.get('objects')!.id, put.get('lights')!.id]
		// each change is told, with nothing to call after it
		const told = changes()
		selection.add({ objects: [object] })
		expect(changes()).toBe(told + 1)
		selection.add({ objects: [object] })
		expect(changes()).toBe(told + 1)
		selection.toggle({ light })
		expect(selection.has({ light })).toBe(true)
		expect(selection.targets()).toEqual([{ object }, { light }])
		expect(selection.only('lights')).toBe(light)
		selection.toggle({ light })
		expect(selection.has({ light })).toBe(false)
		expect(selection.only('lights')).toBeUndefined()
		selection.remove({ objects: [object] })
		expect(selection.count()).toBe(0)
		expect(changes()).toBe(told + 4)
		// what is copied of it is made again only when the selection or the map changed
		selection.replace({ objects: [object] })
		expect(selection.selected()).toBe(selection.selected())
		const before = selection.selected()
		editor.objects.transform([object], { facing: 1 })
		expect(selection.selected()).not.toBe(before)
	})

	it('has one thing a tool picked among what is selected, kept while its tool is', () => {
		const { editor, put } = oneOfEach()
		const { selection } = selectionOver(editor)
		const [region, point] = [put.get('regions')!.id, put.get('points')!.id]
		selection.pick({ region })
		expect(selection.primary).toEqual({ region })
		expect(selection.targets()).toEqual([{ region }])
		// another tool: let go of, the selection kept
		selection.toolPicked({ kind: 'select' })
		expect(selection.primary).toBeNull()
		expect(selection.has({ region })).toBe(true)
		// a region selected alone is what the region tool starts on
		selection.toolPicked({ kind: 'region', shape: 'rect' })
		expect(selection.primary).toEqual({ region })
		// a path and the point of it picked
		const path = put.get('paths')!.id
		selection.pick({ path }, 1)
		expect([selection.primary, selection.vertex]).toEqual([{ path }, 1])
		// let go of with what it is
		selection.replace({ points: [point] })
		expect(selection.primary).toBeNull()
		expect(selection.vertex).toBeUndefined()
	})

	it('selects, counts, reads back, says and lets go of a thing of every kind the same way', () => {
		const { editor, put } = oneOfEach()
		const { selection, host } = selectionOver(editor)
		for (const collection of editor.collections.all()) {
			const item = put.get(collection.id)!
			const target = named(collection.id, item.id)
			selection.replace({ [collection.id]: [item.id] })
			expect(selection.count(), collection.id).toBe(1)
			expect(selection.ids(collection.id).has(item.id), collection.id).toBe(true)
			expect(byCollectionEntries(selection.selectionIds()), collection.id).toEqual([[collection.id, selection.ids(collection.id)]])
			// read back as a copy of the thing, under its kind
			const selected = selection.selected()
			const list = (selected as unknown as Record<string, { id: number }[]>)[collection.id]
			expect(
				list.map((each) => each.id),
				collection.id
			).toEqual([item.id])
			expect(list[0], collection.id).not.toBe(editor.collections.item(editor.map, target))
			expect(selection.whereIs(target), collection.id).toEqual(collection.placeOf(item as never))
			expect(selection.takes(target), collection.id).toBe(true)
			// its row of the Hierarchy hidden: not taken
			host.hidden.add(collection.groupOf(item as never))
			expect(selection.takes(target), collection.id).toBe(false)
			host.hidden.clear()
		}
		// everything at once: one of each, and nothing else selects it twice
		selection.replace(Object.fromEntries([...put].map(([kind, item]) => [kind, [item.id]])))
		expect(selection.count()).toBe(editor.collections.all().length)
		selection.add({ objects: [put.get('objects')!.id] })
		expect(selection.count()).toBe(editor.collections.all().length)
		// gone from the map, kind by kind as the steps are taken back: let go of, whatever the kind
		const steps = editor.steps.undo.length
		for (let left = steps; left > 0; left--) {
			editor.undo()
			selection.dropMissing()
			expect(selection.count()).toBe(left - 1)
		}
		for (let i = 0; i < steps; i++) editor.redo()
		selection.clear()
		expect(selection.count()).toBe(0)
	})

	it('names a step of deleting by how many of each kind, a kind of the game’s own by its name', () => {
		const { editor, put } = oneOfEach()
		const { selection, host } = selectionOver(editor)
		selection.replace(Object.fromEntries([...put].map(([kind, item]) => [kind, [item.id]])))
		selection.deleteSelection()
		expect(editor.steps.undo[0]).toBe(
			'Delete 1 object, 1 camp, 1 region, 1 point, 1 path, 1 doodad, 1 light, 1 effect, 1 decal, 1 sound, 1 waterfall, 1 mist area, 1 weather area, 1 cloud patch, 1 picture zone and 1 Spawner'
		)
		// told with an Undo on it (EQ17), by the step's name
		expect(host.toasts).toHaveLength(1)
		expect(host.toasts[0]![0]).toMatch(/^Deleted 1 object, 1 camp/)
		expect(host.toasts[0]![1]).toEqual({ undo: true })
		for (const collection of editor.collections.all()) expect(collection.list(editor.map), collection.id).toEqual([])
		expect(selection.count()).toBe(0)
	})
})
