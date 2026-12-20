/**
 * Menus that move (UX1): what goes is kept until its going is over, and gone at once where nothing moves; what is in a
 * `Stagger` comes in one after another; a screen goes over to the next with the one before kept, out of reach, as it
 * goes; the app's screens slide and play their sounds; the client's menu, pause menu and end of game are made of them
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { Presence, render, ScreenTransition, Stagger, UiSoundContext } from '#client/ui/kit/index'
import type { UiSounds } from '#client/client/uiSounds'
import { classes } from '#client/ui/kit/index'
import { MenuScreen, menuScene, type Scene, startApp } from '@v12-engine/client/app'
import { createScenes } from '#client/app/scenes'

const settled = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))
let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	motionNow = undefined
})

/**
 * The page's styles, with the animation an element says it runs (`data-animated`: its name and length) where the test
 * page has no stylesheet to run one: what Ark's presence reads to know whether to wait for it
 */
beforeEach(() => {
	const real = window.getComputedStyle.bind(window)
	vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
		const style = real(element, pseudo)
		return new Proxy(style, {
			get(target, key) {
				const animated = ((element as HTMLElement).dataset?.['animated'] ?? element.parentElement?.dataset['animatedChildren'])?.split(' ')
				if (key === 'getPropertyValue')
					return (name: string) => (name === '--vg-motion' && motionNow !== undefined ? String(motionNow) : target.getPropertyValue(name))
				if (animated && key === 'animationName') return animated[0]
				if (animated && key === 'animationDuration') return animated[1]
				const value = Reflect.get(target, key)
				return typeof value === 'function' ? value.bind(target) : value
			}
		})
	})
	// (and the test's page is one in sight, which runs what it says it runs: Ark's presence asks both)
	const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
	const animations = Object.getOwnPropertyDescriptor(Element.prototype, 'getAnimations')
	if (animations) delete (Element.prototype as { getAnimations?: unknown }).getAnimations
	undo.push(() => {
		vi.restoreAllMocks()
		visibility.mockRestore()
		if (animations) Object.defineProperty(Element.prototype, 'getAnimations', animations)
	})
})

/** A box on the page, and what is drawn into it taken out after the test */
function mount(component: () => unknown): HTMLElement {
	const box = document.createElement('div')
	document.body.append(box)
	undo.push(render(box, component as never, {}))
	return box
}

/** How much things move, as the stylesheet would say (`--vg-motion`): unsaid, as on a page without it, when left out */
let motionNow: number | undefined
function moving(motion: number) {
	motionNow = motion
}

describe('Presence', () => {
	it('keeps what goes, closed, until its animation is over, then takes it out', async () => {
		const [present, setPresent] = createSignal(true)
		const told: string[] = []
		const box = mount(() => (
			<Presence present={present()} data-animated='hud-out 1s' onExitComplete={() => told.push('gone')} data-it>
				it
			</Presence>
		))
		const it = () => box.querySelector<HTMLElement>('[data-it]')
		expect(it()?.dataset['state']).toBe('open')
		expect(it()?.className).toContain(classes.motion.presence)
		setPresent(false)
		await settled()
		// still there, going
		expect(it()?.dataset['state']).toBe('closed')
		expect(told).toEqual([])
		it()!.dispatchEvent(new Event('animationend'))
		await settled()
		expect(it()).toBeNull()
		expect(told).toEqual(['gone'])
	})

	it('takes it out at once where nothing moves (an animation of no length), and slides where it says', async () => {
		const [present, setPresent] = createSignal(true)
		const told: string[] = []
		const box = mount(() => (
			<Presence present={present()} motion='slide' data-animated='slide-out 0s' onExitComplete={() => told.push('gone')} data-it>
				it
			</Presence>
		))
		expect(box.querySelector('[data-it]')?.className).toContain(classes.motion.slide)
		setPresent(false)
		await settled()
		expect(box.querySelector('[data-it]')).toBeNull()
		expect(told).toEqual(['gone'])
	})

	it('is not made until it is first there', async () => {
		const [present, setPresent] = createSignal(false)
		const box = mount(() => (
			<Presence present={present()} data-it>
				it
			</Presence>
		))
		expect(box.querySelector('[data-it]')).toBeNull()
		setPresent(true)
		await settled()
		expect(box.querySelector('[data-it]')?.textContent).toBe('it')
	})
})

describe('Stagger', () => {
	it('is a box of the stagger class, its step said for the stylesheet', () => {
		const box = mount(() => (
			<Stagger class='grid' step={60} data-it>
				<button>a</button>
				<button>b</button>
			</Stagger>
		))
		const it = box.querySelector<HTMLElement>('[data-it]')!
		expect(it.className).toBe(`${classes.motion.stagger} grid`)
		expect(it.style.getPropertyValue('--vg-stagger')).toBe('60ms')
		expect(it.children).toHaveLength(2)
	})
})

describe('ScreenTransition', () => {
	const screens = (box: HTMLElement) =>
		[...box.querySelectorAll<HTMLElement>('[data-screen-transition] > *')].map(
			(each) => `${each.textContent}:${each.dataset['state']}${each.inert ? ':inert' : ''}`
		)

	it('keeps the screen before as it goes, out of reach, the next over it; the one before gone once it has gone', async () => {
		moving(1)
		const [screen, setScreen] = createSignal('main')
		const box = mount(() => <ScreenTransition screen={screen()}>{(page) => <p>{page}</p>}</ScreenTransition>)
		box.querySelector<HTMLElement>('[data-screen-transition]')!.dataset['animatedChildren'] = 'slide-out 1s'
		expect(screens(box)).toEqual(['main:open'])
		setScreen('settings')
		await settled()
		expect(screens(box)).toEqual(['main:closed:inert', 'settings:open'])
		box.querySelector('[data-screen-going]')!.dispatchEvent(new Event('animationend'))
		await settled()
		expect(screens(box)).toEqual(['settings:open'])
	})

	it('goes over at once where nothing moves, with no frame of the one before', async () => {
		moving(0)
		const [screen, setScreen] = createSignal('main')
		const box = mount(() => <ScreenTransition screen={screen()}>{(page) => <p>{page}</p>}</ScreenTransition>)
		setScreen('keys')
		await Promise.resolve()
		expect(screens(box)).toEqual(['keys:open'])
	})

	it('cuts where it says, whatever moves', async () => {
		moving(1)
		const [screen, setScreen] = createSignal(1)
		const box = mount(() => (
			<ScreenTransition screen={screen()} motion='cut'>
				{(page) => <p>{page}</p>}
			</ScreenTransition>
		))
		setScreen(2)
		await Promise.resolve()
		expect(screens(box)).toEqual(['2:open'])
	})
})

describe("the client's menu", () => {
	const menu = menuScene({
		id: 'home',
		name: 'Home',
		title: 'A game',
		buttons: [
			{ label: 'Play', run: () => {} },
			{ label: 'Settings', run: () => {} }
		]
	})

	it('has its buttons come in one after another, slides off as it goes, and plays the screen’s sounds', async () => {
		const heard: (keyof UiSounds)[] = []
		const box = mount(() => (
			<UiSoundContext.Provider value={(sound) => heard.push(sound)}>
				<MenuScreen scene={menu} goTo={(() => {}) as never} scenes={createScenes([menu])} />
			</UiSoundContext.Provider>
		))
		const buttons = box.querySelector<HTMLElement>('[data-menu-buttons]')!
		expect(buttons.className).toContain(classes.motion.stagger)
		expect(buttons.className).toContain(classes.motion.leaves)
		expect(heard).toEqual(['open'])
		const play = buttons.querySelector('button')!
		play.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
		// moving within the button is not coming onto it again
		play.firstChild?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: play } as PointerEventInit))
		play.click()
		expect(heard).toEqual(['open', 'hover', 'press'])
	})
})

describe('the app', () => {
	/** A scene that can go to another, as it is given the way */
	const goesTo = (id: string, to: string): Scene => ({
		id,
		name: id,
		open(element, { goTo }) {
			element.textContent = `the ${id}`
			;(window as unknown as { go: () => void }).go = () => goTo(to)
			return () => {}
		}
	})
	const stored = {
		settings: {
			read: async () => ({ id: 'settings', values: { motion: 'full' } }),
			write: async () => {},
			list: async () => [],
			remove: async () => {}
		} as never
	}
	const layers = (target: HTMLElement) => [...target.querySelectorAll<HTMLElement>('[data-scene-layer]')]

	it('slides a scene in over the one before, which says it is leaving until the next has come', async () => {
		const target = document.createElement('div')
		document.body.append(target)
		const started = startApp({ target, scenes: [goesTo('old', 'new'), goesTo('new', 'old')], start: 'old', stores: stored, transition: 'slide' })
		undo.push(() => started.dispose())
		await settled()
		;(window as unknown as { go: () => void }).go()
		await settled()
		expect(layers(target).map((layer) => layer.dataset['sceneLayer'])).toEqual(['shown', 'slide'])
		expect(layers(target)[1]!.className).toContain('animate-scene-slide')
		expect(layers(target)[0]!.hasAttribute('data-scene-leaving')).toBe(true)
		expect(layers(target)[1]!.hasAttribute('data-scene-leaving')).toBe(false)
		layers(target)[1]!.dispatchEvent(new Event('animationend'))
		await settled()
		expect(layers(target).map((layer) => layer.dataset['sceneLayer'])).toEqual(['shown'])
		expect(layers(target)[0]!.hasAttribute('data-scene-leaving')).toBe(false)
		expect(target.textContent).toContain('the new')
	})
})
