/**
 * The lite twin of `pingMarks.dom.test.ts`: the marks of pings over the world on the renderer of our own
 * (`lite/fx/pings.ts`, `FxPings`), plates of the effects' glow (`FxGlow.plate`) drawn by the test renderer
 * (`@v12-engine/render/testing`). A mark stands over the spot, drawn over everything (its stream after the world's,
 * the depth not tested), facing the camera, as big on the screen near and far, fading over its last second and gone
 * after its seconds; a picture for each kind and colour, a mark's place kept for the next. Where the old view made a
 * plane and a texture a mark, here every mark is four floats of one stream and a layer of the effects' sheets.
 */
import { createTestRenderer, type TestStream } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { presetPings } from '#client/client/game/pingDefs'
import { FxGlow, PLATE_ORDER } from '#client/lite/fx/glow'
import { FxPings, PING_MARK_LIFT } from '#client/lite/fx/pings'
import type { FxSheets } from '#client/lite/fx/sheets'

/** Floats of a plate in the glow's stream: its middle and size, its colour and alpha, its picture */
const PLATE = 12

function stage() {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [20, 30, 0], target: [20, 0, 20] })
	// the effects' sheets as far as the marks use them: a layer for each picture drawn, by its key
	const pictures: string[] = []
	const sheets = {
		size: 256,
		texture: { resource: { texture: 'fx sheets' } },
		drawn(key: string) {
			const at = pictures.indexOf(key)
			return at >= 0 ? at : pictures.push(key) - 1
		}
	} as unknown as FxSheets
	const glow = new FxGlow(renderer, sheets)
	const marks = new FxPings(glow, sheets, () => 1)
	const [danger, missing] = presetPings(['danger', 'missing'])
	/** A frame of the marks: `dt` seconds on, seen from where the camera is; what the glow sends */
	const frame = (dt: number) => {
		marks.frame(dt, renderer.camera.position)
		glow.draw()
		renderer.frame(dt * 1000)
	}
	/** The plates' stream, and each plate it was last sent */
	const stream = () => renderer.recorded.streams.find((each) => each.options.name === 'fx plates') as TestStream
	const plates = () => {
		const made = stream()
		if (!made) return []
		const floats = new Float32Array(made.data)
		return Array.from({ length: made.count }, (_, i) => {
			const at = i * PLATE
			return { x: floats[at], y: floats[at + 1], z: floats[at + 2], size: floats[at + 3], alpha: floats[at + 7], layer: floats[at + 8] }
		})
	}
	return { renderer, marks, frame, danger, missing, stream, plates, pictures }
}

describe('the marks of pings (pingMarks.dom.test.ts)', () => {
	it('stand over the spot over everything, facing the camera', () => {
		const { renderer, marks, danger, frame, stream, plates } = stage()
		marks.show(danger, '#ff4b3a', 20, 20, 5)
		frame(0.01)
		const [plate] = plates()
		expect(plate.x).toBe(20)
		expect(plate.z).toBe(20)
		expect(plate.y).toBeGreaterThan(1 + 2)
		expect(plate.y).toBeCloseTo(1 + PING_MARK_LIFT, 0)
		// over everything: no depth test, after the world and its glow
		const { options } = stream()
		expect(options.depthCompare).toBe('always')
		expect(options.order).toBe(PLATE_ORDER)
		expect(renderer.drawOrder().at(-1)).toBe(stream())
		// facing the camera: its right and up square to where the camera looks
		const facing = renderer.recorded.uniforms.at(-1)!
		const forward = [0, -30, 20].map((value) => value / Math.hypot(30, 20))
		const right = facing.data.subarray(0, 3)
		const up = facing.data.subarray(4, 7)
		expect(right[0] * forward[0] + right[1] * forward[1] + right[2] * forward[2]).toBeCloseTo(0)
		expect(up[0] * forward[0] + up[1] * forward[1] + up[2] * forward[2]).toBeCloseTo(0)
		expect(Math.hypot(up[0], up[1], up[2])).toBeCloseTo(1)
		// (no mesh to pick: a stream's plates are not in the pick index)
		expect(renderer.live()).toHaveLength(0)
	})

	it('are as big on the screen near and far: their size goes with the distance', () => {
		const { renderer, marks, danger, frame, plates } = stage()
		marks.show(danger, '#ff4b3a', 20, 20, 5)
		frame(0.5)
		const distance = (plate: { x: number; y: number; z: number }) => {
			const [x, y, z] = renderer.camera.position
			return Math.hypot(plate.x - x, plate.y - y, plate.z - z)
		}
		const [first] = plates()
		const near = first.size / distance(first)
		renderer.camera.position = [20, 80, -40]
		frame(0.1)
		const [second] = plates()
		const far = second.size / distance(second)
		expect(far).toBeCloseTo(near, 2)
		expect(second.size).toBeGreaterThan(first.size)
	})

	it('fade over their last second and go after their seconds, their places kept for the next', () => {
		const { marks, danger, missing, frame, plates, pictures, renderer } = stage()
		marks.show(danger, '#ff4b3a', 20, 20, 3)
		frame(2.5)
		expect(plates()[0].alpha).toBeCloseTo(0.5)
		frame(1)
		expect(marks.count).toBe(0)
		expect(plates()).toHaveLength(0)
		marks.show(missing, '#ffe066', 5, 5, 3)
		marks.show(missing, '#ffe066', 6, 6, 3)
		frame(0.1)
		expect(marks.count).toBe(2)
		expect(plates()).toHaveLength(2)
		// one stream for every mark, made once; a picture for each kind and colour, drawn once
		expect(renderer.recorded.streams.filter((each) => each.options.name === 'fx plates')).toHaveLength(1)
		expect(pictures).toHaveLength(2)
		marks.show(missing, '#ff4b3a', 7, 7, 3)
		frame(0.1)
		expect(pictures).toHaveLength(3)
		expect(new Set(plates().map((plate) => plate.layer)).size).toBe(2)
	})
})
