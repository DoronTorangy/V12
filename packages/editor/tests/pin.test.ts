/**
 * The Inspector's pin (EDF7), with no page, over a map: pinned to what is selected, it keeps those things while the
 * selection moves on; the editor as the pinned Inspector sees it reaches the pinned things, for its own methods and for
 * its parts; what it writes lands on the editor; the things gone from the map let it go
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'
import type { EditorClient } from '#editor/editor/EditorClient'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorPin, PinnedSelection, type PinHost } from '#editor/editor/parts/pin'
import { EditorSelection } from '#editor/editor/parts/selection'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** As much of an editor as the pin reaches: a map, and a selection that is a stand-in with its ids to read */
function pinned() {
	const doc = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
	const first = doc.objects.place('tower', 1, { x: 10, z: 10 })!.id
	const second = doc.objects.place('tower', 1, { x: 20, z: 10 })!.id
	const ring = doc.markers.addRegion({ kind: 'circle', x: 30, z: 10, radius: 2 }, 'ring')!.id
	const changes = new EditorChanges()
	const said: string[] = []
	const live = new Map<string, number[]>()
	/** Methods and parts that read the selection through `this`/`host`, as the editor's do */
	class Part {
		constructor(readonly host: { selection: { count(): number } }) {}
		count() {
			return this.host.selection.count()
		}
	}
	const editor = {
		changes,
		doc,
		get map() {
			return doc.map
		},
		say: (text: string) => said.push(text),
		selection: {
			count: () => [...live.values()].reduce((sum, ids) => sum + ids.length, 0),
			selectionIds: () => Object.fromEntries([...live].map(([kind, ids]) => [kind, new Set(ids)]))
		},
		mark: 0,
		countSelected(this: { selection: { count(): number } }) {
			return this.selection.count()
		},
		touch(this: { mark: number }) {
			this.mark++
		}
	} as unknown as EditorClient & { mark: number; countSelected(): number; part: Part; touch(): void }
	;(editor as { part: Part }).part = new Part(editor)
	const pin = new EditorPin(editor as unknown as PinHost)
	return {
		pin,
		editor,
		doc,
		first,
		second,
		ring,
		said,
		changes,
		select: (kind: string, ...ids: number[]) => (ids.length ? live.set(kind, ids) : live.delete(kind))
	}
}

describe('the Inspector’s pin', () => {
	it('pins to what is selected, of every kind, and tells the panels', () => {
		const { pin, select, first, ring, changes } = pinned()
		select('objects', first)
		select('regions', ring)
		let told = 0
		changes.on(['selection'], () => told++)
		expect(pin.on).toBe(false)
		expect(pin.pin()).toBe(true)
		expect(pin.on).toBe(true)
		expect([...pin.selection!.ids('objects')]).toEqual([first])
		expect([...pin.selection!.ids('regions')]).toEqual([ring])
		expect(pin.selection!.count()).toBe(2)
		expect(pin.selection).toBeInstanceOf(PinnedSelection)
		expect(pin.selection).toBeInstanceOf(EditorSelection)
		expect(told).toBeGreaterThan(0)
	})

	it('refuses to pin to nothing, and says so', () => {
		const { pin, said } = pinned()
		expect(pin.pin()).toBe(false)
		expect(pin.on).toBe(false)
		expect(said).toEqual(['Select something to pin the Inspector to'])
	})

	it('keeps the things it was pinned to while the selection moves on, and lets go on unpin', () => {
		const { pin, select, first, second } = pinned()
		select('objects', first)
		pin.pin()
		select('objects', second)
		expect([...pin.selection!.ids('objects')]).toEqual([first])
		pin.toggle()
		expect(pin.on).toBe(false)
		expect(pin.selection).toBeUndefined()
		expect(pin.view()).toBeUndefined()
		select('objects', first)
		pin.toggle()
		expect(pin.on).toBe(true)
	})

	it('gives a view of the editor whose selection is the pinned things, for its methods and its parts, the rest the editor’s', () => {
		const { pin, editor, select, first, second } = pinned()
		select('objects', second, first)
		select('regions')
		expect(editor.countSelected()).toBe(2)
		select('objects', first)
		pin.pin()
		select('objects', second)
		select('regions', 1)
		expect(editor.countSelected()).toBe(2)
		const view = pin.view()! as typeof editor
		// the pinned things, not the two that are selected now
		expect(view.countSelected()).toBe(1)
		expect(view.part.count()).toBe(1)
		expect(editor.part.count()).toBe(2)
		// what is not the selection is the editor's: its map, and what is written lands on it
		expect(view.doc).toBe(editor.doc)
		view.touch()
		expect(editor.mark).toBe(1)
		// the same view each time
		expect(pin.view()).toBe(view)
	})

	it('lets go of a thing that is gone from the map, and of the pin with the last of them', () => {
		const { pin, select, doc, first, second } = pinned()
		select('objects', first, second)
		pin.pin()
		doc.objects.removeObjects([first])
		pin.dropMissing()
		expect(pin.on).toBe(true)
		expect([...pin.selection!.ids('objects')]).toEqual([second])
		doc.objects.removeObjects([second])
		pin.dropMissing()
		expect(pin.on).toBe(false)
	})
})
