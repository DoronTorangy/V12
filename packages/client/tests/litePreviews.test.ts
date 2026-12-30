/**
 * The side views' pure parts: where a model's picture is taken from (`lite/previews/framing`): a camera orbiting its
 * target by an angle round (`alpha`), one down from straight up (`beta`) and a distance; a portrait's lights
 * and its camera's fitting (`lite/previews/PortraitStage`); a capture's size and the rows of a picture read back
 * (`@v12-engine/render`'s views)
 */
import { captureSize, paddedRow, unpackRows } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { framePortrait, type PortraitSubject } from '#client/client/cinematics/portrait'
import { orbit, PICTURE_SHOT, PREVIEW_SHOT, shotCamera, turnedBox, turnMatrix } from '#client/lite/previews/framing'
import { frameFigure, framingOf, lightPortrait } from '#client/lite/previews/PortraitStage'

describe('where a model’s picture is taken from', () => {
	it('stands the camera on its orbit: round by alpha, down from straight up by beta', () => {
		const at = orbit([1, 2, 3], 0.4, 1.1, 7)
		expect(at[0]).toBeCloseTo(1 + 7 * Math.cos(0.4) * Math.sin(1.1), 5)
		expect(at[1]).toBeCloseTo(2 + 7 * Math.cos(1.1), 5)
		expect(at[2]).toBeCloseTo(3 + 7 * Math.sin(0.4) * Math.sin(1.1), 5)
	})

	it('fits a preview: a model seen from its front and a little to its side', () => {
		expect(PREVIEW_SHOT.alpha).toBe(Math.PI / 2 - 0.5)
		const min: [number, number, number] = [-1, 0, -0.5]
		const max: [number, number, number] = [1, 4, 0.5]
		const camera = shotCamera(min, max, PREVIEW_SHOT)
		// the target at half its height, the taller of its height and its width over the view, a tenth to spare
		const radius = (4 / 2 / Math.tan(0.5 / 2)) * 1.1
		expect(camera.target).toEqual([0, 2, 0])
		expect(Math.hypot(...camera.position.map((value, axis) => value - camera.target[axis]))).toBeCloseTo(radius, 6)
		expect(camera.near).toBeCloseTo(radius * 0.01, 6)
		expect(camera.far).toBeCloseTo(radius * 4, 6)
		expect(camera.fov).toBe(0.5)
		// seen from its front (+Z), from above
		expect(camera.position[2]).toBeGreaterThan(0)
		expect(camera.position[1]).toBeGreaterThan(camera.target[1])
	})

	it('fits a picture of a model whole', () => {
		const camera = shotCamera([0, 0, 0], [2, 1, 6], PICTURE_SHOT)
		expect(camera.target).toEqual([1, 0.5, 3])
		expect(Math.hypot(...camera.position.map((value, axis) => value - camera.target[axis]))).toBeCloseTo((6 * 0.62) / Math.tan(0.4), 6)
	})

	it('turns a model round y, and its box with it', () => {
		const [c, s] = [Math.cos(0.7), Math.sin(0.7)]
		expect([...turnMatrix(0.7)]).toEqual([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1].map((value) => Math.fround(value)))
		const box = turnedBox([-1, 0, -2], [1, 3, 2], Math.PI / 2)
		expect(box.min[0]).toBeCloseTo(-2, 6)
		expect(box.max[0]).toBeCloseTo(2, 6)
		expect(box.min[2]).toBeCloseTo(-1, 6)
		expect(box.max[2]).toBeCloseTo(1, 6)
		expect([box.min[1], box.max[1]]).toEqual([0, 3])
		// a corner turned by the matrix is inside the box turned
		const corner = { x: 2, z: -1 }
		expect(corner.x).toBeLessThanOrEqual(box.max[0] + 1e-6)
		expect(corner.z).toBeGreaterThanOrEqual(box.min[2] - 1e-6)
	})
})

describe('a portrait on its stage', () => {
	const subject = (over: Partial<PortraitSubject> = {}): PortraitSubject => ({
		key: 'k',
		model: { src: 'm.glb', scale: 1 },
		framing: {},
		zoom: 1,
		...over
	})
	const bounds = { min: [-0.4, 0, -0.3] as [number, number, number], max: [0.4, 1.8, 0.3] as [number, number, number] }

	it('lights a box as its look says, the usual key light turned with the camera', () => {
		const view = {
			sun: { direction: [0, -1, 0], colour: [1, 1, 1], shadowDistance: 1, lambda: 0, shadows: true },
			sky: { direction: [0, 1, 0], colour: [0, 0, 0], ground: [0, 0, 0] }
		}
		lightPortrait(view, {}, 0)
		expect(view.sky.colour).toEqual([0.7, 0.7, 0.7])
		expect(view.sun.colour[0]).toBeCloseTo(1.1, 6)
		expect(view.sun.colour[2]).toBeCloseTo(0.99, 6)
		expect(view.sun.direction).toEqual([-0.45, -0.7, -0.75])
		expect(view.sun.shadows).toBe(false)
		lightPortrait(view, {}, Math.PI / 2)
		expect(view.sun.direction[0]).toBeCloseTo(-0.75, 6)
		expect(view.sun.direction[2]).toBeCloseTo(0.45, 6)
		// a look's own direction is the model's, whatever the camera's angle
		lightPortrait(view, { light: { direction: [1, -1, 0], ambient: 0.2, intensity: 2, color: [1, 0.5, 0] } }, 1)
		expect(view.sun.direction).toEqual([1, -1, 0])
		expect(view.sun.colour).toEqual([2, 1, 0])
		expect(view.sky.colour).toEqual([0.2, 0.2, 0.2])
	})

	it('frames a model on its head, a building whole, a figure of parts nearly whole', () => {
		const head: [number, number, number] = [0, 1.6, 0]
		expect(frameFigure(subject(), bounds, head)).toEqual(framePortrait(bounds, head, {}, 1, undefined))
		expect(frameFigure(subject({ kind: 'building' }), bounds, head)).toEqual(framePortrait(bounds, undefined, {}, 1, 'building'))
		// nearer, the head stays where it is in the box
		const over = (zoom: number) => {
			const { eye, target } = frameFigure(subject({ zoom }), bounds, head)
			return (target[1] - head[1]) / Math.hypot(...eye.map((value, i) => value - target[i]!))
		}
		expect(over(2)).toBeCloseTo(over(1), 6)
		const parts = subject({ model: undefined, shapes: [] })
		expect(framingOf(parts).angle).toBe(0.45)
		expect(frameFigure(parts, bounds, head)).toEqual(framePortrait(bounds, head, { angle: 0.45, frame: 0.95, height: 1.8 * 0.57 }, 1, undefined))
	})
})

describe('a view’s picture read back', () => {
	it('sizes a capture by its scale, never past what the card draws into', () => {
		expect(captureSize(3024, 1964, 2, 16384)).toEqual({ width: 6048, height: 3928 })
		expect(captureSize(3024, 1964, 4, 8192)).toEqual({ width: 8192, height: Math.round((1964 * 8192) / 3024) })
		expect(captureSize(0, 0, 2, 8192)).toEqual({ width: 1, height: 1 })
	})

	it('unpacks the rows of a copy, blue first or red', () => {
		expect(paddedRow(3)).toBe(256)
		expect(paddedRow(64)).toBe(256)
		expect(paddedRow(65)).toBe(512)
		const row = paddedRow(2)
		const copy = new Uint8Array(row * 2)
		copy.set([1, 2, 3, 4, 5, 6, 7, 8], 0)
		copy.set([9, 10, 11, 12, 13, 14, 15, 16], row)
		expect([...unpackRows(copy, 2, 2, row, false, new Uint8ClampedArray(16))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
		expect([...unpackRows(copy, 2, 2, row, true, new Uint8ClampedArray(16))]).toEqual([3, 2, 1, 4, 7, 6, 5, 8, 11, 10, 9, 12, 15, 14, 13, 16])
	})
})
