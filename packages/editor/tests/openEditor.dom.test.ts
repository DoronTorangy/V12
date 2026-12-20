/**
 * The map editor of a game, opened on a page (L28): `openEditor` takes the game it makes maps for, where the editor
 * once fell back to melee and found the scene to play its maps in in the example's own list. A page made for a test
 * cannot draw, so what is seen here is everything up to the stage; the whole of it is in the app's editor scenes
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openEditor } from '@v12-engine/editor'
import { createGame } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/** A game to make maps of: the engine's fixture game, as it looks with nothing of its own said */
const game = createGame(fixtureGame()).view({ units: { looks: {} } })

const settled = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))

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

describe('a map editor opened', () => {
	it('is in an element of its own inside the target, of the game it was given, and goes when disposed', async () => {
		const target = document.createElement('div')
		target.id = 'editor'
		document.body.append(target)
		const opened = openEditor({ target: '#editor', game: game, project: false })
		expect(opened.element.parentElement).toBe(target)
		expect(opened.element.dataset.vgEditor).toBe('fixture')
		// its code loaded as it opens (`EditorApp` is lazy): its own element, marked for the stylesheet, once it has
		await vi.waitFor(() => expect(opened.element.querySelector('[data-vg]')).not.toBeNull(), { timeout: 15000 })
		await settled()
		expect(opened.element.querySelectorAll('canvas').length).toBeGreaterThanOrEqual(2)
		// no WebGPU in a page made for a test: it says so in the place of the editor, once its stage is fetched
		await vi.waitFor(() => expect(opened.element.textContent).not.toContain('Preparing the editor'), { timeout: 15000 })
		expect(opened.editor).toBeUndefined()
		expect(opened.element.textContent).toContain('WebGPU')
		opened.dispose()
		opened.dispose()
		expect(target.children).toHaveLength(0)
		expect(() => openEditor({ target: '#nowhere', game: game })).toThrow(/no element "#nowhere"/)
	})
})
