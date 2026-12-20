/**
 * An app of scenes, started (L31): the scenes an app has are its own, handed to it (`createScenes`, `startApp`), where
 * the app drew one list for the page, a module's own, with the example's scenes in it
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScenes, exitButton, isGameScene, isLazyScene, lazyScene, menuScene, type Scene, sceneLoaded, startApp } from '@v12-engine/client/app'
import { sceneRef } from '#client/app/types'

const settled = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
afterEach(() => document.body.replaceChildren())

const menu = menuScene({
	id: 'menu',
	name: 'Menu',
	title: 'My game',
	buttons: [{ label: 'Credits', scene: sceneRef('credits') }, { label: 'Back' }]
})
const credits = (shown: string[]): Scene<{ by?: string }> => ({
	id: 'credits',
	name: 'Credits',
	open(element, { args }) {
		element.textContent = `Made by ${args.by ?? 'someone'}`
		shown.push('credits')
		return () => shown.push('gone')
	}
})

function page(): HTMLElement {
	const target = document.createElement('div')
	document.body.append(target)
	return target
}
const button = (target: HTMLElement, label: string) => [...target.querySelectorAll('button')].find((each) => each.textContent?.includes(label))!

describe('exitButton', () => {
	it('shows on the menu only where the shell can quit, and goes out through it', async () => {
		let quits = 0
		const open = (canQuit: boolean) => {
			const target = document.createElement('div')
			document.body.append(target)
			const home = menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [{ label: 'Stay', run: () => {} }, exitButton({ canQuit: () => canQuit, quit: () => void quits++ })] })
			const app = startApp({ target, scenes: [home], start: 'home' })
			return { target, app, labels: () => [...target.querySelectorAll('button')].map((button) => button.textContent) }
		}
		const web = open(false)
		await vi.waitFor(() => expect(web.labels()).toContain('Stay'))
		expect(web.labels()).not.toContain('Exit')
		web.app.dispose()
		const shell = open(true)
		await vi.waitFor(() => expect(shell.labels()).toContain('Exit'))
		;[...shell.target.querySelectorAll('button')].find((button) => button.textContent === 'Exit')!.click()
		expect(quits).toBe(1)
		shell.app.dispose()
	})
})

describe('the scenes of an app', () => {
	it('are its own: found by id, added and taken away in code, once on its list however often', () => {
		const scenes = createScenes([menu], [{ label: 'Menu', scene: menu }])
		const other = createScenes()
		expect(scenes.find('menu')).toBe(menu)
		expect(other.find('menu')).toBeUndefined()
		const shown: string[] = []
		scenes.register(credits(shown), { label: 'Credits' })
		scenes.register(credits(shown), { label: 'Credits' })
		expect(scenes.entries().map((entry) => entry.scene.id)).toEqual(['menu', 'credits'])
		expect(scenes.all()).toHaveLength(2)
		expect(scenes.remove('credits')).toBe(true)
		expect(scenes.entries().map((entry) => entry.scene.id)).toEqual(['menu'])
		expect(scenes.remove('credits')).toBe(false)
	})
})

describe('an app started', () => {
	it('opens a menu made by menuScene, whose own element is given the app’s scenes as every scene is (U2)', async () => {
		const target = page()
		const shown: string[] = []
		const own = menuScene({
			id: 'own-menu',
			name: 'Own menu',
			title: 'Mine',
			buttons: [],
			mount: (element, { scenes }) => ((element.textContent = `next: ${scenes.find('credits')?.name}`), () => {})
		})
		expect(own.names).toEqual([])
		const app = startApp({ target, scenes: [own, credits(shown)], start: 'own-menu' })
		await settled()
		expect(target.textContent).toContain('next: Credits')
		app.dispose()
	})

	it('says as it starts which scenes it names and does not have, and where (U2)', () => {
		const target = page()
		expect(() => startApp({ target, scenes: [menu], entries: [{ label: 'Lost', scene: sceneRef('nowhere') }] })).toThrow(
			/"nowhere" \(the line "Lost" of the list\).*"credits" \(what "menu" names\)/
		)
		// a lazy scene says what it names as it is made: told before anything is fetched
		let fetched = 0
		const later = lazyScene('later', 'Later', async () => (fetched++, menu), { names: [sceneRef('gone')] })
		expect(() => startApp({ target, scenes: [later], start: 'later' })).toThrow(/"gone" \(what "later" names\)/)
		expect(fetched).toBe(0)
		expect(target.childElementCount).toBe(0)
	})

	it('shows its list under its own title, opens what is picked, and ends one scene before the next', async () => {
		const target = page()
		const shown: string[] = []
		const app = startApp({
			target,
			title: 'My games',
			scenes: [menu, credits(shown)],
			entries: [
				{ label: 'The menu', scene: menu },
				{ label: 'Credits', scene: sceneRef('credits'), args: { by: 'Ann' } }
			]
		})
		// (the list is fetched as an app first shows it)
		await expect.poll(() => target.querySelector('h1')).not.toBeNull()
		await settled()
		expect(target.textContent).toContain('My games')
		button(target, 'Credits').click()
		await settled()
		expect(target.textContent).toContain('Made by Ann')
		// a scene added while the app runs is on the list it goes back to
		app.scenes.register(menuScene({ ...menu, id: 'late', title: 'Late' }), { label: 'Added later' })
		app.dispose()
		await settled()
		expect(shown).toEqual(['credits', 'gone'])
		expect(target.textContent).toBe('')
	})

	it('starts with a scene of its own in the place of the list, and goes from one to the next', async () => {
		const target = page()
		const shown: string[] = []
		startApp({ target, scenes: createScenes([menu, credits(shown)]), start: 'menu' })
		await settled()
		expect(target.querySelector('h1')?.textContent).toBe('My game')
		button(target, 'Credits').click()
		await settled()
		expect(target.textContent).toContain('Made by someone')
		expect(() => startApp({ target: '#nowhere', scenes: [] })).toThrow(/no element "#nowhere"/)
	})
})

describe('a scene fetched as it opens', () => {
	it('is loaded once, kept, tried again after a failure, and must be the scene of its id', async () => {
		let asked = 0
		const shown: string[] = []
		const lazy = lazyScene('credits', 'Credits', async () => {
			asked++
			if (asked === 1) throw new Error('offline')
			return credits(shown)
		})
		await expect(sceneLoaded(lazy)).rejects.toThrow('offline')
		const loaded = await sceneLoaded(lazy)
		expect(isLazyScene(loaded) || isGameScene(loaded)).toBe(false)
		expect(await sceneLoaded(lazy)).toBe(loaded)
		expect(asked).toBe(2)
		expect(await sceneLoaded(menu)).toBe(menu)
		await expect(sceneLoaded(lazyScene('other', 'Other', async () => menu))).rejects.toThrow(/another id, "menu"/)
	})

	it('shows as the scene it loads, starts coming as the pointer is over its line, and says when it cannot be loaded', async () => {
		const target = page()
		const shown: string[] = []
		let asked = 0
		const lazy = lazyScene('credits', 'Credits', async () => {
			asked++
			return credits(shown)
		})
		const broken = lazyScene('broken', 'Broken', () => Promise.reject(new Error('gone')))
		startApp({
			target,
			scenes: [lazy, broken],
			entries: [
				{ label: 'Credits', scene: sceneRef('credits'), args: { by: 'Bo' } },
				{ label: 'Broken', scene: broken }
			]
		})
		await settled()
		expect(asked).toBe(0)
		button(target, 'Credits').dispatchEvent(new PointerEvent('pointerenter'))
		expect(asked).toBe(1)
		button(target, 'Credits').click()
		await settled()
		expect(target.textContent).toContain('Made by Bo')
		expect(asked).toBe(1)
		const other = page()
		startApp({ target: other, scenes: [broken], start: 'broken' })
		await settled()
		expect(other.textContent).toContain('Broken could not be loaded')
		// the start scene itself could not be loaded: back is the list
		button(other, 'Back').click()
		await settled()
		expect(other.textContent).toContain('Scenes')
	})

	it('says the name of a lazy scene while its code comes, not a blank page (RV90)', async () => {
		const target = page()
		let arrive!: (scene: Scene) => void
		const slow = lazyScene('credits', 'Credits', () => new Promise<Scene>((resolve) => (arrive = resolve)))
		startApp({ target, scenes: [slow], start: 'credits' })
		await settled()
		expect(target.textContent).toContain('Loading Credits…')
		arrive(credits([]))
		await settled()
		expect(target.textContent).not.toContain('Loading')
		expect(target.textContent).toContain('Made by someone')
	})

	it('goes back to the scene it starts with where a scene goes nowhere named (RV21)', async () => {
		const target = page()
		const away: Scene = {
			id: 'credits',
			name: 'Credits',
			open(element, { goTo }) {
				const leave = document.createElement('button')
				leave.textContent = 'Leave'
				leave.onclick = () => goTo()
				element.append('Made by us', leave)
				return () => {}
			}
		}
		startApp({ target, scenes: [menu, away], start: menu.id })
		await settled()
		button(target, 'Credits').click()
		await settled()
		expect(target.textContent).toContain('Made by us')
		// its way out names no scene: the start screen, not an empty list of scenes
		button(target, 'Leave').click()
		await settled()
		expect(target.textContent).toContain('My game')
		expect(target.textContent).not.toContain('Made by us')
	})
})
