/**
 * What a camera is and the maths of one, with no renderer in it: its view and its lens as matrices, where on the
 * screen a point of the world is (the HUD's plates, a selection's box), the ray of the world under a point of the
 * screen (the ground under the pointer, a pick), and where a ray meets the ground.
 *
 * A `ViewCamera` is the renderer's `CameraState` (`@v12-engine/render`: where it stands, what it looks at, its lens,
 * its near and far planes) with two things a cinematic's shot and the editor's top view add, the horizon's tilt and a
 * view without perspective. The matrices are the renderer's (`maths/mat4.ts`): left-handed, depth 0 at the near plane
 * and 1 at the far, and without the part of a pixel its temporal blend moves each frame by: what is asked here is
 * where a thing is, not where this frame drew it.
 *
 * `CameraMaths` keeps the matrices of one camera at one size of the view, worked out once (`update`, once a frame and
 * after the camera is placed by hand) and read by every point projected and every ray until the next: nothing is made
 * for a point or a ray.
 */
import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { PickRay } from '#client/client/pickBox'
import { invertToRef, lookToToRef, type Mat4, multiplyToRef, orthoOffCenterLHToRef, perspectiveFovLHToRef } from '../maths/mat4'
import type { MatrixLike, XYZ } from '../maths/types'

/**
 * A camera as any pass draws with it and as the maths here reads it
 *
 * @beta
 */
export interface ViewCamera {
	/** Where it stands. The renderer's camera may be given this very array (`RtsCamera.drive`) */
	position: [number, number, number]
	/** The point it looks at */
	target: [number, number, number]
	/** The lens: the angle the view takes in from top to bottom, in radians */
	fov: number
	/** How near the nearest it draws is, in cells */
	near: number
	/** How far the farthest it draws is, in cells */
	far: number
	/** The horizon tilted, in radians about the way it looks: positive is clockwise as the player sees it. 0 is level */
	roll: number
	/**
	 * Drawn without perspective, the view `halfHeight` cells from its middle to its top (and as wide as its shape
	 * makes it): the editor's top view. Perspective when left out
	 */
	ortho?: { halfHeight: number }
}

const EYE = { x: 0, y: 0, z: 0 }
const FORWARD = { x: 0, y: 0, z: 0 }
const UP = { x: 0, y: 1, z: 0 }
const ROLLED = { x: 0, y: 0, z: 0 }

/**
 * The world as a camera sees it: x to its right, y up, z into the view. Level, or with its `roll` the up of the view
 * turned about the way it looks, as Babylon's camera turns it (`rotation.z` after `setTarget`)
 */
export function viewMatrixToRef(camera: ViewCamera, out: Mat4): Mat4 {
	const { position, target, roll } = camera
	EYE.x = position[0]
	EYE.y = position[1]
	EYE.z = position[2]
	FORWARD.x = target[0] - position[0]
	FORWARD.y = target[1] - position[1]
	FORWARD.z = target[2] - position[2]
	if (!roll) return lookToToRef(EYE, FORWARD, UP, out)
	const length = Math.hypot(FORWARD.x, FORWARD.y, FORWARD.z) || 1
	const fx = FORWARD.x / length
	const fy = FORWARD.y / length
	const fz = FORWARD.z / length
	// the level view's right (up × forward) and up (forward × right)
	let rx = fz
	let rz = -fx
	const across = Math.hypot(rx, rz)
	if (across === 0) {
		rx = 1
		rz = 0
	} else {
		rx /= across
		rz /= across
	}
	const ux = fy * rz
	const uy = fz * rx - fx * rz
	const uz = -fy * rx
	const sin = Math.sin(roll)
	const cos = Math.cos(roll)
	ROLLED.x = cos * ux - sin * rx
	ROLLED.y = cos * uy
	ROLLED.z = cos * uz - sin * rz
	return lookToToRef(EYE, FORWARD, ROLLED, out)
}

/**
 * A camera's lens for a view `aspect` times as wide as it is high: with perspective, or without (`ortho`) as much of
 * the world as it says, as wide as the view's shape makes it
 */
export function projectionToRef(camera: ViewCamera, aspect: number, out: Mat4): Mat4 {
	const { ortho } = camera
	if (!ortho) return perspectiveFovLHToRef(camera.fov, aspect, camera.near, camera.far, out)
	const half = ortho.halfHeight
	const wide = half * aspect
	return orthoOffCenterLHToRef(-wide, wide, -half, half, camera.near, camera.far, out)
}

/** A camera's view and lens as one matrix: from the world to the screen's -1 to 1 across and up, 0 to 1 deep */
export function viewProjectionToRef(camera: ViewCamera, aspect: number, out: Mat4): Mat4 {
	viewMatrixToRef(camera, VIEW)
	projectionToRef(camera, aspect, LENS)
	return multiplyToRef(VIEW, LENS, out)
}
const VIEW = new Float32Array(16)
const LENS = new Float32Array(16)

/**
 * Where a point of the world is on a view `width` by `height`, through its `viewProjection`: pixels from the top
 * left, and its depth (0 at the near plane, 1 at the far). False, and `out` left alone, where it is nearer than the
 * near plane, behind the camera or past the far plane: the client's rule (`ScreenSpace.projectTo`)
 */
export function projectTo(
	viewProjection: MatrixLike,
	x: number,
	y: number,
	z: number,
	width: number,
	height: number,
	out: { x: number; y: number; z?: number }
): boolean {
	const m = viewProjection
	const w = 1 / (x * m[3] + y * m[7] + z * m[11] + m[15])
	const depth = (x * m[2] + y * m[6] + z * m[10] + m[14]) * w
	// (not `!(depth >= 0 && depth <= 1)`: a point at the camera itself has no depth, and Babylon let it through as it is)
	if (depth < 0 || depth > 1) return false
	out.x = ((x * m[0] + y * m[4] + z * m[8] + m[12]) * w + 1) * 0.5 * width
	out.y = (1 - (x * m[1] + y * m[5] + z * m[9] + m[13]) * w) * 0.5 * height
	if (out.z !== undefined) out.z = depth
	return true
}

/**
 * The ray of the world under a point of a view `width` by `height` (pixels from its top left), through the inverse of
 * its view-projection: from the near plane there, of length 1, as Babylon's picking ray is
 */
export function rayTo(inverseViewProjection: MatrixLike, x: number, y: number, width: number, height: number, out: PickRay): PickRay {
	const m = inverseViewProjection
	const sx = (x / width) * 2 - 1
	const sy = 1 - (y / height) * 2
	// the point on the near plane (depth 0)
	const nw = 1 / (sx * m[3] + sy * m[7] + m[15])
	const nx = (sx * m[0] + sy * m[4] + m[12]) * nw
	const ny = (sx * m[1] + sy * m[5] + m[13]) * nw
	const nz = (sx * m[2] + sy * m[6] + m[14]) * nw
	// and just short of the far one (at 1 a far plane of 0, which is none, has no point)
	const deep = 1 - 1e-8
	const fw = 1 / (sx * m[3] + sy * m[7] + deep * m[11] + m[15])
	let dx = (sx * m[0] + sy * m[4] + deep * m[8] + m[12]) * fw - nx
	let dy = (sx * m[1] + sy * m[5] + deep * m[9] + m[13]) * fw - ny
	let dz = (sx * m[2] + sy * m[6] + deep * m[10] + m[14]) * fw - nz
	const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
	dx /= length
	dy /= length
	dz /= length
	out.origin.x = nx
	out.origin.y = ny
	out.origin.z = nz
	out.direction.x = dx
	out.direction.y = dy
	out.direction.z = dz
	return out
}

/**
 * How far along a ray it meets the level ground at `height`, and where (into `out` when given): nothing for a ray
 * that goes along it, or away from it
 */
export function rayToPlane(ray: PickRay, height: number, out?: XYZ): number | undefined {
	const { origin, direction } = ray
	if (Math.abs(direction.y) < 1e-9) return undefined
	const along = (height - origin.y) / direction.y
	if (along < 0) return undefined
	if (out) {
		out.x = origin.x + direction.x * along
		out.y = height
		out.z = origin.z + direction.z * along
	}
	return along
}

/**
 * Where a ray first meets the ground as it rises and falls (the engine's `Terrain.raycast`, as the client asks it),
 * no farther than `reach` along it: nothing where it meets none (the sky over the edge of the map)
 */
export function rayToTerrain(ray: PickRay, terrain: Terrain, reach = 500): { x: number; y: number; z: number } | null {
	const { origin: o, direction: d } = ray
	return terrain.raycast(o.x, o.y, o.z, d.x, d.y, d.z, reach)
}

/**
 * The matrices of one camera at one size of its view, and what is asked of them: `update` works them out, the rest
 * read them
 *
 * @beta
 */
export class CameraMaths {
	/** The world as the camera sees it */
	readonly view: Mat4 = new Float32Array(16)
	/** Its lens */
	readonly projection: Mat4 = new Float32Array(16)
	/** Both: what a point is projected by, without the renderer's jitter */
	readonly viewProjection: Mat4 = new Float32Array(16)
	/** What undoes both: what a ray is made by */
	readonly inverse: Mat4 = new Float32Array(16)
	/** Where the camera stands */
	readonly eye = { x: 0, y: 0, z: 0 }
	/** The view's size in CSS pixels: what a point of the screen is measured in */
	width = 1
	/** Its height in CSS pixels */
	height = 1
	/** The ray the ground under a point was last found along (`groundAt`): a pick reads it after */
	readonly ray: PickRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }

	/**
	 * The matrices of a camera for a view `width` by `height` CSS pixels, `aspect` times as wide as high where its
	 * drawing pixels say otherwise than those do (the renderer's is `canvas.width / canvas.height`)
	 */
	update(camera: ViewCamera, width: number, height: number, aspect = width / height): this {
		this.width = width
		this.height = height
		viewMatrixToRef(camera, this.view)
		projectionToRef(camera, aspect || 1, this.projection)
		multiplyToRef(this.view, this.projection, this.viewProjection)
		invertToRef(this.viewProjection, this.inverse)
		this.eye.x = camera.position[0]
		this.eye.y = camera.position[1]
		this.eye.z = camera.position[2]
		return this
	}

	/**
	 * Puts the position in the view of a point of the world into `out`, in CSS pixels from its top left, with its depth
	 * where `out` has a `z`. False, and `out` left alone, when it is behind the camera or past what it sees
	 */
	projectTo(x: number, y: number, z: number, out: { x: number; y: number; z?: number }): boolean {
		return projectTo(this.viewProjection, x, y, z, this.width, this.height, out)
	}

	/** Position in the view of a point of the world, or null when it is behind the camera: a new point each time */
	project(x: number, y: number, z: number): { x: number; y: number } | null {
		const out = { x: 0, y: 0 }
		return this.projectTo(x, y, z, out) ? out : null
	}

	/** The ray of the world under a point of the view, into `out` */
	rayTo(x: number, y: number, out: PickRay): PickRay {
		return rayTo(this.inverse, x, y, this.width, this.height, out)
	}

	/** The ground under a point of the view, as it rises and falls: the ray it was found along is left in `ray` */
	groundAt(x: number, y: number, terrain: Terrain, reach = 500): Vec2 | null {
		const hit = rayToTerrain(this.rayTo(x, y, this.ray), terrain, reach)
		return hit ? { x: hit.x, z: hit.z } : null
	}

	/** The camera's right along the ground, of length 1, into `out`: how wide a body is seen */
	rightTo(out: Vec2): Vec2 {
		// the first column of the view is the camera's right in the world
		const x = this.view[0]
		const z = this.view[8]
		const length = Math.hypot(x, z) || 1
		out.x = x / length
		out.z = z / length
		return out
	}

	/** The way the camera looks, of length 1, into `out` */
	forwardTo(out: XYZ): XYZ {
		out.x = this.view[2]
		out.y = this.view[6]
		out.z = this.view[10]
		return out
	}
}
