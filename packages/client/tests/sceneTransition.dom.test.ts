/**
 * Scenes change behind a transition (LD1): the one shown stays until the next is ready, that comes in over it, and only
 * then the one before ends; nothing is seen between them
 */
import { afterEach, describe, expect, it } from 'vitest'

import { asGameScene, lazyScene, menuScene, type Scene, type SceneTransitionProps, startApp, type StartAppOptions } from '@v12-engine/client/app'

const settled = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
afterEach(() => document.body.replaceChildren())

/** The player's setting, as the settings keep it: what moves (`full`) and what does not (`less`) */
const moving = (motion: 'full' | 'less' = 'full') => ({
	settings: {
		read: async () => ({ id: 'settings', values: { motion } }),
		write: async () => {},
		list: async () => [],
		remove: async () => {}
	} as never
})

function scene(id: string, log: string[], ready?: { release?: () => void }, more: Partial<Scene> = {}): Scene {
	return {
		id,
		name: id,
		...more,
		open(element, { hold }) {
			element.textContent = `the ${id}`
			log.push(`${id} opened`)
			if (ready) ready.release = hold()
			return () => log.push(`${id} ended`)
		}
	}
}

function app(scenes: Scene[], start: string, more: Partial<StartAppOptions> = {}, motion?: 'full' | 'less') {
	const target = document.createElement('div')
	document.body.append(target)
	const started = startApp({ target, scenes, start, stores: moving(motion), ...more })
	return { target, started }
}
const layers = (target: HTMLElement) => [...target.querySelectorAll<HTMLElement>('[data-scene-layer]')]
const states = (target: HTMLElement) => layers(target).map((layer) => layer.dataset['sceneLayer'])
/** What the app does with a scene that goes to another: the way to it, as a scene is given it */
const goesTo = (id: string, to: string): Scene => ({
	id,
	name: id,
	open(element, { goTo }) {
		element.textContent = `the ${id}`
		;(window as unknown as { go: () => void }).go = () => goTo(to)
		return () => {}
	}
})
const go = () => (window as unknown as { go: () => void }).go()

describe('going to another scene', () => {
	it('keeps the old one until the new one says it is ready, out of sight, then fades it in, then ends the old', async () => {
		const log: string[] = []
		const ready: { release?: () => void } = {}
		const { target } = app([goesTo('old', 'new'), scene('new', log, ready)], 'old')
		await settled()
		go()
		await settled()
		// both there, the new one out of sight and out of reach, the old one still what is seen
		expect(log).toEqual(['new opened'])
		expect(target.textContent).toContain('the old')
		expect(states(target)).toEqual(['shown', 'held'])
		expect(layers(target)[1]!.className).toContain('opacity-0')
		expect(layers(target)[1]!.inert).toBe(true)
		expect(layers(target)[0]!.inert).toBe(true)
		await settled(50)
		expect(states(target)).toEqual(['shown', 'held'])
		ready.release!()
		await settled()
		expect(states(target)).toEqual(['shown', 'fade'])
		expect(layers(target)[1]!.className).toContain('animate-scene-in')
		expect(layers(target)[1]!.className).not.toContain('opacity-0')
		expect(target.textContent).toContain('the old')
		layers(target)[1]!.dispatchEvent(new Event('animationend'))
		await settled()
		expect(states(target)).toEqual(['shown'])
		expect(target.textContent).not.toContain('the old')
		expect(target.textContent).toContain('the new')
		expect(layers(target)[0]!.inert).toBe(false)
		expect(layers(target)[0]!.className).toBe('relative h-full')
	})

	it('fades at once a scene that holds nothing, and ends a fade where no frame ever comes', async () => {
		const log: string[] = []
		const { target } = app([goesTo('old', 'new'), scene('new', log)], 'old')
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'fade'])
		await settled(600)
		expect(states(target)).toEqual(['shown'])
	})

	it('cuts where the player asked for less motion, and where a scene or the app says so', async () => {
		for (const [more, motion, own] of [
			[{}, 'less', {}],
			[{ transition: 'cut' }, 'full', {}],
			[{}, 'full', { transition: 'cut' }]
		] as [Partial<StartAppOptions>, 'less' | 'full', Partial<Scene>][]) {
			const log: string[] = []
			const { target } = app([goesTo('old', 'new'), scene('new', log, undefined, own)], 'old', more, motion)
			await settled()
			go()
			await settled()
			expect(states(target)).toEqual(['shown'])
			expect(target.textContent).toContain('the new')
			expect(target.textContent).not.toContain('the old')
			target.remove()
		}
	})

	it('runs a game’s own transition, given both elements, until it says it is done', async () => {
		const log: string[] = []
		let given: SceneTransitionProps | undefined
		const wipe = (props: SceneTransitionProps) => {
			given = props
			const element = document.createElement('div')
			element.dataset['wipe'] = ''
			return element
		}
		const { target } = app([goesTo('old', 'new'), scene('new', log)], 'old', { transition: wipe })
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'own'])
		expect(given?.from.textContent).toContain('the old')
		expect(given?.to.textContent).toContain('the new')
		expect(target.querySelector('[data-wipe]')).not.toBeNull()
		given!.done()
		await settled()
		expect(states(target)).toEqual(['shown'])
		expect(target.querySelector('[data-wipe]')).toBeNull()
		expect(target.textContent).not.toContain('the old')
	})

	it('goes elsewhere over one held: the one held ended, the next on its way', async () => {
		const log: string[] = []
		const slow: { release?: () => void } = {}
		let goTo!: (to: string) => void
		const old: Scene = {
			id: 'old',
			name: 'old',
			open(element, context) {
				element.textContent = 'the old'
				goTo = (to) => context.goTo(to)
				return () => log.push('old ended')
			}
		}
		const { target } = app([old, scene('slow', log, slow), scene('other', log)], 'old')
		await settled()
		goTo('slow')
		await settled()
		goTo('other')
		await settled()
		expect(log).toEqual(['slow opened', 'slow ended', 'other opened'])
		expect(states(target)).toEqual(['shown', 'fade'])
		// what the one dropped says now changes nothing
		slow.release!()
		await settled()
		expect(target.textContent).toContain('the other')
	})

	it('brings in as it is a scene not ready in time, so that a load that hangs does not hold a dead page', async () => {
		const log: string[] = []
		const { target } = app([goesTo('old', 'new'), scene('new', log, {})], 'old', { patience: 0.05 })
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'held'])
		await settled(60)
		expect(states(target)).toEqual(['shown', 'fade'])
	})

	it('holds on for a scene fetched as it opens and for what that scene holds; a fetch that fails says so at once', async () => {
		const log: string[] = []
		const ready: { release?: () => void } = {}
		let arrive!: (made: Scene) => void
		const { target } = app(
			[goesTo('old', 'new'), lazyScene('new', 'new', () => new Promise<Scene>((resolve) => (arrive = resolve))), scene('never', log)],
			'old'
		)
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'held'])
		arrive(scene('new', log, ready))
		await settled()
		expect(log).toEqual(['new opened'])
		expect(states(target)).toEqual(['shown', 'held'])
		ready.release!()
		await settled()
		expect(states(target)).toEqual(['shown', 'fade'])

		const broken = lazyScene('broken', 'broken', () => Promise.reject(new Error('no such file')))
		const second = app([goesTo('old', 'broken'), broken], 'old')
		await settled()
		go()
		await settled()
		expect(states(second.target)).toEqual(['shown', 'fade'])
		expect(second.target.textContent).toContain('broken')
	})

	it('holds the scene before for a game until it could not be loaded, whose error screen comes in', async () => {
		let fail!: (error: Error) => void
		const game = asGameScene({ id: 'game', name: 'The game', load: () => new Promise((_, reject) => (fail = reject)) })
		const { target } = app([goesTo('old', 'game'), game], 'old', { patience: 60 })
		await settled()
		go()
		await expect.poll(() => fail, { timeout: 20_000 }).toBeTypeOf('function')
		expect(states(target)).toEqual(['shown', 'held'])
		fail(new Error('no map'))
		await expect.poll(() => states(target)).toEqual(['shown', 'fade'])
	}, 30_000)

	it('comes in at once for a game with a loading screen of its own, which then shows', async () => {
		const game = asGameScene({ id: 'game', name: 'The game', loading: { text: 'Marching' }, load: () => new Promise(() => {}) })
		const { target } = app([goesTo('old', 'game'), game], 'old')
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'fade'])
	})

	it('shows the first scene at once, and a menu’s behind holds nothing back', async () => {
		const behind = asGameScene({ id: 'behind', name: 'Behind', load: () => new Promise(() => {}) })
		const { target } = app([goesTo('old', 'home'), menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [], behind })], 'old')
		expect(states(target)).toEqual(['shown'])
		await settled()
		go()
		await settled()
		expect(states(target)).toEqual(['shown', 'fade'])
	})

	describe('a menu’s living backdrop (LD2)', () => {
		const home = (behind: unknown) => menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [], behind: behind as never })
		const waiting = () => asGameScene({ id: 'behind', name: 'Behind', load: () => new Promise(() => {}) })
		const backdrop = (target: HTMLElement) => target.querySelector<HTMLElement>('[data-menu-behind] > [data-backdrop]')!

		it('shows no loading text while it loads, its picture out of sight, whatever loading screen the scene has', async () => {
			const own = asGameScene({ id: 'behind', name: 'Behind', loading: { text: 'Marching' }, load: () => new Promise(() => {}) })
			for (const behind of [waiting(), own]) {
				const { target } = app([home(behind)], 'home')
				await settled(60)
				expect(backdrop(target).dataset['backdrop']).toBe('loading')
				expect(backdrop(target).style.opacity).toBe('0')
				expect(backdrop(target).style.transition).toContain('opacity')
				expect(target.querySelector('[data-loading]')).toBeNull()
				expect(target.textContent).not.toMatch(/Preparing|Marching/)
				document.body.replaceChildren()
			}
		})

		it('shows a loading screen where the menu says one, { scene, loading }', async () => {
			const { target } = app([home({ scene: waiting(), loading: { text: 'Warming up' } })], 'home')
			await expect.poll(() => target.textContent).toContain('Warming up')
			expect(backdrop(target).dataset['backdrop']).toBe('loading')
		})
	})
})
