/**
 * The rest of the lite twin of `screenSpace.dom.test.ts` (the rest: `liteScreenPick.dom.test.ts`): a line of the
 * ground (a unit's route, `RouteLine`) put into the view by the lite client (`LiteGameClient.projectLines`, what the
 * HUD draws routes with): a point to each cell along it, a little over the ground, with its destination flag; broken
 * where it goes behind the camera, the piece before the break not the destination's. A point behind the camera is
 * nowhere, what it would be written into left alone (the camera's maths, which `ScreenPick.projectTo` answers with).
 *
 * Obsolete on lite: `ScreenSpace` reading the canvas's size once a frame and saying it (`width`, `height`: what Babylon's
 * picking ray was made by, the engine's size): the lite world hands the camera's maths the canvas's size as it places
 * the view each frame (`LiteWorldView`: `maths.update`), and the points on the screen at that size are
 * `liteScreenPick`'s.
 */
import { Terrain } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import type { RouteLine } from '#client/client/debug/PathDebug'
import type { ScreenLine } from '#client/client/Overlay'
import { CameraMaths, RtsCamera } from '#client/lite/camera/index'
import { LiteGameClient } from '#client/lite/client/LiteGameClient'

const SIZE = 64
const made: (() => void)[] = []
afterEach(() => {
	for (const dispose of made.splice(0)) dispose()
})

/** The lite client's way of putting lines into the view, over a camera looking at the middle of flat ground, 800 by 600 */
function setup() {
	const canvas = document.createElement('canvas')
	Object.defineProperty(canvas, 'clientWidth', { value: 800 })
	Object.defineProperty(canvas, 'clientHeight', { value: 600 })
	document.body.append(canvas)
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)))
	const rts = new RtsCamera(canvas, terrain, {})
	rts.lookAt({ x: 32, z: 32 })
	rts.update(1 / 60)
	made.push(() => {
		rts.dispose()
		canvas.remove()
	})
	const maths = new CameraMaths().update(rts.view, 800, 600)
	const client = {
		session: { terrain },
		projected: { x: 0, y: 0 },
		projectTo: (x: number, y: number, z: number, out: { x: number; y: number }) => maths.projectTo(x, y, z, out)
	}
	const projectLines = (lines: RouteLine[]): ScreenLine[] =>
		(LiteGameClient.prototype as unknown as { projectLines(lines: RouteLine[]): ScreenLine[] }).projectLines.call(client, lines)
	return { projectLines, rts, maths }
}

describe('a line of the ground in the view, on lite (screenSpace.dom.test.ts)', () => {
	it('says a point behind the camera is nowhere, and leaves `out` alone when it is (what ScreenPick.projectTo answers with)', () => {
		const { rts, maths } = setup()
		const behind = { x: rts.view.position[0], y: 0, z: rts.view.position[2] - 500 }
		expect(maths.project(behind.x, behind.y, behind.z)).toBeNull()
		const out = { x: -1, y: -1 }
		expect(maths.projectTo(behind.x, behind.y, behind.z, out)).toBe(false)
		expect(out).toEqual({ x: -1, y: -1 })
		expect(maths.projectTo(32, 0, 32, out)).toBe(true)
		expect(out.x).toBeCloseTo(400, 0)
	})

	it('puts a point to each cell, with its destination flag', () => {
		const { projectLines } = setup()
		const lines = projectLines([
			{
				points: [
					{ x: 28, z: 32 },
					{ x: 36, z: 32 }
				],
				color: '#f00',
				destination: true
			}
		])
		expect(lines).toHaveLength(1)
		expect(lines[0].destination).toBe(true)
		expect(lines[0].color).toBe('#f00')
		expect(lines[0].points).toHaveLength(9)
		expect(lines[0].points[0].x).toBeLessThan(lines[0].points[8].x)
		// the middle of the view where the camera looks
		expect(lines[0].points[4].x).toBeCloseTo(400, 0)
	})

	it('is broken where it goes behind the camera: the piece before the break is not the destination’s', () => {
		const { projectLines, rts } = setup()
		const behind = rts.view.position
		// from in front of the camera, under where it stands, to far behind it (the camera is south of what it looks at)
		const lines = projectLines([
			{
				points: [
					{ x: 32, z: 32 },
					{ x: behind[0], z: behind[2] - 500 }
				],
				color: '#0f0',
				destination: true
			}
		])
		expect(lines).toHaveLength(1)
		expect(lines[0].destination).toBe(false)
		// as far as the ground in view: short of the end of the line
		expect(lines[0].points.length).toBeGreaterThan(1)
		expect(lines[0].points.length).toBeLessThan(500)
		expect(lines.every((line) => line.points.length > 1)).toBe(true)
	})
})
