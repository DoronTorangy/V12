/**
 * The editor's panels (editor-panels A2): there as long as the editor is, with its dock or not. Panels added before
 * the dock are drawn when it is, and those asked to open, opened then
 */
import { describe, expect, it } from 'vitest'
import { EDITOR_ACTIONS, EDITOR_PANELS, panelActions } from '#editor/editor/actions'
import { EditorBus } from '#editor/editor/bus'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type EditorPanelDef, EditorPanels, PanelHandle, type PanelsDrawer, panelFits } from '#editor/editor/panels'
import { panelSearchSource } from '#editor/editor/search'

/** A dock that writes down what it is asked */
function fakeDock() {
	const said: string[] = []
	const drawer: PanelsDrawer = {
		open: (id) => void said.push(`open ${id}`),
		close: (id) => void said.push(`close ${id}`),
		panel: () => undefined,
		added: (def) => void said.push(`added ${def.id}`),
		removed: (id) => void said.push(`removed ${id}`)
	}
	return { said, drawer }
}

describe('editor.panels', () => {
	it('has the editor’s own first, and a game’s after, one of each id', () => {
		let changes = 0
		const panels = new EditorPanels(EDITOR_PANELS, () => changes++)
		expect(panels.list().map((panel) => panel.id)).toEqual(EDITOR_PANELS.map((panel) => panel.id))
		expect(panels.get('inspector')).toMatchObject({ name: 'Inspector', side: 'right', frame: 'bare' })

		const waves: EditorPanelDef = { id: 'td.waves', name: 'Waves', mount: () => {} }
		const takeAway = panels.add(waves)
		expect(panels.list().at(-1)).toBe(waves)
		// one in the place of the editor's own
		const data: EditorPanelDef = { id: 'data', name: 'Our data', mount: () => {} }
		panels.add(data)
		expect(panels.get('data')).toBe(data)
		expect(panels.list().filter((panel) => panel.id === 'data')).toHaveLength(1)

		takeAway()
		expect(panels.has('td.waves')).toBe(false)
		expect(changes).toBe(3)
	})

	it('opens what was asked before the dock was there, once it is; and tells it of panels as they come and go', () => {
		const panels = new EditorPanels(EDITOR_PANELS, () => {})
		panels.add({ id: 'td.waves', mount: () => {} })
		panels.open('td.waves')
		panels.open('history')
		panels.close('history')
		// no such panel: nothing waits for it
		panels.open('nowhere')

		const { said, drawer } = fakeDock()
		panels.attach(drawer)
		expect(said).toEqual(['open td.waves'])

		panels.add({ id: 'td.preview', mount: () => {} })
		panels.remove('td.preview')
		panels.open('look')
		expect(said.slice(1)).toEqual(['added td.preview', 'removed td.preview', 'open look'])

		// the dock gone: what is asked waits again
		panels.attach(undefined)
		panels.open('map')
		expect(said).toHaveLength(4)
	})

	it('hears of what is added and taken away', () => {
		const panels = new EditorPanels([], () => {})
		const heard: string[] = []
		const stop = panels.onAdded((def) => heard.push(`+${def.id}`))
		panels.onRemoved((id) => heard.push(`-${id}`))
		panels.add({ id: 'a', mount: () => {} })
		stop()
		panels.add({ id: 'b', mount: () => {} })
		panels.remove('a')
		panels.remove('a')
		expect(heard).toEqual(['+a', '-a'])
	})

	it('says when a panel is there: while the map is edited, while it is played, or both', () => {
		expect(panelFits({}, { played: undefined })).toBe(true)
		expect(panelFits({ when: 'edit' }, { played: undefined })).toBe(true)
		expect(panelFits({ when: 'play' }, { played: undefined })).toBe(false)
		expect(panelFits({ when: 'play' }, { played: {} as never })).toBe(true)
		expect(panelFits({ when: 'edit' }, { played: {} as never })).toBe(false)
	})
})

describe('the actions of a panel', () => {
	it('are open-<id> and toggle-<id>, the toggle on its key; the editor’s own keep the names they had', () => {
		const panels = new EditorPanels(EDITOR_PANELS, () => {})
		expect(panels.actionsOf('td.waves')).toEqual({ open: 'open-td.waves', toggle: 'toggle-td.waves' })
		expect(panels.actionsOf('map')).toEqual({ open: 'open-map-settings', toggle: 'toggle-map-settings' })
		expect(panels.panelOf('toggle-map-settings')?.id).toBe('map')
		expect(panels.panelOf('open-map')).toBeUndefined()

		const [open, toggle] = panelActions({ id: 'td.waves', name: 'Waves', key: 'Shift+W' })
		expect(open).toMatchObject({ id: 'open-td.waves', label: 'Open Waves', default: [] })
		expect(toggle).toMatchObject({ id: 'toggle-td.waves', label: 'Open or close Waves', default: ['Shift+W'] })
		// every one of the editor's own has both, among its actions
		for (const panel of EDITOR_PANELS) {
			const { open, toggle } = panels.actionsOf(panel.id)
			expect(EDITOR_ACTIONS.some((action) => action.id === open) && EDITOR_ACTIONS.some((action) => action.id === toggle), panel.id).toBe(true)
		}
	})
})

/** A dock whose panels have handles, which offer what their definition says as they open */
function dockWithHandles(panels: EditorPanels, bus: EditorBus) {
	const handles = new Map<string, PanelHandle>()
	const editor = { game: 'td', changes: { mark: () => {} }, bus, panels } as unknown as EditorClient
	const dock = { focus: () => {}, close: () => {}, retitle: () => {} }
	const drawer: PanelsDrawer = {
		open: (id) => {
			const def = panels.get(id)
			if (!def || handles.has(id)) return
			const handle = new PanelHandle(def, editor, dock)
			handles.set(id, handle)
			def.mount?.(null as unknown as HTMLElement, editor, handle)
			panels.opened(handle)
		},
		close: (id) => {
			handles.get(id)?.dispose()
			handles.delete(id)
		},
		panel: (id) => handles.get(id),
		added: () => {},
		removed: (id) => drawer.close(id)
	}
	return drawer
}

describe('what a panel offers the others (B2)', () => {
	it('is there while the panel is open, typed by its id, and whoever waits for the panel has it as it opens', async () => {
		const bus = new EditorBus()
		const panels = new EditorPanels([], () => {}, bus)
		const picked: number[] = []
		panels.add({ id: 'td.waves', mount: (_element, _editor, panel) => panel.provide({ pick: (wave: number) => picked.push(wave) }) })
		const events: string[] = []
		bus.on('panel.opened', ({ id }) => events.push(`opened ${id}`))
		bus.on('panel.closed', ({ id }) => events.push(`closed ${id}`))

		// asked before the dock is there, and opened by it: resolved as the panel is drawn
		const waited = panels.when('td.waves', { open: true })
		expect(panels.api('td.waves')).toBeUndefined()
		panels.attach(dockWithHandles(panels, bus))
		const panel = await waited
		expect(panel.id).toBe('td.waves')
		;(panel.api as { pick(wave: number): void }).pick(3)
		;(panels.api('td.waves') as { pick(wave: number): void }).pick(4)
		expect(picked).toEqual([3, 4])
		// open already: resolved at once
		expect(await panels.when('td.waves')).toBe(panel)

		panels.close('td.waves')
		expect(panels.api('td.waves')).toBeUndefined()
		expect(panel.api).toBeUndefined()
		expect(panel.closed).toBe(true)
		expect(events).toEqual(['opened td.waves', 'closed td.waves'])

		// waits for whoever opens it, without opening it
		let opened = false
		void panels.when('td.waves').then(() => (opened = true))
		await Promise.resolve()
		expect(opened).toBe(false)
		panels.open('td.waves')
		await Promise.resolve()
		expect(opened).toBe(true)
	})

	it('refuses to open a panel there is none of, and lets go of whoever waits for one taken away', async () => {
		const bus = new EditorBus()
		const panels = new EditorPanels([], () => {}, bus)
		panels.attach(dockWithHandles(panels, bus))
		await expect(panels.when('nowhere', { open: true })).rejects.toThrow('There is no panel called nowhere')
		panels.add({ id: 'td.preview', mount: () => {} })
		const waited = panels.when('td.preview')
		panels.remove('td.preview')
		await expect(waited).rejects.toThrow('The panel td.preview was taken away')
	})
})

describe('a panel’s content in the palette (C2)', () => {
	it('reveal opens the panel, brings it to the front and tells it the entry', async () => {
		const bus = new EditorBus()
		const panels = new EditorPanels([], () => {}, bus)
		const heard: string[] = []
		panels.add({ id: 'td.waves', mount: (_element, _editor, panel) => panel.onReveal((id) => heard.push(`shown ${id}`)) })
		const drawer = dockWithHandles(panels, bus)
		panels.attach(drawer)
		await panels.reveal('td.waves', 'wave:3')
		expect(heard).toEqual(['shown wave:3'])
		// open already: told at once
		await panels.reveal('td.waves', 'wave:4')
		expect(heard).toEqual(['shown wave:3', 'shown wave:4'])
		await expect(panels.reveal('nowhere', 'x')).rejects.toThrow('There is no panel called nowhere')
	})

	it('is a source of the search: the panel’s name and icon on each entry, picked, the panel told, then the entry’s own', async () => {
		const bus = new EditorBus()
		const panels = new EditorPanels([], () => {}, bus)
		const heard: string[] = []
		const def: EditorPanelDef = {
			id: 'td.waves',
			name: 'Waves',
			icon: 'td.wave',
			prefix: 'w',
			mount: (_element, _editor, panel) => panel.onReveal((id) => heard.push(`shown ${id}`)),
			search: () => [
				{ id: 'wave:1', label: 'Wave 1', words: 'first' },
				{ id: 'wave:2', label: 'Wave 2', kind: 'Boss wave', icon: 'boss', run: () => void heard.push('its own') }
			]
		}
		panels.add(def)
		panels.attach(dockWithHandles(panels, bus))
		const source = panelSearchSource(def)
		expect(source).toMatchObject({ id: 'panel:td.waves', name: 'Waves', prefix: 'w' })
		const editor = { panels } as unknown as EditorClient
		const entries = await source.entries(editor)
		expect(entries.map(({ id, label, kind, icon, words }) => ({ id, label, kind, icon, words }))).toEqual([
			{ id: 'wave:1', label: 'Wave 1', kind: 'Waves', icon: 'td.wave', words: 'first' },
			{ id: 'wave:2', label: 'Wave 2', kind: 'Boss wave', icon: 'boss', words: undefined }
		])
		await entries[1]!.run(editor)
		expect(heard).toEqual(['shown wave:2', 'its own'])
	})
})
