import { inputDevice, onInputDevice, type PadButton, padKind } from './device'
import { type PadPress, type Pads, pads as pagePads, REPEATS } from './reader'
import type { Stick } from './sticks'

/*
 * Menus by a controller, whatever they are made of: the client's own and a game's alike, with nothing to do for it in
 * either. The cross or the left stick go from one thing that takes the focus to the next that lies that way on the
 * screen, A presses it, B goes back (it is Escape, which every screen hears already), LB and RB go through the tabs, the
 * right stick scrolls, and what has the focus has a ring while the controller is used.
 *
 * A screen may say more, in attributes, where its own way is better:
 *
 * - `data-pad="Start"` on a button: that button of the controller presses it, wherever the focus is;
 * - `data-pad-first` on what has the focus first (else `data-autofocus`, else the first there is);
 * - `data-pad-picks` on a list: going to one of its things picks it at once (a click), and A is a double click on it;
 * - `data-pad-tabs` on a row of buttons LB and RB go through, where it is not a `tablist`;
 * - `data-pad-back` on the button back, where Escape does nothing;
 * - `data-pad-scope` on a window of the game's own that has the controller for as long as it shows, as a dialog has.
 */

/** What may have the focus */
const FOCUSABLE =
	'button, a[href], input, select, textarea, summary, [tabindex], [role="button"], [role="tab"], [role="slider"], [role="menuitem"], [role="option"]'
/** What has the controller to itself while it shows */
const WINDOWS = '[role="dialog"], [role="alertdialog"], [role="menu"]:not([data-ping-wheel]), [role="listbox"], [data-pad-scope]'
const TABS = '[role="tablist"], [data-pad-tabs]'
/** What has the focus by the controller: what the ring is on */
const RING = 'data-pad-focus'
/** How far the left stick goes for a step, and comes back for another */
const STEP = { on: 0.55, off: 0.35 }
/** Pixels a second the right stick scrolls, and a step of the cross where there is nothing that way */
const SCROLL = { speed: 1400, step: 90 }
/** Milliseconds between two looks at whether the focus is still where it can be */
const LOOKS = 120

const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } as const
type Way = keyof typeof KEYS
const WAYS: Partial<Record<PadButton, Way>> = { Up: 'up', Down: 'down', Left: 'left', Right: 'right' }

/**
 * A game on the page that hears the controller while it is played
 *
 * @beta
 */
export interface PadPlayer {
	/** Whether it is played now, and the controller's buttons are its own */
	takes(): boolean
}

/** Whether an element can be seen and used: on the page, not hidden, not behind another screen */
const there = (element: Element): boolean => !element.closest('[inert], [aria-hidden="true"]') && shows(element)
function shows(element: Element): boolean {
	const look = element as Element & { checkVisibility?: (options: object) => boolean }
	return look.checkVisibility ? look.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : element.isConnected
}

/** What is seen of something that takes the focus: a switch's or a box's own input is out of sight, and its label is it */
function faceOf(element: HTMLElement): HTMLElement {
	if (!(element instanceof HTMLInputElement) || !['checkbox', 'radio'].includes(element.type)) return element
	return element.closest('label') ?? element.parentElement ?? element
}

interface Box {
	left: number
	top: number
	right: number
	bottom: number
}

/**
 * Which of some boxes lies next on a way from one: the nearest whose middle is that way, one in the same row or column
 * before one beside it. None where nothing is
 *
 * @internal
 */
export function nextOn(from: Box, boxes: readonly Box[], way: Way): number {
	const flat = way === 'left' || way === 'right'
	const sign = way === 'right' || way === 'down' ? 1 : -1
	const middle = (box: Box, across: boolean) => (flat !== across ? box.left + box.right : box.top + box.bottom) / 2
	let best = -1
	let least = Infinity
	boxes.forEach((box, i) => {
		const ahead = (middle(box, false) - middle(from, false)) * sign
		if (ahead < 3) return
		const gap = flat ? (sign > 0 ? box.left - from.right : from.left - box.right) : sign > 0 ? box.top - from.bottom : from.top - box.bottom
		const aside = flat ? Math.max(box.top - from.bottom, from.top - box.bottom, 0) : Math.max(box.left - from.right, from.left - box.right, 0)
		const off = Math.abs(middle(box, true) - middle(from, true))
		// (overlapping it that way: inside it, or it inside)
		const far = Math.max(gap, 0) + aside * 3 + off * 0.2 + (gap < -3 ? ahead * 0.5 : 0) + ahead * 0.05
		if (far < least) {
			least = far
			best = i
		}
	})
	return best
}

/**
 * The menus of the page by a controller (`padMenus`)
 *
 * @beta
 */
export class PadMenus {
	private readonly players = new Set<PadPlayer>()
	private users = 0
	private undo: (() => void)[] = []
	private ringed?: HTMLElement
	private stepping?: { way: Way; next: number }
	private since = 0
	private looked = 0
	/** What it went through as last looked. None before the first look */
	private scopeNow?: HTMLElement | null

	constructor(private readonly pads: Pads = pagePads) {}

	/** Has the menus hear the controllers for as long as somebody needs it: a game and an app of scenes do it themselves. Gives back what says they do not any more */
	use(): () => void {
		if (this.users++ === 0) {
			const changed = () => {
				markDevice()
				if (inputDevice() === 'gamepad') return dress()
				this.ring(undefined)
				this.stepping = undefined
			}
			this.undo = [
				this.pads.use(),
				this.pads.listen((press) => this.hear(press), 50),
				this.pads.onFrame((dt) => this.frame(dt)),
				onInputDevice(changed)
			]
		}
		let done = false
		return () => {
			if (done) return
			done = true
			if (--this.users > 0) return
			for (const undo of this.undo.splice(0)) undo()
			this.ring(undefined)
			markDevice()
		}
	}

	/** A game of the page: while it takes the controller, and no window is over it, the menus leave it alone. Gives back what forgets it */
	plays(player: PadPlayer): () => void {
		this.players.add(player)
		return () => this.players.delete(player)
	}

	/** Whether the controller is on a menu or a window now, and no game's: as last looked, a tenth of a second ago at most */
	get busy(): boolean {
		return !!this.scopeNow
	}

	/**
	 * What the controller goes through now: the topmost window that is open, else the page where no game is played on it.
	 * Nothing while it is the game's
	 */
	scope(): HTMLElement | null {
		let top: HTMLElement | null = null
		for (const window of document.querySelectorAll<HTMLElement>(WINDOWS)) if (window.dataset.state !== 'closed' && there(window)) top = window
		if (top) return top
		for (const player of this.players) if (player.takes()) return null
		return document.body
	}

	/** Everything there is to go to in a scope, as it is on the page */
	private choices(scope: HTMLElement): HTMLElement[] {
		return [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((each) => {
			if (each.matches(':disabled') || (each.tabIndex < 0 && each.getAttribute('role') !== 'tab')) return false
			// (the view of a game takes the focus for its keys: it is nothing to press)
			if (each instanceof HTMLCanvasElement) return false
			// (the words a screen reader has, out of sight)
			if (each.closest('.sr-only') || (each instanceof HTMLInputElement && each.type === 'hidden')) return false
			const face = faceOf(each)
			if (!there(face)) return false
			const box = face.getBoundingClientRect()
			return box.width > 3 && box.height > 3
		})
	}

	/** What has the focus, where it is in the scope */
	private focused(scope: HTMLElement): HTMLElement | undefined {
		const has = document.activeElement
		return has instanceof HTMLElement && has !== document.body && scope.contains(has) ? has : undefined
	}

	private hear(press: PadPress): boolean {
		if (!press.down) return true
		const scope = (this.scopeNow = this.scope())
		if (!scope) return false
		const { button, repeat } = press
		this.pads.act(() => {
			const way = WAYS[button]
			if (way) return this.go(scope, way)
			if (repeat) return
			// (a button of the screen's own for it, before what it does everywhere)
			const own = [...scope.querySelectorAll<HTMLElement>(`[data-pad~="${button}"]`)].find((each) => !each.matches(':disabled') && there(each))
			if (own) return own.click()
			if (button === 'A') this.press(scope)
			else if (button === 'B' || (button === 'Start' && scope !== document.body)) this.back(scope)
			else if (button === 'X') this.focused(scope)?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }))
			else if (button === 'LB') this.tab(scope, -1)
			else if (button === 'RB') this.tab(scope, 1)
		})
		return true
	}

	private frame(dt: number): void {
		if (inputDevice() !== 'gamepad') return
		this.since += dt * 1000
		const { left, right } = this.pads
		const pushed = Math.abs(left.x) + Math.abs(left.y) + Math.abs(right.y) > 0
		// (looked at now and then, and as a stick is used: a window opened by itself has the focus soon enough)
		if (!pushed && this.since - this.looked < LOOKS) return
		if (this.since - this.looked >= LOOKS || this.scopeNow === undefined) {
			this.looked = this.since
			this.scopeNow = this.scope()
		}
		const scope = this.scopeNow
		if (!scope) {
			this.stepping = undefined
			if (!this.ringed) return
			// (the game's again: what had the focus in the window does not keep it)
			this.ring(undefined)
			if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
			return
		}
		this.pads.act(() => {
			this.keep(scope)
			this.stick(scope, left)
			if (right.y) this.scrolled(scope)?.scrollBy({ top: right.y * SCROLL.speed * dt })
		})
	}

	/**
	 * The list of a screen whose buttons are drawn in the world, with keys of its own (`data-pad-keys`): the arrows walk it and
	 * Enter presses, as from the keyboard. With the focus in it, unless nothing there can have it
	 */
	private walked(scope: HTMLElement): HTMLElement | undefined {
		if (scope !== document.body) return undefined
		// (the last: a screen that is going away may still be there under the one that came)
		const list = [...scope.querySelectorAll<HTMLElement>('[data-pad-keys]')].filter((each) => !each.closest('[inert]')).pop()
		if (!list) return undefined
		if (!list.contains(document.activeElement)) list.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true })
		return list.contains(document.activeElement) ? list : undefined
	}

	/** The focus kept in what is open, and the ring on what has it */
	private keep(scope: HTMLElement): void {
		if (this.walked(scope)) return this.ring(undefined)
		const has = this.focused(scope)
		// (what was pressed is greyed meanwhile, or a list that has the keys itself: it stays)
		if (has && there(faceOf(has))) return this.ring(has)
		const first = this.first(scope)
		if (first) this.to(first, false)
		else this.ring(undefined)
	}

	private first(scope: HTMLElement): HTMLElement | undefined {
		// (a list or a menu that opened has the keys itself)
		if (scope.matches('[role="listbox"], [role="menu"]')) return scope
		const all = this.choices(scope)
		return (
			all.find((each) => each.hasAttribute('data-pad-first')) ??
			all.find((each) => each.hasAttribute('data-autofocus')) ??
			all.find((each) => each.closest('[data-pad-picks]') && each.getAttribute('aria-pressed') === 'true') ??
			all.find((each) => !each.closest('[data-pad-back]'))
		)
	}

	private to(element: HTMLElement, picks = true): void {
		element.focus({ preventScroll: true })
		faceOf(element).scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
		this.ring(element)
		if (picks && element.closest('[data-pad-picks]')) element.click()
	}

	private ring(element: HTMLElement | undefined): void {
		const face = element && faceOf(element)
		if (face === this.ringed && (!face || face.hasAttribute(RING))) return
		this.ringed?.removeAttribute(RING)
		this.ringed = face
		face?.setAttribute(RING, '')
	}

	private stick(scope: HTMLElement, left: Readonly<Stick>): void {
		const far = Math.max(Math.abs(left.x), Math.abs(left.y))
		if (far < (this.stepping ? STEP.off : STEP.on)) return void (this.stepping = undefined)
		const way: Way = Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'right' : 'left') : left.y > 0 ? 'down' : 'up'
		if (this.stepping?.way === way && this.since < this.stepping.next) return
		this.stepping = { way, next: this.since + (this.stepping?.way === way ? REPEATS.every : REPEATS.after) * 1000 }
		this.go(scope, way)
	}

	/** A step that way */
	private go(scope: HTMLElement, way: Way): void {
		// (sideways too, where the one it is at has no use for it)
		if (this.walked(scope)) return void (this.key(KEYS[way]) || (way === 'left' && this.key('ArrowUp')) || (way === 'right' && this.key('ArrowDown')))
		const has = this.focused(scope)
		// a list that is open, and a thing with a value of its own, have the arrows as they would from the keyboard
		if (scope.matches('[role="listbox"], [role="menu"]')) return void this.key(KEYS[way], has ?? scope)
		const flat = way === 'left' || way === 'right'
		if (has && flat && has.matches('[role="slider"]')) return void this.key(KEYS[way], has)
		if (flat && has instanceof HTMLInputElement && has.type === 'range') return slid(has, way === 'right' ? 1 : -1)
		const all = this.choices(scope)
		// (a screen whose buttons are not on the page: drawn in the world, with keys of its own)
		if (!all.length) return void this.key(KEYS[way])
		if (!has || !all.includes(has)) {
			const first = this.first(scope)
			return first && this.to(first)
		}
		const from = faceOf(has).getBoundingClientRect()
		const next = (some: HTMLElement[]) =>
			some[
				nextOn(
					from,
					some.map((each) => faceOf(each).getBoundingClientRect()),
					way
				)
			]
		// (in a list that is picked from, its own before what lies beside it)
		const list = has.closest('[data-pad-picks]')
		const to = (list && next(all.filter((each) => list.contains(each)))) ?? next(all)
		if (to) this.to(to)
		else if (!flat) this.scrolled(scope)?.scrollBy({ top: way === 'down' ? SCROLL.step : -SCROLL.step })
	}

	private press(scope: HTMLElement): void {
		if (this.walked(scope)) return void this.key('Enter')
		const has = this.focused(scope)
		if (scope.matches('[role="listbox"], [role="menu"]')) return void this.key('Enter', has ?? scope)
		if (!has) {
			const first = this.first(scope)
			if (first) this.to(first, false)
			else this.key('Enter')
			return
		}
		has.click()
		if (has.isConnected && has.closest('[data-pad-picks]')) has.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
	}

	private back(scope: HTMLElement): void {
		const taken = this.key('Escape', this.focused(scope) ?? (scope === document.body ? undefined : scope))
		if (taken || this.scope() !== scope) return
		const back = [...scope.querySelectorAll<HTMLElement>('[data-pad-back]')].find(there)
		back?.click()
	}

	private tab(scope: HTMLElement, by: number): void {
		const row = [...scope.querySelectorAll<HTMLElement>(TABS)].find(there)
		if (!row) return
		const all = this.choices(row)
		const now = all.findIndex((each) => ['aria-selected', 'aria-pressed', 'aria-current'].some((said) => each.getAttribute(said) === 'true'))
		// (none of them yet: the first, or the last)
		const next = all[now < 0 ? (by > 0 ? 0 : all.length - 1) : (now + by + all.length) % all.length]
		if (!next || next === all[now]) return
		this.to(next, false)
		next.click()
	}

	/** What the right stick scrolls: what holds the focus and scrolls, else the first of the scope that does */
	private scrolled(scope: HTMLElement): HTMLElement | undefined {
		const scrolls = (each: HTMLElement) => each.scrollHeight > each.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(each).overflowY)
		for (let each = this.focused(scope) ?? null; each && scope.contains(each); each = each.parentElement) if (scrolls(each)) return each
		return [...scope.querySelectorAll<HTMLElement>('*')].find((each) => each.scrollHeight > each.clientHeight + 4 && scrolls(each) && there(each))
	}

	/** A key pressed on the page for the controller. Whether somebody took it */
	private key(key: string, on: EventTarget = document.activeElement ?? document.body): boolean {
		const said = { key, code: key, bubbles: true, cancelable: true }
		const taken = !on.dispatchEvent(new KeyboardEvent('keydown', said))
		on.dispatchEvent(new KeyboardEvent('keyup', said))
		return taken
	}
}

/** A native slider a step on: its keys are the browser's own, which a page cannot press */
function slid(range: HTMLInputElement, by: number): void {
	const before = range.value
	// (a long one in twenty steps)
	const steps = Math.max(1, Math.round((Number(range.max || 100) - Number(range.min || 0)) / (Number(range.step) || 1) / 20))
	if (by > 0) range.stepUp(steps)
	else range.stepDown(steps)
	if (range.value === before) return
	range.dispatchEvent(new InputEvent('input', { bubbles: true }))
	range.dispatchEvent(new Event('change', { bubbles: true }))
}

/** The ring, put on the page as it is first needed: whatever the stylesheet of the page is */
function dress(): void {
	if (document.getElementById('vg-pad')) return
	const style = document.createElement('style')
	style.id = 'vg-pad'
	style.textContent = `
[${RING}] {
	outline: 3px solid var(--vg-pad-ring, #ffd873) !important;
	outline-offset: 2px !important;
	box-shadow: 0 0 0 2px rgb(0 0 0 / 0.75), 0 0 18px 4px color-mix(in srgb, var(--vg-pad-ring, #ffd873) 45%, transparent) !important;
}
[data-vg-device='gamepad'], [data-vg-device='gamepad'] * { cursor: none !important }`
	document.head.append(style)
}

/**
 * The menus of the page by a controller
 *
 * @beta
 */
export const padMenus = new PadMenus()

/** Whose signs are shown, for a stylesheet: on the page's root while the controller is used */
function markDevice(): void {
	const root = document.documentElement
	if (inputDevice() === 'gamepad') root.dataset.vgDevice = 'gamepad'
	else delete root.dataset.vgDevice
	root.dataset.vgPad = padKind()
}
