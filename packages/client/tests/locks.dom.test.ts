/**
 * The pointer and the keys kept in the game (S51): the pointer lock asked for as the setting says, the pointer it keeps
 * moved by the client and every event handed on to what is under it; losing it opens the pause menu, and the menu
 * gives it back. The keys the game uses asked for in full screen
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { Actions } from '#client/client/actions'
import { capturePointer, HOVER, KeyboardLock, type KeysHost, type LockHost, PointerLock, scrollFor } from '#client/client/locks'

/** What the browser has the pointer kept by, and full screen on: set by the stand-ins below */
let lockedTo: Element | null = null
let fullScreen: Element | null = null
let undo: (() => void)[] = []

beforeEach(() => {
	Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockedTo })
	Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullScreen })
	document.exitPointerLock = () => {
		lockedTo = null
		document.dispatchEvent(new Event('pointerlockchange'))
	}
})

afterEach(() => {
	for (const each of undo) each()
	undo = []
	lockedTo = fullScreen = null
	document.body.replaceChildren()
})

/** A game's element of 800 by 600 with two halves, a menu, and a browser that keeps the pointer when asked */
function game(options: { onEscape?: boolean } = {}) {
	const root = document.createElement('div')
	const left = document.createElement('button')
	const right = document.createElement('button')
	root.append(left, right)
	document.body.append(root)
	root.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0 }) as DOMRect
	document.elementFromPoint = (x: number) => (x < 400 ? left : right)
	const asked = vi.fn(() => {
		lockedTo = root
		document.dispatchEvent(new Event('pointerlockchange'))
		return Promise.resolve()
	})
	root.requestPointerLock = asked as typeof root.requestPointerLock
	const [open, setOpen] = createSignal(false)
	const menu = { open, show: () => setOpen(true), close: () => setOpen(false) }
	const client = {
		root,
		menu,
		view: {
			hud: { menu: { onEscape: options.onEscape } }
		},
		log: { debug: () => {}, error: () => {} },
		stopped: null
	} as LockHost
	const lock = new PointerLock(client)
	undo.push(() => lock.dispose())
	return { root, left, right, lock, asked, menu }
}

const pointer = (type: string, init: PointerEventInit = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, ...init })

describe('the pointer kept in the game', () => {
	it('is asked for by a press in the game, as the setting says, and not while the menu is open', () => {
		const { left, lock, asked, menu } = game()
		left.dispatchEvent(pointer('pointerdown'))
		expect(asked).not.toHaveBeenCalled()

		menu.show()
		lock.keep = 'always'
		left.dispatchEvent(pointer('pointerdown'))
		expect(asked).not.toHaveBeenCalled()

		menu.close()
		// closing the menu asks for it again, which a click on Resume lets the browser grant
		expect(asked).toHaveBeenCalledTimes(1)
		expect(lock.locked()).toBe(true)
	})

	it('leaves a click sent to anything but its element where it was sent: a label ticks its box', () => {
		const { root, lock } = game()
		lock.keep = 'always'
		root.dispatchEvent(pointer('pointerdown'))
		expect(lock.locked()).toBe(true)
		const box = document.createElement('input')
		box.type = 'checkbox'
		root.append(box)
		const heard = vi.fn()
		box.addEventListener('click', heard)
		box.click()
		expect(heard).toHaveBeenCalledOnce()
		expect(box.checked).toBe(true)
	})

	it('is kept in full screen only, when that is what is set', () => {
		const { root, lock, asked } = game()
		lock.keep = 'fullscreen'
		root.dispatchEvent(pointer('pointerdown'))
		expect(asked).not.toHaveBeenCalled()

		fullScreen = document.documentElement
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(lock.locked()).toBe(true)

		fullScreen = null
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(lock.locked()).toBe(false)
	})

	it('moves by what the browser says it moved, inside the game, and hands every event on to what is under it', async () => {
		const { root, left, right, lock } = game()
		root.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }))
		lock.keep = 'always'
		await Promise.resolve()
		expect(lock.locked()).toBe(true)
		expect(lock.at()).toEqual({ x: 100, y: 100 })

		const heard: string[] = []
		for (const [name, element] of [
			['left', left],
			['right', right]
		] as const) {
			for (const type of ['pointerover', 'pointerout', 'pointermove', 'pointerenter', 'pointerleave'])
				element.addEventListener(type, (event) => {
					if (event.target === element) heard.push(`${name} ${type} ${(event as PointerEvent).clientX}`)
				})
		}
		const atRoot: number[] = []
		root.addEventListener('pointermove', (event) => atRoot.push(event.clientX))

		// the browser sends it to the element the pointer is kept by, where it was when it was kept
		root.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100, movementX: 400, movementY: 20 }))
		expect(lock.at()).toEqual({ x: 500, y: 120 })
		expect(heard).toEqual([
			'left pointerout 500',
			'left pointerleave 500',
			'right pointerover 500',
			'right pointerenter 500',
			'right pointermove 500'
		])
		// what holds it hears it as it bubbles, and never the browser's own
		expect(atRoot).toEqual([500])
		expect(right.hasAttribute(HOVER) && root.hasAttribute(HOVER)).toBe(true)
		expect(left.hasAttribute(HOVER)).toBe(false)

		// it does not leave the game
		root.dispatchEvent(pointer('pointermove', { movementX: 10_000, movementY: -10_000 }))
		expect(lock.at()).toEqual({ x: 799, y: 0 })
		// and is drawn where it is
		lock.refresh()
		expect(lock.cursor.style.display).toBe('')
		expect(lock.cursor.style.transform).toMatch(/^translate\(79\dpx, -?\d+px\)$/)
	})

	it.each([
		['one image', 'url("sword.png") 6 3, auto'],
		['the first of a set for finer screens', 'image-set(url("sword.png") 1x, url("sword@2x.png") 2x) 6 3, auto']
	])('is drawn with the cursor the game says: %s', async (_, css) => {
		const { root, left, lock } = game()
		await lock.lock()
		const styles = vi
			.spyOn(window, 'getComputedStyle')
			.mockImplementation((of) => ({ cursor: of === root || of === left ? css : 'auto' }) as CSSStyleDeclaration)
		undo.push(() => styles.mockRestore())
		lock.refresh()
		expect(lock.cursor.querySelector('img')!.getAttribute('src')).toBe('sword.png')
	})

	it('stays on what a button was pressed on until it is let go of, and clicks what holds both', async () => {
		const { root, left, right, lock } = game()
		root.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }))
		lock.keep = 'always'
		await Promise.resolve()
		const moves: string[] = []
		left.addEventListener('pointermove', () => moves.push('left'))
		right.addEventListener('pointermove', () => moves.push('right'))
		const clicks: EventTarget[] = []
		root.addEventListener('click', (event) => clicks.push(event.target!))

		root.dispatchEvent(pointer('pointerdown', { buttons: 1 }))
		root.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1 }))
		root.dispatchEvent(pointer('pointermove', { movementX: 400, buttons: 1 }))
		expect(moves).toEqual(['left'])
		root.dispatchEvent(pointer('pointerup', { buttons: 0 }))
		root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
		root.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(clicks).toEqual([root])

		// let go of: it is over what is under it again
		root.dispatchEvent(pointer('pointermove', { movementX: 1 }))
		expect(moves).toEqual(['left', 'right'])
		expect(right.hasAttribute(HOVER)).toBe(true)
	})

	it('opens the pause menu when it is lost, and is given back by the menu without that', async () => {
		const { lock, menu } = game()
		lock.keep = 'always'
		await Promise.resolve()
		const changes: [boolean, boolean][] = []
		lock.onChange((locked, lost) => changes.push([locked, lost]))

		// Esc: the browser lets it go by itself
		lockedTo = null
		document.dispatchEvent(new Event('pointerlockchange'))
		expect(menu.open()).toBe(true)
		expect(changes).toEqual([[false, true]])

		menu.close()
		expect(lock.locked()).toBe(true)
		menu.show()
		expect(lock.locked()).toBe(false)
		expect(changes).toEqual([
			[false, true],
			[true, false],
			[false, false]
		])
	})

	it('opens no pause menu when the app around a game played behind its menus takes the pointer, nor takes it back (B37)', async () => {
		// the living scene behind the start screen: a game kept in the app's element, whose own screens keep the pointer too
		const behind = game()
		const app = document.createElement('div')
		const button = document.createElement('button')
		document.body.append(app)
		app.append(behind.root, button)
		const appAsked = vi.fn(() => {
			lockedTo = app
			document.dispatchEvent(new Event('pointerlockchange'))
			return Promise.resolve()
		})
		app.requestPointerLock = appAsked as typeof app.requestPointerLock
		const screens = new PointerLock({
			...({ root: app, stopped: false, view: { hud: undefined }, log: { debug: () => {}, error: () => {} } } as unknown as LockHost),
			menu: { open: () => false, show: () => {} }
		})
		undo.push(() => screens.dispose())
		behind.lock.keep = 'always'
		expect(behind.lock.locked()).toBe(true)
		screens.keep = 'always'
		// a click on the menu's button: the app's screens take the pointer
		button.dispatchEvent(pointer('pointerdown'))
		expect(appAsked).toHaveBeenCalled()
		expect(lockedTo).toBe(app)
		expect(behind.lock.locked()).toBe(false)
		expect(behind.menu.open()).toBe(false)
		// the game behind asks again as it would (full screen goes on or off), and leaves the app's pointer where it is
		const asks = behind.asked.mock.calls.length
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(behind.asked).toHaveBeenCalledTimes(asks)
		expect(lockedTo).toBe(app)
		expect(behind.menu.open()).toBe(false)
		// Esc on the app's screens lets the pointer go: the game behind never had it, and opens nothing
		lockedTo = null
		document.dispatchEvent(new Event('pointerlockchange'))
		expect(behind.menu.open()).toBe(false)
	})

	it('leaves the menu shut when the game keeps Esc for itself', async () => {
		const { lock, menu } = game({ onEscape: false })
		lock.keep = 'always'
		await Promise.resolve()
		lockedTo = null
		document.dispatchEvent(new Event('pointerlockchange'))
		expect(menu.open()).toBe(false)
	})

	it('captures no pointer while it is kept: the browser refuses it then', async () => {
		const element = document.createElement('div')
		const capture = vi.fn()
		element.setPointerCapture = capture
		capturePointer(element, 1)
		expect(capture).toHaveBeenCalledTimes(1)
		lockedTo = element
		capturePointer(element, 1)
		expect(capture).toHaveBeenCalledTimes(1)
	})
})

describe('the keys kept in full screen', () => {
	function keys(options: { enabled?: boolean } = {}) {
		const root = document.createElement('div')
		document.body.append(root)
		const lock = vi.fn(() => Promise.resolve())
		const unlock = vi.fn()
		Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock, unlock } })
		undo.push(() => delete (navigator as { keyboard?: unknown }).keyboard)
		const actions = new Actions([
			{ id: 'worker.idle', label: 'Next idle worker', group: 'selection', default: ['F8'] },
			{ id: 'group.1', label: 'Group 1', group: 'groups', default: ['Ctrl+Digit1', 'MouseMiddle'] }
		])
		const client = { root, keys: actions, log: { debug: () => {} } } as KeysHost
		const kept = new KeyboardLock(client)
		if (options.enabled === false) kept.enabled = false
		undo.push(() => kept.dispose())
		return { kept, lock, unlock, actions }
	}

	it('asks for Esc and every key an action is on, in full screen, and gives them back after', async () => {
		const { kept, lock, unlock, actions } = keys()
		expect(kept.codes()).toEqual(['Escape', 'F8', 'Digit1'])
		expect(lock).not.toHaveBeenCalled()

		fullScreen = document.documentElement
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(lock).toHaveBeenLastCalledWith(['Escape', 'F8', 'Digit1'])
		await Promise.resolve()
		expect(kept.locked()).toBe(true)

		// the player's own keys are the ones asked for
		actions.bind('worker.idle', ['F2'])
		expect(lock).toHaveBeenLastCalledWith(['Escape', 'F2', 'Digit1'])

		fullScreen = null
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(unlock).toHaveBeenCalled()
		expect(kept.locked()).toBe(false)
	})

	it('asks for nothing when the game says not to', () => {
		const { lock } = keys({ enabled: false })
		fullScreen = document.documentElement
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(lock).not.toHaveBeenCalled()
	})
})

describe('a wheel handed on while the pointer is kept', () => {
	/** A list that shows 100 of its 500 pixels, scrolled to `top`, with a row in it */
	function list(top: number, overflow = 'auto') {
		const box = document.createElement('div')
		box.style.overflowY = overflow
		const row = document.createElement('p')
		box.append(row)
		document.body.append(box)
		Object.defineProperties(box, {
			clientHeight: { configurable: true, value: 100 },
			scrollHeight: { configurable: true, value: 500 }
		})
		box.scrollTop = top
		box.scrollBy = vi.fn() as typeof box.scrollBy
		return { box, row }
	}

	it('scrolls what holds what it is over, as the browser does for its own (an Electron panel kept still before)', () => {
		const { box, row } = list(0)
		scrollFor(row, new WheelEvent('wheel', { deltaY: 40 }))
		expect(box.scrollBy).toHaveBeenCalledWith({ left: 0, top: 40 })
	})

	it('turns lines into pixels', () => {
		const { box, row } = list(0)
		scrollFor(row, new WheelEvent('wheel', { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE }))
		expect(box.scrollBy).toHaveBeenCalledWith({ left: 0, top: 48 })
	})

	it('scrolls nothing that cannot scroll, or is at its end that way', () => {
		const still = list(0, 'hidden')
		scrollFor(still.row, new WheelEvent('wheel', { deltaY: 40 }))
		expect(still.box.scrollBy).not.toHaveBeenCalled()
		const top = list(0)
		scrollFor(top.row, new WheelEvent('wheel', { deltaY: -40 }))
		expect(top.box.scrollBy).not.toHaveBeenCalled()
	})
})
