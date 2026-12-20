/**
 * A game launched into a page (L24): `launch` puts the game's element in the target, makes the world, the engine, the
 * client and its HUD, and gives back what ends it. A page made for a test cannot draw (it has no WebGL), so what is
 * seen here is everything up to the engine: the element, the loading screen, and that a game which cannot be shown
 * says so and leaves nothing behind. The whole of it is played at /launch.html
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { World } from '@v12-engine/engine'
import { launch } from '@v12-engine/client'
import { testGame, testWorld } from './helpers'

const settled = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits until `ready` holds, a few seconds at most */
async function until(ready: () => boolean, ms = 4000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await settled(10)
	}
}

beforeEach(() => {
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

function page(): HTMLElement {
	const target = document.createElement('div')
	target.id = 'game'
	document.body.append(target)
	return target
}

describe('a game launched', () => {
	it('is in an element of its own inside the target, found by a selector too', async () => {
		const target = page()
		const game = launch({ target: '#game', game: testGame(), world: () => testWorld() })
		expect(game.element.parentElement).toBe(target)
		expect(game.element.dataset.vgGame).toBe('fixture')
		// the HUD is loaded when a game is launched: its element is there a moment after (the first time in a run it is
		// read and compiled, with all it stands on, which takes seconds on a busy machine)
		await until(() => game.element.querySelector('[data-vg]') !== null, 25_000)
		// the game's own element, marked for the stylesheet, with the two canvases the client draws on
		expect(game.element.querySelector('[data-vg]')).not.toBeNull()
		expect(game.element.querySelectorAll('canvas')).toHaveLength(2)
		game.dispose()
		expect(target.children).toHaveLength(0)
		expect(() => launch({ target: '#nowhere', game: testGame(), world: () => testWorld() })).toThrow(/no element "#nowhere"/)
	}, 30_000)

	it('that cannot be shown says so, tells the page, and leaves no world behind', async () => {
		let world: World | undefined
		const errors: unknown[] = []
		const game = launch({
			target: page(),
			game: testGame(),
			name: 'My game',
			world: async () => (world = await testWorld()),
			onError: (error) => errors.push(error)
		})
		// no engine in a page made for a test
		await expect(game.ready).rejects.toThrow()
		await settled()
		expect(errors).toHaveLength(1)
		expect(game.client).toBeUndefined()
		expect(game.element.textContent).toContain('My game could not be loaded')
		expect(world?.disposed).toBe(true)
		game.dispose()
	})

	it('starts over on its own element, and does nothing more once it is ended', async () => {
		let made = 0
		const game = launch({ target: page(), game: testGame(), world: () => (made++, testWorld()) })
		await game.ready.catch(() => undefined)
		const first = game.ready
		game.restart()
		expect(game.ready).not.toBe(first)
		await game.ready.catch(() => undefined)
		expect(made).toBe(2)
		expect(game.element.isConnected).toBe(true)
		game.dispose()
		game.dispose()
		game.restart()
		await settled()
		expect(made).toBe(2)
		expect(game.element.isConnected).toBe(false)
	})

	it('says once when its target has no height, where it would be a game nobody sees', () => {
		const warned = vi.mocked(console.warn)
		launch({ target: page(), game: testGame(), world: () => testWorld() }).dispose()
		expect(warned.mock.calls.some(([text]) => String(text).includes('no height'))).toBe(true)
	})
})
