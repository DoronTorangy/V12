import { createToaster } from '@ark-ui/solid/toast'
import { createSignal } from 'solid-js'
import type { DialogButton, MenuItem, OpenDialog, OpenMenu, TipPlacement, ShownTip, TipContent, TipOptions, Toast, Tone } from '#client/client/overlays'

export type { DialogButton, MenuItem, OpenDialog, OpenMenu, ShownTip, TipContent, TipOptions, Toast, Tone }

/** Ark's toaster: the store of a place's toasts, which Ark's `Toaster` shows */
export type Toaster = ReturnType<typeof createToaster<string>>

/*
 * What floats over everything, and can be called up from any code: tooltips, messages that come and go (`toast`),
 * questions (`confirm`, `openDialog`) and menus (`openMenu`). The kit's `OverlayRoot` shows them; code anywhere,
 * a game's included, only calls these.
 */

// ---- Tooltips: said on any element with `data-tip` (or `tooltip`), shown one at a time for a place, in Ark's tooltip

const tips = new WeakMap<Element, TipContent>()
/** Seconds the pointer rests on something before its tooltip shows */
const TIP_DELAY = 0.35
/** How long after one tooltip goes the next one shows at once, in milliseconds */
const WARM_FOR = 400

/**
 * Gives an element a tooltip: words, or a function that builds what to show when it shows (so it is up to date).
 * `key` is a key to show with it, `placement` where. Works on any element, built by Solid or not. Nothing to undo:
 * it goes with the element
 *
 * @beta
 */
export function tooltip(element: HTMLElement, content: TipContent | undefined, options: TipOptions = {}): void {
	if (content === undefined) {
		tips.delete(element)
		delete element.dataset.tip
		return
	}
	if (typeof content === 'string') element.dataset.tip = content
	else {
		tips.set(element, content)
		element.dataset.tip = ''
	}
	if (options.key) element.dataset.tipKey = options.key
	if (options.placement) element.dataset.tipPlacement = options.placement
	if (options.delay !== undefined) element.dataset.tipDelay = String(options.delay)
	if (options.rich) element.dataset.tipRich = ''
	element.removeAttribute('title')
}

/**
 * The same, as a `ref` for Solid: `<button ref={tip('Attack')}>`
 *
 * @beta
 */
export const tip =
	(content: TipContent | undefined, options?: TipOptions) =>
	(element: HTMLElement): void =>
		tooltip(element, content, options)

/** Whether it is a whole page: by its kind of node, which holds across windows (a frame, a page made in a test) */
const isDocument = (node: Document | Element): node is Document => node.nodeType === 9

/** Where tooltips are watched for now, and who is told of them there: the same place asked twice shares the listening */
const tipScopes = new Map<EventTarget, { tell: ((tip: ShownTip | undefined) => void)[]; stop: () => void }>()

/**
 * Watches for the tooltips of what is in `scope` (the page, or a game's element): whatever has `data-tip`, or was
 * given one with `tooltip`, shows it once the pointer has rested on it or the keyboard is on it. `show` is told which,
 * and told `undefined` when it goes: the kit's `OverlayRoot` does it, and shows them in Ark's tooltip. Gives back what
 * stops it; asked for twice for the same scope, the last to ask is the one told
 */
export function installTooltips(scope: Document | Element, show: (tip: ShownTip | undefined) => void): () => void {
	const held = tipScopes.get(scope)
	if (held) {
		held.tell.push(show)
		return once(() => release(scope, show))
	}
	const tell: ((tip: ShownTip | undefined) => void)[] = [show]
	const say = (tip: ShownTip | undefined) => tell.at(-1)?.(tip)
	let timer: ReturnType<typeof setTimeout> | undefined
	let shownFor: HTMLElement | undefined
	/** When the last one went: the pointer gone on to the next thing with a tooltip, it shows at once, as Ark's tooltips do */
	let hiddenAt = -Infinity
	/** While one shows: looks whether what it is of is still there (taken away, no pointer leaves it) */
	let watching: ReturnType<typeof setInterval> | undefined

	const hide = () => {
		clearTimeout(timer)
		clearInterval(watching)
		if (shownFor) {
			say(undefined)
			hiddenAt = performance.now()
		}
		shownFor = undefined
	}
	const reveal = (target: HTMLElement) => {
		const content = tips.get(target) ?? target.dataset.tip
		if (!content) return
		shownFor = target
		watching = setInterval(() => !target.isConnected && hide(), 250)
		say({
			target,
			content,
			key: target.dataset.tipKey,
			placement: (target.dataset.tipPlacement as TipPlacement | undefined) ?? 'top',
			rich: target.dataset.tipRich !== undefined
		})
	}
	/** Whether an element is this scope's: not in another scope inside it (a game's, in the page), which shows it */
	const ours = (element: Element) => {
		const owner = element.closest('[data-tips]')
		return isDocument(scope) ? !owner : owner === scope
	}
	/** A number field dragged (`NUMBER_DRAG_EVENT` of the fields): no tooltip comes up under the pointer until it is let go */
	let dragging = false
	const dragged = (event: Event) => {
		dragging = (event as CustomEvent<string>).detail === 'start'
		if (dragging) hide()
	}
	const over = (event: Event) => {
		if (dragging) return
		// focus shows one for the keyboard alone: not on a click (a right click's menu would have it over it), nor on a field
		// that took the focus by itself as a dialog opened (it would lie over the dialog's title)
		if (event.type === 'focusin') {
			const focused = event.target as Element
			if (
				!focused.matches?.(':focus-visible') ||
				focused.matches('input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable]')
			)
				return
		}
		const found = (event.target as Element | null)?.closest?.<HTMLElement>('[data-tip]')
		const target = found && ours(found) ? found : null
		if (target === shownFor) return
		hide()
		// (nothing under an open menu says anything: it would lie over the menu)
		if (!target || (!target.closest('[role=menu]') && target.ownerDocument.querySelector('[role=menu][data-state=open]'))) return
		const warm = performance.now() - hiddenAt < WARM_FOR
		timer = setTimeout(() => reveal(target), warm ? 0 : Number(target.dataset.tipDelay ?? TIP_DELAY) * 1000)
	}
	const out = (event: Event) => {
		const to = (event as PointerEvent | FocusEvent).relatedTarget as Element | null
		if (shownFor && to && shownFor.contains(to)) return
		const from = (event.target as Element | null)?.closest?.('[data-tip]')
		if (from) hide()
	}
	if (!isDocument(scope)) (scope as HTMLElement).dataset.tips = ''
	scope.addEventListener('pointerover', over)
	scope.addEventListener('pointerout', out)
	scope.addEventListener('focusin', over)
	scope.addEventListener('focusout', out)
	scope.addEventListener('pointerdown', hide, true)
	scope.addEventListener('wheel', hide, { passive: true, capture: true })
	// (the fields' NUMBER_DRAG_EVENT, by its name: the fields are not loaded for the tooltips)
	scope.addEventListener('vg-number-drag', dragged)
	tipScopes.set(scope, {
		tell,
		stop: () => {
			hide()
			if (!isDocument(scope)) delete (scope as HTMLElement).dataset.tips
			scope.removeEventListener('pointerover', over)
			scope.removeEventListener('pointerout', out)
			scope.removeEventListener('focusin', over)
			scope.removeEventListener('focusout', out)
			scope.removeEventListener('pointerdown', hide, true)
			scope.removeEventListener('wheel', hide, true)
			scope.removeEventListener('vg-number-drag', dragged)
		}
	})
	return once(() => release(scope, show))
}

function release(scope: EventTarget, show: (tip: ShownTip | undefined) => void): void {
	const held = tipScopes.get(scope)
	if (!held) return
	show(undefined)
	held.tell.splice(held.tell.indexOf(show), 1)
	if (held.tell.length > 0) return
	tipScopes.delete(scope)
	held.stop()
}

const once = (run: () => void): (() => void) => {
	let done = false
	return () => {
		if (done) return
		done = true
		run()
	}
}

// ---- What floats, for one place: toasts, dialogs and a menu

/**
 * What floats over one place, a game or the page: its toasts, its dialogs, its menu, which an `OverlayRoot` given it
 * shows. A game has its own, gone with it (`clear`): what it opened does not stay over what comes after it; an app
 * of scenes has its own over its menus (`StartedApp.overlays`), the editor its own. A component reaches those of where
 * it is with `useOverlays()`
 *
 * @beta
 */
export interface Overlays {
	/** The toasts on the screen now */
	readonly toasts: () => Toast[]
	/**
	 * Ark's toaster, which keeps them: for what `toast` does not say (one changed while it shows, one that follows a
	 * promise, all of them paused). What it is told shows in `toasts` too
	 */
	readonly toaster: Toaster
	/** The dialogs open now, in the order they were opened */
	readonly dialogs: () => OpenDialog[]
	/** The menu open now; none when there is no menu */
	readonly menu: () => OpenMenu | undefined
	/** Shows a message for a while (`seconds`, 4 when left out; `Infinity` until closed). Gives back what closes it early */
	toast(message: string, options?: { tone?: Tone; seconds?: number; action?: Toast['action'] }): () => void
	/**
	 * Asks something in a dialog over everything: what the promise gives is the `value` of the button pressed, or
	 * `undefined` when it was closed otherwise (Escape, outside it, the place gone)
	 */
	openDialog(options: { title: string; message?: string; body?: () => Node; buttons?: DialogButton[] }): Promise<string | undefined>
	/** Asks yes or no: true for yes */
	confirm(options: { title: string; message?: string; yes?: string; no?: string; danger?: boolean }): Promise<boolean>
	/** Opens a menu by an element or at a point (where a right click was). One at a time: opening one closes the other */
	openMenu(at: Element | { x: number; y: number }, items: MenuItem[], placement?: TipPlacement): () => void
	/** Closes the open menu, if any */
	closeMenu(): void
	/** Takes everything away: dialogs open answer `undefined` */
	clear(): void
}

let nextId = 1

/**
 * Makes the toasts, dialogs and menu of one place, to give to an `OverlayRoot`; call `clear` when the place goes
 *
 * @beta
 */
export function createOverlays(): Overlays {
	// Ark's toaster keeps them and times them (stopped while the pointer is on one, or the page is not looked at)
	const toaster: Toaster = createToaster({ placement: 'bottom-end', gap: 8, offsets: '16px', overlap: false })
	// read from the toaster as they are asked for: it tells of a change before it has made it, so what follows them
	// on the screen is told a moment after
	const [changed, setChanged] = createSignal(0)
	toaster.subscribe(() => queueMicrotask(() => setChanged((count) => count + 1)))
	const toasts = (): Toast[] => {
		changed()
		// one told to go is on its way out (it goes once it has faded): not among them any more
		const staying = toaster.getVisibleToasts().filter((each) => (each as { message?: string }).message !== 'DISMISS')
		return staying.map((each) => ({
			id: each.id!,
			message: each.description ?? '',
			tone: (each.meta?.tone as Tone | undefined) ?? 'default',
			action: each.meta?.action as Toast['action']
		}))
	}
	const [dialogs, setDialogs] = createSignal<OpenDialog[]>([])
	const [menu, setMenu] = createSignal<OpenMenu | undefined>()
	const overlays: Overlays = {
		toasts,
		toaster,
		dialogs,
		menu,
		toast(message, options = {}) {
			const tone = options.tone ?? 'default'
			const { action } = options
			const id = toaster.create({
				description: message,
				// what a screen reader makes of it: an error is said at once
				type: tone === 'danger' ? 'error' : tone === 'success' ? 'success' : 'info',
				duration: (options.seconds ?? 4) * 1000,
				...(action && { action: { label: action.label, onClick: action.run } }),
				meta: { tone, action }
			})
			return () => toaster.dismiss(id)
		},
		openDialog(options) {
			return new Promise((resolve) => {
				const id = nextId++
				const close = (value: string | undefined) => {
					setDialogs((list) => list.filter((each) => each.id !== id))
					resolve(value)
				}
				const buttons = options.buttons ?? [{ label: 'OK', value: 'ok', variant: 'primary' }]
				setDialogs((list) => [...list, { id, title: options.title, message: options.message, body: options.body, buttons, close }])
			})
		},
		async confirm(options) {
			const answer = await overlays.openDialog({
				title: options.title,
				message: options.message,
				buttons: [
					{ label: options.no ?? 'Cancel', value: 'no' },
					{ label: options.yes ?? 'OK', value: 'yes', variant: options.danger ? 'danger' : 'primary' }
				]
			})
			return answer === 'yes'
		},
		openMenu(at, items, placement = 'bottom-start') {
			const id = nextId++
			setMenu({ id, at, items, placement })
			return () => {
				if (menu()?.id === id) setMenu(undefined)
			}
		},
		closeMenu: () => setMenu(undefined),
		clear() {
			toaster.remove()
			setMenu(undefined)
			for (const open of dialogs()) open.close(undefined)
		}
	}
	return overlays
}
