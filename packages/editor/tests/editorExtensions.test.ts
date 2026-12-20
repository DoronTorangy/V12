/**
 * An extension of the editor (editor-panels F1): everything it brings goes into the editor's registries together, and
 * comes out of them together, the editor's own put back as they were; one of the same id takes the place of the
 * earlier, and a setup that fails is said and leaves the rest
 */
import { Project } from '#editor/editor/project'
import { type LogEntry, rootLogger } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { Actions } from '@v12-engine/client'
import { EDITOR_ACTIONS, EDITOR_PANELS } from '#editor/editor/actions'
import { EditorBus } from '#editor/editor/bus'
import type { EditorClient } from '#editor/editor/EditorClient'
import { defineEditorExtension, EditorExtensions, ExtensionRegistry } from '#editor/editor/extensions'
import { EditorInspector } from '#editor/editor/inspector'
import { EditorKinds } from '#editor/editor/kinds'
import { EditorLayouts } from '#editor/editor/layout'
import { EditorMenus } from '#editor/editor/menus'
import { EditorPanels } from '#editor/editor/panels'
import { EditorSearch } from '#editor/editor/search'
import { EditorTools, type ToolHost } from '#editor/editor/tools/index'

const stops: (() => void)[] = []
afterEach(() => void stops.splice(0).forEach((stop) => stop()))
function logged() {
	const entries: LogEntry[] = []
	stops.push(rootLogger.to((entry) => void entries.push(entry)))
	return entries
}

/** An editor of the registries alone, as they are in the editor */
function fakeEditor() {
	const bus = new EditorBus()
	let themes: { id: string; label: string; tokens: object }[] = []
	const made: string[] = []
	const editor = {
		game: 'td',
		project: new Project(),
		bus,
		changes: { mark: () => {} },
		icons: {} as Record<string, unknown>,
		setIcon(name: string, icon: unknown) {
			editor.icons[name] = icon
		},
		get themes() {
			return themes
		},
		addTheme(theme: (typeof themes)[number]) {
			themes = [...themes.filter((each) => each.id !== theme.id), theme]
		},
		removeTheme(id: string) {
			themes = themes.filter((each) => each.id !== id)
		},
		tool: { picked: { kind: 'select' } as { kind: string; id?: string } },
		setTool(tool: { kind: string }) {
			editor.tool.picked = tool
		},
		panels: new EditorPanels(EDITOR_PANELS, () => {}, bus),
		tools: new EditorTools(undefined),
		kinds: new EditorKinds(),
		menus: new EditorMenus(),
		search: new EditorSearch([]),
		inspector: new EditorInspector(),
		layouts: new EditorLayouts(),
		keys: new Actions(EDITOR_ACTIONS),
		made
	}
	editor.tools.attach(editor as unknown as ToolHost)
	return editor
}

const waves = defineEditorExtension({
	id: 'td.waves',
	panels: [{ id: 'td.waves', name: 'Waves', mount: () => {} }],
	tools: [{ id: 'td.spawn', name: 'Spawn', make: () => ({ cursor: 'target', dispose: () => void 0 }) }],
	kinds: [{ id: 'td.spawner', name: 'Spawner' }],
	icons: { 'td.wave': '<svg/>', save: '<svg id="our save"/>' },
	themes: [{ id: 'td-dusk', label: 'Dusk', tokens: {} }],
	layouts: [{ id: 'td.waves', name: 'Waves', docked: ['td.waves'] }],
	menus: [
		{ id: 'map', label: 'Map', items: [{ id: 'td.waves', label: 'Waves', run: () => {} }] },
		{ id: 'td', label: 'Tower defense', items: [] }
	],
	search: [{ id: 'td.waves', name: 'Waves', entries: () => [] }],
	inspector: [{ id: 'td.wave', title: 'The wave' }],
	actions: {
		add: [{ id: 'td.next', label: 'The next wave', group: 'The tower defense', default: ['KeyN'], run: () => {} }],
		hide: ['file.new'],
		change: { save: { label: 'Keep it' } }
	}
})

describe('editor.extensions', () => {
	it('puts everything of an extension in, and takes all of it out, the editor’s own as they were', () => {
		const editor = fakeEditor()
		const extensions = new EditorExtensions(editor as unknown as EditorClient)
		const order = () => editor.keys.list().map((action) => action.id)
		const before = order()
		const saveLabel = editor.keys.def('save')?.label
		const takeAway = extensions.add(waves)
		expect(extensions.list()).toEqual([waves])
		expect(editor.panels.has('td.waves')).toBe(true)
		expect(editor.tools.has('td.spawn')).toBe(true)
		expect(editor.kinds.list().map((kind) => kind.id)).toEqual(['td.spawner'])
		expect(editor.icons).toMatchObject({ 'td.wave': '<svg/>', save: '<svg id="our save"/>' })
		expect(editor.themes.map((theme) => theme.id)).toEqual(['td-dusk'])
		expect(editor.layouts.get('td.waves')).toBeDefined()
		expect(editor.menus.list().some((menu) => menu.id === 'td')).toBe(true)
		expect(editor.menus.items('map', editor as unknown as EditorClient).some((line) => line.id === 'td.waves')).toBe(true)
		expect(editor.search.sources().some((source) => source.id === 'td.waves')).toBe(true)
		expect(editor.inspector.list().map((section) => section.id)).toEqual(['td.wave'])
		expect(order()[0]).toBe('td.next')
		expect(order()).not.toContain('file.new')
		expect(editor.keys.def('save')?.label).toBe('Keep it')

		takeAway()
		expect(extensions.list()).toEqual([])
		expect(editor.panels.has('td.waves')).toBe(false)
		expect(editor.tools.list()).toEqual([])
		expect(editor.kinds.list()).toEqual([])
		expect(editor.icons).toEqual({})
		expect(editor.themes).toEqual([])
		expect(editor.layouts.list()).toEqual([])
		expect(editor.menus.list().some((menu) => menu.id === 'td')).toBe(false)
		expect(editor.menus.items('map', editor as unknown as EditorClient).some((line) => line.id === 'td.waves')).toBe(false)
		expect(editor.search.sources().some((source) => source.id === 'td.waves')).toBe(false)
		expect(editor.inspector.list()).toEqual([])
		// the editor's actions where they were, as they were
		expect(order()).toEqual(before)
		expect(editor.keys.def('save')?.label).toBe(saveLabel)
	})

	it('runs its setup once everything is in, and its undoing first as it goes', () => {
		const editor = fakeEditor()
		const extensions = new EditorExtensions(editor as unknown as EditorClient)
		const said: string[] = []
		extensions.add({
			id: 'td.setup',
			panels: [{ id: 'td.preview', mount: () => {} }],
			setup(given) {
				said.push(`setup with ${given.panels.has('td.preview')}`)
				return () => said.push(`undone with ${given.panels.has('td.preview')}`)
			}
		})
		extensions.remove('td.setup')
		expect(said).toEqual(['setup with true', 'undone with true'])
		expect(editor.panels.has('td.preview')).toBe(false)
	})

	it('has one of each id, the later in the place of the earlier, said in the Console; a setup that throws leaves the rest', () => {
		const entries = logged()
		const editor = fakeEditor()
		const extensions = new EditorExtensions(editor as unknown as EditorClient)
		extensions.add({ id: 'td', panels: [{ id: 'td.one', mount: () => {} }] })
		extensions.add({
			id: 'td',
			panels: [{ id: 'td.two', mount: () => {} }],
			setup: () => {
				throw new Error('no waves file')
			}
		})
		expect(editor.panels.has('td.one')).toBe(false)
		expect(editor.panels.has('td.two')).toBe(true)
		expect(extensions.list()).toHaveLength(1)
		expect(entries.map((entry) => `${entry.level} ${entry.message}`)).toEqual([
			'warn the extension td was there already: the one added later is in its place',
			'error the extension td failed in its setup: no waves file'
		])
	})
})

describe('editor.tools', () => {
	it('makes a tool as it is added, takes it apart as it goes, and lets go of it where it was picked', () => {
		const editor = fakeEditor()
		const made: string[] = []
		const remove = editor.tools.add({
			id: 'td.road',
			name: 'Road',
			make: () => (made.push('made'), { cursor: 'target', dispose: () => void made.push('taken apart') })
		})
		expect(editor.tools.tool('td.road')).toBeDefined()
		editor.setTool({ kind: 'custom', id: 'td.road' } as never)
		remove()
		expect(made).toEqual(['made', 'taken apart'])
		expect(editor.tool.picked).toEqual({ kind: 'select' })
		expect(editor.tools.tool('td.road')).toBeUndefined()
	})
})

describe('a new version of an extension (hot reload, editor-panels F2)', () => {
	it('is put in the place of the one before in every editor that has it: an open panel stays, a picked tool stays picked', () => {
		const entries = logged()
		const editor = fakeEditor()
		// the page's versions of extensions: a module of them run again as it was saved hands them on
		const registry = new ExtensionRegistry()
		const extensions = new EditorExtensions(editor as unknown as EditorClient, registry)
		const said: string[] = []
		const removed: string[] = []
		editor.panels.attach({
			open: () => {},
			close: () => {},
			panel: () => undefined,
			added: (def) => void said.push(`drawn ${def.name}`),
			removed: (id) => void removed.push(id)
		})
		const version = (name: string) =>
			defineEditorExtension({
				id: 'test.hot',
				panels: [{ id: 'test.hot', name, mount: () => {} }],
				tools: [{ id: 'test.hot', name, make: () => ({ cursor: 'target', dispose: () => void said.push(`${name}'s tool gone`) }) }],
				...(name === 'one' && { kinds: [{ id: 'test.old', name: 'Old' }] }),
				setup: () => () => void said.push(`${name} undone`)
			})
		const first = version('one')
		extensions.add(first)
		editor.setTool({ kind: 'custom', id: 'test.hot' } as never)
		said.length = 0
		// the module run again: what it exports of an id the editors know is a new version; the rest is nothing to them
		registry.module({ hot: version('two'), other: { id: 'nothing.known' }, count: 3 })
		expect(extensions.get('test.hot')?.panels?.[0]?.name).toBe('two')
		expect(said).toEqual(['one undone', "one's tool gone", 'drawn two'])
		// the panel and the tool are in the place of the old ones, not taken out; what the new one has not is gone
		expect(removed).toEqual([])
		expect(editor.tool.picked).toEqual({ kind: 'custom', id: 'test.hot' })
		expect(editor.kinds.list()).toEqual([])
		expect(entries.map((entry) => entry.message)).toEqual(['a new version of the extension test.hot'])
		// an editor opened since, with the extension as its options had it, has the last version
		const other = new EditorExtensions(fakeEditor() as unknown as EditorClient, registry)
		other.add(first)
		expect(other.get('test.hot')?.panels?.[0]?.name).toBe('two')
		extensions.dispose()
		other.dispose()
	})
})
