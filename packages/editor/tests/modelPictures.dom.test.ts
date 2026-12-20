/**
 * The pictures of models (master plan OD4): drawn one at a time; one nobody waits for any more (its tile gone) is not
 * drawn when its turn comes
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelPictures } from '#editor/editor/pictures'

/** The frames, let go by the test: a picture a frame */
let frames: (() => void)[] = []
const nextFrames = async () => {
	for (let i = 0; i < 20; i++) {
		await new Promise((resolve) => setTimeout(resolve, 0))
		const now = frames
		frames = []
		for (const frame of now) frame()
	}
}
beforeEach(() => vi.stubGlobal('requestAnimationFrame', (frame: () => void) => frames.push(frame)))
afterEach(() => {
	vi.unstubAllGlobals()
	frames = []
})

/** A model by its file */
const model = (src: string) => ({ src, scale: 1 })

/** A store that keeps nothing */
const nowhere = { list: async () => [], read: async () => undefined, write: async () => {}, remove: async () => {} }

function pictures() {
	const drawn: string[] = []
	// what draws a picture (the stage's, in the editor) says what it drew
	const made = new ModelPictures({ modelUrl: (src: string) => src } as never, {
		store: nowhere as never,
		draw: async (model) => {
			drawn.push(model.src)
			return new Blob([model.src])
		}
	})
	;(made as unknown as { stamp: () => Promise<string> }).stamp = async () => ''
	return { made, drawn }
}

describe('the pictures of models', () => {
	it('are not drawn for a tile gone before its turn', async () => {
		const { made, drawn } = pictures()
		const a = made.picture(model('a.glb'))
		const b = made.picture(model('b.glb'))
		const c = made.picture(model('c.glb'))
		// (the queue fills as each asks its store first; the first is drawn at once, the next a frame after)
		await new Promise((resolve) => setTimeout(resolve, 0))
		made.forget(model('b.glb'))
		await nextFrames()
		expect(await b).toBeUndefined()
		expect(await a).toMatch(/^blob:/)
		expect(await c).toMatch(/^blob:/)
		expect(drawn).toEqual(['a.glb', 'c.glb'])
		expect(made.counts).toEqual({ drawn: 2, dropped: 1 })
		// asked for again: drawn then
		const again = made.picture(model('b.glb'))
		await nextFrames()
		expect(await again).toMatch(/^blob:/)
		made.dispose()
	})

	it('are drawn while another still waits for them', async () => {
		const { made, drawn } = pictures()
		const first = made.picture(model('tree.glb'))
		const second = made.picture(model('tree.glb'))
		await new Promise((resolve) => setTimeout(resolve, 0))
		made.forget(model('tree.glb'))
		await nextFrames()
		expect(await first).toMatch(/^blob:/)
		expect(await second).toMatch(/^blob:/)
		expect(drawn).toEqual(['tree.glb'])
		made.dispose()
	})
})
