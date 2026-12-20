/**
 * The editor's bus (editor-panels B1): events with data between the panels and from the editor. A listener that
 * throws is said in the Console and the rest are still told; what a panel registers goes with it; and the editor's
 * `map.changed` says which parts of the map a step of the history changed
 */
import { createMap, createRegistry, type Rules, type LogEntry, rootLogger } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorBus, MAP_SECTIONS, type MapChange, mapChangeOf } from '#editor/editor/bus'
import type { EditorClient } from '#editor/editor/EditorClient'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorPanels, PanelHandle } from '#editor/editor/panels'

declare module '../src/editor/bus' {
	interface EditorEvents {
		'test.picked': { wave: number }
		'test.ping': void
	}
}

/** What the log said while a test ran */
function logged() {
	const entries: LogEntry[] = []
	const stop = rootLogger.to((entry) => void entries.push(entry))
	stops.push(stop)
	return entries
}
const stops: (() => void)[] = []
afterEach(() => void stops.splice(0).forEach((stop) => stop()))

describe('editor.bus', () => {
	it('tells whoever listens, in the order they came, and once means once', () => {
		const bus = new EditorBus()
		const heard: string[] = []
		const stop = bus.on('test.picked', ({ wave }) => heard.push(`a${wave}`))
		bus.once('test.picked', ({ wave }) => heard.push(`once${wave}`))
		bus.on('test.picked', ({ wave }) => heard.push(`b${wave}`))
		bus.emit('test.picked', { wave: 1 })
		bus.emit('test.picked', { wave: 2 })
		stop()
		bus.emit('test.picked', { wave: 3 })
		// an event with nothing to say
		bus.on('test.ping', () => heard.push('ping'))
		bus.emit('test.ping')
		expect(heard).toEqual(['a1', 'once1', 'b1', 'a2', 'b2', 'b3', 'ping'])
	})

	it('says a listener that throws in the Console, and the others are still told', () => {
		const entries = logged()
		const bus = new EditorBus()
		const heard: number[] = []
		bus.on('test.picked', () => {
			throw new Error('no such wave')
		})
		bus.on('test.picked', ({ wave }) => heard.push(wave))
		bus.emit('test.picked', { wave: 4 })
		expect(heard).toEqual([4])
		expect(entries.filter((entry) => entry.level === 'error').map((entry) => entry.message)).toEqual(['what listens to test.picked failed'])
		expect(entries[0]!.fields).toMatchObject({ event: 'test.picked', error: { message: 'no such wave' } })
	})

	it('knows whether anything listens, and tells as the first comes and the last goes', () => {
		const bus = new EditorBus()
		const told: boolean[] = []
		const stopWatching = bus.whenListened('play.tick', (listened) => told.push(listened))
		expect(bus.listens('play.tick')).toBe(false)
		const a = bus.on('play.tick', () => {})
		const b = bus.on('play.tick', () => {})
		a()
		expect(bus.listens('play.tick')).toBe(true)
		b()
		expect(bus.listens('play.tick')).toBe(false)
		expect(told).toEqual([true, false])
		// one that comes while something listens already is told at once (and the first watcher, of the listener)
		bus.on('play.tick', () => {})
		bus.whenListened('play.tick', (listened) => told.push(listened))
		expect(told).toEqual([true, false, true, true])
		stopWatching()
		// a listener that stops itself as it is told, and another told after it
		const heard: string[] = []
		const self = bus.on('test.ping', () => {
			self()
			heard.push('self')
		})
		bus.on('test.ping', () => heard.push('after'))
		bus.emit('test.ping')
		bus.emit('test.ping')
		expect(heard).toEqual(['self', 'after', 'after'])
	})
})

describe('panel.on', () => {
	const bus = new EditorBus()
	const editor = { game: 'td', changes: { mark: () => {} }, bus, panels: new EditorPanels([], () => {}, bus) } as unknown as EditorClient
	const dock = { focus: () => {}, close: () => {}, retitle: () => {} }

	it('hears of the bus as long as the panel is open, says who failed, and says as it opens and closes', () => {
		const entries = logged()
		const heard: string[] = []
		bus.on('panel.closed', ({ id }) => heard.push(`closed ${id}`))
		const panel = new PanelHandle({ id: 'td.waves', name: 'Waves' }, editor, dock)
		panel.on('test.picked', ({ wave }) => heard.push(`wave ${wave}`))
		const stop = panel.on('test.ping', () => heard.push('ping'))
		panel.on('test.ping', () => {
			throw new Error('nothing to ping')
		})
		bus.emit('test.picked', { wave: 1 })
		stop()
		bus.emit('test.ping')
		expect(entries.map((entry) => entry.message)).toEqual(['the Waves panel failed in its listener to test.ping: nothing to ping'])
		panel.dispose()
		bus.emit('test.picked', { wave: 2 })
		bus.emit('test.ping')
		expect(heard).toEqual(['wave 1', 'closed td.waves'])
		expect(bus.listens('test.picked')).toBe(false)
		// a panel closed hears nothing more
		expect(panel.on('test.picked', () => heard.push('late'))).toBeTypeOf('function')
		bus.emit('test.picked', { wave: 3 })
		expect(heard).toHaveLength(2)
	})
})

describe('map.changed', () => {
	const game: Rules = {
		id: 'test',
		name: 'Test',
		units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 420 }, sight: 8 }],
		abilities: []
	}
	const editorFor = () => new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(game))
	const parts = (change: MapChange) => [...change.parts].join(' ')

	it('says which parts of the map each step of the history changed, as it is done, taken back and done again', () => {
		const editor = editorFor()
		const changes: MapChange[] = []
		const stop = editor.onOperation((operation, how) => changes.push(mapChangeOf(operation, how)))

		const placed = editor.objects.place('footman', 1, { x: 10, z: 10 })!
		expect(changes.at(-1)).toMatchObject({ name: 'Place Footman', how: 'done', whole: false, layers: [] })
		expect(parts(changes.at(-1)!)).toBe('objects')
		expect(changes.at(-1)!.operation.items.objects![0]!.after?.id).toBe(placed.id)

		editor.brushes.beginStroke('raise', { x: 5, z: 5 }, { radius: 2, strength: 10, tile: 1, scatter: '', looks: [], variance: 0 })
		editor.brushes.continueStroke({ x: 6, z: 5 }, 0.5)
		editor.brushes.endStroke()
		expect(parts(changes.at(-1)!)).toBe('layers')
		expect(changes.at(-1)!.layers).toEqual(['ground'])

		editor.look.addLight({ x: 3, z: 3 })
		expect(parts(changes.at(-1)!)).toBe('lights')
		editor.look.setEnvironment({ light: { ...editor.map.environment?.light, intensity: 0.5 } as never })
		expect(parts(changes.at(-1)!)).toBe('environment')
		editor.info.setData('towers', 3)
		expect(parts(changes.at(-1)!)).toBe('fields')
		editor.ground.setBounds({ x: 2, z: 2, width: 20, depth: 20 })
		expect(parts(changes.at(-1)!)).toBe('meta')

		editor.undo()
		expect(changes.at(-1)).toMatchObject({ how: 'undone', name: changes.at(-2)!.name })
		expect(parts(changes.at(-1)!)).toBe('meta')
		editor.redo()
		expect(changes.at(-1)!.how).toBe('redone')

		// a change being made, put back: said too, as the map is as it was
		editor.begin('Move it')
		editor.objects.moveObjects([{ id: placed.id, x: 12, z: 12 }])
		editor.cancel()
		expect(changes.at(-1)).toMatchObject({ how: 'cancelled', name: 'Move it' })
		expect(parts(changes.at(-1)!)).toBe('objects')
		expect(editor.map.objects.find((object) => object.id === placed.id)).toMatchObject({ x: 10, z: 10 })

		// all of it at once
		editor.ground.resize({ left: 4, right: 0, top: 0, bottom: 0 })
		expect(changes.at(-1)).toMatchObject({ whole: true })
		expect(changes.at(-1)!.parts.size).toBe(MAP_SECTIONS.length)

		const count = changes.length
		stop()
		editor.objects.place('footman', 1, { x: 20, z: 20 })
		expect(changes).toHaveLength(count)
	})

	it('goes on when what watches the history throws, and the step is still kept', () => {
		const entries = logged()
		const editor = editorFor()
		editor.onOperation(() => {
			throw new Error('a panel in trouble')
		})
		expect(editor.objects.place('footman', 1, { x: 10, z: 10 })).not.toBeNull()
		expect(editor.canUndo).toBe(true)
		expect(entries.map((entry) => entry.message)).toEqual(['what watches the history failed'])
	})
})

describe('a panel that fails (editor-panels F3)', () => {
	const bus = new EditorBus()
	const editor = { game: 'td', changes: { mark: () => {} }, bus, panels: new EditorPanels([], () => {}, bus) } as unknown as EditorClient

	it('says where it failed to the dock and the Console, and what it started is still taken away', async () => {
		const entries = logged()
		const shown: { id: string; where: string; message: string }[] = []
		const dock = {
			focus: () => {},
			close: () => {},
			retitle: () => {},
			failed: (id: string, failure: { where: string; message: string }) => shown.push({ id, ...failure })
		}
		const panel = new PanelHandle({ id: 'td.waves', name: 'Waves' }, editor, dock)
		expect(await panel.run('listing the files', Promise.resolve(4))).toBe(4)
		expect(await panel.run('listing the files', Promise.reject(new Error('no files')))).toBeUndefined()
		expect(panel.guard('mount', () => 3)).toBe(3)
		expect(
			panel.guard('mount', () => {
				throw new Error('no waves')
			})
		).toBeUndefined()
		panel.onShown(() => {
			throw new Error('not now')
		})
		let closed = 0
		panel.onClose(() => closed++)
		panel.onClose(() => {
			throw new Error('cannot close')
		})
		panel.show(true)
		panel.dispose()
		expect(closed).toBe(1)
		expect(shown.map((each) => [each.id, each.where, each.message])).toEqual([
			['td.waves', 'listing the files', 'no files'],
			['td.waves', 'mount', 'no waves'],
			['td.waves', 'listener to onShown', 'not now'],
			['td.waves', 'listener to onShown', 'not now']
		])
		// closed by then: the last is said in the Console alone
		expect(entries.map((entry) => entry.fields?.panel)).toEqual(['td.waves', 'td.waves', 'td.waves', 'td.waves', 'td.waves'])
		expect(entries.at(-1)!.message).toMatch(/onClose: cannot close/)
	})
})
