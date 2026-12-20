import { createSignal, createUniqueId } from 'solid-js'

/*
 * Rows put in another order by dragging them (master plan OC2): the list kit's rows, and any rows a panel draws its own
 * way (a ground's layers, the players, the palette's groups). Each list drags among its own rows only
 */

/**
 * What `createReorder` gives a list: the props of a row it may be dragged by (`row(index)`), where the line it would
 * go is shown (`lineAt(index)`: `'before'`, `'after'`), and the row being dragged
 *
 * @beta
 */
export interface Reorder {
	/** The drag's props of the row at an index, spread on it: dragged by all of it, and dropped on */
	row(index: number): ReorderHandle & ReorderTarget
	/** Of a row dragged by a handle (a row of sliders, of fields): the handle's props… */
	handle(index: number): ReorderHandle
	/** …and the row's, where it is dropped */
	target(index: number): ReorderTarget
	/** Where the row at an index shows the line of where the dragged one would go: before it, after it, or nowhere */
	lineAt(index: number): 'before' | 'after' | undefined
	/** The index of the row being dragged, while one is */
	dragging(): number | undefined
}

/**
 * What a row is dragged by (`Reorder.handle`)
 *
 * @beta
 */
export interface ReorderHandle {
	/** `'true'` while dragging is on, so the browser starts a drag from the row; nothing while reordering is off */
	draggable: 'true' | undefined
	/** Starts the drag of the row, recording which one it is */
	onDragStart: (event: DragEvent) => void
	/** Ends the drag, with a drop or without, and clears the line */
	onDragEnd: () => void
}

/**
 * What a row is dropped on (`Reorder.target`): with where the line is shown (`data-reorder-over`)
 *
 * @beta
 */
export interface ReorderTarget {
	/** Moves the line to the side of the row the pointer is on, while a row of this list is dragged over it */
	onDragOver: (event: DragEvent) => void
	/** Clears the line when the pointer leaves the row */
	onDragLeave: () => void
	/** Drops the dragged row here, telling `onReorder` the index it came from and where it goes */
	onDrop: (event: DragEvent) => void
	/** The row's index in the list, which the drop finds the row by */
	'data-reorder-row': number
	/** Which side of the row the dragged one would go, shown as a line; nothing when it is not over the row */
	'data-reorder-over'?: 'before' | 'after'
}

/**
 * Rows to be put in another order by dragging, each list on its own: `onReorder(from, to)` is told the row dragged and
 * the index it is dropped at (as `ListPanel.onReorder`: the place it then has). Off while `enabled` says not
 *
 * @beta
 */
export function createReorder(options: { onReorder: (from: number, to: number) => void; enabled?: () => boolean }): Reorder {
	// a type of its own per list: a row of one list is not dropped in another
	const type = `application/x-kit-reorder-${createUniqueId().replace(/[^a-z0-9-]/gi, '')}`
	const [dragging, setDragging] = createSignal<number>()
	const [over, setOver] = createSignal<number>()
	const on = () => options.enabled?.() ?? true
	const lineAt = (index: number) => {
		const from = dragging()
		if (from === undefined || over() !== index || from === index) return undefined
		return from > index ? ('before' as const) : ('after' as const)
	}
	const handle = (index: number): ReorderHandle => ({
		draggable: on() ? 'true' : undefined,
		onDragStart: (event) => {
			if (!on() || !event.dataTransfer) return
			event.stopPropagation()
			setDragging(index)
			event.dataTransfer.setData(type, String(index))
			event.dataTransfer.effectAllowed = 'move'
		},
		onDragEnd: () => (setDragging(undefined), setOver(undefined))
	})
	const target = (index: number): ReorderTarget => ({
		onDragOver: (event) => {
			if (!on() || !event.dataTransfer?.types.includes(type)) return
			event.preventDefault()
			event.dataTransfer.dropEffect = 'move'
			setOver(index)
		},
		onDragLeave: () => over() === index && setOver(undefined),
		onDrop: (event) => {
			if (!on() || !event.dataTransfer?.types.includes(type)) return
			const from = Number(event.dataTransfer.getData(type))
			setDragging(undefined)
			setOver(undefined)
			if (!Number.isFinite(from) || from === index) return
			event.preventDefault()
			options.onReorder(from, index)
		},
		'data-reorder-row': index,
		'data-reorder-over': lineAt(index)
	})
	return { dragging, lineAt, handle, target, row: (index) => ({ ...handle(index), ...target(index) }) }
}

/**
 * The classes of a row showing where the dragged one would go: a line of the accent above or below it, or of a chip in
 * a line of them (`axis: 'x'`) before or after it @beta
 */
export const reorderLine = (at: 'before' | 'after' | undefined, axis: 'x' | 'y' = 'y'): string =>
	!at
		? ''
		: axis === 'y'
			? at === 'before'
				? 'shadow-[inset_0_2px_0_var(--vg-accent)]'
				: 'shadow-[inset_0_-2px_0_var(--vg-accent)]'
			: at === 'before'
				? 'shadow-[inset_2px_0_0_var(--vg-accent)]'
				: 'shadow-[inset_-2px_0_0_var(--vg-accent)]'

/** Moves an item of a list to another index: the list as it is after (a copy) @beta */
export function moved<T>(items: readonly T[], from: number, to: number): T[] {
	const out = [...items]
	const [item] = out.splice(from, 1)
	out.splice(to, 0, item)
	return out
}
