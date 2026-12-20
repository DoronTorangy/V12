/**
 * The commands (ED4): Ctrl+Shift+P opens the search with `>` typed, what the editor does alone, from wherever the
 * keyboard is, typing in a field too; opened from a panel, the panel's own come first (its actions, its open and
 * close, its content), and the keyboard is given back to it before what is picked is done. With a game played here,
 * the key pauses it, as it did
 */
import { afterEach, describe, expect, it } from 'vitest'
import { Actions } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { CommandPalette } from '#editor/ui/CommandPalette.tsx'
import { EditorSearch } from '#editor/editor/search'
import { editorActionsOf } from '#editor/editor/actions'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type FoundEntry, panelOwns, searchEntries } from '#editor/editor/search'
import { ShellState } from '#editor/editor/shell'

afterEach(() => document.body.replaceChildren())

async function until<T>(what: () => T | null | undefined | false, wait = 3000): Promise<T> {
	for (let i = 0; i < wait / 10; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

const key = (code: string, held: Partial<Record<'ctrl' | 'shift', boolean>> = {}) =>
	({ code, key: '', ctrlKey: !!held.ctrl, altKey: false, shiftKey: !!held.shift, metaKey: false, repeat: false }) as KeyboardEvent

const entry = (source: string, id: string, label: string): FoundEntry => ({ source, id, label, kind: 'Action', run: () => {} })

/** As much of an editor as the commands ask of it: its shell, a game played here or not, and its actions */
function editor(playState = 'stopped') {
	const paused: string[] = []
	const made = {
		shellState: new ShellState(),
		playState,
		plays: { pausePlay: () => void paused.push('pause') },
		changes: { mark: () => undefined },
		panels: { actionsOf: (id: string) => ({ open: `open-${id}`, toggle: `toggle-${id}` }) }
	}
	const keys = new Actions<EditorClient>(editorActionsOf({}))
	keys.context = made as unknown as EditorClient
	return { client: Object.assign(made, { keys }) as unknown as EditorClient & { shellState: ShellState }, keys, paused }
}

/** A panel of the dock, as the editor draws it (`data-panel-root`), with a field in it that has the keyboard */
function panel(id: string): HTMLInputElement {
	const root = document.createElement('div')
	root.dataset.panelRoot = id
	root.tabIndex = -1
	const field = document.createElement('input')
	root.append(field)
	document.body.append(root)
	field.focus()
	return field
}

describe('the commands', () => {
	it('open on Ctrl+Shift+P with > typed, from the panel the keyboard is in, and close on it again', () => {
		const { client, keys } = editor()
		const field = panel('cinematic')
		expect(keys.keyDown(key('KeyP', { ctrl: true, shift: true }))).toBe(true)
		expect(client.shellState.paletteOpen).toBe(true)
		expect(client.shellState.paletteQuery).toBe('>')
		expect(client.shellState.palettePanel).toBe('cinematic')
		expect(client.shellState.paletteFrom).toBe(field)
		keys.keyDown(key('KeyP', { ctrl: true, shift: true }))
		expect(client.shellState.paletteOpen).toBe(false)
		// closed, what it was opened with goes: the bar's field opens it plain
		expect(client.shellState.palettePanel).toBeUndefined()
		expect(client.shellState.paletteQuery).toBe('')
		field.parentElement!.remove()
	})

	it('are from nowhere in particular outside a panel; Ctrl+K opens the search plain', () => {
		const { client, keys } = editor()
		;(document.activeElement as HTMLElement | null)?.blur()
		keys.keyDown(key('KeyK', { ctrl: true }))
		expect(client.shellState.paletteOpen).toBe(true)
		expect(client.shellState.paletteQuery).toBe('')
		expect(client.shellState.palettePanel).toBeUndefined()
	})

	it('give the key to the pause of a game played here', () => {
		const { client, keys, paused } = editor('running')
		keys.keyDown(key('KeyP', { ctrl: true, shift: true }))
		expect(paused).toEqual(['pause'])
		expect(client.shellState.paletteOpen).toBe(false)
	})

	it('put the panel’s own first: its actions, its open and close, its content', () => {
		const { client } = editor()
		const found = [
			entry('actions', 'save', 'Save the map'),
			entry('actions', 'cinematic.split', 'Split the clip at the playhead'),
			entry('actions', 'undo', 'Undo'),
			entry('actions', 'toggle-cinematic', 'Open or close Cinematic'),
			entry('panel:cinematic', 'intro', 'Intro'),
			entry('panel:fx', 'fire', 'Fire')
		]
		const first = panelOwns(client, 'cinematic')
		const prefixes = { '>': 'actions' }
		const labels = (list: FoundEntry[]) => list.map((each) => each.label)
		expect(labels(searchEntries(found, '>', { prefixes, first }))).toEqual([
			'Split the clip at the playhead',
			'Open or close Cinematic',
			'Save the map',
			'Undo'
		])
		// words: what has them, the panel's before the rest
		expect(labels(searchEntries(found, '>the', { prefixes, first }))).toEqual(['Split the clip at the playhead', 'Save the map'])
		expect(labels(searchEntries(found, 'fire intro', { first }))).toEqual([])
		const any = labels(searchEntries(found, 'i', { first }))
		expect(new Set(any.slice(0, 3))).toEqual(new Set(['Intro', 'Split the clip at the playhead', 'Open or close Cinematic']))
		expect(any.at(-1)).toBe('Fire')
		// from no panel, as before
		expect(labels(searchEntries(found, '>', { prefixes }))).toEqual([
			'Save the map',
			'Split the clip at the playhead',
			'Undo',
			'Open or close Cinematic'
		])
	})

	it('show the panel’s first, and give the keyboard back to it before what is picked is done', async () => {
		const { client } = editor()
		const field = panel('cinematic')
		let had: Element | null = null
		const actions = [
			entry('actions', 'save', 'Save the map'),
			{ ...entry('actions', 'cinematic.split', 'Split the clip at the playhead'), run: () => void (had = document.activeElement) }
		]
		Object.assign(client, { search: new EditorSearch([{ id: 'actions', name: 'What the editor does', prefix: '>', entries: () => actions }]) })
		client.shellState.openPalette('>')
		const host = document.createElement('div')
		document.body.append(host)
		const dispose = render(host, () => <CommandPalette client={client} open={client.shellState.paletteOpen} />, {})
		const lines = await until(() => {
			const found = [...document.querySelectorAll('[data-search-palette] [data-part="item"]')]
			return found.length === 2 && found
		})
		expect(lines.map((line) => line.textContent)).toEqual([
			expect.stringContaining('Split the clip at the playhead'),
			expect.stringContaining('Save the map')
		])
		;(lines[0] as HTMLElement).click()
		await until(() => had)
		expect(had).toBe(field)
		expect(client.shellState.paletteOpen).toBe(false)
		dispose()
	})
})
