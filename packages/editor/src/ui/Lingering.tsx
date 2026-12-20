import { createEffect, createMemo, createSignal, type JSX, onCleanup, untrack } from 'solid-js'

/** How long what was shown stays after it is no longer to be: its way out is shorter */
const LINGER = 300

/**
 * What is shown while `when` is, and a moment after: told whether it is open, so that a dialog closed by its parent
 * can go out as it goes (Ark waits for its animation) before it is taken away
 *
 * @beta
 */
export function Lingering(props: { when: boolean; children: (open: () => boolean) => JSX.Element }): JSX.Element {
	const [shown, setShown] = createSignal(props.when)
	/** Each time it opens: opened again while it was going out, it is made anew, not the one going out */
	const [round, setRound] = createSignal(0)
	let timer: ReturnType<typeof setTimeout> | undefined
	createEffect((was: boolean) => {
		clearTimeout(timer)
		if (props.when) {
			if (!was && untrack(shown)) setRound((n) => n + 1)
			setShown(true)
		} else timer = setTimeout(() => setShown(false), LINGER)
		return props.when
	}, props.when)
	onCleanup(() => clearTimeout(timer))
	return createMemo(() => shown() && (round(), untrack(() => props.children(() => props.when)))) as unknown as JSX.Element
}

/**
 * For a dialog opened as another goes (a search that ran what was picked): Ark dismisses every layer over one that is
 * taken away, and the one going out is taken away a moment later, under the new one. Not the new one, then: only a
 * layer still open takes those over it with it
 *
 * @beta
 */
export function overLeaving(event: CustomEvent<{ targetLayer?: HTMLElement | null }>): void {
	const below = event.detail?.targetLayer
	// the layer, or the dialog it is in (the search's list, in the search), going out
	if (below?.dataset.state === 'closed' || below?.closest<HTMLElement>('[data-scope=dialog][data-part=content]')?.dataset.state === 'closed')
		event.preventDefault()
}
