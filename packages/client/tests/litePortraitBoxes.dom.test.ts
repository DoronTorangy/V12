/**
 * The lite twin of `hudFaces.dom.test.tsx`' portrait boxes on the stage: the client's `Portraits` (the HUD's faces, the
 * dialog's speakers) on the stage of the renderer of our own (`lite/previews`' `PortraitStage`, handed as
 * `PortraitHost.stage`, a side view a box on the test renderer): one view kept as a box shows one unit and another,
 * drawn every so many frames, nothing while hidden or empty, taken away as it stops; a model that does not stand is
 * told, for the picture; a type with no model shown as its still; every box gone with the portraits. What stands in a
 * box is the stage's slot (`PortraitFigures`): a stand-in here, as the old file's library made a box with a head. The
 * HUD's faces themselves (which box shows whom, live or a picture, the speaker in the line's mood) are the HUD's and
 * `Portraits`' on no renderer
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fake } from '#client/api/testing'
import { type PortraitHost, Portraits } from '#client/client/cinematics/portrait'
import { type PortraitFigures, PortraitStage } from '#client/lite/previews/PortraitStage'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

afterEach(() => {
	vi.restoreAllMocks()
})

/** Portraits on the lite stage, whose figures stand at once, a box with a head; `broken.glb` does not */
function stage() {
	const renderer = createTestRenderer()
	const made: string[] = []
	const figures: PortraitFigures = {
		stand(subject) {
			const src = (subject as { model?: { src: string } }).model?.src ?? (subject as { key: string }).key
			if (src === 'broken.glb') return Promise.reject(new Error('404'))
			made.push(src)
			return { bounds: () => ({ min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }), head: () => [0, 0.9, 0], dispose() {} }
		}
	}
	const lite = new PortraitStage(renderer, figures)
	const still = vi.fn(async (_type: string) => undefined)
	const host = fake<PortraitHost>({
		resolve: (unit) => (typeof unit === 'number' ? unit : undefined),
		typeOf: (id) => (id === 1 ? 'footman' : id === 2 ? 'rifleman' : undefined),
		look: (type) =>
			type === 'wisp'
				? {}
				: type === 'peasant'
					? { shapes: [{ shape: 'cylinder', size: [0.5, 0.9, 0.5], offset: [0, 0.6, 0], color: 'team' }] }
					: type === 'broken'
						? { model: { src: 'broken.glb', scale: 1 } }
						: { model: { src: `${type}.glb`, scale: 1 } },
		still,
		stage: () => lite
	})
	// (the canvas takes the card: a box draws straight onto it)
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ clearRect() {} } as never)
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 64
	const renders = () => renderer.recorded.views.filter((view) => !view.disposed).reduce((sum, view) => sum + view.renders, 0)
	const frames = (n: number) => renderer.frames(n, 16)
	return { renderer, portraits: new Portraits(host), canvas, made, renders, still, frames }
}

describe('a portrait box on the stage (hudFaces.dom.test.tsx, on the lite stage)', () => {
	it('keeps one view as it shows one unit and another, draws every so many frames, nothing while hidden or empty', async () => {
		const { portraits, canvas, made, renders, frames, renderer } = stage()
		const box = portraits.box(canvas, { every: 2 })
		expect(box.show({ unit: 1 }, { talking: false })).toBe(true)
		expect(portraits.liveCount).toBe(1)
		await vi.waitFor(() => {
			frames(1)
			expect(portraits.targetCount).toBe(1)
		})
		await vi.waitFor(() => expect(made).toEqual(['footman.glb']))
		frames(1)
		let before = renders()
		frames(8)
		expect(renders() - before).toBe(4)
		// another unit: its model, the same view
		box.show({ unit: 2 }, { talking: false })
		await vi.waitFor(() => expect(made).toEqual(['footman.glb', 'rifleman.glb']))
		frames(4)
		expect(portraits.targetCount).toBe(1)
		// the same one again: only whether it talks
		box.show({ unit: 2 }, { talking: true })
		await wait()
		expect(made).toHaveLength(2)
		// hidden: nothing drawn
		box.setVisible(false)
		before = renders()
		frames(6)
		expect(renders()).toBe(before)
		box.setVisible(true)
		frames(2)
		expect(renders() - before).toBe(1)
		// empty: nothing drawn, its view kept for the next
		box.show(undefined)
		before = renders()
		frames(4)
		expect(renders()).toBe(before)
		expect(portraits.liveCount).toBe(0)
		expect(portraits.targetCount).toBe(1)
		box.stop()
		expect(portraits.targetCount).toBe(0)
		expect(renderer.recorded.views.every((view) => view.disposed)).toBe(true)
	})

	it('a model that does not stand is told, for the picture; nothing to show live told at once', async () => {
		const { portraits, canvas, renders, frames } = stage()
		const drawn: boolean[] = []
		const box = portraits.box(canvas, { onDrawn: (shown) => drawn.push(shown) })
		expect(box.show({ type: 'broken' }, { talking: false })).toBe(true)
		await vi.waitFor(() => {
			frames(1)
			expect(drawn).toContain(false)
		})
		const before = renders()
		frames(3)
		expect(renders()).toBe(before)
		drawn.length = 0
		expect(box.show({ type: 'wisp' })).toBe(false)
		expect(drawn).toEqual([false])
		box.stop()
	})

	it('shows a unit type not on the map live, a type with no model as its still, and every box goes with the portraits', async () => {
		const { portraits, canvas, made, still, frames } = stage()
		const giant = portraits.show(canvas, { type: 'giant', zoom: 1.2 })
		expect(giant.live).toBe(true)
		const herald = portraits.show(document.createElement('canvas'), { model: 'herald.glb' }, { every: 3 })
		expect(herald.live).toBe(true)
		await vi.waitFor(() => {
			frames(1)
			expect(made.sort()).toEqual(['giant.glb', 'herald.glb'])
		})
		expect(portraits.targetCount).toBe(2)
		expect(portraits.show(document.createElement('canvas'), { type: 'wisp' }).live).toBe(false)
		expect(portraits.show(document.createElement('canvas'), { unit: 1, mode: 'still' }).live).toBe(false)
		expect(still.mock.calls.map(([type]) => type)).toEqual(['wisp', 'footman'])
		expect(portraits.liveCount).toBe(2)
		portraits.dispose()
		expect(portraits.liveCount).toBe(0)
		expect(portraits.targetCount).toBe(0)
	})
})
