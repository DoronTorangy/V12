import { createSignal } from 'solid-js'
import { isSelected, snapTime, type TimelineRef, type TimelineSelection, toggleSelection } from '#client/client/timelineMath'

/*
 * What the pointer does in a timeline (E2E plan AN0, from the Cinematic panel's, design review D18): what is grabbed as
 * it goes down, until it goes up, as a machine of five kinds: items moved (a copy with Alt, landing on what is near), a
 * clip trimmed by an edge, a box drawn to select what it goes over, the playhead scrubbed on the ruler, the view panned
 * with the middle button. No page and no data: it is told where the pointer is, in the timeline's own pixels (from the
 * start of time across, from the top of the rows down, the ruler above 0), and what it went down on; it reads what is
 * there through an adapter (`TimelineItems`) and says what is to be done as edits, which are data (`TimelineEdit`)
 */

/**
 * How far a drag has come, in the edits that follow it: as it starts, as it goes (shown, not yet kept), as it is let go
 * of (kept), or called off (what it did put back)
 *
 * @beta
 */
export type TimelineEditPhase = 'start' | 'live' | 'done' | 'cancel'

/**
 * What a timeline asks of what it shows, as data: what its host does with each is the host's. `move` and `trim` come in
 * phases, the rest at once
 *
 * @beta
 */
export type TimelineEdit =
	| { kind: 'select'; selection: TimelineSelection | 'all' }
	| { kind: 'seek'; at: number }
	/** What is selected, `dt` seconds on from where it was and `lanes` rows down; `ref` the one grabbed; `copy`: a copy, the original staying */
	| { kind: 'move'; phase: TimelineEditPhase; selection: TimelineSelection; ref?: TimelineRef; dt: number; lanes: number; copy: boolean }
	/** A clip's edge at the time `to` (landed on what is near), `dt` seconds from where the pointer pressed it */
	| { kind: 'trim'; phase: TimelineEditPhase; ref: TimelineRef; edge: 'start' | 'end'; to: number; dt: number }
	| { kind: 'split'; at: number }
	| { kind: 'add'; lane: string; at: number }
	| { kind: 'remove'; selection: TimelineSelection }
	| { kind: 'zoom'; by: number }
	| { kind: 'fit' }

/**
 * A lane's row as a timeline lays it out, in its pixels from the top of the rows; `lanes`: the lanes it stands for where
 * a group is folded into it
 *
 * @beta
 */
export interface TimelineRowLayout {
	/** The id of the lane the row is for */
	lane: string
	/** Where the row starts, in pixels from the top of the rows */
	top: number
	/** How tall the row is, in pixels */
	height: number
	/** The ids of the lanes a folded group stands for in this row; none for a lane drawn on its own */
	lanes?: readonly string[]
}

/**
 * What a timeline's drag reads of what it shows, and where it says what is to be done
 *
 * @beta
 */
export interface TimelineItems {
	/** Whether there is anything to drag at all */
	active?(): boolean
	/** Pixels a second */
	pps(): number
	/** Frames a second, for what lands between seconds */
	fps?(): number
	/** The lanes' rows as laid out now, top to bottom */
	rows(): readonly TimelineRowLayout[]
	/** Where a lane is among the lanes, for the rows a drag goes down */
	laneIndex(lane: string): number
	/** The items selected now */
	selection(): TimelineSelection
	/** Where an item starts and ends, `row` the row it was grabbed on (a folded group's stands for several); none where it is gone */
	span(ref: TimelineRef, row: TimelineRowLayout): { at: number; end: number } | undefined
	/** Where a marker is */
	markerAt(index: number): number
	/** Whether what is on a lane stays where it is */
	locked?(lane: string): boolean
	/** The times something dragged lands on (sorted), but what `except` names */
	targets(except?: TimelineSelection): readonly number[]
	/** The times the playhead lands on (sorted): the markers' */
	markerTimes(): readonly number[]
	/** What a box selects: between two times, on these lanes, the markers when it went over the ruler */
	inBox(box: { from: number; to: number; lanes: string[]; markers: boolean }): TimelineSelection
	/** Does what the timeline asks */
	edit(edit: TimelineEdit): void
}

/**
 * How a timeline's drag goes where a host wants other than the Cinematic panel's way
 *
 * @beta
 */
export interface TimelineDragOptions {
	/** When what is pressed is selected: as it goes down (the default), or only as it is let go of without having moved (and then alone) */
	pick?: 'press' | 'release'
	/** Pixels an edge is dragged before it trims: none by default */
	trimFrom?: number
}

/**
 * What is grabbed in a timeline, as the pointer goes down, until it goes up
 *
 * @beta
 */
export type TimelineDrag =
	| {
			kind: 'move'
			x: number
			y: number
			selection: TimelineSelection
			copy: boolean
			at: number
			end: number
			targets: readonly number[]
			moved: boolean
			picked?: TimelineRef
	  }
	| { kind: 'trim'; x: number; ref: TimelineRef; edge: 'start' | 'end'; targets: readonly number[]; moved: boolean }
	| { kind: 'box'; x: number; y: number; to: { x: number; y: number }; base: TimelineSelection; add: boolean; moved: boolean }
	| { kind: 'scrub' }
	| { kind: 'pan'; x: number; left: number }

/**
 * Where the pointer is, in the timeline's own pixels (`x` from the start of time, `y` from the top of the rows, the
 * ruler above 0), and the keys held
 *
 * @beta
 */
export interface TimelinePointer {
	/** Pixels from the start of time */
	x: number
	/** Pixels from the top of the rows: the ruler is above 0 */
	y: number
	/** Shift: adds to what is selected, or takes away */
	shift?: boolean
	/** Alt: what is moved is a copy */
	alt?: boolean
	/** Ctrl or ⌘: lands anywhere, not on what is near */
	free?: boolean
}

/**
 * What the pointer went down on in a timeline: a marker on the ruler, the ruler, an item of a lane (by an edge of it),
 * or the rows where there is nothing
 *
 * @beta
 */
export type TimelinePress =
	{ on: 'marker'; index: number } | { on: 'ruler' } | { on: 'item'; ref: TimelineRef; edge?: 'start' | 'end' } | { on: 'rows' }

const NOTHING: TimelineSelection = { items: [], markers: [] }

/**
 * A timeline's drag over an adapter of what it shows
 *
 * @beta
 */
export function createTimelineDrag(items: TimelineItems, options: TimelineDragOptions = {}) {
	const { pps, fps, rows, selection, edit } = items
	const pickOnRelease = options.pick === 'release'
	const select = (picked: TimelineSelection) => edit({ kind: 'select', selection: picked })
	let drag: TimelineDrag | undefined
	const [box, setBox] = createSignal<{ x: number; y: number; width: number; height: number }>()
	const rowAt = (y: number) => rows().find((row) => y >= row.top && y < row.top + row.height)
	/** Which of the lanes is under a height of the timeline: the first above them all, the last below */
	const laneIndexAt = (y: number) => {
		const all = rows()
		if (!all.length) return 0
		const row = rowAt(y) ?? (y < all[0].top ? all[0] : all[all.length - 1])
		return items.laneIndex(row.lane)
	}

	/** Items grabbed to move: what is selected, or a copy of it with Alt (the original staying), from where it was */
	const startMove = (pointer: TimelinePointer, picked: TimelineSelection, at: number, end: number, ref?: TimelineRef) => {
		const copy = !!pointer.alt
		// (the copy made first: what it lands on is near the copy, and not what is copied, which stays)
		edit({ kind: 'move', phase: 'start', selection: picked, ...(ref && { ref }), dt: 0, lanes: 0, copy })
		drag = { kind: 'move', x: pointer.x, y: pointer.y, selection: picked, copy, at, end, targets: items.targets(picked), moved: false, picked: ref }
	}

	/** The pointer's main button down on the timeline: what it grabs. Nothing with nothing to drag */
	const press = (pointer: TimelinePointer, at: TimelinePress) => {
		if (items.active && !items.active()) return
		// the ruler: the playhead goes where it is pressed, and follows; a marker is grabbed
		if (at.on === 'marker') {
			const picked = pointer.shift
				? toggleSelection(selection(), { items: [], markers: [at.index] })
				: selection().markers.includes(at.index)
					? selection()
					: { items: [], markers: [at.index] }
			select(picked)
			const time = items.markerAt(at.index)
			startMove(pointer, picked, time, time)
			return
		}
		if (at.on === 'ruler') {
			drag = { kind: 'scrub' }
			edit({ kind: 'seek', at: snapTime(pointer.x / pps(), items.markerTimes(), pps(), { free: pointer.free }) })
			return
		}
		const row = rowAt(pointer.y)
		if (at.on === 'item' && row && !items.locked?.(at.ref.lane)) {
			const { ref } = at
			const span = items.span(ref, row)
			if (!span) return
			const alone = { items: [ref], markers: [] }
			if (at.edge) {
				if (!pickOnRelease) select(alone)
				edit({ kind: 'trim', phase: 'start', ref, edge: at.edge, to: at.edge === 'end' ? span.end : span.at, dt: 0 })
				drag = { kind: 'trim', x: pointer.x, ref, edge: at.edge, targets: items.targets(alone), moved: false }
				return
			}
			if (pickOnRelease) return startMove(pointer, alone, span.at, span.end, ref)
			const picked = pointer.shift ? toggleSelection(selection(), alone) : isSelected(selection(), ref) ? selection() : alone
			select(picked)
			if (isSelected(picked, ref)) startMove(pointer, picked, span.at, span.end, ref)
			return
		}
		// nothing there (or what is on a locked lane): a box is drawn from here, to select what it goes over
		drag = { kind: 'box', x: pointer.x, y: pointer.y, to: { x: pointer.x, y: pointer.y }, base: selection(), add: !!pointer.shift, moved: false }
	}

	/** The middle button down: the view panned, from where it is scrolled to (`left`), as the pointer goes across (`clientX`) */
	const pan = (clientX: number, left: number) => {
		drag = { kind: 'pan', x: clientX, left }
	}

	/**
	 * The pointer moved: what is grabbed follows. Where the view is panned to, while it is (`clientX` the pointer across
	 * the page, as `pan` was told)
	 */
	const move = (pointer: TimelinePointer, clientX = 0): number | undefined => {
		if (!drag) return undefined
		const free = !!pointer.free
		const point = { x: pointer.x, y: pointer.y }
		const rate = fps?.()
		const landing = { free, ...(rate !== undefined && { fps: rate }) }
		if (drag.kind === 'pan') return Math.max(0, drag.left - (clientX - drag.x))
		if (drag.kind === 'scrub') return void edit({ kind: 'seek', at: snapTime(point.x / pps(), items.markerTimes(), pps(), { free }) })
		if (drag.kind === 'move') {
			if (!drag.moved && Math.hypot(point.x - drag.x, point.y - drag.y) < 3) return undefined
			drag.moved = true
			const shift = (point.x - drag.x) / pps()
			// the grabbed one's start, or its end, whichever comes nearer something to land on
			const start = snapTime(drag.at + shift, drag.targets, pps(), landing)
			const end = snapTime(drag.end + shift, drag.targets, pps(), landing)
			const dt = Math.abs(end - (drag.end + shift)) < Math.abs(start - (drag.at + shift)) && drag.end !== drag.at ? end - drag.end : start - drag.at
			// by the rows under the pointer as they are (folded short, a lane of its own taller), not as high as one
			const lanes = laneIndexAt(point.y) - laneIndexAt(drag.y)
			edit({ kind: 'move', phase: 'live', selection: drag.selection, ...(drag.picked && { ref: drag.picked }), dt, lanes, copy: drag.copy })
			return undefined
		}
		if (drag.kind === 'trim') {
			if (!drag.moved && Math.abs(point.x - drag.x) < (options.trimFrom ?? 0)) return undefined
			drag.moved = true
			const to = snapTime(point.x / pps(), drag.targets, pps(), landing)
			edit({ kind: 'trim', phase: 'live', ref: drag.ref, edge: drag.edge, to, dt: (point.x - drag.x) / pps() })
			return undefined
		}
		// the box: what it goes over selected, live
		drag.moved ||= Math.hypot(point.x - drag.x, point.y - drag.y) > 3
		if (!drag.moved) return undefined
		drag.to = point
		const top = Math.min(drag.y, point.y)
		const bottom = Math.max(drag.y, point.y)
		setBox({ x: Math.min(drag.x, point.x), y: top, width: Math.abs(point.x - drag.x), height: bottom - top })
		const over = rows()
			.filter((row) => row.top + row.height > top && row.top < bottom)
			// a group folded away: every lane of it
			.flatMap((row) => row.lanes ?? [row.lane])
		const found = items.inBox({ from: drag.x / pps(), to: point.x / pps(), lanes: [...over], markers: top < 0 })
		select(drag.add ? toggleSelection(drag.base, found) : found)
		return undefined
	}

	const moveEdit = (was: Extract<TimelineDrag, { kind: 'move' }>, phase: TimelineEditPhase): TimelineEdit => ({
		kind: 'move',
		phase,
		selection: was.selection,
		...(was.picked && { ref: was.picked }),
		dt: 0,
		lanes: 0,
		copy: was.copy
	})
	const trimEdit = (was: Extract<TimelineDrag, { kind: 'trim' }>, phase: TimelineEditPhase): TimelineEdit => ({
		kind: 'trim',
		phase,
		ref: was.ref,
		edge: was.edge,
		to: 0,
		dt: 0
	})
	/** A press let go of or called off where it went nowhere, where what was pressed is selected only then */
	const pickedAtLast = (was: TimelineDrag) => {
		if (!pickOnRelease) return
		const ref = was.kind === 'move' ? was.picked : was.kind === 'trim' ? was.ref : undefined
		if (ref && 'moved' in was && !was.moved) select({ items: [ref], markers: [] })
	}

	/** The pointer up: what was moved or trimmed kept; a click that moved nothing, what it says */
	const release = (shift = false) => {
		const was = drag
		drag = undefined
		setBox(undefined)
		if (!was) return
		if (was.kind === 'move') {
			if (was.moved) edit(moveEdit(was, 'done'))
			else if (was.copy) edit(moveEdit(was, 'cancel'))
			else if (pickOnRelease) pickedAtLast(was)
			// a click on one of several selected, not dragged: it alone is selected
			else if (was.picked && !shift && selection().items.length + selection().markers.length > 1) select({ items: [was.picked], markers: [] })
			return
		}
		if (was.kind === 'trim') {
			if (was.moved) edit(trimEdit(was, 'done'))
			else pickedAtLast(was)
			return
		}
		// a click on nothing: nothing selected
		if (was.kind === 'box' && !was.moved && !was.add) select(NOTHING)
	}

	/** The drag let go of with nothing kept (Escape, a cancelled pointer): what it moved or trimmed back as it was */
	const cancel = () => {
		const was = drag
		drag = undefined
		setBox(undefined)
		if (!was) return
		if (was.kind === 'move') {
			if (was.moved || was.copy) edit(moveEdit(was, 'cancel'))
			else pickedAtLast(was)
		} else if (was.kind === 'trim') {
			if (was.moved) edit(trimEdit(was, 'cancel'))
			else pickedAtLast(was)
		} else if (was.kind === 'box') select(was.base)
	}

	/** A double-click on nothing, on a lane that is not locked: a new item there, landing on what is near */
	const add = (pointer: TimelinePointer) => {
		const row = rowAt(pointer.y)
		if (!row || items.locked?.(row.lane)) return
		edit({ kind: 'add', lane: row.lane, at: snapTime(pointer.x / pps(), items.targets(), pps(), { free: pointer.free }) })
	}

	return {
		press,
		pan,
		add,
		move,
		release,
		cancel,
		/** The box being drawn, in the timeline's pixels: none while none is */
		box,
		/** What is grabbed now: its kind, or none */
		grabbed: () => drag?.kind
	}
}

/**
 * A timeline's drag (`createTimelineDrag`)
 *
 * @beta
 */
export type TimelineDragMachine = ReturnType<typeof createTimelineDrag>

/**
 * A key a timeline's host may register, by the action's id: the host says what it is called and when it counts
 *
 * @beta
 */
export interface TimelineAction {
	/** Which of the timeline's actions the key does */
	id: 'split' | 'delete' | 'select-all' | 'deselect' | 'zoom-in' | 'zoom-out' | 'fit'
	/** What the action is called, for the host's list of keys */
	label: string
	/** The keys (`KeyboardEvent.code`) that do it */
	keys: string[]
	/** Whether holding the key repeats the action */
	repeat?: boolean
}

/**
 * The keys of a timeline, for a host to register as its actions (it says how Ctrl or ⌘ is written with `command`, and
 * `labels` what it calls them where it has its own words). What each asks is `timelineActionEdit`'s
 *
 * @beta
 */
export function timelineActions(command: (key: string) => string[], labels: Partial<Record<TimelineAction['id'], string>> = {}): TimelineAction[] {
	const made: TimelineAction[] = [
		{ id: 'split', label: 'Cut the clips at the playhead in two', keys: ['KeyS'] },
		{ id: 'delete', label: 'Delete what is selected', keys: ['Delete', 'Backspace'] },
		{ id: 'select-all', label: 'Select everything', keys: command('KeyA') },
		{ id: 'deselect', label: 'Select nothing', keys: ['Escape'] },
		{ id: 'zoom-in', label: 'Zoom the timeline in', keys: ['Equal', 'NumpadAdd'], repeat: true },
		{ id: 'zoom-out', label: 'Zoom the timeline out', keys: ['Minus', 'NumpadSubtract'], repeat: true },
		{ id: 'fit', label: 'Fit the whole of it in the timeline', keys: ['Digit0'] }
	]
	return made.map((action) => ({ ...action, label: labels[action.id] ?? action.label }))
}

/**
 * The edit a key of a timeline asks (`timelineActions`), from what is selected and where the playhead is
 *
 * @beta
 */
export function timelineActionEdit(id: TimelineAction['id'], now: { playhead: number; selection: TimelineSelection }): TimelineEdit {
	switch (id) {
		case 'split':
			return { kind: 'split', at: now.playhead }
		case 'delete':
			return { kind: 'remove', selection: now.selection }
		case 'select-all':
			return { kind: 'select', selection: 'all' }
		case 'deselect':
			return { kind: 'select', selection: NOTHING }
		case 'zoom-in':
			return { kind: 'zoom', by: 1.25 }
		case 'zoom-out':
			return { kind: 'zoom', by: 1 / 1.25 }
		case 'fit':
			return { kind: 'fit' }
	}
}
