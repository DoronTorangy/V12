/**
 * The Inspector's values (EQ6): what the things selected have alike copied (mixed left out, not where they stand or
 * what they are), pasted onto what is selected as one step (all of them on the kind they came from, the fields they
 * have on others, no property a type has not); the map's fields and the objects' back to their defaults, as one step
 */
import { createMap, createRegistry, defineMapField, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { EditorClient } from '#editor/editor/EditorClient'
import { pastedChange, readValues, sharedValues } from '#editor/editor/inspectorValues'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorClipboard, type ClipboardHost } from '#editor/editor/parts/clipboard'
import { done, refused } from '#editor/editor/result'

const game: Rules = {
	id: 'values-test',
	name: 'Values',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 },
		{
			id: 'caster',
			name: 'Caster',
			kind: 'unit',
			radius: 0.5,
			stats: { health: 300, mana: 50, moveSpeed: 4 },
			sight: 8
		}
	],
	editor: { fields: [defineMapField({ id: 'gold', name: 'Gold', kind: 'number', for: ['footman', 'caster'], default: 0 })] },
	victory: null
}
const registry = createRegistry(game)

describe('values alike', () => {
	it('are the fields every one has the same, the game’s field by field, not where they stand or what they are', () => {
		const shared = sharedValues([
			{ id: 1, type: 'footman', x: 1, z: 2, name: 'a', owner: 1, facing: 0, scale: 2, health: 0.5, data: { gold: 5, tier: 1 } },
			{ id: 2, type: 'archer', x: 3, z: 4, owner: 1, facing: 1, scale: 2, data: { gold: 5, tier: 2 } }
		])
		// facing differs, health one has and the other not: mixed, left out
		expect(shared).toEqual({ owner: 1, scale: 2, data: { gold: 5 } })
		expect(sharedValues([])).toEqual({})
	})

	it('pasted: every one on the kind they came from, the fields it has on another, the game’s joined to its own', () => {
		const values = { owner: 2, scale: 1.5, level: 3, data: { gold: 9 }, id: 7, x: 0 }
		expect(pastedChange({ id: 1, owner: 1, scale: 1, data: { tier: 1 } }, values, true)).toEqual({
			owner: 2,
			scale: 1.5,
			level: 3,
			data: { tier: 1, gold: 9 }
		})
		// another kind: only what it has
		expect(pastedChange({ id: 1, owner: 1 }, values, false)).toEqual({ owner: 2 })
		// what it is already is no change
		expect(pastedChange({ id: 1, owner: 2, scale: 1.5, level: 3, data: { gold: 9 } }, values, true)).toEqual({})
	})

	it('are read from the clipboard: the editor’s own, a plain object of fields, nothing else', () => {
		expect(readValues(JSON.stringify({ kind: 'v12-values', of: 'objects', values: { scale: 2 } }))).toEqual({ of: 'objects', values: { scale: 2 } })
		expect(readValues('{"scale": 2}')).toEqual({ values: { scale: 2 } })
		expect(readValues(JSON.stringify({ kind: 'v12-clip', objects: [] }))).toBeUndefined()
		expect(readValues('[1, 2]')).toBeUndefined()
		expect(readValues('not json')).toBeUndefined()
		expect(readValues(undefined)).toBeUndefined()
	})
})

/** The clipboard over a map's editor, with a selection of these ids and what it said */
function clipboardOver(doc: MapEditor, selected: Record<string, number[]>) {
	const said: string[] = []
	const host = {
		doc,
		get map() {
			return doc.map
		},
		selection: {
			selectionIds: () => Object.fromEntries(Object.entries(selected).map(([kind, ids]) => [kind, new Set(ids)])),
			count: () => Object.values(selected).reduce((sum, ids) => sum + ids.length, 0)
		},
		say: (words: string) => said.push(words),
		changed: () => undefined
	}
	return { clipboard: new EditorClipboard(host as unknown as ClipboardHost), said }
}

describe('copy values and paste values', () => {
	it('copy what the things selected have alike, and paste it onto others as one step', async () => {
		const doc = new MapEditor(createMap({ width: 32, depth: 32, tileset: [], players: 2 }), registry)
		const from = doc.objects.place('footman', 2, { x: 4, z: 4 }, 1)!
		doc.objects.transform([from.id], { scale: 1.5 })
		doc.objects.setProperties([from.id], { health: 0.5 })
		doc.names.setField({ objects: [from.id] }, 'gold', 7)
		const onto = [doc.objects.place('footman', 1, { x: 8, z: 4 })!.id, doc.objects.place('caster', 1, { x: 12, z: 4 })!.id]
		const ring = doc.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 2 }, 'ring')!.id
		const copy = clipboardOver(doc, { objects: [from.id] })
		const copied = copy.clipboard.copyValues()
		expect(copied.ok && copied.value.values).toEqual({ owner: 2, facing: 1, scale: 1.5, health: 0.5, data: { gold: 7 } })
		// several kinds: no one kind to copy from
		expect(clipboardOver(doc, { objects: [from.id], regions: [ring] }).clipboard.copyValues().ok).toBe(false)
		const steps = doc.steps.undo.length
		const paste = clipboardOver(doc, { objects: onto, regions: [ring] })
		// (the clipboard's own text, as Ctrl+Shift+V reads it)
		const pasted = await paste.clipboard.pasteValues(JSON.stringify(copied.ok && copied.value))
		expect(pasted).toEqual(done(2))
		expect(doc.steps.undo.length).toBe(steps + 1)
		for (const id of onto) expect(doc.objects.object(id)).toMatchObject({ owner: 2, facing: 1, scale: 1.5, health: 0.5, data: { gold: 7 } })
		// the region has none of those fields: left as it was
		expect(doc.map.regions[0]).not.toHaveProperty('owner')
		doc.undo()
		for (const id of onto) expect(doc.objects.object(id)).toMatchObject({ owner: 1, facing: 0, scale: 1 })
		// mana onto the footman, which has none: the caster alone takes it
		await paste.clipboard.pasteValues('{"mana": 0.4}')
		expect(doc.objects.object(onto[0])!.mana).toBeUndefined()
		expect(doc.objects.object(onto[1])!.mana).toBe(0.4)
		expect(await paste.clipboard.pasteValues('{"mana": 0.4}')).toEqual(refused('They have those values already'))
	})
})

describe('back to the default', () => {
	/** As much of an editor as the resets reach, over a map's editor with these objects selected */
	function editorOver(doc: MapEditor, objects: number[]) {
		const on = {
			mapFieldDefault: EditorClient.prototype.mapFieldDefault,
			mapFieldChanged: EditorClient.prototype.mapFieldChanged,
			selectionFieldChanged: EditorClient.prototype.selectionFieldChanged,
			doc,
			get map() {
				return doc.map
			},
			selection: { ids: (kind: string) => new Set(kind === 'objects' ? objects : []) },
			changed: () => undefined,
			setField: (id: string, value: unknown) => (doc.names.setField({ objects }, id, value), done())
		}
		const call = <K extends keyof EditorClient>(name: K, ...args: unknown[]) =>
			(EditorClient.prototype[name] as (...args: unknown[]) => unknown).call(on, ...args)
		return call
	}

	it('takes a field of the map back to a new map’s, as one step, and says which are set apart', () => {
		const doc = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), registry)
		const call = editorOver(doc, [])
		doc.info.setMapInfo({ author: 'Me', explored: false })
		doc.info.setCliffHeight(5)
		doc.info.setData('waves', 3)
		expect(['author', 'meantFor', 'explored', 'cliffHeight', 'description', 'data.waves'].map((field) => call('mapFieldChanged', field))).toEqual([
			true,
			false,
			true,
			true,
			false,
			true
		])
		const steps = doc.steps.undo.length
		for (const field of ['author', 'explored', 'cliffHeight', 'data.waves']) expect(call('resetMapField', field)).toEqual(done())
		expect(doc.steps.undo.length).toBe(steps + 4)
		expect(doc.map.author).toBeUndefined()
		expect(doc.map.explored).toBeUndefined()
		expect(doc.map.cliffHeight).toBe(createMap({ width: 32, depth: 32 }).cliffHeight)
		expect(doc.map.data.waves).toBeUndefined()
		expect(call('mapFieldChanged', 'author')).toBe(false)
		expect((call('resetMapField', 'name') as { ok: boolean }).ok).toBe(true)
	})

	it('takes a field of the objects selected back to an object’s with nothing set', () => {
		const doc = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), registry)
		const ids = [doc.objects.place('footman', 1, { x: 4, z: 4 }, 2)!.id, doc.objects.place('footman', 1, { x: 8, z: 4 })!.id]
		doc.objects.transform([ids[0]], { scale: 2 })
		doc.objects.setProperties(ids, { health: 0.25 })
		doc.names.setField({ objects: [ids[1]] }, 'gold', 4)
		const call = editorOver(doc, ids)
		expect(['facing', 'scale', 'health', 'mana', 'data.gold'].map((field) => call('selectionFieldChanged', field))).toEqual([
			true,
			true,
			true,
			false,
			true
		])
		for (const field of ['facing', 'scale', 'health', 'data.gold']) expect(call('resetSelectionField', field)).toEqual(done())
		for (const id of ids) {
			const object = doc.objects.object(id)!
			expect([object.facing, object.scale, object.health, object.data?.gold]).toEqual([0, 1, undefined, undefined])
		}
		expect((call('resetSelectionField', 'owner') as { ok: boolean }).ok).toBe(true)
	})
})
