/** A cinematic's camera over uneven ground: a cut is where it belongs in its first frame, a shot that moves goes smoothly over the bumps */
import { Terrain } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { RtsCamera } from '#client/lite/camera/index'

const SIZE = 64
const FRAME = 1 / 60
const made: (() => void)[] = []
afterEach(() => {
	for (const dispose of made.splice(0)) dispose()
})

/** Ground that rises by `slope` a cell to the east, with bumps of `bump` on every other cell, looked at by a cinematic */
function held(slope: number, bump = 0) {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = x * slope + (x % 2) * bump
	const canvas = document.createElement('canvas')
	document.body.append(canvas)
	const camera = new RtsCamera(canvas, new Terrain(SIZE, SIZE, heights))
	camera.held = true
	made.push(() => {
		camera.dispose()
		canvas.remove()
	})
	/** The height the picture's middle is at, a frame after the camera was put there */
	const at = (x: number, distance = 20, cut?: boolean) => {
		camera.setPose({ x, z: 30, distance, yaw: 0, pitch: 0.5 }, cut)
		camera.update(FRAME)
		return camera.view.target[1]
	}
	return at
}

describe('a cinematic’s cut to ground of another height', () => {
	it('is there in its first frame, and stays', () => {
		const at = held(0.2)
		at(10, 20, true)
		for (let frame = 0; frame < 30; frame++) expect(at(50, 20, frame === 0)).toBeCloseTo(10, 5)
	})

	it('is told by the jump where nobody says it is one', () => {
		const at = held(0.2)
		at(10)
		expect(at(50)).toBeCloseTo(10, 5)
	})

	it('is exact between two faces a step apart, where it is said', () => {
		const at = held(0.5)
		at(20, 5, true)
		expect(at(21, 5, true)).toBeCloseTo(10.5, 5)
	})
})

describe('a cinematic’s shot that moves over bumps', () => {
	it('goes over them smoothly', () => {
		const at = held(0, 0.6)
		at(10, 20, true)
		let last = at(10)
		let steepest = 0
		for (let x = 10; x < 40; x += 0.15) {
			const now = at(x)
			steepest = Math.max(steepest, Math.abs(now - last))
			last = now
		}
		// (the ground itself steps by 0.09 a frame there)
		expect(steepest).toBeGreaterThan(0)
		expect(steepest).toBeLessThan(0.07)
	})
})

describe('how near the camera draws', () => {
	it('is a shot’s own while it has one, and the view’s again after it', () => {
		const canvas = document.createElement('canvas')
		const camera = new RtsCamera(canvas, new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1))))
		made.push(() => camera.dispose())
		const shot = { x: 10, z: 30, distance: 2, yaw: 0, pitch: 0.1, fov: 30 }
		camera.held = true
		camera.setPose({ ...shot, near: 0.2 })
		camera.update(FRAME)
		expect(camera.view.near).toBe(0.2)
		expect(camera.pose().near).toBe(0.2)
		camera.setPose(shot)
		camera.update(FRAME)
		expect(camera.view.near).toBe(1)
		camera.setPose({ ...shot, near: 0.2 })
		camera.held = false
		camera.easeTo({ distance: 20, pitch: 0.9 })
		camera.update(FRAME)
		expect(camera.view.near).toBe(1)
	})
})
