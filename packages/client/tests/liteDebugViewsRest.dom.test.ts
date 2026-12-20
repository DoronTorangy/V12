/**
 * The rest of the lite twin of `debugView.test.ts` (the rest: `liteDebugViews.dom.test.ts`, `liteDebugTools`): the
 * last view asked for is the one shown where a first is asked and then none at once; and the pictures the views paint,
 * the client's own on no renderer (`client/debug/debugPictures.ts`, which the lite views draw with): what a click
 * takes asked once a square of the view, a thing always the same colour and things apart, the ground none; the fog's
 * bytes grey and opaque, the north (the last row) up.
 *
 * The wireframe, the shadows' cascades coloured and the overdraw: `liteDebugViews.dom.test.ts`.
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { fogPicture, pickCells, pickColor } from '#client/client/debug/debugPictures'
import { LiteDebugViews } from '#client/lite/client/debugViews'

describe('the debug views, the last asked shown (debugView.test.ts)', () => {
	it('shows the last asked for where a first is asked and then none at once, nothing left on', async () => {
		const renderer = createTestRenderer()
		const views = new LiteDebugViews({ renderer })
		const first = views.show('sun')
		const second = views.show(null)
		await Promise.all([first, second])
		expect(views.shown).toBe(null)
		expect(renderer.debug).toBe(0)
		await views.show('sun')
		expect(renderer.debug).toBe(1)
		views.dispose()
		expect(views.shown).toBe(null)
		expect(renderer.debug).toBe(0)
	})
})

describe('what a click takes, painted (debugView.test.ts: the pick ids view)', () => {
	it('asks every square of the view once', () => {
		const cells = pickCells(100, 50, 48)
		expect(cells).toHaveLength(3 * 2)
		expect(cells[0]).toEqual({ x: 0, y: 0 })
		expect(cells.at(-1)).toEqual({ x: 96, y: 48 })
	})

	it('colours a thing always the same, things apart, and the ground not at all', () => {
		expect(pickColor(undefined)).toBeUndefined()
		expect(pickColor(7)).toBe(pickColor(7))
		const colors = new Set(Array.from({ length: 40 }, (_, id) => pickColor(id)))
		expect(colors.size).toBeGreaterThan(30)
		expect(pickColor('doodad 7')).not.toBe(pickColor(7))
	})
})

describe('the fog’s texture, painted (debugView.test.ts)', () => {
	it('copies the bytes grey and opaque, the north (the last row) up', () => {
		const out = new Uint8ClampedArray(2 * 2 * 4)
		fogPicture(new Uint8Array([10, 20, 30, 40]), 2, 2, out)
		expect([...out]).toEqual([30, 30, 30, 255, 40, 40, 40, 255, 10, 10, 10, 255, 20, 20, 20, 255])
	})
})
