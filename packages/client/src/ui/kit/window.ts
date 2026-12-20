import { type Accessor, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'

/**
 * A long list drawn a page at a time (master plan FB3): `shown()` is the first `page` of the items, and a page more
 * each time `sentinel` (an element put after what is drawn) comes into view; it starts over as the items change. For
 * a grid or a list of thousands, where what is on the screen costs and the rest should cost nothing: a tile's picture
 * is not asked for, its observer not made, until it is drawn
 *
 * @beta
 */
export interface ListWindow<T> {
	/** The items drawn now: the first page, and more as the end came into view */
	shown: Accessor<readonly T[]>
	/** How many are not drawn yet */
	left: Accessor<number>
	/** Draws a page more */
	more(): void
	/** Draws up to and past the item at this place in the list: for one revealed deep in it */
	upTo(index: number): void
	/** A ref for an element after the items: as it comes into view, a page more is drawn */
	sentinel(element: HTMLElement): void
	/** How many items a page holds, the `page` the window was made with (200 when left out) */
	readonly page: number
}

/**
 * A window over a long list: see `ListWindow`. `page` is 200 when left out
 *
 * @beta
 */
export function createWindow<T>(items: Accessor<readonly T[]>, options: { page?: number } = {}): ListWindow<T> {
	const page = Math.max(options.page ?? 200, 1)
	const [limit, setLimit] = createSignal(page)
	const shown = createMemo(() => items().slice(0, limit()))
	const left = () => Math.max(items().length - limit(), 0)
	// the items changed (a search, a filter): from the top again
	createEffect(on(items, () => setLimit(page), { defer: true }))
	const more = () => setLimit((n) => n + page)
	return {
		shown,
		left,
		more,
		page,
		upTo: (index) => {
			if (index >= limit()) setLimit(index + page)
		},
		sentinel: (element) => {
			if (typeof IntersectionObserver === 'undefined') return
			const seen = new IntersectionObserver((entries) => {
				if (entries.some((entry) => entry.isIntersecting) && left() > 0) more()
			})
			seen.observe(element)
			onCleanup(() => seen.disconnect())
		}
	}
}
