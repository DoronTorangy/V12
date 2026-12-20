/**
 * The page behaves like a game (FS1): full screen asked on the app's element and kept through the scenes, a button for
 * it on the menus, and the browser's gestures held off while the app stands
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { menuScene, startApp, type StartedApp } from '@v12-engine/client/app'
import { fullscreenHostOf } from '#client/client/fullscreenHost'

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

const home = menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [{ label: 'Stay', run: () => {} }] })

function open(options: Partial<Parameters<typeof startApp>[0]> = {}): { target: HTMLElement; app: StartedApp } {
	const target = document.createElement('div')
	document.body.append(target)
	const app = startApp({ target, scenes: [home], start: 'home', ...options })
	return { target, app }
}

/** jsdom has no full screen: the element asked is what the document says is full screen */
function fullScreenOf() {
	let shown: Element | null = null
	Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
	Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => shown })
	const asked: Element[] = []
	HTMLElement.prototype.requestFullscreen = function (this: HTMLElement) {
		asked.push(this)
		shown = this
		document.dispatchEvent(new Event('fullscreenchange'))
		return Promise.resolve()
	}
	document.exitFullscreen = () => {
		shown = null
		document.dispatchEvent(new Event('fullscreenchange'))
		return Promise.resolve()
	}
	return asked
}

/** (the test DOM's wheel event leaves Ctrl out) */
const wheel = (ctrlKey: boolean) => Object.assign(new Event('wheel', { bubbles: true, cancelable: true }), { ctrlKey })

describe('the app in full screen', () => {
	it('asks it on its own element, and leaves it', async () => {
		const asked = fullScreenOf()
		const { target, app } = open()
		expect(await app.fullscreen()).toBe(true)
		expect(asked).toEqual([target])
		expect(await app.fullscreen()).toBe(false)
		app.dispose()
	})

	it('asks a shell’s host in place of the page, for the app, its button and a game’s corner button, and never the page', async () => {
		const asked = fullScreenOf()
		let on = false
		const host = vi.fn(async (want?: boolean) => {
			if (want !== undefined) on = want
			return on
		})
		const { target, app } = open({ fullscreenHost: host })
		expect(await app.fullscreen()).toBe(true)
		expect(on).toBe(true)
		expect(await app.fullscreen()).toBe(false)
		expect(await app.fullscreen(true)).toBe(true)
		// the button says what the host says, once the window moves, and toggles it
		const button = await vi.waitFor(() => {
			const found = target.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
			expect(found).not.toBeNull()
			return found!
		})
		button.click()
		await vi.waitFor(() => expect(on).toBe(false))
		window.dispatchEvent(new Event('resize'))
		await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'))
		// and a game's own button finds it from where the game is, inside the app's element
		const inside = target.appendChild(document.createElement('div'))
		expect(fullscreenHostOf(inside)).toBe(host)
		expect(fullscreenHostOf(document.createElement('div'))).toBeUndefined()
		expect(asked).toEqual([])
		app.dispose()
	})

	it('has a button on its menus, which asks for it, and none where the app says so', async () => {
		const asked = fullScreenOf()
		const { target, app } = open()
		const button = await vi.waitFor(() => {
			const found = target.querySelector<HTMLButtonElement>('button[aria-label="Full screen"]')
			expect(found).not.toBeNull()
			return found!
		})
		button.click()
		expect(asked).toEqual([target])
		await vi.waitFor(() => expect(target.querySelector('button[aria-label="Leave full screen"]')).not.toBeNull())
		app.dispose()
		const without = open({ fullscreenButton: false })
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(without.target.querySelector('button[aria-label*="ull screen"]')).toBeNull()
		without.app.dispose()
	})
})

describe('the browser held off', () => {
	it('prevents page zoom by Ctrl and the wheel, by Ctrl with +, - and 0, and the browser context menu, while the app stands', async () => {
		const { target, app } = open()
		await vi.waitFor(() => expect(document.head.textContent).toContain('overscroll-behavior'))
		const sent = (event: Event) => (target.dispatchEvent(event), event.defaultPrevented)
		expect(sent(wheel(true))).toBe(true)
		expect(sent(wheel(false))).toBe(false)
		for (const key of ['+', '-', '0'])
			expect(sent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }))).toBe(true)
		expect(sent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true }))).toBe(false)
		expect(sent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))).toBe(true)
		// text keeps its own menu
		const field = document.createElement('input')
		target.append(field)
		const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
		field.dispatchEvent(menu)
		expect(menu.defaultPrevented).toBe(false)
		app.dispose()
		expect(document.head.textContent).not.toContain('overscroll-behavior')
		expect(sent(wheel(true))).toBe(false)
	})

	it('keeps the back swipe on the page: a step back is put forward again', async () => {
		const { app } = open()
		await vi.waitFor(() => expect(document.head.textContent).toContain('overscroll-behavior'))
		const push = vi.spyOn(history, 'pushState')
		window.dispatchEvent(new PopStateEvent('popstate'))
		expect(push).toHaveBeenCalledTimes(1)
		app.dispose()
		window.dispatchEvent(new PopStateEvent('popstate'))
		expect(push).toHaveBeenCalledTimes(1)
	})

	it('is off with guards: false', async () => {
		const { target, app } = open({ guards: false })
		await new Promise((resolve) => setTimeout(resolve, 30))
		const event = wheel(true)
		target.dispatchEvent(event)
		expect(event.defaultPrevented).toBe(false)
		app.dispose()
	})
})

describe('the keys on a menu in full screen', () => {
	it('asks the browser for Esc, and gives it back as full screen ends', async () => {
		fullScreenOf()
		const lock = vi.fn(() => Promise.resolve())
		const unlock = vi.fn()
		Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock, unlock } })
		const { app } = open()
		await vi.waitFor(() => expect(document.head.textContent).toContain('overscroll-behavior'))
		await new Promise((resolve) => setTimeout(resolve, 10))
		await app.fullscreen(true)
		expect(lock).toHaveBeenCalledWith(['Escape'])
		await app.fullscreen(false)
		expect(unlock).toHaveBeenCalled()
		app.dispose()
		Reflect.deleteProperty(navigator, 'keyboard')
	})
})
