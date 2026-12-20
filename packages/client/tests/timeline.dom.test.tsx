/**
 * The kit's Timeline (E2E plan AN0): lanes given as data drawn as keys and clips, a ruler with its markers and its in and
 * out, the playhead; what the pointer does said as edits that are data (selected, moved, trimmed, a box, scrubbed, added,
 * called off by Escape), landing on what is near; the keys as actions a host registers; the sort that fits its time to its
 * width; nothing dragged of one read only
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import {
	createTimelineDrag,
	render,
	Timeline,
	timelineActionEdit,
	timelineActions,
	type TimelineEdit,
	type TimelineLane
} from '@v12-engine/client/kit'
import { snapTime, type TimelineSelection } from '@v12-engine/client'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const LANES: TimelineLane[] = [
	{ id: 'a', items: [{ at: 1 }, { at: 2, label: 'a clip', for: 2, color: '#123456' }] },
	{ id: 'b', items: [{ at: 5, for: 1, label: 'beyond' }] },
	{ id: 'held', locked: true, items: [{ at: 1, for: 1, label: 'held' }] }
]
const PPS = 100

function pointer(type: string, x: number, y: number, more: PointerEventInit = {}) {
	const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
	return new Made(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, ...more })
}

/** Pixels on the page of a time and a row, where the timeline's content lies at the page's corner */
const xOf = (seconds: number) => 10 + seconds * PPS
const yOf = (row: number) => 28 + row * 30 + 15

function open(options: { readOnly?: boolean; fits?: boolean } = {}) {
	const edits: TimelineEdit[] = []
	const [selection, setSelection] = createSignal<TimelineSelection>({ items: [], markers: [] })
	const [playhead, setPlayhead] = createSignal(0)
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => (
				<Timeline
					lanes={LANES}
					span={10}
					{...(!options.fits && { pps: PPS })}
					readOnly={options.readOnly}
					markers={[
						{ at: 3, name: 'three' },
						{ at: 6, name: 'six', kind: 'section' }
					]}
					playhead={playhead()}
					inOut={{ from: 1, to: 2, on: true }}
					selection={selection()}
					onEdit={(edit) => {
						edits.push(edit)
						if (edit.kind === 'select' && edit.selection !== 'all') setSelection(edit.selection)
						if (edit.kind === 'seek') setPlayhead(edit.at)
					}}
					data-my-timeline
				/>
			),
			{}
		)
	)
	const of = (kind: TimelineEdit['kind']) => edits.filter((edit) => edit.kind === kind)
	const item = (lane: string, index: number) => host.querySelector<HTMLElement>(`[data-item][data-lane="${lane}"][data-index="${index}"]`)!
	return { host, edits, of, item, selection, playhead }
}

describe('the kit’s Timeline', () => {
	it('draws lanes as keys and clips, the ruler, its markers, the in and out, and the playhead', () => {
		const { host, item } = open()
		expect(host.querySelector('[data-my-timeline]')).not.toBeNull()
		expect(host.querySelectorAll('[data-lane-row]')).toHaveLength(3)
		expect(item('a', 0).textContent).toBe('')
		expect(item('a', 0).style.left).toBe(`${xOf(1)}px`)
		expect(item('a', 1).textContent).toContain('a clip')
		expect(item('a', 1).style.width).toBe('200px')
		expect(item('a', 1).querySelectorAll('[data-edge]')).toHaveLength(2)
		expect([...host.querySelectorAll('[data-marker]')].map((marker) => marker.textContent)).toEqual(['three', '§ six'])
		expect(host.querySelector('[data-loop]')!.getAttribute('data-loop')).toBe('on')
		expect(host.querySelector<HTMLElement>('[data-playhead]')!.style.left).toBe('10px')
		// the ruler's ticks, their time said on the big ones
		expect(host.querySelector('[data-ruler]')!.textContent).toContain('1s')
	})

	it('says a press on an item as a selection, and a drag as a move in phases, landing on what is near', () => {
		const { item, of, selection } = open()
		const clip = item('a', 1)
		clip.dispatchEvent(pointer('pointerdown', xOf(2.5), yOf(0)))
		expect(selection().items).toEqual([{ lane: 'a', index: 1 }])
		expect(of('move').at(-1)).toMatchObject({ phase: 'start', copy: false })
		// (less than a click's few pixels: not moved yet)
		window.dispatchEvent(pointer('pointermove', xOf(2.5) + 1, yOf(0)))
		expect(of('move')).toHaveLength(1)
		// 0.98 seconds on: its start lands on the marker at 3, a whole second on
		window.dispatchEvent(pointer('pointermove', xOf(3.48), yOf(0)))
		const live = of('move').at(-1) as Extract<TimelineEdit, { kind: 'move' }>
		expect(live.phase).toBe('live')
		expect(live.dt).toBeCloseTo(1, 9)
		// with Ctrl or ⌘ held, where the pointer is
		window.dispatchEvent(pointer('pointermove', xOf(3.48), yOf(0), { ctrlKey: true }))
		expect((of('move').at(-1) as { dt: number }).dt).toBeCloseTo(0.98, 9)
		// a lane down, by the row under the pointer
		window.dispatchEvent(pointer('pointermove', xOf(3.03), yOf(1)))
		expect((of('move').at(-1) as { lanes: number }).lanes).toBe(1)
		window.dispatchEvent(pointer('pointerup', xOf(3.03), yOf(1)))
		expect(of('move').at(-1)).toMatchObject({ phase: 'done', ref: { lane: 'a', index: 1 } })
	})

	it('trims a clip by an edge, called off by Escape', () => {
		const { item, of } = open()
		const edge = item('a', 1).querySelector('[data-edge="end"]')!
		edge.dispatchEvent(pointer('pointerdown', xOf(4), yOf(0)))
		window.dispatchEvent(pointer('pointermove', xOf(4.5), yOf(0)))
		expect(of('trim').at(-1)).toMatchObject({ phase: 'live', edge: 'end', to: 4.5, ref: { lane: 'a', index: 1 } })
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
		expect(of('trim').at(-1)).toMatchObject({ phase: 'cancel' })
		// let go of: nothing more
		const told = of('trim').length
		window.dispatchEvent(pointer('pointerup', xOf(4.5), yOf(0)))
		expect(of('trim')).toHaveLength(told)
	})

	it('draws a box that selects what it goes over, leaves a locked lane, and selects nothing on a click on nothing', () => {
		const { host, of, selection } = open()
		const rows = host.querySelector('[data-lane-row="a"]')!
		rows.dispatchEvent(pointer('pointerdown', xOf(0.2), yOf(0)))
		window.dispatchEvent(pointer('pointermove', xOf(1.5), yOf(2)))
		expect(selection().items).toEqual([{ lane: 'a', index: 0 }])
		window.dispatchEvent(pointer('pointerup', xOf(1.5), yOf(2)))
		rows.dispatchEvent(pointer('pointerdown', xOf(0.2), yOf(0)))
		window.dispatchEvent(pointer('pointerup', xOf(0.2), yOf(0)))
		expect(of('select').at(-1)).toEqual({ kind: 'select', selection: { items: [], markers: [] } })
	})

	it('does not drag what is on a locked lane', () => {
		const { item, of } = open()
		item('held', 0).dispatchEvent(pointer('pointerdown', xOf(1.5), yOf(2)))
		window.dispatchEvent(pointer('pointermove', xOf(2.5), yOf(2)))
		window.dispatchEvent(pointer('pointerup', xOf(2.5), yOf(2)))
		expect(of('move')).toEqual([])
	})

	it('scrubs on the ruler, landing on a marker; adds by a double-click on a lane, not a locked one', () => {
		const { host, of, playhead } = open()
		host.querySelector('[data-ruler]')!.dispatchEvent(pointer('pointerdown', xOf(3.02), 5))
		expect(playhead()).toBe(3)
		window.dispatchEvent(pointer('pointermove', xOf(4.2), 5))
		expect(playhead()).toBeCloseTo(4.2)
		window.dispatchEvent(pointer('pointerup', xOf(4.2), 5))
		const lane = host.querySelector('[data-lane-row="b"]')!
		lane.dispatchEvent(new MouseEvent('dblclick', { clientX: xOf(7), clientY: yOf(1), bubbles: true }))
		expect(of('add').at(-1)).toEqual({ kind: 'add', lane: 'b', at: 7 })
		const told = of('add').length
		host.querySelector('[data-lane-row="held"]')!.dispatchEvent(new MouseEvent('dblclick', { clientX: xOf(7), clientY: yOf(2), bubbles: true }))
		expect(of('add')).toHaveLength(told)
	})

	it('copies with Alt, the copy said as it starts, called off where it did not move', () => {
		const { item, of } = open()
		item('a', 1).dispatchEvent(pointer('pointerdown', xOf(2.5), yOf(0), { altKey: true }))
		expect(of('move').at(-1)).toMatchObject({ phase: 'start', copy: true })
		window.dispatchEvent(pointer('pointerup', xOf(2.5), yOf(0)))
		expect(of('move').at(-1)).toMatchObject({ phase: 'cancel', copy: true })
	})

	it('fits its time to its width where it has no zoom, its parts placed by shares; read only, nothing is dragged', () => {
		const { host, item, edits } = open({ fits: true, readOnly: true })
		expect(host.querySelector('[data-ruler]')).toBeNull()
		expect(item('b', 0).style.left).toBe('50%')
		expect(host.querySelector<HTMLElement>('[data-playhead]')!.style.left).toContain('calc(')
		item('b', 0).dispatchEvent(pointer('pointerdown', 50, 5))
		window.dispatchEvent(pointer('pointermove', 80, 5))
		window.dispatchEvent(pointer('pointerup', 80, 5))
		expect(edits).toEqual([])
	})

	it('gives a host its keys as actions, the edit of each data', () => {
		const actions = timelineActions((key) => [`Control+${key}`, `Meta+${key}`], { fit: 'Fit my thing' })
		expect(actions.find((action) => action.id === 'fit')!.label).toBe('Fit my thing')
		expect(actions.find((action) => action.id === 'select-all')!.keys).toEqual(['Control+KeyA', 'Meta+KeyA'])
		const selection = { items: [{ lane: 'a', index: 0 }], markers: [] }
		const now = { playhead: 2, selection }
		expect(timelineActionEdit('split', now)).toEqual({ kind: 'split', at: 2 })
		expect(timelineActionEdit('delete', now)).toEqual({ kind: 'remove', selection })
		expect(timelineActionEdit('select-all', now)).toEqual({ kind: 'select', selection: 'all' })
		expect(timelineActionEdit('deselect', now)).toEqual({ kind: 'select', selection: { items: [], markers: [] } })
		expect(timelineActionEdit('zoom-in', now)).toEqual({ kind: 'zoom', by: 1.25 })
		expect(timelineActionEdit('fit', now)).toEqual({ kind: 'fit' })
	})

	it('runs its drag over any adapter, picking only as it is let go where a host asks, a dead zone before an edge trims', () => {
		const said: TimelineEdit[] = []
		const drag = createTimelineDrag(
			{
				pps: () => 10,
				rows: () => [{ lane: '0', top: 0, height: 1 }],
				laneIndex: Number,
				selection: () => ({ items: [], markers: [] }),
				span: () => ({ at: 1, end: 3 }),
				markerAt: () => 0,
				targets: () => [],
				markerTimes: () => [],
				inBox: () => ({ items: [], markers: [] }),
				edit: (edit) => void said.push(edit)
			},
			{ pick: 'release', trimFrom: 3 }
		)
		const ref = { lane: '0', index: 0 }
		drag.press({ x: 10, y: 0, free: true }, { on: 'item', ref, edge: 'end' })
		drag.move({ x: 12, y: 0, free: true })
		expect(said.filter((edit) => edit.kind === 'trim' && edit.phase === 'live')).toEqual([])
		drag.release()
		expect(said.at(-1)).toEqual({ kind: 'select', selection: { items: [ref], markers: [] } })
		said.length = 0
		drag.press({ x: 10, y: 0, free: true }, { on: 'item', ref, edge: 'end' })
		drag.move({ x: 20, y: 0, free: true })
		expect(said.at(-1)).toMatchObject({ kind: 'trim', phase: 'live', dt: 1 })
		drag.release()
		expect(said.at(-1)).toMatchObject({ kind: 'trim', phase: 'done' })
		expect(said.some((edit) => edit.kind === 'select')).toBe(false)
	})

	it('lands a time on a target near, else on a second, else on a frame (the arithmetic it goes by)', () => {
		expect(snapTime(2.98, [1, 3], 100)).toBe(3)
		expect(snapTime(4.01, [1, 3], 100)).toBe(4)
		expect(snapTime(4.5, [1, 3], 100, { fps: 10 })).toBe(4.5)
		expect(snapTime(4.513, [1, 3], 100, { free: true })).toBe(4.513)
	})
})
