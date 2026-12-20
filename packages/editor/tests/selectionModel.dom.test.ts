/**
 * The selection panel's model (design review D18), with no page, over a map: the objects and camps selected as copies,
 * the regions, points and lights as markers each opened in its tool, the one marker alone, what can be arranged, a thing
 * named and its name kept or put back, the one type's data
 */
import { createRoot } from 'solid-js'
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'
import { MapEditor, type Named } from '#editor/editor/MapEditor'
import { createSelectionModel, type SelectionModelHost } from '#editor/editor/selectionModel'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

function selectionOf() {
	const mapEditor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
	const tower = mapEditor.objects.place('tower', 1, { x: 10, z: 10 })!.id
	const other = mapEditor.objects.place('tower', 1, { x: 20, z: 10 })!.id
	const ring = mapEditor.markers.addRegion({ kind: 'circle', x: 30, z: 10, radius: 2 }, 'ring')!.id
	const changes = new EditorChanges()
	const sets = new Map<string, Set<number>>()
	const did: string[] = []
	const named: string[] = []
	const host = {
		changes,
		doc: mapEditor,
		registry,
		kinds: { list: () => [] },
		data: { fields: (_kind: string, type: string) => (type === 'tower' ? [{ key: 'health' }] : []) },
		selection: {
			ids: (kind: string) => sets.get(kind) ?? new Set<number>(),
			selected: () => Object.fromEntries([...sets].map(([kind, ids]) => [kind, [...ids]])),
			pick: (target: Named | null) => did.push(`pick ${JSON.stringify(target)}`)
		},
		setTool: (tool: { kind: string }) => did.push(`tool ${tool.kind}`),
		setName: (target: Named, name?: string) => (named.push(`${JSON.stringify(target)} ${name}`), { ok: name !== 'taken' }),
		said: <T>(result: T) => result
	} as unknown as SelectionModelHost
	const select = (kind: string, ...ids: number[]) => {
		sets.set(kind, new Set(ids))
		changes.mark('selection')
	}
	const model = createRoot(() => createSelectionModel(host))
	return { model, select, did, named, tower, other, ring, mapEditor }
}

describe('the selection panel’s model', () => {
	it('gives the objects selected as copies, the editor changing them in place', () => {
		const { model, select, tower, other, mapEditor } = selectionOf()
		expect(model.any()).toBe(false)
		select('objects', tower, other)
		expect(model.objects().map((object) => object.id)).toEqual([tower, other])
		expect(model.oneType()).toBe(true)
		expect(model.dataOf()).toBe('tower')
		expect(model.objects()[0]).not.toBe(mapEditor.objects.object(tower))
		expect(model.arrangeable()).toBe(2)
		expect(model.any()).toBe(true)
	})

	it('lists the markers selected, opens one in its tool, and edits one alone', () => {
		const { model, select, did, ring } = selectionOf()
		select('regions', ring)
		expect(model.markers().map((marker) => marker.name)).toEqual(['ring'])
		model.markers()[0].open()
		expect(did).toEqual(['tool region', `pick {"region":${ring}}`])
		expect(model.markerShown()).toEqual({ region: ring })
	})

	it('names a thing, and puts the field back where the name is refused', () => {
		const { model, named, tower } = selectionOf()
		const field = { value: '  gate  ' } as HTMLInputElement
		model.rename({ object: tower }, field, undefined)
		expect(field.value).toBe('gate')
		const refused = { value: 'taken' } as HTMLInputElement
		model.rename({ object: tower }, refused, 'gate')
		expect(refused.value).toBe('gate')
		expect(named).toEqual([`{"object":${tower}} gate`, `{"object":${tower}} taken`])
	})
})
