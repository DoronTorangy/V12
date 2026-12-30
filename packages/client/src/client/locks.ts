import { type Accessor, createSignal } from 'solid-js'
import type { Logger } from '@v12-engine/engine'
import { isPointer } from './actions'
import type { GameClient } from './GameClient'
import type { GameView } from './view'
import type { PauseMenu } from './screens/menu'
import { watch } from './watch'

/*
 * The pointer and the keys kept in the game (S51). An RTS scrolls when the pointer is at the edge of the screen, and in
 * a window the pointer leaves the game there instead; in full screen the browser keeps Esc (it leaves full screen) and
 * some other keys for itself.
 *
 * The pointer kept (the browser's pointer lock) gives movement and no position, and every event of the pointer goes
 * to the element it is locked to. So the client keeps the position itself, from the movement, draws the pointer there
 * (the image the CSS cursor of what is under it has, so the game's cursors are still its own), and hands every event
 * on to what is under that position, as the browser would have: with that position in `clientX` and `clientY`, over
 * and out as it moves from one element to the next, and kept on what a button was pressed on until it is let go of (as
 * a pointer capture does). What reads the pointer from its events (picking, the box of a selection, the edges, the
 * minimap, the HUD's buttons and tooltips) needs to know nothing of it. CSS's `:hover` cannot be given: what is under
 * it has the attribute `data-vg-hover` instead, which the stylesheet's `hover:` covers.
 */

/**
 * When the pointer is kept in the game: never, in full screen (the game's element over the whole screen), always
 *
 * @beta
 */
export type KeepPointer = 'never' | 'fullscreen' | 'always'

/**
 * The attribute on what is under the kept pointer, and what holds it: what CSS's `:hover` would be on
 *
 * @beta
 */
export const HOVER = 'data-vg-hover'

/** The events of the pointer handed on to what is under it, while it is kept */
const HANDED_ON = [
	'pointerdown',
	'pointermove',
	'pointerup',
	'pointercancel',
	'mousedown',
	'mousemove',
	'mouseup',
	'click',
	'auxclick',
	'dblclick',
	'contextmenu',
	'wheel'
] as const

/** The pointer drawn where nothing under it has an image, nor the game's element: an arrow */
const ARROW = {
	src: `data:image/svg+xml,${encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="24"><path d="M1 1 L1 19 L6 14 L10 22 L13 21 L9 13 L16 13 Z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>'
	)}`,
	x: 1,
	y: 1
}

/**
 * Whether the game's element is in full screen: itself, or what holds it
 *
 * @internal
 */
export function inFullScreen(root: Element): boolean {
	const shown = document.fullscreenElement
	return !!shown && (shown === root || shown.contains(root))
}

/**
 * Scrolls what a wheel turned over `from` would have, as the browser does for its own: the nearest element that holds
 * it and can still scroll that way, by the wheel's turn in pixels
 *
 * @internal
 */
export function scrollFor(from: Element, wheel: WheelEvent): void {
	const scale = wheel.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
	for (let at: Element | null = from; at; at = at.parentElement) {
		const page = wheel.deltaMode === WheelEvent.DOM_DELTA_PAGE
		const dx = wheel.deltaX * (page ? at.clientWidth : scale)
		const dy = wheel.deltaY * (page ? at.clientHeight : scale)
		if (canScroll(at, dx, dy)) {
			at.scrollBy({ left: dx, top: dy })
			return
		}
	}
}

/** Whether an element scrolls (CSS lets it, and it has more than it shows) and is not at its end that way */
function canScroll(element: Element, dx: number, dy: number): boolean {
	const style = getComputedStyle(element)
	const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay'
	const down = dy !== 0 && scrolls(style.overflowY) && element.scrollHeight > element.clientHeight
	const across = dx !== 0 && scrolls(style.overflowX) && element.scrollWidth > element.clientWidth
	const roomY = dy < 0 ? element.scrollTop > 0 : element.scrollTop + element.clientHeight < element.scrollHeight - 1
	const roomX = dx < 0 ? element.scrollLeft > 0 : element.scrollLeft + element.clientWidth < element.scrollWidth - 1
	return (down && roomY) || (across && roomX)
}

/** Whether the browser keeps the pointer on an element other than this one */
const heldElsewhere = (root: Element): boolean => {
	const held = document.pointerLockElement
	return !!held && held !== root
}

/**
 * Captures a pointer on an element, as `setPointerCapture` does, unless the pointer is kept in the game: the browser
 * refuses a capture then, and the kept pointer keeps what a button was pressed on by itself
 */
/**
 * Whether a button (`PointerEvent.button`: 0 left, 1 middle, 2 right, 3 back, 4 forward) is still held, as a pointer
 * event says (`buttons`). A drag that missed its button's release (let go over a menu that opened, in another window,
 * while the browser had the mouse) ends on the next move with this, rather than going on with every move after
 *
 * @beta
 */
export function buttonHeld(e: PointerEvent | MouseEvent, button: number): boolean {
	const mask = button === 0 ? 1 : button === 1 ? 4 : button === 2 ? 2 : button === 3 ? 8 : button === 4 ? 16 : 0
	return (e.buttons & mask) !== 0
}

/**
 * Captures the pointer for an element so that its move events keep coming while it is outside; not while the pointer is locked
 *
 * @beta
 */
export function capturePointer(element: Element, pointerId: number): void {
	if (document.pointerLockElement) return
	try {
		element.setPointerCapture(pointerId)
	} catch {
		// a pointer that is no longer down: nothing to capture
	}
}

/**
 * The image of a CSS cursor (`url(a.svg) 3 3, auto`; the first of an `image-set`) and where on it the pointer points, or what
 * it says when it has none
 */
function cursorImage(css: string): { src: string; x: number; y: number } | 'none' | undefined {
	const found = /url\(\s*(['"]?)(.*?)\1\s*\)/.exec(css)
	const points = /\)\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*(?:,|$)/.exec(css)
	if (found) return { src: found[2], x: Number(points?.[1] ?? 0), y: Number(points?.[2] ?? 0) }
	return css.trim() === 'none' ? 'none' : undefined
}

/** The elements from one up to the page, itself first */
function chain(from: Element | null): Element[] {
	const out: Element[] = []
	for (let element = from; element; element = element.parentElement) out.push(element)
	return out
}

/** What a click of a button pressed on one element and let go of on another is on: what holds both */
function holding(a: Element, b: Element): Element {
	for (let element: Element | null = a; element; element = element.parentElement) if (element.contains(b)) return element
	return b
}

/** What the kept pointer asks of the client */
/** What the pointer lock needs of the client */
export type LockHost = Pick<GameClient, 'root' | 'stopped'> & {
	menu: Pick<PauseMenu, 'open' | 'show'>
	view: Pick<GameView, 'hud'>
	log: Pick<Logger, 'debug' | 'error'>
}

/**
 * The pointer kept in the game (`client.pointerLock`): when (`keep`, the setting `keepPointer`), whether it is now
 * (`locked`), kept and let go of in code (`lock`, `release`), where it is (`at`), and the element it is drawn with
 * (`cursor`). The pause menu gives it back while it is open; losing it otherwise (Esc, which is the browser's, or
 * another window) opens the pause menu. See the top of this file for how the game hears it
 *
 * @beta
 */
export class PointerLock {
	private readonly state = createSignal(false)
	/** Whether the pointer is kept in the game now. A signal */
	readonly locked: Accessor<boolean> = this.state[0]
	/**
	 * What the pointer is drawn with while it is kept: an element at the end of the game's, holding an image. A game
	 * draws its own by hiding it (`display: none` in its stylesheet, on `[data-vg-pointer]`) and putting its own at `at()`
	 */
	readonly cursor: HTMLElement
	private readonly image: HTMLImageElement
	private mode: KeepPointer = 'never'
	/** Where the pointer is, in the page's pixels: the browser's while it is not kept, the client's while it is */
	private point = { x: 0, y: 0 }
	/** What is under the kept pointer, as it last moved */
	private under: Element | null = null
	/** What a button of the kept pointer was pressed on, while one is held: everything goes to it */
	private pressed: Element | null = null
	/** What the last press and the last let go were on, for where the click goes */
	private downOn: Element | null = null
	private upOn: Element | null = null
	/** The client let it go itself: not lost */
	private letGo = false
	/** The events made here, which are handed on and not taken again */
	private readonly made = new WeakSet<Event>()
	private readonly listeners = new Set<(locked: boolean, lost: boolean) => void>()
	private readonly disposers: (() => void)[] = []

	constructor(private readonly client: LockHost) {
		const { root } = client
		this.cursor = document.createElement('div')
		this.cursor.dataset.vgPointer = ''
		// styled here: the client has no stylesheet of its own to lean on
		Object.assign(this.cursor.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', display: 'none' })
		this.image = document.createElement('img')
		this.image.alt = ''
		this.image.draggable = false
		Object.assign(this.image.style, { display: 'block', maxWidth: 'none' })
		this.cursor.append(this.image)
		root.append(this.cursor)

		const listen = (target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) => {
			target.addEventListener(type, handler, options)
			this.disposers.push(() => target.removeEventListener(type, handler, options))
		}
		// first of all, before anything of the page hears it: what is kept is handed on from here
		for (const type of HANDED_ON) listen(window, type, (event) => this.heard(event as MouseEvent), { capture: true, passive: false })
		listen(document, 'pointerlockchange', () => this.changed())
		listen(document, 'fullscreenchange', () => this.update())
		this.disposers.push(
			// the pause menu gives the pointer back while it is open, and asks for it again as it closes (which the browser
			// grants to a click on Resume, not to Esc: then the next press in the game does)
			watch(
				() => client.menu.open(),
				(open) => (open ? this.release() : this.update())
			)
		)
	}

	/** When the pointer is kept: the setting `keepPointer` sets it. Never, as it starts */
	get keep(): KeepPointer {
		return this.mode
	}
	set keep(mode: KeepPointer) {
		this.mode = mode
		this.update()
	}

	/** Whether the pointer is to be kept now: as `keep` says, while the game is played and its menu is shut */
	get wanted(): boolean {
		const { mode, client } = this
		if (mode === 'never' || client.stopped || client.menu.open()) return false
		return mode === 'always' || inFullScreen(client.root)
	}

	/** Where the pointer is, in the page's pixels (`clientX`, `clientY`): the client's own while it is kept */
	at(): { x: number; y: number } {
		return { ...this.point }
	}

	/**
	 * Asks the browser to keep the pointer in the game. It grants it only just after the player pressed something (a
	 * click, a key that is not Esc), and not again for a moment after it was let go of with Esc: true once it is kept
	 */
	lock(): Promise<boolean> {
		const { root } = this.client
		if (this.locked()) return Promise.resolve(true)
		if (this.client.stopped || !root.requestPointerLock) return Promise.resolve(false)
		return new Promise((resolve) => {
			const done = (kept: boolean) => {
				document.removeEventListener('pointerlockchange', onChange)
				document.removeEventListener('pointerlockerror', onError)
				resolve(kept)
			}
			const onChange = () => done(document.pointerLockElement === root)
			const onError = () => done(false)
			document.addEventListener('pointerlockchange', onChange)
			document.addEventListener('pointerlockerror', onError)
			try {
				// a promise in the browsers that have one, nothing in the others: the events say how it went in both
				const asked = root.requestPointerLock() as Promise<void> | undefined
				asked?.catch?.((error: unknown) => {
					this.client.log.debug('client', 'the browser did not keep the pointer', { error: String(error) })
					done(false)
				})
			} catch (error) {
				this.client.log.debug('client', 'the browser did not keep the pointer', { error: String(error) })
				done(false)
			}
		})
	}

	/** Gives the pointer back to the page: the pause menu does, and code may. Not lost: the menu does not open for it */
	release(): void {
		if (!this.locked()) return
		this.letGo = true
		document.exitPointerLock()
	}

	/**
	 * Told each time the pointer is kept or given back: `lost` when it was not the client's doing (Esc, another
	 * window), which opens the pause menu. Gives back what stops it
	 */
	onChange(listener: (locked: boolean, lost: boolean) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** Asks for the pointer, or gives it back, as `keep` and the game's state say. Asking may fail without a press */
	private update(): void {
		if (this.wanted) {
			// (not taken from another element of the page that keeps it: the app's screens over a game played behind them)
			if (!this.locked() && !heldElsewhere(this.client.root)) void this.lock()
		} else if (this.locked() && (this.mode === 'never' || (this.mode === 'fullscreen' && !inFullScreen(this.client.root)) || this.client.stopped)) {
			this.release()
		}
	}

	private changed(): void {
		const { root, menu, view, stopped } = this.client
		const now = document.pointerLockElement === root
		if (now === this.locked()) return
		this.state[1](now)
		let lost = false
		if (now) {
			this.letGo = false
			this.cursor.style.display = ''
			this.under = null
			this.move(0, 0)
		} else {
			// taken by another element of the page (the app's screens over a game played behind its menus, B37) is not
			// the player leaving the game: no pause menu for it
			lost = !this.letGo && !document.pointerLockElement
			this.letGo = false
			this.cursor.style.display = 'none'
			this.hover(null, undefined)
			this.pressed = this.downOn = this.upOn = null
			// Esc, which the browser keeps for itself, or another window: the player is away from the game
			if (lost && !stopped && !menu.open() && view.hud?.menu?.onEscape !== false) menu.show()
		}
		for (const listener of this.listeners) {
			try {
				listener(now, lost)
			} catch (error) {
				this.client.log.error('client', 'a listener of the kept pointer threw', { error: String(error) })
			}
		}
	}

	/** An event of the pointer, before the page hears it: handed on to what is under the kept pointer, or noted */
	private heard(event: MouseEvent): void {
		if (this.made.has(event)) return
		if (!this.locked()) {
			if (event.type === 'pointermove' || event.type === 'pointerdown') this.point = { x: event.clientX, y: event.clientY }
			// a press in the game is what the browser asks for before it keeps the pointer
			if (event.type === 'pointerdown' && this.wanted && event.target instanceof Node && this.client.root.contains(event.target)) void this.lock()
			return
		}
		// the browser sends what the pointer does to the element it is kept on. A click on anything else is no press of
		// the pointer: a label's on its box, a key's, code's. It goes where it was sent, or no box in a label would tick
		if (event.target !== this.client.root) return
		// the browser's own goes no further: what is under the pointer hears it, from here
		event.stopImmediatePropagation()
		if (event.type === 'contextmenu') event.preventDefault()
		if (event.type === 'pointermove') this.move(event.movementX, event.movementY, event)

		const { type } = event
		const under = this.under ?? this.client.root
		const to =
			type === 'click' || type === 'auxclick' || type === 'dblclick'
				? this.downOn && this.upOn && this.downOn.isConnected && this.upOn.isConnected
					? holding(this.downOn, this.upOn)
					: under
				: type === 'wheel'
					? under
					: (this.pressed ?? under)
		const copy = this.copy(event, event.type)
		to.dispatchEvent(copy)
		if (copy.defaultPrevented) event.preventDefault()
		// a wheel made here is not trusted: the browser scrolls nothing for it, so what would have scrolled is scrolled here
		else if (copy instanceof WheelEvent) scrollFor(to, copy)

		if (type === 'pointerdown') this.pressed = to
		else if (type === 'mousedown') {
			this.downOn = to
			if (!copy.defaultPrevented) this.focus(to)
		} else if (type === 'mouseup') this.upOn = to
		else if ((type === 'pointerup' || type === 'pointercancel') && event.buttons === 0) {
			// let go of: what is under it is what it is over again
			this.pressed = null
			this.move(0, 0, event)
		}
	}

	/** Moves the kept pointer by so many pixels, inside the game's element, and draws it there */
	private move(dx: number, dy: number, event?: MouseEvent): void {
		const box = this.client.root.getBoundingClientRect()
		this.point = {
			x: Math.min(Math.max(this.point.x + dx, box.left), Math.max(box.left, box.right - 1)),
			y: Math.min(Math.max(this.point.y + dy, box.top), Math.max(box.top, box.bottom - 1))
		}
		// held on something: it stays what the pointer is over, as with a capture
		if (!this.pressed) this.hover(document.elementFromPoint(this.point.x, this.point.y) ?? this.client.root, event)
		this.refresh()
	}

	/** Out of what was under the pointer and into what is now, with the events the browser would have sent */
	private hover(next: Element | null, event: MouseEvent | undefined): void {
		const before = this.under
		if (next === before) return
		this.under = next
		const left = chain(before).filter((element) => !next || !element.contains(next))
		const entered = chain(next).filter((element) => !before || !element.contains(before))
		for (const element of chain(before)) element.removeAttribute(HOVER)
		for (const element of chain(next)) element.setAttribute(HOVER, '')
		const send = (target: Element | null, type: string, related: Element | null) => {
			if (!target?.isConnected) return
			const bubbles = type.endsWith('over') || type.endsWith('out')
			target.dispatchEvent(this.copy(event, type, { bubbles, cancelable: bubbles, relatedTarget: related }))
		}
		send(before, 'pointerout', next)
		for (const element of left) send(element, 'pointerleave', next)
		send(before, 'mouseout', next)
		for (const element of left) send(element, 'mouseleave', next)
		send(next, 'pointerover', before)
		for (const element of [...entered].reverse()) send(element, 'pointerenter', before)
		send(next, 'mouseover', before)
		for (const element of [...entered].reverse()) send(element, 'mouseenter', before)
	}

	/** An event like the browser's, at the kept pointer */
	private copy(
		from: MouseEvent | undefined,
		type: string,
		own: { bubbles?: boolean; cancelable?: boolean; relatedTarget?: Element | null } = {}
	): MouseEvent {
		const { x, y } = this.point
		const init: PointerEventInit & WheelEventInit = {
			bubbles: from?.bubbles ?? true,
			cancelable: from?.cancelable ?? true,
			composed: true,
			view: window,
			detail: from?.detail ?? 0,
			clientX: x,
			clientY: y,
			screenX: x,
			screenY: y,
			ctrlKey: from?.ctrlKey,
			shiftKey: from?.shiftKey,
			altKey: from?.altKey,
			metaKey: from?.metaKey,
			button: from?.button ?? 0,
			buttons: from?.buttons ?? 0,
			movementX: from?.movementX ?? 0,
			movementY: from?.movementY ?? 0,
			relatedTarget: null,
			...own
		}
		const pointer = typeof PointerEvent !== 'undefined' && from instanceof PointerEvent ? from : undefined
		Object.assign(init, {
			pointerId: pointer?.pointerId ?? 1,
			pointerType: pointer?.pointerType ?? 'mouse',
			isPrimary: pointer?.isPrimary ?? true,
			width: pointer?.width ?? 1,
			height: pointer?.height ?? 1,
			pressure: pointer?.pressure ?? 0
		})
		if (from instanceof WheelEvent) Object.assign(init, { deltaX: from.deltaX, deltaY: from.deltaY, deltaZ: from.deltaZ, deltaMode: from.deltaMode })
		const Kind =
			from instanceof WheelEvent ? WheelEvent : type.startsWith('pointer') && typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent
		const made = new Kind(type, init)
		this.made.add(made)
		return made
	}

	/** A press on a field to type in puts the focus there, as the browser's own does, and one elsewhere takes it away */
	private focus(on: Element): void {
		const field = on.closest<HTMLElement>('input, textarea, [contenteditable=""], [contenteditable="true"]')
		if (field) field.focus()
		else if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea, [contenteditable]'))
			document.activeElement.blur()
	}

	/**
	 * Draws the kept pointer with the image the CSS cursor of what is under it has (the game's cursors, the map's as the
	 * next click would do): the client does each frame, as that changes with what the pointer is over without it moving
	 */
	refresh(): void {
		if (!this.locked()) return
		const { root } = this.client
		const own = cursorImage(getComputedStyle(this.pressed ?? this.under ?? root).cursor)
		// a cursor the browser draws itself (`crosshair`, `grabbing`) has no image to draw: the game's arrow instead
		const game = own ? undefined : cursorImage(getComputedStyle(root).cursor)
		const image = own === 'none' ? undefined : (own ?? (typeof game === 'object' ? game : ARROW))
		this.image.style.visibility = image ? '' : 'hidden'
		if (!image) return
		if (this.image.getAttribute('src') !== image.src) this.image.src = image.src
		this.cursor.style.transform = `translate(${this.point.x - image.x}px, ${this.point.y - image.y}px)`
	}

	/** Lets go of the kept pointer, its listeners and its drawn cursor */
	dispose(): void {
		for (const dispose of this.disposers.splice(0)) dispose()
		this.release()
		this.hover(null, undefined)
		this.cursor.remove()
	}
}

/** The Keyboard Lock API, where the browser has it (Chromium's) */
interface KeyboardWithLock {
	lock(codes?: string[]): Promise<void>
	unlock(): void
}

const keyboard = (): KeyboardWithLock | undefined =>
	(navigator as Navigator & { keyboard?: Partial<KeyboardWithLock> }).keyboard?.lock && ((navigator as any).keyboard as KeyboardWithLock)

/** What the keys asked for ask of the client */
/** What the keyboard lock needs of the client */
export type KeysHost = Pick<GameClient, 'root' | 'keys'> & { log: Pick<Logger, 'debug'> }

/**
 * The keys the game uses, asked of the browser in full screen (`client.keyboardLock`), so that Esc is the game's and
 * not the browser's way out of full screen (held down, it still is), and F keys, Ctrl with a digit and the others the
 * game is on reach it. Only where the browser has it (Chromium) and only in full screen, which is where a browser
 * grants it; elsewhere nothing changes
 *
 * @beta
 */
export class KeyboardLock {
	private readonly state = createSignal(false)
	/** Whether the keys are asked for now. A signal */
	readonly locked: Accessor<boolean> = this.state[0]
	private on = true
	private readonly disposers: (() => void)[] = []

	constructor(private readonly client: KeysHost) {
		const changed = () => this.refresh()
		document.addEventListener('fullscreenchange', changed)
		this.disposers.push(() => document.removeEventListener('fullscreenchange', changed))
		// the player's own keys are those asked for
		this.disposers.push(client.keys.onChange(changed))
		// (a game started in full screen, as an app's is: no change comes to say so)
		this.refresh()
	}

	/** Whether it asks for the keys in full screen: yes unless the game says otherwise (`GameView.input.lockKeys`, or in code) */
	get enabled(): boolean {
		return this.on
	}
	set enabled(on: boolean) {
		this.on = on
		this.refresh()
	}

	/** The keys asked for, by where they are (`KeyboardEvent.code`): Esc, and every key an action is on */
	codes(): string[] {
		const { keys } = this.client
		const codes = new Set(['Escape'])
		for (const def of keys.list()) for (const bound of keys.bindings(def.id)) if (!isPointer(bound)) codes.add(bound.code)
		return [...codes]
	}

	/** Asks for the keys, or gives them back, as full screen and `enabled` say: again after the keys changed */
	refresh(): void {
		const api = keyboard()
		if (!api) return
		if (this.on && inFullScreen(this.client.root)) {
			api.lock(this.codes()).then(
				() => this.state[1](inFullScreen(this.client.root)),
				(error: unknown) => {
					this.state[1](false)
					this.client.log.debug('client', 'the browser did not give the keys', { error: String(error) })
				}
			)
		} else if (this.locked()) {
			api.unlock()
			this.state[1](false)
		}
	}

	/** Lets go of the keyboard lock and its listeners */
	dispose(): void {
		for (const dispose of this.disposers.splice(0)) dispose()
		if (this.locked()) keyboard()?.unlock()
		this.state[1](false)
	}
}
