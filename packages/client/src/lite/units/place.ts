/**
 * The matrices of the units, as the renderer's are: 16 floats, the translation at 12..14, a point a row before the
 * matrix. What Babylon made of a node's position, `rotation` and `scaling` (`Matrix.Compose` of the size, the turn
 * `RotationYawPitchRoll(yaw, pitch, roll)` and the place) and of a child under its parent, written into arrays in
 * place with nothing made on the way.
 */
import type { ShapeDef } from '#client/client/looks'
import { composeAt as composeTurned } from '../maths/mat4'
import type { Placement } from './looks'

/**
 * A node's matrix from its size, its turn and its place, into `out` at `at`
 *
 * @beta
 */
export function composeInto(
	out: Float32Array,
	at: number,
	x: number,
	y: number,
	z: number,
	yaw: number,
	pitch: number,
	roll: number,
	sx: number,
	sy: number,
	sz: number
): void {
	const cy = Math.cos(yaw)
	const sny = Math.sin(yaw)
	if (pitch === 0 && roll === 0) {
		// (round y alone: most units, most frames)
		out[at] = cy * sx
		out[at + 1] = 0
		out[at + 2] = -sny * sx
		out[at + 4] = 0
		out[at + 5] = sy
		out[at + 6] = 0
		out[at + 8] = sny * sz
		out[at + 9] = 0
		out[at + 10] = cy * sz
	} else {
		// roll round z, then pitch round x, then yaw round y: a row's point through each in turn
		const cp = Math.cos(pitch)
		const sp = Math.sin(pitch)
		const cr = Math.cos(roll)
		const sr = Math.sin(roll)
		out[at] = (cr * cy + sr * sp * sny) * sx
		out[at + 1] = sr * cp * sx
		out[at + 2] = (-cr * sny + sr * sp * cy) * sx
		out[at + 4] = (-sr * cy + cr * sp * sny) * sy
		out[at + 5] = cr * cp * sy
		out[at + 6] = (sr * sny + cr * sp * cy) * sy
		out[at + 8] = cp * sny * sz
		out[at + 9] = -sp * sz
		out[at + 10] = cp * cy * sz
	}
	out[at + 3] = 0
	out[at + 7] = 0
	out[at + 11] = 0
	out[at + 12] = x
	out[at + 13] = y
	out[at + 14] = z
	out[at + 15] = 1
}

const SPUN = new Float32Array(16)
const TURNED = new Float32Array(9)

/** A matrix made by `composeInto` turned further about its own axes before it: yaw round its up, pitch round its side, roll round its length */
export function turnInto(out: Float32Array, at: number, yaw: number, pitch: number, roll: number): void {
	composeInto(SPUN, 0, 0, 0, 0, yaw, pitch, roll, 1, 1, 1)
	for (let row = 0; row < 3; row++)
		for (let axis = 0; axis < 3; axis++)
			TURNED[row * 3 + axis] = SPUN[row * 4] * out[at + axis] + SPUN[row * 4 + 1] * out[at + 4 + axis] + SPUN[row * 4 + 2] * out[at + 8 + axis]
	for (let row = 0; row < 3; row++) for (let axis = 0; axis < 3; axis++) out[at + row * 4 + axis] = TURNED[row * 3 + axis]
}

/** A placement's matrix */
export function placementInto(out: Float32Array, at: number, place: Placement): void {
	composeInto(out, at, place.x, place.y, place.z, place.yaw, place.pitch, place.roll, place.sx, place.sy, place.sz)
}

const TURN = { x: 0, y: 0, z: 0, w: 1 }
const SIZE = { x: 1, y: 1, z: 1 }
const WHERE = { x: 0, y: 0, z: 0 }

/**
 * A placement's matrix toppled: turned round y as it faces, then tipped by `angle` over the way (`x`, `z`) on the
 * ground, round the line across it (the client's `Quaternion.RotationAxis((z, 0, -x), angle).multiply(yaw)` on a
 * building's root as it falls over)
 */
export function toppledInto(out: Float32Array, at: number, place: Placement, x: number, z: number, angle: number): void {
	const s = Math.sin(angle / 2)
	const ax = z * s
	const az = -x * s
	const aw = Math.cos(angle / 2)
	const by = Math.sin(place.yaw / 2)
	const bw = Math.cos(place.yaw / 2)
	// (the tip times the turn: the turn first)
	TURN.x = ax * bw - az * by
	TURN.y = aw * by
	TURN.z = ax * by + az * bw
	TURN.w = aw * bw
	SIZE.x = place.sx
	SIZE.y = place.sy
	SIZE.z = place.sz
	WHERE.x = place.x
	WHERE.y = place.y
	WHERE.z = place.z
	composeTurned(SIZE, TURN, WHERE, out, at)
}

/**
 * A child's matrix in the world: its own (`child` at `c`) then its parent's (`parent` at `p`), both without
 * perspective (their fourth column 0, 0, 0, 1), into `out` at `o`
 */
export function underInto(child: Float32Array, c: number, parent: Float32Array, p: number, out: Float32Array, o: number): void {
	const p0 = parent[p]
	const p1 = parent[p + 1]
	const p2 = parent[p + 2]
	const p4 = parent[p + 4]
	const p5 = parent[p + 5]
	const p6 = parent[p + 6]
	const p8 = parent[p + 8]
	const p9 = parent[p + 9]
	const p10 = parent[p + 10]
	for (let row = 0; row < 4; row++) {
		const a = child[c + row * 4]
		const b = child[c + row * 4 + 1]
		const d = child[c + row * 4 + 2]
		out[o + row * 4] = a * p0 + b * p4 + d * p8
		out[o + row * 4 + 1] = a * p1 + b * p5 + d * p9
		out[o + row * 4 + 2] = a * p2 + b * p6 + d * p10
		out[o + row * 4 + 3] = 0
	}
	out[o + 12] += parent[p + 12]
	out[o + 13] += parent[p + 13]
	out[o + 14] += parent[p + 14]
	out[o + 15] = 1
}

/** Where a part stands on its unit: sized, tilted round x then turned round y, and moved (`ShapeDef`) */
export function partInto(out: Float32Array, at: number, part: ShapeDef): void {
	composeInto(out, at, part.offset[0], part.offset[1], part.offset[2], part.turn ?? 0, part.tilt ?? 0, 0, part.size[0], part.size[1], part.size[2])
}
