/**
 * What a pass culls by, and the culling of a geometry drawn in parts.
 *
 * The view culls by its four side planes. A cascade of the sun's shadows culls by its own four and, to leave out
 * what stands in its box but throws no shadow the view can see, by the view's four sides pushed out a little and by
 * the slab of the view's depth the cascade is read in: against those a caster is tested with its shadow, which falls
 * from it along the sun's way down to the floor (the **sweep**). The cascade's own sides need no sweep: a shadow
 * stays where its caster is, seen from the sun.
 *
 * A cascade's box (`cascadeCull`) is a sphere round its slice of the view's depth, seen from the sun, moved a texel at a
 * time; what it keeps is culled as above. The renderer's `show` works each out so, and the test renderer the same.
 *
 * A geometry of many things merged (a chunk of scenery) is drawn in **parts**: runs of its indices with a box each.
 * A pass draws the runs of the parts it sees, neighbours joined into one draw.
 */
import { dot, lookTo, multiply, orthographic, sidePlanes, type Vec3 } from './math'

/**
 * The parts of a merged geometry: where each starts in the indices (one more: the end), and its box (min, max)
 *
 * @beta
 */
export interface GeometryParts {
	/** Where each part starts in the indices, and one more: where the last ends */
	starts: Uint32Array
	/** Each part's box, six floats a part: its least corner, then its greatest */
	boxes: Float32Array
}

/**
 * How far shadows fall: the sun's way, the floor they fall to, and the farthest one is taken to reach
 *
 * @beta
 */
export interface Sweep {
	/** The sun's way across, of length 1 with `y` and `z` */
	x: number
	/** The sun's way up: below 0, the way it falls */
	y: number
	/** The sun's way along, of length 1 with `x` and `y` */
	z: number
	/** The height shadows fall to */
	floor: number
	/** The farthest a shadow is taken to reach along the sun's way, in cells */
	longest: number
}

/** Planes a pass has at most: a cascade's four, the view's four, the slab's two */
export const PLANES_MOST = 10

/**
 * What one pass culls by
 *
 * @beta
 */
export interface Cull {
	/** a, b, c, d of each plane, of length 1: a point is in where a*x + b*y + c*z + d >= 0 */
	planes: Float32Array
	/** How much of a shadow's length counts towards each plane: 0 for a plane shadows are not swept against */
	through: Float32Array
	/** How many of the planes are in use */
	count: number
	/** Set where any plane sweeps */
	sweep?: Sweep
	/** The eye, for what stops casting by its distance */
	eye: Float32Array
	/** Of a cascade's: which it is, for a copy cast into so many at most (`copyOut`'s `most`) */
	cascade?: number
	/** Of a cascade's: the `d` of the far side of the slab of each so far this frame (`cascadeCull`) */
	ends?: Float32Array
}

/** The most cascades a pass's culling keeps the ends of (`Cull.ends`) */
const CASCADES_MOST = 4
/** Of a cascade's planes, the far side of the slab it is read in (`cascadeCull`: its own four, the slab's near, its far) */
const SLAB_FAR = 5

/**
 * A pass's planes with none in use, room for the most a pass has
 *
 * @beta
 */
export const createCull = (): Cull => ({
	planes: new Float32Array(PLANES_MOST * 4),
	through: new Float32Array(PLANES_MOST),
	count: 0,
	eye: new Float32Array(3),
	cascade: -1,
	ends: new Float32Array(CASCADES_MOST)
})

/**
 * How far along the sun's way the shadow of what reaches up to `top` falls: to the floor, `longest` at most
 *
 * @beta
 */
export function sweepLength(sweep: Sweep, top: number): number {
	const down = -sweep.y
	const height = top - sweep.floor
	if (height <= 0) return 0
	return down * sweep.longest > height ? height / down : sweep.longest
}

/**
 * Adds a plane to a pass's; with a sweep, a shadow counts towards it as far as the sun's way goes into it
 *
 * @beta
 */
export function addPlane(cull: Cull, a: number, b: number, c: number, d: number, sweep?: Sweep): void {
	const at = cull.count++
	cull.planes[at * 4] = a
	cull.planes[at * 4 + 1] = b
	cull.planes[at * 4 + 2] = c
	cull.planes[at * 4 + 3] = d
	cull.through[at] = sweep ? Math.max(0, a * sweep.x + b * sweep.y + c * sweep.z) : 0
}

/**
 * Whether a sphere is out of a pass: behind one of its planes, its shadow with it
 *
 * @beta
 */
export function sphereOut(cull: Cull, x: number, y: number, z: number, r: number): boolean {
	const { planes, through, count, sweep } = cull
	// (how far its shadow falls is worked out at the first plane that asks: a pass's own sides, which come first, do not)
	let length = -1
	for (let p = 0; p < count; p++) {
		const o = p * 4
		let side = planes[o] * x + planes[o + 1] * y + planes[o + 2] * z + planes[o + 3]
		if (side >= -r) continue
		if (through[p] > 0 && sweep) {
			if (length < 0) length = sweepLength(sweep, y + r)
			side += through[p] * length
			if (side >= -r) continue
		}
		return true
	}
	return false
}

/**
 * Whether a box is out of a pass, its shadow with it
 *
 * @beta
 */
export function boxOut(cull: Cull, boxes: Float32Array, at: number): boolean {
	const { planes, through, count, sweep } = cull
	const cx = (boxes[at] + boxes[at + 3]) / 2
	const cy = (boxes[at + 1] + boxes[at + 4]) / 2
	const cz = (boxes[at + 2] + boxes[at + 5]) / 2
	const ex = (boxes[at + 3] - boxes[at]) / 2
	const ey = (boxes[at + 4] - boxes[at + 1]) / 2
	const ez = (boxes[at + 5] - boxes[at + 2]) / 2
	const length = sweep ? sweepLength(sweep, boxes[at + 4]) : 0
	for (let p = 0; p < count; p++) {
		const o = p * 4
		const a = planes[o]
		const b = planes[o + 1]
		const c = planes[o + 2]
		const reach = Math.abs(a) * ex + Math.abs(b) * ey + Math.abs(c) * ez
		if (a * cx + b * cy + c * cz + planes[o + 3] + reach + through[p] * length < 0) return true
	}
	return false
}

/**
 * The distance from the eye a small thing stops casting at: its own, between `near - fade` and `near`, the same
 * every frame, so small things leave the shadows one by one and not along a line (the client's `smallCastsTo`)
 *
 * @beta
 */
export const smallCastsTo = (id: number, near: number, fade: number): number => near - fade * ((id * 0.6180339887) % 1)

/**
 * Whether a sphere in a cascade's slab is in the slab of the cascade `most` before it too, its shadow with it: then
 * its shadow falls in that one and every one between (a copy's reach along the view is one stretch, the slabs follow
 * one another), `most` of them nearer than this one, and it is cast into those alone (the client's `fallsInPart`
 * limit: `MapShadows.unitsCascades`, the nearest first). No limit where the cascade keeps no slab (`cull` false)
 */
function fallsBefore(cull: Cull, x: number, y: number, z: number, r: number, most: number): boolean {
	const cascade = cull.cascade ?? -1
	if (!cull.ends || cascade < most || cull.count <= SLAB_FAR) return false
	const o = SLAB_FAR * 4
	let side = cull.planes[o] * x + cull.planes[o + 1] * y + cull.planes[o + 2] * z + cull.ends[cascade - most]
	if (cull.through[SLAB_FAR] > 0 && cull.sweep) side += cull.through[SLAB_FAR] * sweepLength(cull.sweep, y + r)
	return side >= -r
}

/**
 * Whether copy `i` of a batch is left out of a pass: its sphere (`spheres`, four floats a copy) out of the pass with
 * `margin` more, or, where small things stop casting (`castsTo`, a cascade's), farther from the eye than its own
 * distance, or, cast into `most` cascades at most (a cascade's: `BatchOptions.cascadesMost`), in as many nearer ones
 * already (`fallsBefore`). What the renderer's `keep` asks of each copy; the test renderer (testing.ts) asks the same
 *
 * @beta
 */
export function copyOut(cull: Cull, spheres: Float32Array, i: number, margin: number, castsTo?: { near: number; fade: number }, most = 0): boolean {
	const s = i * 4
	if (sphereOut(cull, spheres[s], spheres[s + 1], spheres[s + 2], spheres[s + 3] + margin)) return true
	if (most > 0 && fallsBefore(cull, spheres[s], spheres[s + 1], spheres[s + 2], spheres[s + 3] + margin, most)) return true
	if (!castsTo) return false
	const dx = spheres[s] - cull.eye[0]
	const dy = spheres[s + 1] - cull.eye[1]
	const dz = spheres[s + 2] - cull.eye[2]
	const limit = smallCastsTo(i, castsTo.near, castsTo.fade)
	return dx * dx + dy * dy + dz * dz > limit * limit
}

/**
 * Whether the place `slot` of a pass's kept copies (`data`, `stride` floats a place, the matrix first) must be written
 * with the copy whose matrix is at `from` in `matrices`: a copy that stands where the one kept there stood is taken
 * as the same (what moved is written, what did not is not sent again), but a place past the `kept` of the last frame
 * holds nothing to go by: never written, its zeros pass for a copy at the origin (a mesh made in the world's own
 * places, the water's, culled its first frame and never drawn after), or written before a touch it did not see.
 * What the renderer's `keep` asks of each copy it keeps, unless the batch was touched (then every one is written)
 *
 * @beta
 */
export function placeStale(data: Float32Array, slot: number, stride: number, kept: number, matrices: Float32Array, from: number): boolean {
	if (slot >= kept) return true
	const to = slot * stride
	return data[to + 12] !== matrices[from + 12] || data[to + 14] !== matrices[from + 14] || data[to + 13] !== matrices[from + 13]
}

/**
 * The runs of a geometry's parts a pass sees, into `out` as pairs (the first index, how many): parts side by side
 * are one run. `castsTo`: parts farther than this from the eye are left out (small things in the shadows), each by
 * its own distance over the last `fade`. Returns how many runs
 *
 * @beta
 */
export function partRuns(parts: GeometryParts, cull: Cull | undefined, out: Uint32Array, castsTo?: { near: number; fade: number }): number {
	const { starts, boxes } = parts
	const count = starts.length - 1
	let runs = 0
	let open = false
	for (let part = 0; part < count; part++) {
		// (a part with nothing in it neither draws nor parts its neighbours)
		if (starts[part + 1] === starts[part]) continue
		let seen = true
		if (cull) {
			seen = !boxOut(cull, boxes, part * 6)
			if (seen && castsTo) {
				const o = part * 6
				const dx = (boxes[o] + boxes[o + 3]) / 2 - cull.eye[0]
				const dy = (boxes[o + 1] + boxes[o + 4]) / 2 - cull.eye[1]
				const dz = (boxes[o + 2] + boxes[o + 5]) / 2 - cull.eye[2]
				const limit = smallCastsTo(part, castsTo.near, castsTo.fade)
				seen = dx * dx + dy * dy + dz * dz <= limit * limit
			}
		}
		if (!seen) {
			open = false
			continue
		}
		if (open) out[runs * 2 - 1] += starts[part + 1] - starts[part]
		else {
			out[runs * 2] = starts[part]
			out[runs * 2 + 1] = starts[part + 1] - starts[part]
			runs++
			open = true
		}
	}
	return runs
}

/** How far behind a cascade's box its light starts, in cells: what stands that far towards the sun still casts into it */
export const CASCADE_BEHIND = 200

/** What the cascades of a view are worked out from, as a frame has it (the renderer's `show`) */
export interface CascadeEye {
	/** The camera's place, and where it looks (of length 1) */
	position: Vec3
	z: Vec3
	/** The camera's near plane, and how far its shadows are drawn (the sun's distance, the camera's far plane at most) */
	near: number
	far: number
	/** The tangents of half the view across and down; a view without perspective: its half height instead */
	tanX: number
	tanY: number
	ortho?: { halfHeight: number }
	aspect: number
	/** 0 an even split of the distance into the cascades, 1 a logarithmic one */
	lambda: number
	/** The sun's way (of length 1), and the light's right and up across it */
	sunWay: Vec3
	lx: Vec3
	ly: Vec3
	/** A cascade's side in texels */
	mapSize: number
	/** How far out the view's sides and the slab are pushed for a shadow (`Renderer.casters.edge`) */
	edge: number
	/** False: a cascade keeps all that is in its own box, the view's sides and the slab not asked (`Renderer.casters.cull`) */
	cull?: boolean
}

const lightView = new Float32Array(16)
const lightProjection = new Float32Array(16)
const cascadePlanes = new Float32Array(16)
const UP: Vec3 = [0, 1, 0]

/**
 * Cascade `c` of `parts`, from the depth `from` (the last one's end, the near plane for the first): its matrix into
 * `matrix` (the light's view and projection), and what it keeps into `cull`: its own four sides, the slab of the view's
 * depth it is read in and the view's four sides (`view`) pushed out by `edge`, the shadows swept against those
 * (`sweep`). Returns the depth it ends at
 */
export function cascadeCull(c: number, parts: number, from: number, eye: CascadeEye, view: Cull, sweep: Sweep, cull: Cull, matrix: Float32Array): number {
	const { position, z, near, far, tanX, tanY, ortho, aspect, sunWay, lx, ly } = eye
	const share = (c + 1) / parts
	const to = eye.lambda * near * Math.pow(far / near, share) + (1 - eye.lambda) * (near + (far - near) * share)
	// a sphere around the slice: its centre on the view's axis, its radius to the far corners
	// (a view without perspective is as wide at every depth: the sphere around its slab, from its middle)
	const centreDepth = ortho ? (from + to) / 2 : Math.min(to, ((from + to) / 2) * (1 + tanX * tanX + tanY * tanY))
	const centre: Vec3 = [position[0] + z[0] * centreDepth, position[1] + z[1] * centreDepth, position[2] + z[2] * centreDepth]
	const corner = ortho
		? (depth: number) => Math.hypot(ortho.halfHeight * aspect, ortho.halfHeight, depth - centreDepth)
		: (depth: number) => Math.hypot(depth * tanX, depth * tanY, depth - centreDepth)
	const radius = Math.ceil(Math.max(corner(from), corner(to)) * 16) / 16
	const texel = (radius * 2) / eye.mapSize
	const cx = Math.floor(dot(centre, lx) / texel) * texel
	const cy = Math.floor(dot(centre, ly) / texel) * texel
	const cz = dot(centre, sunWay) - CASCADE_BEHIND
	const at: Vec3 = [lx[0] * cx + ly[0] * cy + sunWay[0] * cz, lx[1] * cx + ly[1] * cy + sunWay[1] * cz, lx[2] * cx + ly[2] * cy + sunWay[2] * cz]
	lookTo(at, sunWay, UP, lightView)
	orthographic(-radius, radius, -radius, radius, 0, CASCADE_BEHIND + radius * 2, lightProjection)
	multiply(lightView, lightProjection, matrix)
	// what the cascade keeps: what is in its own box and throws its shadow into the view (the view's sides, pushed out
	// a little) where the cascade is read (the slab of the view's depth it covers)
	const eyeAlong = dot(z, position)
	cull.cascade = c
	if (cull.ends && c < cull.ends.length) cull.ends[c] = eye.edge + eyeAlong + to
	cull.count = 0
	cull.sweep = sweep
	cull.eye.set(position)
	// (its own sides first: they leave the most out, and ask for no shadow's length)
	sidePlanes(matrix, cascadePlanes)
	for (let p = 0; p < 4; p++) addPlane(cull, cascadePlanes[p * 4], cascadePlanes[p * 4 + 1], cascadePlanes[p * 4 + 2], cascadePlanes[p * 4 + 3])
	if (eye.cull === false) return to
	addPlane(cull, z[0], z[1], z[2], eye.edge - eyeAlong - from, sweep)
	addPlane(cull, -z[0], -z[1], -z[2], eye.edge + eyeAlong + to, sweep)
	for (let p = 0; p < 4; p++) {
		const o = p * 4
		addPlane(cull, view.planes[o], view.planes[o + 1], view.planes[o + 2], view.planes[o + 3] + eye.edge, sweep)
	}
	return to
}

/*
 * How near the camera the nearest thing that reads the sun's shadows is drawn (the client's `cascadeReach.ts`, G2 of
 * the GPU budget work). A pixel reads the cascade whose slab of the view's depth it is in (`sunlit`): where
 * everything drawn that reads them lies farther along the view than a cascade's end, no pixel reads that cascade, nor
 * any before it, and they need not be drawn (from far, the two nearer of three). The nearest is worked out from the
 * boxes of what the view keeps, each against the view: the nearest point of the box inside the view, along its axis.
 */

/** How much wider than the screen the view is taken to be, as a share: the picture's jitter moves it under a pixel */
const READ_WIDEN = 1.01
/** How far no plane or point is taken to be past one: what the floats of a clip may miss, in cells */
const SLACK = 1e-6

/**
 * The view as what reads the shadows is measured against it
 *
 * @beta
 */
export interface ReadView {
	/** Six planes, four numbers each (normal and `d`), a point inside where each `n · p + d` is 0 or more: near, far, the sides */
	readonly planes: Float64Array
	/** The eight corners: near ones first (around), then the far ones */
	readonly corners: Float64Array
	/** The view's axis and offset: a point's depth along the view is `axis · p + w` */
	readonly axis: Float64Array
}

/**
 * A view to measure against, its planes, corners and axis zeros until `setReadView` sets them
 *
 * @beta
 */
export const createReadView = (): ReadView => ({ planes: new Float64Array(24), corners: new Float64Array(24), axis: new Float64Array(4) })

const putPlane = (planes: Float64Array, at: number, x: number, y: number, z: number, d: number) => {
	planes[at] = x
	planes[at + 1] = y
	planes[at + 2] = z
	planes[at + 3] = d
}

/**
 * The view of a camera with perspective at `position`, looking along `z` (of length 1), its right and up `right`, `up`
 * (of length 1), half as wide as `tanX` and as high as `tanY` at a depth of 1, from `near` to `far`
 *
 * @beta
 */
export function setReadView(view: ReadView, position: Vec3, z: Vec3, right: Vec3, up: Vec3, tanX: number, tanY: number, near: number, far: number): void {
	const { planes, corners, axis } = view
	axis[0] = z[0]
	axis[1] = z[1]
	axis[2] = z[2]
	axis[3] = -(z[0] * position[0] + z[1] * position[1] + z[2] * position[2])
	for (let c = 0; c < 4; c++) {
		const sx = (c === 0 || c === 3 ? -1 : 1) * READ_WIDEN * tanX
		const sy = (c < 2 ? -1 : 1) * READ_WIDEN * tanY
		for (let end = 0; end < 2; end++) {
			const d = end === 0 ? near : far
			const at = (end * 4 + c) * 3
			for (let k = 0; k < 3; k++) corners[at + k] = position[k] + (z[k] + right[k] * sx + up[k] * sy) * d
		}
	}
	putPlane(planes, 0, axis[0], axis[1], axis[2], axis[3] - near)
	putPlane(planes, 4, -axis[0], -axis[1], -axis[2], far - axis[3])
	let mx = 0
	let my = 0
	let mz = 0
	for (let i = 0; i < 8; i++) {
		mx += corners[i * 3] / 8
		my += corners[i * 3 + 1] / 8
		mz += corners[i * 3 + 2] / 8
	}
	// the sides: each through the eye and two near corners, facing the middle of the view
	for (let c = 0; c < 4; c++) {
		const a = c * 3
		const b = ((c + 1) % 4) * 3
		const ax = corners[a] - position[0]
		const ay = corners[a + 1] - position[1]
		const az = corners[a + 2] - position[2]
		const bx = corners[b] - position[0]
		const by = corners[b + 1] - position[1]
		const bz = corners[b + 2] - position[2]
		let nx = ay * bz - az * by
		let ny = az * bx - ax * bz
		let nz = ax * by - ay * bx
		const n = Math.hypot(nx, ny, nz) || 1
		nx /= n
		ny /= n
		nz /= n
		let d = -(nx * position[0] + ny * position[1] + nz * position[2])
		if (nx * mx + ny * my + nz * mz + d < 0) {
			nx = -nx
			ny = -ny
			nz = -nz
			d = -d
		}
		putPlane(planes, 8 + c * 4, nx, ny, nz, d)
	}
}

/** The corners of a box by bits (x 1, y 2, z 4); its faces, each four corners around */
const FACES = [
	[0, 2, 6, 4],
	[1, 3, 7, 5],
	[0, 1, 5, 4],
	[2, 3, 7, 6],
	[0, 1, 3, 2],
	[4, 5, 7, 6]
] as const
const boxCorners = new Float64Array(24)
const boxSides = new Float64Array(24)
let cutFrom = new Float64Array(16 * 3)
let cutTo = new Float64Array(16 * 3)

const depthIn = (view: ReadView, x: number, y: number, z: number) => view.axis[0] * x + view.axis[1] * y + view.axis[2] * z + view.axis[3]

/**
 * The nearest along the view any point of a box (its least and greatest corner) can be inside the view: Infinity where
 * none of it is. Where the box cannot be nearer than `below`, something not less than `below` (its nearest corner),
 * without working it out
 *
 * @beta
 */
export function nearestRead(view: ReadView, minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, below = Infinity): number {
	const a = view.axis
	const hx = (maxX - minX) / 2
	const hy = (maxY - minY) / 2
	const hz = (maxZ - minZ) / 2
	const nearest = depthIn(view, minX + hx, minY + hy, minZ + hz) - (Math.abs(a[0]) * hx + Math.abs(a[1]) * hy + Math.abs(a[2]) * hz)
	if (nearest >= below) return nearest
	// each side: the box wholly outside one (none of it seen), or inside them all (its nearest corner is seen)
	const planes = view.planes
	let inside = true
	for (let p = 0; p < 24; p += 4) {
		const nx = planes[p]
		const ny = planes[p + 1]
		const nz = planes[p + 2]
		const middle = nx * (minX + hx) + ny * (minY + hy) + nz * (minZ + hz) + planes[p + 3]
		const reach = Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz
		if (middle + reach < -SLACK) return Infinity
		if (middle - reach < -SLACK) inside = false
	}
	if (inside) return nearest
	// the nearest point of their meeting: a corner of a side of the box cut to the view, or of a side of the view cut to the box
	for (let c = 0; c < 8; c++) {
		boxCorners[c * 3] = c & 1 ? maxX : minX
		boxCorners[c * 3 + 1] = c & 2 ? maxY : minY
		boxCorners[c * 3 + 2] = c & 4 ? maxZ : minZ
	}
	putPlane(boxSides, 0, 1, 0, 0, -minX)
	putPlane(boxSides, 4, -1, 0, 0, maxX)
	putPlane(boxSides, 8, 0, 1, 0, -minY)
	putPlane(boxSides, 12, 0, -1, 0, maxY)
	putPlane(boxSides, 16, 0, 0, 1, -minZ)
	putPlane(boxSides, 20, 0, 0, -1, maxZ)
	let found = Infinity
	for (const face of FACES) found = Math.min(found, nearestCut(view, boxCorners, face[0], face[1], face[2], face[3], planes))
	const corners = view.corners
	found = Math.min(found, nearestCut(view, corners, 0, 1, 2, 3, boxSides))
	for (let c = 0; c < 4; c++) found = Math.min(found, nearestCut(view, corners, c, (c + 1) % 4, ((c + 1) % 4) + 4, c + 4, boxSides))
	return found
}

/** The nearest along the view of a four-cornered polygon (corners `a` to `d` of `points`, around) cut to the inner side of six planes */
function nearestCut(view: ReadView, points: Float64Array, a: number, b: number, c: number, d: number, planes: Float64Array): number {
	let from = cutFrom
	let to = cutTo
	let count = 4
	for (let k = 0; k < 3; k++) {
		from[k] = points[a * 3 + k]
		from[3 + k] = points[b * 3 + k]
		from[6 + k] = points[c * 3 + k]
		from[9 + k] = points[d * 3 + k]
	}
	for (let p = 0; p < 24 && count > 0; p += 4) {
		const nx = planes[p]
		const ny = planes[p + 1]
		const nz = planes[p + 2]
		const off = planes[p + 3]
		let out = 0
		for (let i = 0; i < count; i++) {
			const j = (i + 1) % count
			const ax = from[i * 3]
			const ay = from[i * 3 + 1]
			const az = from[i * 3 + 2]
			const bx = from[j * 3]
			const by = from[j * 3 + 1]
			const bz = from[j * 3 + 2]
			const da = nx * ax + ny * ay + nz * az + off
			const db = nx * bx + ny * by + nz * bz + off
			if (da >= -SLACK) {
				to[out * 3] = ax
				to[out * 3 + 1] = ay
				to[out * 3 + 2] = az
				out++
			}
			if (da >= -SLACK !== db >= -SLACK) {
				const t = da / (da - db)
				to[out * 3] = ax + (bx - ax) * t
				to[out * 3 + 1] = ay + (by - ay) * t
				to[out * 3 + 2] = az + (bz - az) * t
				out++
			}
		}
		count = out
		const swap = from
		from = to
		to = swap
	}
	cutFrom = from
	cutTo = to
	let nearest = Infinity
	for (let i = 0; i < count; i++) nearest = Math.min(nearest, depthIn(view, from[i * 3], from[i * 3 + 1], from[i * 3 + 2]))
	return nearest
}

/** What reads the shadows, as the nearest of it is worked out: a batch's copies kept by the view, and their shapes' boxes */
export interface ReadBatch {
	/** The copies kept by the view: their spheres (x, y, z, r each) and which they are */
	spheres: Float32Array
	matrices: Float32Array
	kept: ArrayLike<number>
	count: number
	/** The box of its geometry in its own space (min, max), for a big one: its copies taken by it rather than their spheres */
	box?: Float32Array
	/** How much farther than its sphere a copy may reach */
	margin: number
}

/** Whether a view's shader reads the sun's shadows: it calls `sunlit` (beside its definition, which every view's frame has) */
export const callsSunlit = (source: string): boolean => /(?<!fn )sunlit\(/.test(source)

/** A geometry big enough for its copies to be read by their boxes, not their spheres: the ground, a chunk of water */
export const BOX_READ = 8

/**
 * The nearest along the view of the copies of a batch kept by the view, below `below` (`nearestRead`): each copy by its
 * sphere, or, a big one, by its geometry's box as its matrix places it. A copy that cannot be nearer than `skip` is
 * not worked out (where nothing past it changes what the caller decides)
 */
export function nearestOfCopies(view: ReadView, batch: ReadBatch, below: number, skip = below): number {
	const { spheres, matrices, kept, count, box, margin } = batch
	let nearest = below
	for (let k = 0; k < count; k++) {
		const i = kept[k]
		const s = i * 4
		const r = spheres[s + 3] + margin
		// (none of it nearer than what is nearest so far, or than what would change anything (`skip`): its sphere's nearest along the view)
		if (depthIn(view, spheres[s], spheres[s + 1], spheres[s + 2]) - r >= Math.min(nearest, skip)) continue
		if (box && r > BOX_READ) {
			const m = i * 16
			// the box placed by its matrix, as a box of the world's again
			let minX = matrices[m + 12]
			let minY = matrices[m + 13]
			let minZ = matrices[m + 14]
			let maxX = minX
			let maxY = minY
			let maxZ = minZ
			for (let row = 0; row < 3; row++) {
				for (let col = 0; col < 3; col++) {
					const e = matrices[m + row * 4 + col]
					const lo = e * box[row]
					const hi = e * box[row + 3]
					if (col === 0) {
						minX += Math.min(lo, hi)
						maxX += Math.max(lo, hi)
					} else if (col === 1) {
						minY += Math.min(lo, hi)
						maxY += Math.max(lo, hi)
					} else {
						minZ += Math.min(lo, hi)
						maxZ += Math.max(lo, hi)
					}
				}
			}
			nearest = Math.min(nearest, nearestRead(view, minX - margin, minY - margin, minZ - margin, maxX + margin, maxY + margin, maxZ + margin, Math.min(nearest, skip)))
		} else nearest = Math.min(nearest, nearestRead(view, spheres[s] - r, spheres[s + 1] - r, spheres[s + 2] - r, spheres[s] + r, spheres[s + 1] + r, spheres[s + 2] + r, Math.min(nearest, skip)))
	}
	return nearest
}

/**
 * A thing that would cast the sun's shadow into a cascade, as the game's code is asked of it (`Renderer.casters.casts`,
 * the client's `WorldShadows.casts`): once a frame for each cascade it is in, so what decides should be quick
 *
 * @beta
 */
export interface Caster {
	/** The batch it is drawn by, and which of its copies it is (0 for a batch kept whole, or in parts) */
	batch: unknown
	/** Which of the batch's copies it is: 0 for a batch kept whole, or in parts */
	copy: number
	/** The cascade it is drawn into: 0 the nearest the camera */
	cascade: number
	/** The longest side of what it is drawn in, in cells: its sphere's width; a batch kept whole or in parts, its box's */
	size: number
	/** How far the nearest of it is from the camera, in cells */
	distance: number
	/** Whether it casts as the culling says: small and far does not, nor what throws no shadow the view can see */
	kept: boolean
	/** Whether it is a unit's or a building's (`BatchOptions.caster`) */
	unit: boolean
	/** The doodads it is, for scenery: by their ids (`BatchOptions.caster`) */
	doodads?: readonly number[]
}

/**
 * Whether a thing casts its shadow, in code, over what the culling says (`Caster.kept`): nothing as it says
 *
 * @beta
 */
export type CastsHook = (caster: Caster) => boolean | undefined

/**
 * What a batch says of its casters, for the game's code (`BatchOptions.caster`)
 *
 * @beta
 */
export interface CasterTag {
	/** Whether its copies are units or buildings (`Caster.unit`) */
	unit?: boolean
	/** The doodads a copy is (or every copy, a batch of one merged chunk) */
	doodads?: readonly number[] | ((copy: number) => readonly number[] | undefined)
}

/** The planes of a cascade's own box: the first four `cascadeCull` adds */
const OWN_SIDES = 4
const asked: Caster = { batch: undefined, copy: 0, cascade: 0, size: 0, distance: 0, kept: true, unit: false }

const ask = (hook: CastsHook, batch: unknown, tag: CasterTag | undefined, copy: number, cascade: number, size: number, distance: number, kept: boolean): boolean => {
	asked.batch = batch
	asked.copy = copy
	asked.cascade = cascade
	asked.size = size
	asked.distance = distance
	asked.kept = kept
	asked.unit = !!tag?.unit
	asked.doodads = typeof tag?.doodads === 'function' ? tag.doodads(copy) : tag?.doodads
	return hook(asked) ?? kept
}

/**
 * Whether copy `i` of a batch is cast into a cascade, the game's code asked (`hook`) over what the culling says
 * (`copyOut`): one out of the cascade's own box is not asked
 */
export function copyCast(
	cull: Cull,
	spheres: Float32Array,
	i: number,
	margin: number,
	castsTo: { near: number; fade: number } | undefined,
	hook: CastsHook,
	batch: unknown,
	tag: CasterTag | undefined,
	cascade: number,
	most = 0
): boolean {
	const s = i * 4
	const x = spheres[s]
	const y = spheres[s + 1]
	const z = spheres[s + 2]
	const r = spheres[s + 3] + margin
	const { planes } = cull
	for (let p = 0; p < Math.min(OWN_SIDES, cull.count); p++) {
		const o = p * 4
		if (planes[o] * x + planes[o + 1] * y + planes[o + 2] * z + planes[o + 3] < -r) return false
	}
	const kept = !copyOut(cull, spheres, i, margin, castsTo, most)
	const distance = Math.max(0, Math.hypot(x - cull.eye[0], y - cull.eye[1], z - cull.eye[2]) - r)
	return ask(hook, batch, tag, i, cascade, r * 2, distance, kept)
}

/** Whether a batch kept whole or in parts (`box`: its box, where it has one) is cast, the game's code asked over `kept` */
export function wholeCast(cull: Cull, box: Float32Array | undefined, kept: boolean, hook: CastsHook, batch: unknown, tag: CasterTag | undefined, cascade: number): boolean {
	let size = 0
	let distance = 0
	if (box) {
		size = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2])
		const dx = Math.max(box[0] - cull.eye[0], 0, cull.eye[0] - box[3])
		const dy = Math.max(box[1] - cull.eye[1], 0, cull.eye[1] - box[4])
		const dz = Math.max(box[2] - cull.eye[2], 0, cull.eye[2] - box[5])
		distance = Math.hypot(dx, dy, dz)
	}
	return ask(hook, batch, tag, 0, cascade, size, distance, kept)
}
