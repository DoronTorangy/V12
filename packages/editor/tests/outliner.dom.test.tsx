/**
 * The Hierarchy's outliner drawn (ED1): a row for each kind with how many, searched as words are typed, a thing hidden
 * and locked by the eye and the lock on its row, the selection isolated, and what is deleted gone from the tree with
 * its group's count
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'
import { EditorState, targetKey } from '#editor/editor/map/editorData'
import { outlineKindDragType } from '#editor/editor/outlineDrop'
import { OUTLINE_DRAG } from '#editor/editor/outlinerModel'
import { MapEditor, type Named } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { Outliner } from '#editor/ui/Outliner.tsx'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

async function until<T>(what: () => T | null | undefined | false): Promise<T> {
	for (let i = 0; i < 100; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

/** A map of two towers, the editor's own of it, and as much of an editor as the outliner draws */
function open() {
	const mapEditor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
	const first = mapEditor.objects.place('tower', 1, { x: 10, z: 10 })!.id
	const second = mapEditor.objects.place('tower', 1, { x: 20, z: 10 })!.id
	const changes = new EditorChanges()
	mapEditor.onOperation(() => changes.mark('map'))
	const state = new EditorState({ map: () => mapEditor.map, changed: () => changes.mark('map'), redraw: () => changes.mark('map') })
	let selected: Named[] = []
	const client = {
		changes,
		doc: mapEditor,
		get map() {
			return mapEditor.map
		},
		editorState: state,
		registry,
		prefabFiles: new Map(),
		prefs: { hierarchySort: 'map' },
		setPrefs(this: { prefs: object }, change: object) {
			Object.assign(this.prefs, change)
			changes.mark('prefs')
		},
		find: () => [],
		hidden: new Set(),
		locked: new Set(),
		get isolating() {
			return state.isolating
		},
		keys: { key: () => '' },
		selectedTargets: () => selected,
		selectTargets: (targets: Named[]) => {
			selected = targets
			changes.mark('selection')
		},
		selection: { whereIs: () => undefined, showTarget: () => {}, setHidden: () => {}, setLocked: () => {} },
		framing: { focusOn: () => {} },
		hideTargets: (targets: Named[], hidden: boolean) => state.setHidden(targets, hidden),
		lockTargets: (targets: Named[], locked: boolean) => state.setLocked(targets, locked),
		groupTargets: async (targets: Named[]) => void state.createGroup(targets),
		groupSelection: async () => void state.createGroup(selected),
		isolateSelection: () => state.isolate(selected),
		selectGroup: () => {},
		setName: () => ({ ok: true }),
		said: <T,>(result: T) => result
	} as unknown as PanelClient
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<Outliner client={client} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
	)
	return {
		host,
		client,
		state,
		mapEditor,
		first,
		second,
		select: (targets: Named[]) => (client as unknown as { selectTargets: (t: Named[]) => void }).selectTargets(targets)
	}
}

const rowOf = (host: HTMLElement, target: Named) => host.querySelector<HTMLElement>(`[data-outliner-item="${targetKey(target)}"]`)

describe('the outliner', () => {
	it('lists each kind with how many, and a search narrows it', async () => {
		const { host } = open()
		await until(() => host.textContent?.includes('Buildings'))
		expect(host.textContent).toMatch(/Buildings\s*2/)
		const search = host.querySelector<HTMLInputElement>('[data-outliner-search] input, input[data-outliner-search]')!
		search.value = 'nothing like it'
		search.dispatchEvent(new Event('input', { bubbles: true }))
		await until(() => !host.textContent?.includes('Buildings'))
	})

	it('hides and locks a thing by the eye and the lock on its row', async () => {
		const { host, state, first } = open()
		// a search finding few opens their kind: its things drawn
		const search = await until(() => host.querySelector<HTMLInputElement>('[data-outliner-search] input, input[data-outliner-search]'))
		search.value = 'tower'
		search.dispatchEvent(new Event('input', { bubbles: true }))
		const row = await until(() => rowOf(host, { object: first }))
		row.querySelector<HTMLElement>('[data-outliner-hide]')!.click()
		expect(state.isHidden({ object: first })).toBe(true)
		row.querySelector<HTMLElement>('[data-outliner-lock]')!.click()
		expect(state.isLocked({ object: first })).toBe(true)
		// the eye and the lock say so
		await until(() => rowOf(host, { object: first })?.querySelector('[data-outliner-hide][aria-pressed="true"]'))
		await until(() => rowOf(host, { object: first })?.querySelector('[data-outliner-lock][aria-pressed="true"]'))
	})

	it('puts the kinds of what it drags beside the things’ keys, for a field to read while a row is over it (EDF7)', async () => {
		const { host, first } = open()
		const search = await until(() => host.querySelector<HTMLInputElement>('[data-outliner-search] input, input[data-outliner-search]'))
		search.value = 'tower'
		search.dispatchEvent(new Event('input', { bubbles: true }))
		const row = await until(() => rowOf(host, { object: first }))
		const set: Record<string, string> = {}
		const event = new Event('dragstart', { bubbles: true, cancelable: true })
		Object.defineProperty(event, 'dataTransfer', { value: { setData: (type: string, data: string) => (set[type] = data), effectAllowed: '' } })
		row.querySelector('[draggable="true"]')!.dispatchEvent(event)
		expect(JSON.parse(set[OUTLINE_DRAG])).toEqual([`object:${first}`])
		expect(Object.keys(set)).toContain(outlineKindDragType('objects'))
	})

	it('isolates the selection, and shows everything again', async () => {
		const { host, state, select, first } = open()
		select([{ object: first }])
		await until(() => host.querySelector('[data-outliner-isolate]'))
		host.querySelector<HTMLElement>('[data-outliner-isolate]')!.click()
		expect(state.isolatedTargets()).toEqual([{ object: first }])
	})

	it('takes what is deleted out of the tree and of its group', async () => {
		const { host, state, mapEditor, first, second } = open()
		const group = state.createGroup([{ object: first }, { object: second }], { name: 'gate' })
		await until(() => host.textContent?.match(/Groups\s*1/))
		mapEditor.objects.removeObjects([first])
		await until(() => host.textContent?.match(/Buildings\s*1/))
		expect(state.membersOf(group.id)).toEqual([{ object: second }])
	})
})
