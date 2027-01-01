/**
 * The RTS camera (`lite/camera`): its view and lens for a table of poses and shots (with the depth WebGPU has, 0 to 1,
 * which is the renderer's), the points it puts on the screen, the rays and the ground under the pointer, the corners
 * of the view on the ground; its pose after keys, the wheel, drags, moves, limits, bounds and a cinematic's hold; and
 * the shadows' distance as it follows the view. Each pinned (snapshots) where it was checked against the old client's
 * camera, and held to the sums that hold whatever it is (a point put on the screen is on the ray back from it). Then
 * what it has of its own: the renderer's camera driven
 */
import { Rng, Terrain } from '@v12-engine/engine'
import type { CameraState } from '@v12-engine/render'
import { afterEach, describe, expect, it } from 'vitest'
import type { CinematicPose, RtsCameraOptions } from '#client/client/RtsCamera'
import {
	CameraMaths,
	farthestGround,
	placeCamera,
	projectionToRef,
	rayToPlane,
	rayToTerrain,
	REST_FOV,
	RtsCamera,
	ShadowFit,
	type ViewCamera,
	viewCorners,
	viewMatrixToRef,
	viewProjectionToRef,
	wheelPixels,
	zoomPitch
} from '#client/lite/camera/index'

const WIDTH = 1600
const HEIGHT = 900
const SIZE = 64

const made: (() => void)[] = []
afterEach(() => {
	for (const dispose of made.splice(0)) dispose()
})

/** Ground that rises and falls, the same for both cameras */
function hills(): Terrain {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = Math.sin(x * 0.31) * 1.5 + Math.cos(z * 0.23) * 2
	return new Terrain(SIZE, SIZE, heights)
}

function canvasOf(): HTMLCanvasElement {
	const canvas = document.createElement('canvas')
	canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT }) as DOMRect
	Object.defineProperty(canvas, 'clientWidth', { value: WIDTH })
	Object.defineProperty(canvas, 'clientHeight', { value: HEIGHT })
	document.body.append(canvas)
	made.push(() => canvas.remove())
	return canvas
}

/** The camera over the ground, and what pins where it stands */
function both(options: RtsCameraOptions = {}, terrain: Terrain = hills()) {
	const canvas = canvasOf()
	const lite = new RtsCamera(canvas, terrain, options)
	made.push(() => lite.dispose())
	const maths = new CameraMaths()
	const each = (run: (camera: RtsCamera) => void) => run(lite)
	const update = (dt = 1 / 60, frames = 1) => {
		for (let i = 0; i < frames; i++) lite.update(dt)
	}
	const send = (make: () => Event, target: 'canvas' | 'window' = 'canvas') => {
		if (target === 'window') window.dispatchEvent(make())
		else canvas.dispatchEvent(make())
	}
	const wheel = (deltaY: number, at = { clientX: WIDTH / 2, clientY: HEIGHT / 2 }) =>
		send(() =>
			Object.defineProperties(new WheelEvent('wheel', { deltaY, cancelable: true }), {
				clientX: { value: at.clientX },
				clientY: { value: at.clientY }
			})
		)
	const pointer = (type: string, x: number, y: number, button: number, buttons: number) =>
		send(() =>
			Object.defineProperties(new PointerEvent(type, { button, buttons, cancelable: true, pointerId: 1 }), {
				clientX: { value: x },
				clientY: { value: y }
			})
		)
	const key = (type: 'keydown' | 'keyup', code: string) => send(() => new KeyboardEvent(type, { code, key: code, cancelable: true }), 'window')
	const r = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits

	/** Where it stands: its pose, its place, its lens and its matrices, pinned */
	const same = (digits = 3) => {
		const pose = Object.fromEntries(Object.entries(lite.pose()).map(([name, value]) => [name, typeof value === 'number' ? r(value, 6) : value]))
		maths.update(lite.view, WIDTH, HEIGHT)
		expect({
			pose,
			position: lite.view.position.map((value) => r(value, 5)),
			lens: [r(lite.view.fov, 6), lite.view.near, r(lite.view.far, 4), r(lite.view.roll, 6)],
			view: Array.from(maths.view, (value) => r(value, digits)),
			projection: Array.from(maths.projection, (value) => r(value, 5))
		}).toMatchSnapshot()
	}
	return { lite, maths, each, update, wheel, pointer, key, same, terrain, canvas }
}

/** Poses a cinematic may ask for: every turn, steep and shallow, near and far, with and without a shot's own */
const POSES: CinematicPose[] = [
	{ x: 24, z: 24, distance: 32, yaw: 0, pitch: (56 * Math.PI) / 180 },
	{ x: 10, z: 50, distance: 12, yaw: 0.7, pitch: 0.4 },
	{ x: 40, z: 8, distance: 48, yaw: -2.2, pitch: 1.2 },
	{ x: 32, z: 32, distance: 80, yaw: 3.0, pitch: (89 * Math.PI) / 180 },
	{ x: 5, z: 5, distance: 20, yaw: 1.3, pitch: (12 * Math.PI) / 180 },
	{ x: 30, z: 20, distance: 150, yaw: -0.4, pitch: 0.9 },
	{ x: 24, z: 24, distance: 30, yaw: 0.3, pitch: 0.9, fov: 50 },
	{ x: 24, z: 24, distance: 30, yaw: -1.1, pitch: 0.7, fov: 20, height: 3 },
	{ x: 24, z: 24, distance: 30, yaw: 0.5, pitch: 0.9, roll: 0.25 },
	{ x: 24, z: 24, distance: 30, yaw: 2.5, pitch: 0.5, roll: -0.6, fov: 70, height: 1.5 },
	{ x: 24, z: 24, distance: 30, yaw: 0.2, pitch: 0.9, lookAt: { x: 40, z: 30, y: 1 } },
	{ x: 12, z: 40, distance: 25, yaw: -0.8, pitch: 0.6, lookAt: { x: 20, z: 20 }, roll: 0.3, fov: 45, height: 2 },
	// off the map, which a cinematic may be
	{ x: -20, z: 90, distance: 40, yaw: 1.9, pitch: 0.8 }
]

/** Points of the world to put on the screen: on the ground, above it, at the edges, behind */
function points(terrain: Terrain): [number, number, number][] {
	const rng = new Rng(5)
	const out: [number, number, number][] = []
	for (let i = 0; i < 40; i++) {
		const x = rng.next() * SIZE
		const z = rng.next() * SIZE
		out.push([x, terrain.heightAt(x, z) + (i % 3) * 2, z])
	}
	out.push([-200, 0, -200], [300, 50, 300], [32, 200, 32])
	return out
}

/** Points of the screen to cast a ray from: its corners, its middle, some between */
const PIXELS: [number, number][] = [
	[0, 0],
	[WIDTH, 0],
	[WIDTH, HEIGHT],
	[0, HEIGHT],
	[WIDTH / 2, HEIGHT / 2],
	[200, 700],
	[1333, 120],
	[801.5, 449.25]
]

describe('the view and the lens', () => {
	it('places the view with its lens for every pose and shot', () => {
		for (const pose of POSES) {
			const { each, update, same } = both()
			each((camera) => {
				camera.held = true
				camera.setPose(pose)
			})
			update()
			same()
		}
	})

	it('puts points on the screen, and says which are not in view', () => {
		for (const pose of POSES) {
			const { lite, maths, each, update, terrain } = both()
			each((camera) => {
				camera.held = true
				camera.setPose(pose)
			})
			update()
			maths.update(lite.view, WIDTH, HEIGHT)
			const ours = { x: 0, y: 0, z: 0 }
			const ray = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } }
			const shown: (number | boolean)[][] = []
			let seen = 0
			for (const [x, y, z] of points(terrain)) {
				const inView = maths.projectTo(x, y, z, ours)
				shown.push(inView ? [Math.round(ours.x * 10) / 10, Math.round(ours.y * 10) / 10, Math.round(ours.z * 1e4) / 1e4] : [false])
				if (!inView) continue
				seen++
				expect(maths.project(x, y, z)).toEqual({ x: ours.x, y: ours.y })
				expect(ours.z).toBeGreaterThanOrEqual(0)
				expect(ours.z).toBeLessThanOrEqual(1)
				// the point is on the ray back from where it is on the screen
				maths.rayTo(ours.x, ours.y, ray)
				const along = (x - ray.origin.x) * ray.direction.x + (y - ray.origin.y) * ray.direction.y + (z - ray.origin.z) * ray.direction.z
				const off = Math.hypot(
					ray.origin.x + ray.direction.x * along - x,
					ray.origin.y + ray.direction.y * along - y,
					ray.origin.z + ray.direction.z * along - z
				)
				expect(off).toBeLessThan(0.01 + along * 1e-3)
			}
			if (pose.x > 0) expect(seen).toBeGreaterThan(0)
			expect(shown).toMatchSnapshot()
		}
	})

	it('casts rays onto the ground', () => {
		const ours = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } }
		for (const pose of POSES) {
			const { lite, maths, each, update, terrain } = both()
			each((camera) => {
				camera.held = true
				camera.setPose(pose)
			})
			update()
			maths.update(lite.view, WIDTH, HEIGHT)
			const cast: (number | null)[][] = []
			for (const [x, y] of PIXELS) {
				maths.rayTo(x, y, ours)
				expect(Math.hypot(ours.direction.x, ours.direction.y, ours.direction.z)).toBeCloseTo(1, 9)
				// the ground under it: `ScreenSpace.groundAt`
				const hit = terrain.raycast(ours.origin.x, ours.origin.y, ours.origin.z, ours.direction.x, ours.direction.y, ours.direction.z)
				const ground = maths.groundAt(x, y, terrain)
				expect(ground === null).toBe(hit === null)
				if (hit && ground) expect(Math.hypot(ground.x - hit.x, ground.z - hit.z)).toBeLessThan(0.02)
				expect(rayToTerrain(ours, terrain)).toEqual(hit)
				cast.push([
					...[ours.origin.x, ours.origin.y, ours.origin.z, ours.direction.x, ours.direction.y, ours.direction.z].map(
						(value) => Math.round(value * 1e3) / 1e3
					),
					ground && Math.round(ground.x * 100) / 100
				])
			}
			expect(cast).toMatchSnapshot()
		}
	})

	it('finds the corners of the view on the ground, cut where the view goes over the horizon', () => {
		for (const pose of POSES) {
			const { lite, maths, each, update, terrain } = both()
			each((camera) => {
				camera.held = true
				camera.setPose(pose)
			})
			update()
			const ours = viewCorners(maths.update(lite.view, WIDTH, HEIGHT), lite.focus, terrain)
			expect(ours).toHaveLength(4)
			const reach = Math.hypot(SIZE, SIZE)
			for (const corner of ours) expect(Math.hypot(corner.x - lite.focus.x, corner.z - lite.focus.z)).toBeLessThanOrEqual(reach + 1e-6)
			const eye = maths.eye
			expect(farthestGround(ours, eye, terrain)).toBeCloseTo(
				Math.max(...ours.map((corner) => Math.hypot(corner.x - eye.x, terrain.heightAt(corner.x, corner.z) - eye.y, corner.z - eye.z))),
				0
			)
			expect(ours.map((corner) => [Math.round(corner.x * 100) / 100, Math.round(corner.z * 100) / 100])).toMatchSnapshot()
		}
	})

	it('draws a view without perspective, the editor’s top view', () => {
		const { lite, maths, each, update, same } = both()
		each((camera) => {
			camera.ortho = true
			camera.topDown()
			camera.lookAt({ x: 30, z: 22 })
		})
		update(1 / 60, 200)
		expect(lite.view.ortho?.halfHeight).toBeGreaterThan(0)
		same()
		maths.update(lite.view, WIDTH, HEIGHT)
		// its rays are all one way, straight down, from where the pointer is
		const ours = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } }
		const origins: number[][] = []
		for (const [x, y] of PIXELS) {
			maths.rayTo(x, y, ours)
			expect(ours.direction.y).toBeCloseTo(-1, 3)
			origins.push([Math.round(ours.origin.x * 100) / 100, Math.round(ours.origin.z * 100) / 100])
		}
		expect(origins).toMatchSnapshot()
		// and back to perspective
		each((camera) => (camera.ortho = false))
		update()
		expect(lite.view.ortho).toBeUndefined()
	})

	it('places a second camera on a shot', () => {
		const terrain = hills()
		const heightAt = (x: number, z: number) => terrain.heightAt(x, z)
		const out = new Float32Array(16)
		const placed: number[][] = []
		for (const pose of POSES) {
			const ours: ViewCamera = { position: [0, 0, 0], target: [0, 0, 1], fov: 1, near: 1, far: 400, roll: 0 }
			placeCamera(ours, pose, heightAt)
			viewMatrixToRef(ours, out)
			placed.push([ours.fov, ours.roll, ...Array.from(out, (value) => Math.round(value * 1e3) / 1e3)])
		}
		expect(placed).toMatchSnapshot()
		// with no ground said, the ground is at 0
		const flat: ViewCamera = { position: [0, 0, 0], target: [0, 0, 1], fov: 1, near: 1, far: 400, roll: 0 }
		placeCamera(flat, { x: 3, z: 4, distance: 10, yaw: 0, pitch: Math.PI / 2 })
		expect(flat.target).toEqual([3, 0, 4])
		expect(flat.position[1]).toBeCloseTo(10)
		expect(flat.fov).toBe(REST_FOV)
	})
})

describe('how the camera moves', () => {
	it('starts where the game says, whatever it says of it', () => {
		const table: RtsCameraOptions[] = [
			{},
			{ pitch: 40, distance: 20 },
			{ minDistance: 20, maxDistance: 30, distance: 100 },
			{ maxDistance: 8 },
			{ pitchCurve: zoomPitch(), yaw: 30 },
			{ pitchCurve: (distance) => 40 + distance * 0.4, distance: 44, overviewFrom: 40 },
			{ bounds: { minX: 10, minZ: 10, maxX: 20, maxZ: 20 }, yaw: -90 }
		]
		for (const options of table) {
			const { lite, same, update, each } = both(options)
			same()
			expect([lite.minDistance, lite.maxDistance, lite.farthest, lite.restYaw, lite.overview]).toMatchSnapshot()
			each((camera) => camera.lookAt({ x: 50, z: 3 }))
			update(1 / 60, 30)
			same()
		}
	})

	it('zooms with the wheel, about the middle and about the pointer, inside its limits and the player’s share', () => {
		for (const options of [{}, { zoomToPointer: true }, { zoomToPointer: true, zoomSpeed: 2, pitchCurve: zoomPitch() }] as RtsCameraOptions[]) {
			const { lite, each, update, wheel, same } = both(options)
			each((camera) => {
				camera.edgePan = false
				camera.lookAt({ x: 30, z: 30 })
			})
			wheel(-400, { clientX: 300, clientY: 200 })
			update(1 / 60, 5)
			same()
			update(1 / 60, 200)
			same()
			wheel(100000, { clientX: 1200, clientY: 700 })
			update(1 / 60, 3)
			same()
			update(1 / 60, 300)
			same()
			expect(lite.distance).toBeLessThanOrEqual(lite.farthest)
			each((camera) => (camera.playerZoom = 0.5))
			update(1 / 60, 300)
			same()
			expect(lite.playerZoom).toBe(0.5)
			each((camera) => camera.setLimits({ min: 20, max: 90 }))
			wheel(-100000)
			update(1 / 60, 300)
			same()
			each((camera) => camera.setLimits({ max: 10 }))
			update(1 / 60, 300)
			same()
			// a farthest under the nearest brings the nearest down to it
			expect(lite.minDistance).toBe(10)
		}
		const { lite } = both()
		expect(() => lite.setLimits({ min: 0 })).toThrow(RangeError)
		expect(() => lite.setLimits({ min: 30, max: 20 })).toThrow(RangeError)
		// a wheel that counts in lines, or in pages
		expect([wheelPixels({ deltaY: 3, deltaMode: 0 }), wheelPixels({ deltaY: 3, deltaMode: 1 }), wheelPixels({ deltaY: 1, deltaMode: 2 })]).toEqual([
			3, 48, 800
		])
	})

	it('scrolls and turns by its keys, and swings back once they are let go of', () => {
		const { lite, each, update, key, same } = both()
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 30, z: 30 })
		})
		key('keydown', 'ArrowRight')
		key('keydown', 'ArrowUp')
		update(1 / 60, 20)
		same()
		expect(lite.focus.x).toBeGreaterThan(30)
		key('keyup', 'ArrowRight')
		key('keyup', 'ArrowUp')
		key('keydown', 'KeyQ')
		update(1 / 60, 30)
		same()
		expect(lite.yaw).not.toBe(0)
		key('keyup', 'KeyQ')
		update(1 / 60, 10)
		same()
		update(1 / 60, 400)
		same()
		expect(lite.yaw).toBe(0)
		// an editor's view stays where it is left
		each((camera) => (camera.springBack = false))
		key('keydown', 'KeyE')
		update(1 / 60, 30)
		key('keyup', 'KeyE')
		update(1 / 60, 60)
		same()
		expect(lite.yaw).toBeGreaterThan(0.5)
		// not while it does not take the keyboard
		each((camera) => (camera.enabled = false))
		key('keydown', 'ArrowLeft')
		const before = lite.focus.x
		update(1 / 60, 10)
		same()
		expect(lite.focus.x).toBe(before)
		expect(lite.enabled).toBe(false)
	})

	it('flies with W, A, S and D, down and up with Q and E, faster with Shift', () => {
		const { lite, each, update, key, same } = both()
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 30, z: 30 })
			camera.flying = true
		})
		key('keydown', 'KeyW')
		key('keydown', 'KeyD')
		key('keydown', 'KeyE')
		update(1 / 60, 20)
		same()
		key('keydown', 'ShiftLeft')
		update(1 / 60, 20)
		same()
		expect(lite.focus.z).toBeGreaterThan(30)
		each((camera) => (camera.flying = false))
		update(1 / 60, 20)
		same()
	})

	it('drags the map with the middle button, by the ground a pixel covers', () => {
		const { lite, each, update, pointer, same } = both()
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 30, z: 30 })
		})
		pointer('pointerdown', 800, 450, 1, 4)
		expect(lite.dragging).toBe(true)
		pointer('pointermove', 700, 500, 1, 4)
		pointer('pointermove', 650, 380, 1, 4)
		update()
		same()
		expect(lite.focus.x).toBeGreaterThan(30)
		// its button let go of where the release was not heard: the drag is over at the next move
		pointer('pointermove', 600, 380, 1, 0)
		expect(lite.dragging).toBe(false)
		pointer('pointermove', 100, 100, 1, 0)
		update()
		same()
		pointer('pointerdown', 800, 450, 1, 4)
		pointer('pointerup', 800, 450, 1, 0)
		expect(lite.dragging).toBe(false)
		// a cinematic holding it: no drag begins
		each((camera) => (camera.held = true))
		pointer('pointerdown', 800, 450, 1, 4)
		expect(lite.dragging).toBe(false)
	})

	it('scrolls at the edges of the view under the pointer', () => {
		const { lite, each, update, same } = both()
		each((camera) => camera.lookAt({ x: 30, z: 30 }))
		const focused = document.hasFocus
		document.hasFocus = () => true
		made.push(() => (document.hasFocus = focused))
		const innerWidth = window.innerWidth
		const innerHeight = window.innerHeight
		Object.defineProperty(window, 'innerWidth', { value: WIDTH, configurable: true })
		Object.defineProperty(window, 'innerHeight', { value: HEIGHT, configurable: true })
		made.push(() => {
			Object.defineProperty(window, 'innerWidth', { value: innerWidth, configurable: true })
			Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true })
		})
		const move = (x: number, y: number) =>
			window.dispatchEvent(Object.defineProperties(new PointerEvent('pointermove'), { clientX: { value: x }, clientY: { value: y } }))
		move(WIDTH - 2, HEIGHT - 2)
		update(1 / 60, 20)
		same()
		expect(lite.focus.x).toBeGreaterThan(30)
		expect(lite.focus.z).toBeLessThan(30)
		move(3, 3)
		update(1 / 60, 30)
		same()
		// not with the edges off, nor from the middle
		each((camera) => (camera.edgePan = false))
		const before = lite.focus.x
		update(1 / 60, 10)
		same()
		expect(lite.focus.x).toBe(before)
	})

	it('moves over to a point, chases one, frames a part of the map, tilts, looks around and comes back', () => {
		const { lite, each, update, same } = both()
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 10, z: 10 })
			camera.panTo({ x: 50, z: 40 }, 1, 'outCubic')
		})
		expect(lite.panning).toBe(true)
		update(1 / 60, 30)
		same()
		update(1 / 60, 40)
		same()
		expect(lite.panning).toBe(false)
		expect(lite.focus).toEqual({ x: 50, z: 40 })
		each((camera) => camera.lookAt({ x: 20, z: 20 }, { seconds: 0.5 }))
		update(1 / 60, 10)
		each((camera) => camera.stopPan())
		update()
		same()
		for (let frame = 0; frame < 20; frame++) {
			each((camera) => camera.chase({ x: 40, z: 12 }, 1 / 60, 0.2))
			update()
		}
		same()
		each((camera) => camera.frame({ minX: 10, minZ: 10, maxX: 40, maxZ: 30 }))
		update(1 / 60, 300)
		same()
		each((camera) => {
			camera.look(120, -40)
			camera.dolly(60)
			camera.tilt(-0.2)
			camera.pan(3, -2)
		})
		update(1 / 60, 5)
		same()
		each((camera) => camera.topDown())
		update(1 / 60, 300)
		same()
		each((camera) => camera.resetView())
		update(1 / 60, 400)
		same()
		each((camera) => camera.topDown(false))
		update(1 / 60, 100)
		same()
	})

	it('is held in its bounds and in a lock, and says so', () => {
		const { lite, each, update, same } = both()
		const heard: unknown[] = []
		lite.onBoundsChanged = (change) => heard.push(change)
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 5, z: 5 })
			camera.bounds = { minX: 20, minZ: 20, maxX: 40, maxZ: 40 }
		})
		update()
		same()
		expect(lite.focus).toEqual({ x: 20, z: 20 })
		each((camera) => camera.lock({ minX: 30, minZ: 30, maxX: 30, maxZ: 30 }))
		each((camera) => camera.lookAt({ x: 0, z: 60 }))
		update()
		same()
		expect(lite.locked).toEqual({ minX: 30, minZ: 30, maxX: 30, maxZ: 30 })
		each((camera) => camera.free())
		each((camera) => camera.free())
		each((camera) => (camera.bounds = undefined))
		expect(heard).toMatchSnapshot()
		expect(heard).toHaveLength(4)
		expect(() => lite.lock({ minX: 2, minZ: 0, maxX: 1, maxZ: 1 })).toThrow(RangeError)
		// under a cinematic the bounds wait: the view comes inside as it lets go
		each((camera) => {
			camera.held = true
			camera.setPose({ x: 60, z: 60, distance: 30, yaw: 0, pitch: 1 })
			camera.bounds = { minX: 0, minZ: 0, maxX: 10, maxZ: 10 }
		})
		update()
		same()
		expect(lite.focus).toEqual({ x: 60, z: 60 })
		each((camera) => (camera.held = false))
		update()
		same()
		expect(lite.focus).toEqual({ x: 10, z: 10 })
	})

	it('goes where a cinematic takes it, says its shot in its pose, and eases back once let go of', () => {
		const { lite, each, update, same, key, wheel } = both()
		each((camera) => {
			camera.edgePan = false
			camera.lookAt({ x: 24, z: 24 })
			camera.held = true
		})
		const shot: CinematicPose = { x: 80, z: -10, distance: 30, yaw: 0.4, pitch: 0.9, fov: 50, roll: 0.2, height: 2, lookAt: { x: 40, z: 24, y: 1 } }
		each((camera) => camera.setPose(shot))
		// the player's keys and wheel move nothing
		key('keydown', 'ArrowLeft')
		wheel(500)
		update(1 / 60, 10)
		key('keyup', 'ArrowLeft')
		same()
		expect(lite.pose()).toEqual(shot)
		expect(lite.fovNow).toBeCloseTo((50 * Math.PI) / 180)
		// a plain pose is the RTS view's own again, at once
		each((camera) => camera.setPose({ x: 24, z: 24, distance: 30, yaw: 0, pitch: 0.9 }))
		update()
		same()
		expect(lite.view.fov).toBe(REST_FOV)
		// let go with a lens, a roll and a height to ease from
		each((camera) => {
			camera.setPose({ x: 24, z: 24, distance: 60, yaw: 0, pitch: 0.5, fov: 60, roll: 0.3, height: 4 })
			camera.held = false
			camera.easeTo({ distance: 32, pitch: 0.98 })
		})
		for (let frame = 0; frame < 12; frame++) {
			update()
			same(2)
		}
		update(1 / 60, 600)
		same()
		expect(lite.pose()).toEqual({ x: 24, z: 24, distance: lite.distance, yaw: 0, pitch: lite.pitch })
		expect(lite.view.roll).toBe(0)
		// let go to a lens of the view's own, which stays in the pose
		each((camera) => {
			camera.held = true
			camera.setPose({ x: 24, z: 24, distance: 40, yaw: 0, pitch: 0.5, fov: 60 })
			camera.held = false
			camera.easeTo({ distance: 32, pitch: 0.98, fov: 45, height: 1 })
		})
		update(1 / 60, 600)
		same()
		expect(lite.pose().fov).toBeCloseTo(45)
		expect(lite.pose().height).toBeCloseTo(1)
	})

	it('shakes for what is heavy near where it looks, less from far, and settles', () => {
		const { lite } = both({}, new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1))))
		lite.edgePan = false
		lite.lookAt({ x: 30, z: 30 })
		lite.update(1 / 60)
		const still = [...lite.view.position, ...lite.view.target]
		// beyond two screens, or switched off: nothing
		lite.shake(30 + lite.distance * 2 + 1, 30, 1)
		lite.shakes = false
		lite.shake(30, 30, 1)
		lite.shakes = true
		lite.shakeScale = 0
		lite.shake(30, 30, 1)
		lite.shakeScale = 1
		lite.update(1 / 60)
		expect([...lite.view.position, ...lite.view.target]).toEqual(still)
		lite.shake(30, 30, 1)
		lite.update(1 / 60)
		const shaken = [...lite.view.position, ...lite.view.target]
		expect(shaken).not.toEqual(still)
		// all of it moves together: the ground jolts, the view does not turn
		for (let axis = 0; axis < 3; axis++) expect(shaken[axis] - still[axis]).toBeCloseTo(shaken[axis + 3] - still[axis + 3], 9)
		expect(Math.abs(shaken[0] - still[0])).toBeLessThanOrEqual(0.45)
		for (let frame = 0; frame < 60; frame++) lite.update(1 / 60)
		expect([...lite.view.position, ...lite.view.target]).toEqual(still)
	})
})

describe('what the new camera has of its own', () => {
	it('drives the renderer’s camera: the same arrays, the lens and the planes each time it is placed', () => {
		const { lite } = both()
		const camera: CameraState = { position: [0, 30, -30], target: [0, 0, 0], fov: 0.8, near: 1, far: 500 }
		lite.drive(camera)
		expect(camera.position).toBe(lite.view.position)
		expect(camera.target).toBe(lite.view.target)
		expect([camera.fov, camera.near, camera.far]).toEqual([REST_FOV, 1, 400])
		lite.held = true
		lite.setPose({ x: 20, z: 20, distance: 150, yaw: 1, pitch: 1, fov: 50 })
		lite.update(1 / 60)
		expect(camera.fov).toBeCloseTo((50 * Math.PI) / 180)
		expect(camera.far).toBe(600)
		expect(lite.eye).toBe(camera.position)
		// what the renderer makes of it is the maths' own view and lens
		const maths = new CameraMaths().update(lite.view, WIDTH, HEIGHT)
		const both2 = viewProjectionToRef(
			{ ...lite.view, position: [...camera.position] as never, target: [...camera.target] as never },
			WIDTH / HEIGHT,
			new Float32Array(16)
		)
		expect([...both2]).toEqual([...maths.viewProjection])
		const lens = projectionToRef(lite.view, 2, new Float32Array(16))
		expect(lens[0]).toBeCloseTo(lens[5] / 2, 6)
	})

	it('says its right along the ground as the view’s matrix has it', () => {
		const { lite, each, update } = both()
		const maths = new CameraMaths()
		for (const yaw of [0, 0.6, -2, 3]) {
			each((camera) => {
				camera.held = true
				camera.setPose({ x: 20, z: 20, distance: 30, yaw, pitch: 0.8 })
			})
			update()
			const right = lite.rightTo({ x: 0, z: 0 })
			const seen = maths.update(lite.view, WIDTH, HEIGHT).rightTo({ x: 0, z: 0 })
			expect(right.x).toBeCloseTo(seen.x, 5)
			expect(right.z).toBeCloseTo(seen.z, 5)
			const forward = maths.forwardTo({ x: 0, y: 0, z: 0 })
			expect(forward.y).toBeCloseTo(-Math.sin(0.8), 5)
		}
	})

	it('meets level ground along a ray, or not at all', () => {
		const ray = { origin: { x: 0, y: 10, z: 0 }, direction: { x: 0.6, y: -0.8, z: 0 } }
		const at = { x: 0, y: 0, z: 0 }
		expect(rayToPlane(ray, 2, at)).toBeCloseTo(10)
		expect(at).toEqual({ x: 6, y: 2, z: 0 })
		expect(rayToPlane(ray, 20)).toBeUndefined()
		expect(rayToPlane({ origin: ray.origin, direction: { x: 1, y: 0, z: 0 } }, 0)).toBeUndefined()
	})
})

describe('how far the shadows are drawn', () => {
	/** The reach of the shadows as the map and the game say nothing of it: the client's defaults */
	const REACH = { distance: 0, fade: 12 }

	it('follows the view in steps, eased, between its nearest and farthest, or the map’s own', () => {
		const ours = new ShadowFit()
		const rng = new Rng(9)
		const fitted: number[][] = []
		for (let frame = 0; frame < 400; frame++) {
			// a zoom that holds for a while, then jumps
			const farthest = 5 + Math.floor(frame / 40) * 37 * rng.next() + (frame % 40 === 0 ? 20 : 0)
			const seconds = frame === 0 ? Infinity : 1 / 60
			const fogStart = frame > 300 ? 150 : 0
			const distance = ours.fit(farthest, seconds, { fogStart, reach: REACH })
			if (frame % 10 === 0) fitted.push([distance, ours.far, ours.fadeWidth].map((value) => Math.round(value * 1e5) / 1e5))
		}
		expect(fitted).toMatchSnapshot()
		const map = { distance: 140, fade: 100 }
		for (let frame = 0; frame < 301; frame++) ours.fit(46, 1 / 60, { reach: map })
		expect(ours.distance).toBe(140)
		// no farther than the camera sees
		ours.fit(46, Infinity, { reach: map, cameraFar: 100 })
		expect([ours.distance, ours.far, ours.fadeWidth]).toEqual([140, 100, 50])
		ours.reset()
		expect(ours.fit(46, 1 / 60)).toBe(56)
	})
})

describe('a level view', () => {
	it('goes over hills at the height it is given, and with the ground where none is', () => {
		const heights = (level?: number) => {
			const camera = new RtsCamera(canvasOf(), hills(), { ...(level !== undefined && { level }) })
			made.push(() => camera.dispose())
			return [10, 25, 40].map((x) => {
				camera.lookAt({ x, z: 20 })
				camera.update(1)
				return camera.view.position[1]
			})
		}
		const [first, ...others] = heights(1)
		for (const other of others) expect(other).toBeCloseTo(first, 6)
		const [low, ...rest] = heights()
		expect(rest.some((height) => Math.abs(height - low) > 0.5)).toBe(true)
	})
})
