/**
 * The editor's dock as state (D10): which panel is where, pinned or over the scene, on which rail and in what order,
 * the layout kept and those kept by name, with no dock drawn. A host of the test's own stands in for `dockview-core`:
 * panels docked by side, a tab in front of each side's group, floating ones apart
 */
import { pageRuntime } from '@v12-engine/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type DockClient, type DockHost, DockModel } from '#editor/editor/dock'
import { EditorLayouts, type DockSide } from '#editor/editor/layout'
import { EditorPanels } from '#editor/editor/panels'

const KEY = 'editor-layout:dock-test'

/** A dock of the test's own: what is docked by side, in order, the one in front of each side, and what floats */
function fakeHost() {
	const docked: { id: string; side: DockSide }[] = [{ id: 'scene', side: 'left' }]
	const front = new Map<DockSide, string>()
	const floating = new Set<string>()
	const leaving = new Set<string>()
	const told: string[] = []
	const host: DockHost = {
		ids: () => [...docked.map((each) => each.id), ...floating].filter((id) => !leaving.has(id)),
		where(id) {
			if (floating.has(id)) return 'floating'
			const at = docked.find((each) => each.id === id)
			if (!at) return undefined
			return id === 'scene' || front.get(at.side) === id ? 'open' : 'behind'
		},
		leaving: (id) => leaving.has(id),
		comeBack: (id) => void leaving.delete(id),
		dock(id, side, slide) {
			told.push(`dock ${id} ${side}${slide ? ' sliding' : ''}`)
			docked.push({ id, side })
			front.set(side, id)
		},
		undock(id, animated) {
			told.push(`undock ${id}${animated ? ' sliding' : ''}`)
			const at = docked.findIndex((each) => each.id === id)
			if (at >= 0) {
				const { side } = docked[at]
				docked.splice(at, 1)
				if (front.get(side) === id) {
					const next = [...docked].reverse().find((each) => each.side === side && each.id !== 'scene')
					if (next) front.set(side, next.id)
					else front.delete(side)
				}
			}
			floating.delete(id)
		},
		activate(id) {
			// (the scene is a group of its own)
			const at = docked.find((each) => each.id === id && id !== 'scene')
			if (at) front.set(at.side, id)
		},
		float(id) {
			host.undock(id, false)
			floating.add(id)
		},
		save: () => ({ docked: docked.map((each) => ({ ...each })), floating: [...floating] }),
		restore(saved) {
			const dock = saved as { docked?: { id: string; side: DockSide }[]; floating?: string[] }
			if (!dock.docked?.some((each) => each.id === 'scene')) return false
			docked.splice(0, docked.length, ...dock.docked)
			floating.clear()
			for (const id of dock.floating ?? []) floating.add(id)
			front.clear()
			for (const each of docked) if (each.id !== 'scene') front.set(each.side, each.id)
			return true
		},
		clear() {
			docked.splice(0, docked.length, { id: 'scene', side: 'left' })
			front.clear()
			floating.clear()
		},
		shown: () => void told.push('shown')
	}
	return { host, told, leaving }
}

/** The editor, as far as the dock asks: its panels (a few on each rail, the drawer's over the scene), its layouts */
function editorish(startLayout?: DockClient['startLayout']) {
	let touched = 0
	const said: string[] = []
	const panels = new EditorPanels([], () => {})
	for (const [id, side] of [
		['hierarchy', 'left'],
		['terrain', 'left'],
		['inspector', 'right'],
		['look', 'right'],
		['content', 'bottom'],
		['history', 'bottom']
	] as const)
		panels.add({ id, name: id, side })
	panels.add({ id: 'played', name: 'Played', side: 'right', when: 'play' })
	const client = {
		panels,
		runtime: pageRuntime,
		played: undefined,
		startLayout,
		layouts: new EditorLayouts(),
		say: (words: string) => void said.push(words),
		changes: { mark: () => void touched++ }
	} as DockClient
	return { client, said, touched: () => touched }
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('the dock as state', () => {
	it('opens a panel docked at its side, or over the scene for the drawer, and closes it', () => {
		const { client } = editorish()
		const { host, told } = fakeHost()
		const dock = new DockModel(client, KEY)
		// nothing drawn yet: nothing opens
		dock.open('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('closed')
		dock.attach(host)
		expect(dock.panels()).toEqual(['scene'])

		dock.open('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('open')
		expect(told).toContain('dock hierarchy left sliding')
		// another of its rail is a tab beside it: the first behind
		dock.open('terrain')
		expect(dock.stateOf('hierarchy')).toBe('behind')
		dock.toggle('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('open')
		dock.toggle('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('closed')
		expect(told).toContain('undock hierarchy sliding')

		// the drawer's open over the scene, one a side
		dock.open('content')
		expect(dock.stateOf('content')).toBe('over')
		dock.open('history')
		expect(dock.stateOf('history')).toBe('over')
		expect(dock.stateOf('content')).toBe('closed')
		expect(dock.over()).toEqual({ bottom: 'history' })
		// going back to the scene puts it away
		expect(dock.clearOver()).toBe(true)
		expect(dock.clearOver()).toBe(false)
		expect(dock.panels()).toEqual(['scene', 'terrain'])
	})

	it('pins a panel into the layout or unpins it over the scene, now too when it is open', () => {
		const { client } = editorish()
		const { host } = fakeHost()
		const dock = new DockModel(client, KEY)
		dock.attach(host)
		expect(dock.pinned('content')).toBe(false)
		dock.open('content')
		dock.pin('content', true)
		expect(dock.stateOf('content')).toBe('open')
		expect(dock.pinned('content')).toBe(true)
		dock.pin('content', false)
		expect(dock.stateOf('content')).toBe('over')
		// asked to open over the scene once, whatever its pin
		dock.close('content')
		dock.open('inspector', { over: true })
		expect(dock.stateOf('inspector')).toBe('over')
		expect(dock.pinned('inspector')).toBe(true)
	})

	it('floats a panel on its own, out of the layout or out from over the scene', () => {
		const { client } = editorish()
		const { host } = fakeHost()
		const dock = new DockModel(client, KEY)
		dock.attach(host)
		dock.open('inspector')
		dock.float('inspector')
		expect(dock.stateOf('inspector')).toBe('floating')
		dock.open('history')
		dock.float('history')
		expect(dock.stateOf('history')).toBe('floating')
		expect(dock.over()).toEqual({})
	})

	it('moves an icon to another rail, open there at once, and in an order of its own on its rail', () => {
		const { client } = editorish()
		const { host, told } = fakeHost()
		const dock = new DockModel(client, KEY)
		dock.attach(host)
		dock.open('hierarchy')
		dock.move('hierarchy', 'right')
		expect(dock.sideOf('hierarchy')).toBe('right')
		expect(dock.stateOf('hierarchy')).toBe('open')
		expect(told).toContain('dock hierarchy right sliding')
		// before another of that rail
		dock.move('look', 'right', 'inspector')
		const right = dock
			.all()
			.map((def) => def.id)
			.filter((id) => dock.sideOf(id) === 'right')
		expect(right.indexOf('look')).toBeLessThan(right.indexOf('inspector'))
		expect((dock.layout() as { order?: string[] }).order).toBeDefined()
		// a panel dragged to another side follows on its rail, without being opened again
		expect(dock.movedTo('terrain', 'bottom')).toBe(true)
		expect(dock.movedTo('terrain', 'bottom')).toBe(false)
		expect(dock.sideOf('terrain')).toBe('bottom')
	})

	it('puts a side away and brings back what it put away, or the first of its rail', () => {
		const { client } = editorish()
		const { host } = fakeHost()
		const dock = new DockModel(client, KEY)
		dock.attach(host)
		expect(dock.sideOpen('left')).toBe(false)
		dock.toggleSide('left')
		expect(dock.stateOf('hierarchy')).toBe('open')
		dock.open('terrain')
		dock.toggleSide('left')
		expect(dock.sideOpen('left')).toBe(false)
		dock.toggleSide('left')
		expect(dock.stateOf('hierarchy')).not.toBe('closed')
		expect(dock.stateOf('terrain')).toBe('open')
	})

	it('keeps the layout as it changes, and puts the kept one in place when it is drawn again', () => {
		const first = editorish()
		const dock = new DockModel(first.client, KEY)
		dock.attach(fakeHost().host)
		dock.open('inspector')
		dock.pin('content', true)
		dock.setSize('left', 333)
		dock.changed()
		const kept = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => key.endsWith(KEY))!)!)
		expect(kept).toEqual(dock.layout())
		expect(kept.modes).toEqual({ content: 'docked' })
		expect(kept.sizes.left).toBe(333)

		// another time
		const again = new DockModel(editorish().client, KEY)
		again.attach(fakeHost().host)
		expect(again.stateOf('inspector')).toBe('open')
		expect(again.pinned('content')).toBe(true)
		expect(again.sizes().left).toBe(333)
		expect(again.layout()).toEqual(dock.layout())
	})

	it('starts with the game’s layout, resets to it, and keeps layouts by name', () => {
		const { client, said } = editorish('objects')
		const dock = new DockModel(client, KEY)
		dock.attach(fakeHost().host)
		expect(dock.stateOf('hierarchy')).toBe('open')
		expect(dock.stateOf('inspector')).toBe('open')
		dock.close('hierarchy')
		dock.layouts.save('  mine ')
		expect(said.at(-1)).toContain('"mine"')
		dock.reset()
		expect(dock.stateOf('hierarchy')).toBe('open')
		expect(dock.layouts.list().map((layout) => layout.id)).toEqual(['scene', 'terrain', 'objects', 'own:mine'])
		dock.layouts.use('own:mine')
		expect(dock.stateOf('hierarchy')).toBe('closed')
		dock.layouts.use('terrain')
		expect(dock.panels()).toEqual(['scene', 'terrain', 'look'])
		dock.layouts.remove('own:mine')
		expect(dock.layouts.list().some((layout) => layout.own)).toBe(false)
		// a layout that cannot be read is the start one
		dock.setLayout({ version: 2, dock: { nothing: true }, sides: {}, modes: {} })
		expect(dock.stateOf('inspector')).toBe('open')
	})

	it('does what it does handed on alone, as a game hands on `editor.dock.open`', () => {
		const { client } = editorish()
		const dock = new DockModel(client, KEY)
		dock.attach(fakeHost().host)
		const { open, stateOf, add, remove } = dock
		open('hierarchy')
		expect(stateOf('hierarchy')).toBe('open')
		const takeAway = add({ id: 'own', name: 'Own', side: 'left' })
		expect(client.panels.has('own')).toBe(true)
		takeAway()
		remove('terrain')
		expect(client.panels.has('terrain')).toBe(false)
	})

	it('forgets a panel taken away, and opens no panel that is not for now', () => {
		const { client } = editorish()
		const dock = new DockModel(client, KEY)
		dock.attach(fakeHost().host)
		dock.move('inspector', 'left')
		dock.open('inspector')
		dock.forget('inspector')
		expect(dock.stateOf('inspector')).toBe('closed')
		expect(dock.sideOf('inspector')).toBe('right')
		// one of Play here's, while the map is edited
		dock.open('played')
		expect(dock.stateOf('played')).toBe('closed')
	})

	it('closes the panels of Play here as it stops, and opens those that were open as it starts again (the spec editorPanelPlay’s)', () => {
		const { client } = editorish()
		const dock = new DockModel(client, KEY)
		dock.attach(fakeHost().host)
		const playing = (on: boolean) => Object.assign(client, { played: on ? {} : undefined })
		dock.open('inspector')
		playing(true)
		dock.playChanged()
		dock.open('played')
		expect(dock.stateOf('played')).toBe('open')
		expect(dock.playOpen()).toEqual(['played'])
		// stopped: kept for next time, closed at once; the map's own stay
		playing(false)
		const kept = dock.playOpen()
		dock.playChanged()
		expect(dock.stateOf('played')).toBe('closed')
		expect(dock.stateOf('inspector')).toBe('open')
		// started again: open by itself
		playing(true)
		dock.playChanged(kept)
		expect(dock.stateOf('played')).toBe('open')
		// one that is not of Play here is not opened by it
		playing(false)
		dock.playChanged()
		playing(true)
		dock.playChanged(['history'])
		expect(dock.stateOf('history')).toBe('closed')
	})

	it('slides a panel back in that was sliding out, and asks what draws it of nothing before it is there', () => {
		const { client } = editorish()
		const { host, leaving } = fakeHost()
		const dock = new DockModel(client, KEY)
		expect(dock.panels()).toEqual([])
		expect(dock.layout()).toMatchObject({ dock: {} })
		dock.attach(host)
		dock.open('hierarchy')
		leaving.add('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('closed')
		dock.open('hierarchy')
		expect(dock.stateOf('hierarchy')).toBe('open')
	})
})
