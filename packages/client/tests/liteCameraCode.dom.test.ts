/**
 * The lite twin of `cameraApi.dom.test.ts` and of the rest of `rtsCamera.dom.test.ts` and `rtsCameraOrtho.dom.test.ts`
 * (what `liteCamera.dom.test.ts` does not hold against the client's camera): the RTS camera without Babylon
 * (`lite/camera`) moved by code and by the rules. A pan over time by its ease, a curve or one by name, at once with no
 * time, inside what the view is held in, taken back by a look elsewhere, a cinematic or the player scrolling; a look
 * eased; a lock and letting it go, pinned to a point, refused out of order, a cinematic going where it likes, what
 * hears it; a follow (`LiteClientInput.follow`, `followCamera`) right on it, off it by an offset, caught up by its
 * smoothing whatever the frames, ended by a pan; what the rules say (the client's `CameraOrders` on the lite camera,
 * as `LiteGameClient` makes it). The zoom: limits that are none refused, a start inside its limits, the wheel as fast
 * as it is told, about the middle unless told otherwise, about what is under the pointer with and without perspective
 * (it stays under the pointer as the zoom eases), stopped where the map does, about the middle over the horizon. How
 * steep the view is by its distance as it zooms and after a cinematic; the far plane
 * a game's view keeps and a view past 100 cells takes out; the overview counted. The view without perspective as much
 * of the ground as the lens sees at its distance as it zooms, as wide as the view, and perspective again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CameraOrders } from '#client/client/game/cameraOrders'
import { ease } from '#client/client/viewTimers'
import { CameraMaths, REST_FOV, RtsCamera, type RtsCameraOptions } from '#client/lite/camera/index'
import { LiteClientInput } from '#client/lite/client/input'
import { flatTerrain } from './helpers'

const made: (() => void)[] = []
afterEach(() => {
	for (const dispose of made.splice(0)) dispose()
})

function camera(options: RtsCameraOptions = {}) {
	const canvas = document.createElement('canvas')
	canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 900, right: 1600, bottom: 900 }) as DOMRect
	Object.defineProperty(canvas, 'clientWidth', { value: 1600 })
	Object.defineProperty(canvas, 'clientHeight', { value: 900 })
	document.body.append(canvas)
	const rts = new RtsCamera(canvas, flatTerrain(), options)
	rts.edgePan = false
	rts.lookAt({ x: 24, z: 24 })
	made.push(() => {
		rts.dispose()
		canvas.remove()
	})
	return rts
}

const run = (rts: RtsCamera, seconds: number) => {
	for (let i = 0; i < Math.round(seconds * 60); i++) rts.update(1 / 60)
}
const settle = (rts: RtsCamera) => run(rts, 5)
const wheel = (rts: RtsCamera, deltaY: number, at = { clientX: 800, clientY: 450 }) => {
	const canvas = document.body.lastElementChild as HTMLCanvasElement
	canvas.dispatchEvent(
		Object.defineProperties(new WheelEvent('wheel', { deltaY, cancelable: true }), { clientX: { value: at.clientX }, clientY: { value: at.clientY } })
	)
	return rts
}
const LOCK = { minX: 20, minZ: 20, maxX: 30, maxZ: 30 }

describe('panTo on lite (cameraApi.dom.test.ts)', () => {
	it('gets there in its seconds, by its ease, and stops', () => {
		const rts = camera()
		rts.lookAt({ x: 0, z: 0 })
		rts.panTo({ x: 40, z: 20 }, 2, 'linear')
		expect(rts.panning).toBe(true)
		run(rts, 1)
		expect(rts.focus.x).toBeCloseTo(20, 3)
		expect(rts.focus.z).toBeCloseTo(10, 3)
		run(rts, 1.02)
		expect(rts.focus).toEqual({ x: 40, z: 20 })
		expect(rts.panning).toBe(false)
	})

	it('takes a curve, or one of the eases by name', () => {
		const rts = camera()
		rts.lookAt({ x: 0, z: 0 })
		rts.panTo({ x: 40, z: 0 }, 1, ease.inQuad)
		run(rts, 0.5)
		expect(rts.focus.x).toBeCloseTo(10, 3)
		rts.lookAt({ x: 0, z: 0 })
		rts.panTo({ x: 40, z: 0 }, 1, 'outQuad')
		run(rts, 0.5)
		expect(rts.focus.x).toBeCloseTo(30, 3)
		rts.lookAt({ x: 0, z: 0 })
		rts.panTo({ x: 40, z: 0 }, 1)
		run(rts, 0.25)
		expect(rts.focus.x).toBeCloseTo(40 * ease.inOutQuad(0.25), 3)
	})

	it('is at once with no time', () => {
		const rts = camera()
		rts.panTo({ x: 40, z: 40 }, 0)
		expect(rts.panning).toBe(false)
		expect(rts.focus).toEqual({ x: 40, z: 40 })
	})

	it('stays inside what the view is held in', () => {
		const rts = camera({ bounds: LOCK })
		rts.panTo({ x: 60, z: 60 }, 1)
		run(rts, 1.1)
		expect(rts.focus).toEqual({ x: 30, z: 30 })
	})

	it('is taken back by a look elsewhere and a cinematic taking the camera', () => {
		const rts = camera()
		rts.panTo({ x: 60, z: 60 }, 1)
		rts.lookAt({ x: 5, z: 5 })
		expect(rts.panning).toBe(false)
		rts.panTo({ x: 60, z: 60 }, 1)
		rts.held = true
		rts.update(1 / 60)
		expect(rts.panning).toBe(false)
		expect(rts.focus).toEqual({ x: 5, z: 5 })
	})

	it('is taken back by the player scrolling', () => {
		const rts = camera()
		rts.panTo({ x: 60, z: 60 }, 1)
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft' }))
		rts.update(1 / 60)
		window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', key: 'ArrowLeft' }))
		expect(rts.panning).toBe(false)
	})
})

describe('lookAt on lite (cameraApi.dom.test.ts)', () => {
	it('is at once as it was, or eased with seconds', () => {
		const rts = camera()
		rts.lookAt({ x: 10, z: 10 })
		expect(rts.focus).toEqual({ x: 10, z: 10 })
		rts.lookAt({ x: 20, z: 10 }, { seconds: 1, ease: 'linear' })
		expect(rts.focus.x).toBe(10)
		run(rts, 0.5)
		expect(rts.focus.x).toBeCloseTo(15, 3)
	})
})

describe('lock and free on lite (cameraApi.dom.test.ts)', () => {
	it('keep the view in a part of the map, whoever moves it, and let it go', () => {
		const rts = camera({ bounds: { minX: 0, minZ: 0, maxX: 40, maxZ: 40 } })
		rts.lookAt({ x: 5, z: 5 })
		rts.lock(LOCK)
		expect(rts.focus).toEqual({ x: 20, z: 20 })
		rts.lookAt({ x: 39, z: 39 })
		expect(rts.focus).toEqual({ x: 30, z: 30 })
		rts.setPose({ x: 1, z: 1, distance: 30, yaw: 0, pitch: 1 })
		expect(rts.focus).toEqual({ x: 20, z: 20 })
		rts.pan(-100, -100)
		expect(rts.focus.x).toBeGreaterThanOrEqual(20)
		rts.free()
		expect(rts.locked).toBeUndefined()
		rts.lookAt({ x: 39, z: 39 })
		expect(rts.focus).toEqual({ x: 39, z: 39 })
		rts.lookAt({ x: 60, z: 60 })
		expect(rts.focus).toEqual({ x: 40, z: 40 })
	})

	it('pin the view with a part of no size, and take nothing that is not a part of the map', () => {
		const rts = camera()
		rts.lock({ minX: 12, minZ: 13, maxX: 12, maxZ: 13 })
		rts.lookAt({ x: 40, z: 40 })
		expect(rts.focus).toEqual({ x: 12, z: 13 })
		expect(() => camera().lock({ minX: 30, minZ: 0, maxX: 10, maxZ: 5 })).toThrow(RangeError)
	})

	it('leave a cinematic to go where it likes, the view coming inside as it lets go', () => {
		const rts = camera()
		rts.held = true
		rts.lock(LOCK)
		rts.setPose({ x: 1, z: 1, distance: 30, yaw: 0, pitch: 1 })
		rts.update(1 / 60)
		expect(rts.focus).toEqual({ x: 1, z: 1 })
		rts.held = false
		rts.update(1 / 60)
		expect(rts.focus).toEqual({ x: 20, z: 20 })
	})

	it('say what the view is held in, as it changes', () => {
		const rts = camera({ bounds: { minX: 0, minZ: 0, maxX: 40, maxZ: 40 } })
		const heard = vi.fn()
		rts.onBoundsChanged = heard
		rts.lock(LOCK)
		expect(heard).toHaveBeenLastCalledWith({ bounds: LOCK, locked: true })
		rts.bounds = { minX: 0, minZ: 0, maxX: 50, maxZ: 50 }
		expect(heard).toHaveBeenCalledTimes(1)
		rts.free()
		expect(heard).toHaveBeenLastCalledWith({ bounds: { minX: 0, minZ: 0, maxX: 50, maxZ: 50 }, locked: false })
		rts.free()
		expect(heard).toHaveBeenCalledTimes(2)
		rts.bounds = undefined
		expect(heard).toHaveBeenLastCalledWith({ locked: false })
	})
})

describe('following on lite (cameraApi.dom.test.ts)', () => {
	/** The lite client's hands on the camera, with an entity that says where it is */
	function following(rts: RtsCamera, at: { x: number; z: number }) {
		const entity = { hidden: false, at: () => at }
		const input = Object.create(LiteClientInput.prototype) as LiteClientInput
		Object.assign(input, {
			client: { state: { get: (id: number) => (id === 1 ? entity : undefined) } },
			parts: { camera: rts },
			following: false,
			followHow: {},
			scratch: { x: 0, z: 0 }
		})
		return input
	}

	it('is right on it when it says nothing, and off it by an offset', () => {
		const rts = camera()
		const input = following(rts, { x: 10, z: 12 })
		input.follow(1)
		input.followCamera(1, 1 / 60)
		expect(rts.focus).toEqual({ x: 10, z: 12 })
		input.follow(1, { offset: { x: 2, z: -3 } })
		input.followCamera(1, 1 / 60)
		expect(rts.focus).toEqual({ x: 12, z: 9 })
	})

	it('catches up by its smoothing, the same whatever the frames', () => {
		const at = (frames: number) => {
			const rts = camera()
			rts.lookAt({ x: 0, z: 0 })
			const input = following(rts, { x: 20, z: 0 })
			input.follow(1, { smoothing: 0.5 })
			for (let i = 0; i < frames; i++) input.followCamera(1, 0.5 / frames)
			return rts.focus.x
		}
		expect(at(30)).toBeCloseTo(20 * (1 - Math.exp(-1)), 3)
		expect(at(5)).toBeCloseTo(at(30), 3)
	})

	it('ends with a pan, which takes the view; a follow begun stops a pan', () => {
		const rts = camera()
		const input = following(rts, { x: 10, z: 12 })
		input.follow(1)
		rts.panTo({ x: 40, z: 40 }, 1)
		input.followCamera(1, 1 / 60)
		expect(input.followedId).toBeUndefined()
		expect(rts.panning).toBe(true)
		input.follow(1)
		expect(rts.panning).toBe(false)
		input.followCamera(1, 1 / 60)
		expect(rts.focus).toEqual({ x: 10, z: 12 })
	})
})

describe('what the rules say, on the lite camera (cameraApi.dom.test.ts)', () => {
	const orders = (rts: RtsCamera) => new CameraOrders(rts as never, (name) => (name === 'mine' ? ease.linear : ease.outQuad))

	it('pans by the ease of the name and shakes where it says', () => {
		const rts = camera()
		const shake = vi.spyOn(rts, 'shake')
		rts.lookAt({ x: 0, z: 0 })
		orders(rts).heard({ type: 'camera', pan: { x: 40, z: 0, seconds: 2, ease: 'mine' }, shake: { strength: 0.5 } })
		expect(shake).toHaveBeenCalledWith(0, 0, 0.5)
		run(rts, 1)
		expect(rts.focus.x).toBeCloseTo(20, 3)
		orders(rts).heard({ type: 'camera', shake: { strength: 1, x: 5, z: 6 } })
		expect(shake).toHaveBeenLastCalledWith(5, 6, 1)
	})

	it('puts what lasts to the camera once, goes back to the game’s own bounds, and touches nothing where they said nothing', () => {
		const rts = camera()
		const told = orders(rts)
		const seat = { lock: LOCK }
		told.told(seat)
		expect(rts.locked).toEqual(LOCK)
		rts.free()
		told.told(seat)
		told.told({ lock: { ...LOCK } })
		expect(rts.locked).toBeUndefined()

		const own = { minX: 0, minZ: 0, maxX: 40, maxZ: 40 }
		const bounded = camera({ bounds: own })
		const ruled = orders(bounded)
		ruled.told({ bounds: LOCK, lock: { minX: 22, minZ: 22, maxX: 24, maxZ: 24 } })
		expect(bounded.bounds).toEqual(LOCK)
		expect(bounded.locked).toEqual({ minX: 22, minZ: 22, maxX: 24, maxZ: 24 })
		ruled.told(undefined)
		expect(bounded.bounds).toEqual(own)
		expect(bounded.locked).toBeUndefined()

		const free = camera()
		const quiet = orders(free)
		free.lock(LOCK)
		quiet.told(undefined)
		expect(free.locked).toEqual(LOCK)
	})
})

describe('how steep the lite camera is, how far it sees (rtsCamera.dom.test.ts)', () => {
	it('follows the curve as it zooms, within what a view may be, and eases back to it after a cinematic', () => {
		const rts = camera({ pitchCurve: (distance) => 30 + distance, distance: 20 })
		const degrees = () => (rts.pitch * 180) / Math.PI
		expect(degrees()).toBeCloseTo(50)
		settle(wheel(rts, 100000))
		expect(degrees()).toBeCloseTo(78)
		settle(wheel(rts, -100000))
		expect(degrees()).toBeCloseTo(42)
		rts.setPose({ x: 10, z: 10, distance: 12, yaw: 0, pitch: 1.5 })
		settle(rts)
		expect(degrees()).toBeCloseTo(42)
		rts.pitchCurve = () => 500
		settle(rts)
		expect(degrees()).toBeCloseTo(89)
		rts.pitchCurve = undefined
		rts.tilt(-0.5)
		settle(rts)
		expect(degrees()).toBeLessThan(70)
	})

	it('keeps the far plane a game’s view has, and takes it out with a view past 100 cells', () => {
		const rts = camera({ maxDistance: 300, distance: 48 })
		rts.update(1 / 60)
		expect(rts.view.far).toBe(400)
		settle(wheel(rts, 100000))
		expect(rts.distance).toBeCloseTo(300)
		expect(rts.view.far).toBeCloseTo(1200)
		settle(wheel(rts, -100000))
		expect(rts.view.far).toBe(400)
	})

	it('counts how far past its overview it is: a game’s camera has none', () => {
		expect(camera({ distance: 48 }).overview).toBe(0)
		const rts = camera({ maxDistance: 300, distance: 48, overviewFrom: 48 })
		expect(rts.overview).toBe(0)
		settle(wheel(rts, 100000))
		expect(rts.overview).toBeCloseTo(252)
	})
})

describe('the lite camera’s zoom (rtsCamera.dom.test.ts)', () => {
	it('refuses limits that are none, and starts inside its limits, whatever it was told', () => {
		const rts = camera()
		expect(() => rts.setLimits({ min: 0 })).toThrow(RangeError)
		expect(() => rts.setLimits({ max: -1 })).toThrow(RangeError)
		expect(() => rts.setLimits({ min: 30, max: 20 })).toThrow(RangeError)
		expect([rts.minDistance, rts.maxDistance]).toEqual([12, 48])
		expect(camera({ maxDistance: 20 }).distance).toBe(20)
		expect(camera({ maxDistance: 8 }).minDistance).toBe(8)
		expect(camera({ distance: 70, maxDistance: 300 }).distance).toBe(70)
	})

	it('goes as fast as the wheel is told, about the middle of the view unless told otherwise', () => {
		const zoomed = (zoomSpeed: number) => {
			const rts = camera({ zoomSpeed, distance: 20 })
			settle(wheel(rts, 100))
			return rts.distance
		}
		expect(zoomed(1)).toBeCloseTo(20 * Math.exp(0.12))
		expect(zoomed(2)).toBeCloseTo(20 * Math.exp(0.24))
		const rts = camera()
		settle(wheel(rts, 300, { clientX: 100, clientY: 100 }))
		expect([rts.focus.x, rts.focus.z]).toEqual([24, 24])
	})

	for (const ortho of [false, true])
		it(`zooms about what is under the pointer, which stays there, as it eases (${ortho ? 'without perspective' : 'with perspective'})`, () => {
			const rts = camera({ zoomToPointer: true, distance: 20, yaw: 30 })
			rts.springBack = false
			rts.ortho = ortho
			rts.lookAt({ x: 24, z: 24 })
			rts.update(1 / 60)
			const maths = new CameraMaths()
			const onScreen = (point: { x: number; z: number }) => maths.update(rts.view, 1600, 900).project(point.x, 0, point.z)!
			const pointer = { clientX: 1100, clientY: 300 }
			const ground = maths.update(rts.view, 1600, 900).groundAt(pointer.clientX, pointer.clientY, flatTerrain())!
			wheel(rts, 400, pointer)
			for (let i = 0; i < 10; i++) {
				rts.update(1 / 60)
				const now = onScreen(ground)
				expect(Math.hypot(now.x - pointer.clientX, now.y - pointer.clientY)).toBeLessThan(1)
			}
			settle(rts)
			expect(rts.distance).toBeCloseTo(20 * Math.exp(0.48), 2)
			expect(rts.focus.x).not.toBe(24)
		})

	it('stops where the map does, moving nothing at its limit, and about the middle where the pointer is over the horizon', () => {
		const rts = camera({ zoomToPointer: true, distance: 48 })
		settle(wheel(rts, 400, { clientX: 1500, clientY: 100 }))
		expect(rts.distance).toBeCloseTo(48)
		expect([rts.focus.x, rts.focus.z]).toEqual([24, 24])
		settle(wheel(rts, -100000, { clientX: 1590, clientY: 10 }))
		const { width, depth } = flatTerrain()
		expect(rts.focus.x).toBeLessThanOrEqual(width)
		expect(rts.focus.z).toBeLessThanOrEqual(depth)
		const low = camera({ zoomToPointer: true, pitch: 14 })
		settle(wheel(low, 300, { clientX: 800, clientY: 5 }))
		expect([low.focus.x, low.focus.z]).toEqual([24, 24])
	})
})

describe('the lite camera without perspective (rtsCameraOrtho.dom.test.ts)', () => {
	it('sees as much of the ground as the lens does at its distance as it zooms, as wide as the view, and goes back', () => {
		const rts = camera({ distance: 40 })
		rts.update(1 / 60)
		expect(rts.view.ortho).toBeUndefined()
		rts.ortho = true
		rts.update(1 / 60)
		expect(rts.view.ortho!.halfHeight).toBeCloseTo(40 * Math.tan(REST_FOV / 2))
		// as wide as the view: the projection's x a share of its y by the view's aspect
		const maths = new CameraMaths()
		maths.update(rts.view, 1600, 900)
		expect(maths.projection[5] / maths.projection[0]).toBeCloseTo(1600 / 900, 6)
		// following the distance as it zooms
		settle(wheel(rts, 100000))
		expect(rts.distance).toBeGreaterThan(40)
		expect(rts.view.ortho!.halfHeight).toBeCloseTo(rts.distance * Math.tan(REST_FOV / 2))
		rts.ortho = false
		rts.update(1 / 60)
		expect(rts.view.ortho).toBeUndefined()
	})
})
