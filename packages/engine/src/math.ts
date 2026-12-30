import { atan2, hypot } from './exactMath'
/**
 * A point on the ground plane. The simulation is 2D; height always comes from the terrain.
 *
 * @public
 */
export interface Vec2 {
	/** The point's place on the ground plane's x axis */
	x: number
	/** The point's place on the ground plane's z axis */
	z: number
}

/**
 * Twice pi, a full turn in radians
 *
 * @internal
 */
export const TAU = Math.PI * 2

/**
 * Makes a point from an x and a z, both 0 when left out
 *
 * @beta
 */
export const vec2 = (x = 0, z = 0): Vec2 => ({ x, z })

/**
 * Keeps a number between `min` and `max`: returns `min` below it, `max` above it
 *
 * @beta
 */
export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v)

/**
 * Goes from `a` to `b` by `t` (0 gives `a`, 1 gives `b`); `t` is not limited to 0..1
 *
 * @beta
 */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * 0 at `from` and before, 1 at `to` and after, eased in and out between: a shader's `smoothstep`
 *
 * @beta
 */
export const smoothstep = (from: number, to: number, x: number) => {
	const t = clamp((x - from) / (to - from), 0, 1)
	return t * t * (3 - 2 * t)
}

/**
 * A number in 0..1 for two whole numbers, the same each time and in every engine (it is integer arithmetic)
 *
 * @beta
 */
export function hashInts(a: number, b: number): number {
	let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35)
	h ^= h >>> 16
	h = Math.imul(h, 0x7feb352d)
	h ^= h >>> 15
	return (h >>> 0) / 0xffffffff
}

/**
 * cyrb53: a 53-bit hash of text, the same in every engine (it is integer arithmetic)
 *
 * @internal
 */
export function hashText(text: string): string {
	let h1 = 0xdeadbeef
	let h2 = 0x41c6ce57
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i)
		h1 = Math.imul(h1 ^ c, 2654435761)
		h2 = Math.imul(h2 ^ c, 1597334677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

/**
 * The squared distance between two points, for comparing distances without a square root
 *
 * @beta
 */
export const distSq = (a: Vec2, b: Vec2) => {
	const dx = a.x - b.x
	const dz = a.z - b.z
	return dx * dx + dz * dz
}

/**
 * The distance between two points on the ground plane
 *
 * @beta
 */
export const dist = (a: Vec2, b: Vec2) => Math.sqrt(distSq(a, b))

/**
 * How far a point is from the segment between two others
 *
 * @internal
 */
export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const length = dx * dx + dz * dz
	const t = length > 0 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length, 0, 1) : 0
	return hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t))
}

/**
 * Facing angle (radians) of the direction from `a` to `b`. 0 faces +z, increasing towards +x.
 *
 * @internal
 */
export const angleTo = (a: Vec2, b: Vec2) => atan2(b.x - a.x, b.z - a.z)

/**
 * Shortest signed difference between two angles, in (-PI, PI].
 *
 * @internal
 */
export const angleDiff = (from: number, to: number) => {
	let d = (to - from) % TAU
	if (d > Math.PI) d -= TAU
	else if (d <= -Math.PI) d += TAU
	return d
}

/**
 * Turns the angle `from` towards `to` by at most `maxStep` radians, the short way round, and returns the new angle
 *
 * @internal
 */
export const rotateTowards = (from: number, to: number, maxStep: number) => {
	const d = angleDiff(from, to)
	if (Math.abs(d) <= maxStep) return to
	return from + Math.sign(d) * maxStep
}

/**
 * Goes from angle `a` to angle `b` by `t` the short way round, in radians
 *
 * @beta
 */
export const lerpAngle = (a: number, b: number, t: number) => a + angleDiff(a, b) * t

/**
 * Axis aligned rectangle on the ground plane, described by its center and half sizes.
 *
 * @beta
 */
export interface Rect {
	/** The rectangle's centre on the x axis */
	x: number
	/** The rectangle's centre on the z axis */
	z: number
	/** Half the rectangle's size along x */
	hw: number
	/** Half the rectangle's size along z */
	hd: number
}

/**
 * Distance from a point to the edge of a rectangle. 0 when the point is inside.
 *
 * @internal
 */
export const distToRect = (p: Vec2, r: Rect) => {
	const dx = Math.max(Math.abs(p.x - r.x) - r.hw, 0)
	const dz = Math.max(Math.abs(p.z - r.z) - r.hd, 0)
	return Math.sqrt(dx * dx + dz * dz)
}

/**
 * Closest point to `p` on the border of `r` grown by `margin`. Points inside are pushed out through the nearest side.
 *
 * @internal
 */
export const closestPointOnRect = (p: Vec2, r: Rect, margin = 0): Vec2 => {
	const hw = r.hw + margin
	const hd = r.hd + margin
	const lx = p.x - r.x
	const lz = p.z - r.z
	if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
		// inside: exit through the closest side
		if (hw - Math.abs(lx) < hd - Math.abs(lz)) return { x: r.x + (lx < 0 ? -hw : hw), z: p.z }
		return { x: p.x, z: r.z + (lz < 0 ? -hd : hd) }
	}
	return { x: r.x + clamp(lx, -hw, hw), z: r.z + clamp(lz, -hd, hd) }
}
