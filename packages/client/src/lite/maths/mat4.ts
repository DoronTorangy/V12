/**
 * Matrices as the renderer has them (`@v12-engine/render`'s `math.ts`): 16 floats, the translation at 12..14, a point a
 * row vector times the matrix, so `multiplyToRef(a, b)` is `a` then `b`. Left-handed, depth 0 at the near plane and 1
 * at the far. Babylon's `Matrix` is laid out the same way, and each function here is the one of its name there
 * (`Matrix.ComposeToRef` is `composeToRef`), giving the same numbers: `tests/liteMaths.test.ts` holds them to it.
 *
 * Functions over bare `Float32Array`s rather than a class: a matrix goes to the renderer as it is, and a batch's
 * matrices are thousands of them in one array, written in place (`composeAt`, `multiplyInto`: an array and where in
 * it). Nothing here makes anything but the functions that say so (`identity`, `compose`, `invert`, `multiply`); the
 * rest write into `out`, which may be one of the matrices read.
 */
import type { MatrixLike, XYZ, XYZW } from './types'

/**
 * A matrix: 16 floats, the translation at 12..14
 *
 * @beta
 */
export type Mat4 = Float32Array

/**
 * A new matrix that changes nothing
 *
 * @beta
 */
export function identity(): Mat4 {
	const out = new Float32Array(16)
	out[0] = out[5] = out[10] = out[15] = 1
	return out
}

/**
 * The matrix that changes nothing, into `out`
 *
 * @beta
 */
export function identityToRef(out: Mat4): Mat4 {
	out.fill(0)
	out[0] = out[5] = out[10] = out[15] = 1
	return out
}

/**
 * Sixteen floats of an array, from `offset`, into a matrix
 *
 * @beta
 */
export function fromArrayToRef(array: MatrixLike, offset: number, out: Mat4): Mat4 {
	for (let i = 0; i < 16; i++) out[i] = array[offset + i]
	return out
}

/**
 * A matrix into an array, at `offset`: one of a batch's
 *
 * @beta
 */
export function copyToArray(m: MatrixLike, array: Float32Array | number[], offset = 0): void {
	for (let i = 0; i < 16; i++) array[offset + i] = m[i]
}

/**
 * `m`'s sixteen floats into `out`
 *
 * @beta
 */
export function copyToRef(m: MatrixLike, out: Mat4): Mat4 {
	for (let i = 0; i < 16; i++) out[i] = m[i]
	return out
}

/**
 * `a` then `b`, into an array at `offset`. `out` may be either's own array at its own offset
 *
 * @beta
 */
export function multiplyInto(a: MatrixLike, aOffset: number, b: MatrixLike, bOffset: number, out: Float32Array | number[], offset: number): void {
	const a0 = a[aOffset]
	const a1 = a[aOffset + 1]
	const a2 = a[aOffset + 2]
	const a3 = a[aOffset + 3]
	const a4 = a[aOffset + 4]
	const a5 = a[aOffset + 5]
	const a6 = a[aOffset + 6]
	const a7 = a[aOffset + 7]
	const a8 = a[aOffset + 8]
	const a9 = a[aOffset + 9]
	const a10 = a[aOffset + 10]
	const a11 = a[aOffset + 11]
	const a12 = a[aOffset + 12]
	const a13 = a[aOffset + 13]
	const a14 = a[aOffset + 14]
	const a15 = a[aOffset + 15]
	const b0 = b[bOffset]
	const b1 = b[bOffset + 1]
	const b2 = b[bOffset + 2]
	const b3 = b[bOffset + 3]
	const b4 = b[bOffset + 4]
	const b5 = b[bOffset + 5]
	const b6 = b[bOffset + 6]
	const b7 = b[bOffset + 7]
	const b8 = b[bOffset + 8]
	const b9 = b[bOffset + 9]
	const b10 = b[bOffset + 10]
	const b11 = b[bOffset + 11]
	const b12 = b[bOffset + 12]
	const b13 = b[bOffset + 13]
	const b14 = b[bOffset + 14]
	const b15 = b[bOffset + 15]
	out[offset] = a0 * b0 + a1 * b4 + a2 * b8 + a3 * b12
	out[offset + 1] = a0 * b1 + a1 * b5 + a2 * b9 + a3 * b13
	out[offset + 2] = a0 * b2 + a1 * b6 + a2 * b10 + a3 * b14
	out[offset + 3] = a0 * b3 + a1 * b7 + a2 * b11 + a3 * b15
	out[offset + 4] = a4 * b0 + a5 * b4 + a6 * b8 + a7 * b12
	out[offset + 5] = a4 * b1 + a5 * b5 + a6 * b9 + a7 * b13
	out[offset + 6] = a4 * b2 + a5 * b6 + a6 * b10 + a7 * b14
	out[offset + 7] = a4 * b3 + a5 * b7 + a6 * b11 + a7 * b15
	out[offset + 8] = a8 * b0 + a9 * b4 + a10 * b8 + a11 * b12
	out[offset + 9] = a8 * b1 + a9 * b5 + a10 * b9 + a11 * b13
	out[offset + 10] = a8 * b2 + a9 * b6 + a10 * b10 + a11 * b14
	out[offset + 11] = a8 * b3 + a9 * b7 + a10 * b11 + a11 * b15
	out[offset + 12] = a12 * b0 + a13 * b4 + a14 * b8 + a15 * b12
	out[offset + 13] = a12 * b1 + a13 * b5 + a14 * b9 + a15 * b13
	out[offset + 14] = a12 * b2 + a13 * b6 + a14 * b10 + a15 * b14
	out[offset + 15] = a12 * b3 + a13 * b7 + a14 * b11 + a15 * b15
}

/**
 * `a` then `b`. `out` may be either
 *
 * @beta
 */
export function multiplyToRef(a: MatrixLike, b: MatrixLike, out: Mat4): Mat4 {
	multiplyInto(a, 0, b, 0, out, 0)
	return out
}

/**
 * `a` then `b`, in a new matrix
 *
 * @beta
 */
export const multiply = (a: MatrixLike, b: MatrixLike): Mat4 => multiplyToRef(a, b, new Float32Array(16))

/**
 * `m`'s determinant: 0 where a size is 0, under 0 where it mirrors
 *
 * @beta
 */
export function determinant(m: MatrixLike): number {
	const m00 = m[0]
	const m01 = m[1]
	const m02 = m[2]
	const m03 = m[3]
	const m10 = m[4]
	const m11 = m[5]
	const m12 = m[6]
	const m13 = m[7]
	const m20 = m[8]
	const m21 = m[9]
	const m22 = m[10]
	const m23 = m[11]
	const m30 = m[12]
	const m31 = m[13]
	const m32 = m[14]
	const m33 = m[15]
	const det2233 = m22 * m33 - m32 * m23
	const det2133 = m21 * m33 - m31 * m23
	const det2132 = m21 * m32 - m31 * m22
	const det2033 = m20 * m33 - m30 * m23
	const det2032 = m20 * m32 - m22 * m30
	const det2031 = m20 * m31 - m30 * m21
	const cofact00 = +(m11 * det2233 - m12 * det2133 + m13 * det2132)
	const cofact01 = -(m10 * det2233 - m12 * det2033 + m13 * det2032)
	const cofact02 = +(m10 * det2133 - m11 * det2033 + m13 * det2031)
	const cofact03 = -(m10 * det2132 - m11 * det2032 + m12 * det2031)
	return m00 * cofact00 + m01 * cofact01 + m02 * cofact02 + m03 * cofact03
}

/**
 * The matrix that undoes `m`. False, and `out` a copy of `m`, where there is none (a scale of 0): as Babylon's
 * `invertToRef` leaves it. `out` may be `m`
 *
 * @beta
 */
export function invertToRef(m: MatrixLike, out: Mat4): boolean {
	const m00 = m[0]
	const m01 = m[1]
	const m02 = m[2]
	const m03 = m[3]
	const m10 = m[4]
	const m11 = m[5]
	const m12 = m[6]
	const m13 = m[7]
	const m20 = m[8]
	const m21 = m[9]
	const m22 = m[10]
	const m23 = m[11]
	const m30 = m[12]
	const m31 = m[13]
	const m32 = m[14]
	const m33 = m[15]
	const det2233 = m22 * m33 - m32 * m23
	const det2133 = m21 * m33 - m31 * m23
	const det2132 = m21 * m32 - m31 * m22
	const det2033 = m20 * m33 - m30 * m23
	const det2032 = m20 * m32 - m22 * m30
	const det2031 = m20 * m31 - m30 * m21
	const cofact00 = +(m11 * det2233 - m12 * det2133 + m13 * det2132)
	const cofact01 = -(m10 * det2233 - m12 * det2033 + m13 * det2032)
	const cofact02 = +(m10 * det2133 - m11 * det2033 + m13 * det2031)
	const cofact03 = -(m10 * det2132 - m11 * det2032 + m12 * det2031)
	const det = m00 * cofact00 + m01 * cofact01 + m02 * cofact02 + m03 * cofact03
	if (det === 0) {
		if (out !== m) for (let i = 0; i < 16; i++) out[i] = m[i]
		return false
	}
	const inv = 1 / det
	const det1233 = m12 * m33 - m32 * m13
	const det1133 = m11 * m33 - m31 * m13
	const det1132 = m11 * m32 - m31 * m12
	const det1033 = m10 * m33 - m30 * m13
	const det1032 = m10 * m32 - m30 * m12
	const det1031 = m10 * m31 - m30 * m11
	const det1223 = m12 * m23 - m22 * m13
	const det1123 = m11 * m23 - m21 * m13
	const det1122 = m11 * m22 - m21 * m12
	const det1023 = m10 * m23 - m20 * m13
	const det1022 = m10 * m22 - m20 * m12
	const det1021 = m10 * m21 - m20 * m11
	const cofact10 = -(m01 * det2233 - m02 * det2133 + m03 * det2132)
	const cofact11 = +(m00 * det2233 - m02 * det2033 + m03 * det2032)
	const cofact12 = -(m00 * det2133 - m01 * det2033 + m03 * det2031)
	const cofact13 = +(m00 * det2132 - m01 * det2032 + m02 * det2031)
	const cofact20 = +(m01 * det1233 - m02 * det1133 + m03 * det1132)
	const cofact21 = -(m00 * det1233 - m02 * det1033 + m03 * det1032)
	const cofact22 = +(m00 * det1133 - m01 * det1033 + m03 * det1031)
	const cofact23 = -(m00 * det1132 - m01 * det1032 + m02 * det1031)
	const cofact30 = -(m01 * det1223 - m02 * det1123 + m03 * det1122)
	const cofact31 = +(m00 * det1223 - m02 * det1023 + m03 * det1022)
	const cofact32 = -(m00 * det1123 - m01 * det1023 + m03 * det1021)
	const cofact33 = +(m00 * det1122 - m01 * det1022 + m02 * det1021)
	out[0] = cofact00 * inv
	out[1] = cofact10 * inv
	out[2] = cofact20 * inv
	out[3] = cofact30 * inv
	out[4] = cofact01 * inv
	out[5] = cofact11 * inv
	out[6] = cofact21 * inv
	out[7] = cofact31 * inv
	out[8] = cofact02 * inv
	out[9] = cofact12 * inv
	out[10] = cofact22 * inv
	out[11] = cofact32 * inv
	out[12] = cofact03 * inv
	out[13] = cofact13 * inv
	out[14] = cofact23 * inv
	out[15] = cofact33 * inv
	return true
}

/**
 * The matrix that undoes `m`, in a new one: a copy of `m` where there is none
 *
 * @beta
 */
export function invert(m: MatrixLike): Mat4 {
	const out = new Float32Array(16)
	invertToRef(m, out)
	return out
}

/**
 * `m` with its rows as columns, into `out`. `out` may be `m`
 *
 * @beta
 */
export function transposeToRef(m: MatrixLike, out: Mat4): Mat4 {
	for (let row = 0; row < 4; row++)
		for (let column = row; column < 4; column++) {
			const a = m[row * 4 + column]
			const b = m[column * 4 + row]
			out[row * 4 + column] = b
			out[column * 4 + row] = a
		}
	return out
}

/**
 * A size, a turn and a place into sixteen floats of an array at `offset`: a batch's copy written where it stands.
 * The size first, then the turn, then the place
 *
 * @beta
 */
export function composeAt(scale: XYZ, rotation: XYZW, translation: XYZ, out: Float32Array | number[], offset: number): void {
	const { x, y, z, w } = rotation
	const x2 = x + x
	const y2 = y + y
	const z2 = z + z
	const xx = x * x2
	const xy = x * y2
	const xz = x * z2
	const yy = y * y2
	const yz = y * z2
	const zz = z * z2
	const wx = w * x2
	const wy = w * y2
	const wz = w * z2
	const sx = scale.x
	const sy = scale.y
	const sz = scale.z
	out[offset] = (1 - (yy + zz)) * sx
	out[offset + 1] = (xy + wz) * sx
	out[offset + 2] = (xz - wy) * sx
	out[offset + 3] = 0
	out[offset + 4] = (xy - wz) * sy
	out[offset + 5] = (1 - (xx + zz)) * sy
	out[offset + 6] = (yz + wx) * sy
	out[offset + 7] = 0
	out[offset + 8] = (xz + wy) * sz
	out[offset + 9] = (yz - wx) * sz
	out[offset + 10] = (1 - (xx + yy)) * sz
	out[offset + 11] = 0
	out[offset + 12] = translation.x
	out[offset + 13] = translation.y
	out[offset + 14] = translation.z
	out[offset + 15] = 1
}

/**
 * A size, a turn and a place as one matrix
 *
 * @beta
 */
export function composeToRef(scale: XYZ, rotation: XYZW, translation: XYZ, out: Mat4): Mat4 {
	composeAt(scale, rotation, translation, out, 0)
	return out
}

/**
 * A size, a turn and a place as one matrix, a new one
 *
 * @beta
 */
export const compose = (scale: XYZ, rotation: XYZW, translation: XYZ): Mat4 => composeToRef(scale, rotation, translation, new Float32Array(16))

/**
 * The turn a matrix of no size makes (its three rows of length 1), as a quaternion
 *
 * @beta
 */
export function rotationToRef<T extends XYZW>(m: MatrixLike, out: T): T {
	const m11 = m[0]
	const m12 = m[4]
	const m13 = m[8]
	const m21 = m[1]
	const m22 = m[5]
	const m23 = m[9]
	const m31 = m[2]
	const m32 = m[6]
	const m33 = m[10]
	const trace = m11 + m22 + m33
	if (trace > 0) {
		const s = 0.5 / Math.sqrt(trace + 1)
		out.w = 0.25 / s
		out.x = (m32 - m23) * s
		out.y = (m13 - m31) * s
		out.z = (m21 - m12) * s
	} else if (m11 > m22 && m11 > m33) {
		const s = 2 * Math.sqrt(1 + m11 - m22 - m33)
		out.w = (m32 - m23) / s
		out.x = 0.25 * s
		out.y = (m12 + m21) / s
		out.z = (m13 + m31) / s
	} else if (m22 > m33) {
		const s = 2 * Math.sqrt(1 + m22 - m11 - m33)
		out.w = (m13 - m31) / s
		out.x = (m12 + m21) / s
		out.y = 0.25 * s
		out.z = (m23 + m32) / s
	} else {
		const s = 2 * Math.sqrt(1 + m33 - m11 - m22)
		out.w = (m21 - m12) / s
		out.x = (m13 + m31) / s
		out.y = (m23 + m32) / s
		out.z = 0.25 * s
	}
	return out
}

/**
 * A matrix taken apart into its size, its turn and its place: each written where one is given. A matrix that mirrors
 * has its `y` size under 0. False, and the turn none, where a size is 0
 *
 * @beta
 */
export function decompose(m: MatrixLike, scale?: XYZ, rotation?: XYZW, translation?: XYZ): boolean {
	if (translation) {
		translation.x = m[12]
		translation.y = m[13]
		translation.z = m[14]
	}
	const sx = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2])
	let sy = Math.sqrt(m[4] * m[4] + m[5] * m[5] + m[6] * m[6])
	const sz = Math.sqrt(m[8] * m[8] + m[9] * m[9] + m[10] * m[10])
	if (determinant(m) <= 0) sy = -sy
	if (scale) {
		scale.x = sx
		scale.y = sy
		scale.z = sz
	}
	if (sx === 0 || sy === 0 || sz === 0) {
		if (rotation) {
			rotation.x = rotation.y = rotation.z = 0
			rotation.w = 1
		}
		return false
	}
	if (rotation) {
		const turn = DECOMPOSED
		turn[0] = m[0] / sx
		turn[1] = m[1] / sx
		turn[2] = m[2] / sx
		turn[4] = m[4] / sy
		turn[5] = m[5] / sy
		turn[6] = m[6] / sy
		turn[8] = m[8] / sz
		turn[9] = m[9] / sz
		turn[10] = m[10] / sz
		rotationToRef(turn, rotation)
	}
	return true
}
const DECOMPOSED = new Float32Array(16)

/**
 * `m`'s place (its 12..14) into `out`
 *
 * @beta
 */
export function getTranslationToRef(m: MatrixLike, out: XYZ): XYZ {
	out.x = m[12]
	out.y = m[13]
	out.z = m[14]
	return out
}

/**
 * `m`'s place set to `x`, `y`, `z`, the rest as it was
 *
 * @beta
 */
export function setTranslation(m: Mat4, x: number, y: number, z: number): Mat4 {
	m[12] = x
	m[13] = y
	m[14] = z
	return m
}

/**
 * A move to `x`, `y`, `z` and nothing else, into `out`
 *
 * @beta
 */
export function translationToRef(x: number, y: number, z: number, out: Mat4): Mat4 {
	identityToRef(out)
	out[12] = x
	out[13] = y
	out[14] = z
	return out
}

/**
 * A move to `x`, `y`, `z` and nothing else, in a new matrix
 *
 * @beta
 */
export const translation = (x: number, y: number, z: number): Mat4 => translationToRef(x, y, z, new Float32Array(16))

/**
 * A size of `x`, `y`, `z` along each axis and nothing else, into `out`
 *
 * @beta
 */
export function scalingToRef(x: number, y: number, z: number, out: Mat4): Mat4 {
	out.fill(0)
	out[0] = x
	out[5] = y
	out[10] = z
	out[15] = 1
	return out
}

/**
 * A turn of `angle` radians about x, into `out`
 *
 * @beta
 */
export function rotationXToRef(angle: number, out: Mat4): Mat4 {
	const s = Math.sin(angle)
	const c = Math.cos(angle)
	identityToRef(out)
	out[5] = c
	out[6] = s
	out[9] = -s
	out[10] = c
	return out
}

/**
 * A turn of `angle` radians about x, in a new matrix
 *
 * @beta
 */
export const rotationX = (angle: number): Mat4 => rotationXToRef(angle, new Float32Array(16))

/**
 * A turn of `angle` radians about y, the vertical, into `out`
 *
 * @beta
 */
export function rotationYToRef(angle: number, out: Mat4): Mat4 {
	const s = Math.sin(angle)
	const c = Math.cos(angle)
	identityToRef(out)
	out[0] = c
	out[2] = -s
	out[8] = s
	out[10] = c
	return out
}

/**
 * A turn of `angle` radians about z, into `out`
 *
 * @beta
 */
export function rotationZToRef(angle: number, out: Mat4): Mat4 {
	const s = Math.sin(angle)
	const c = Math.cos(angle)
	identityToRef(out)
	out[0] = c
	out[1] = s
	out[4] = -s
	out[5] = c
	return out
}

/**
 * A quaternion's turn as a matrix
 *
 * @beta
 */
export function fromQuaternionToRef(rotation: XYZW, out: Mat4): Mat4 {
	const { x, y, z, w } = rotation
	const xx = x * x
	const yy = y * y
	const zz = z * z
	const xy = x * y
	const zw = z * w
	const zx = z * x
	const yw = y * w
	const yz = y * z
	const xw = x * w
	out[0] = 1 - 2 * (yy + zz)
	out[1] = 2 * (xy + zw)
	out[2] = 2 * (zx - yw)
	out[3] = 0
	out[4] = 2 * (xy - zw)
	out[5] = 1 - 2 * (zz + xx)
	out[6] = 2 * (yz + xw)
	out[7] = 0
	out[8] = 2 * (zx + yw)
	out[9] = 2 * (yz - xw)
	out[10] = 1 - 2 * (yy + xx)
	out[11] = 0
	out[12] = 0
	out[13] = 0
	out[14] = 0
	out[15] = 1
	return out
}

/**
 * A turn about the vertical axis (`yaw`), then tilted (`pitch`, about x), after a roll about z: Babylon's order
 *
 * @beta
 */
export function rotationYawPitchRollToRef(yaw: number, pitch: number, roll: number, out: Mat4): Mat4 {
	const halfRoll = roll * 0.5
	const halfPitch = pitch * 0.5
	const halfYaw = yaw * 0.5
	const sinRoll = Math.sin(halfRoll)
	const cosRoll = Math.cos(halfRoll)
	const sinPitch = Math.sin(halfPitch)
	const cosPitch = Math.cos(halfPitch)
	const sinYaw = Math.sin(halfYaw)
	const cosYaw = Math.cos(halfYaw)
	TURN.x = cosYaw * sinPitch * cosRoll + sinYaw * cosPitch * sinRoll
	TURN.y = sinYaw * cosPitch * cosRoll - cosYaw * sinPitch * sinRoll
	TURN.z = cosYaw * cosPitch * sinRoll - sinYaw * sinPitch * cosRoll
	TURN.w = cosYaw * cosPitch * cosRoll + sinYaw * sinPitch * sinRoll
	return fromQuaternionToRef(TURN, out)
}
const TURN = { x: 0, y: 0, z: 0, w: 1 }

/**
 * A view from `eye` along `forward` (of any length), `up` being up on the screen as nearly as it can: the world as the
 * camera sees it, x to its right, y up, z into the view
 *
 * @beta
 */
export function lookToToRef(eye: XYZ, forward: XYZ, up: XYZ, out: Mat4): Mat4 {
	let zx = forward.x
	let zy = forward.y
	let zz = forward.z
	const zLength = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1
	zx /= zLength
	zy /= zLength
	zz /= zLength
	let xx = up.y * zz - up.z * zy
	let xy = up.z * zx - up.x * zz
	let xz = up.x * zy - up.y * zx
	const xLength = Math.sqrt(xx * xx + xy * xy + xz * xz)
	if (xLength === 0) {
		// straight up or down: any right will do, the world's
		xx = 1
		xy = 0
		xz = 0
	} else {
		xx /= xLength
		xy /= xLength
		xz /= xLength
	}
	let yx = zy * xz - zz * xy
	let yy = zz * xx - zx * xz
	let yz = zx * xy - zy * xx
	const yLength = Math.sqrt(yx * yx + yy * yy + yz * yz) || 1
	yx /= yLength
	yy /= yLength
	yz /= yLength
	out[0] = xx
	out[1] = yx
	out[2] = zx
	out[3] = 0
	out[4] = xy
	out[5] = yy
	out[6] = zy
	out[7] = 0
	out[8] = xz
	out[9] = yz
	out[10] = zz
	out[11] = 0
	out[12] = -(xx * eye.x + xy * eye.y + xz * eye.z)
	out[13] = -(yx * eye.x + yy * eye.y + yz * eye.z)
	out[14] = -(zx * eye.x + zy * eye.y + zz * eye.z)
	out[15] = 1
	return out
}

/**
 * A view from `eye` towards `target`: Babylon's `LookAtLHToRef`
 *
 * @beta
 */
export function lookAtLHToRef(eye: XYZ, target: XYZ, up: XYZ, out: Mat4): Mat4 {
	TOWARDS.x = target.x - eye.x
	TOWARDS.y = target.y - eye.y
	TOWARDS.z = target.z - eye.z
	return lookToToRef(eye, TOWARDS, up, out)
}
const TOWARDS = { x: 0, y: 0, z: 0 }

/**
 * A lens of `fov` radians from top to bottom, depth 0 at `near` and 1 at `far`: Babylon's with the depth WebGPU's
 *
 * @beta
 */
export function perspectiveFovLHToRef(fov: number, aspect: number, near: number, far: number, out: Mat4): Mat4 {
	const t = 1 / Math.tan(fov / 2)
	out.fill(0)
	out[0] = t / aspect
	out[5] = t
	out[10] = far / (far - near)
	out[11] = 1
	out[14] = (-near * far) / (far - near)
	return out
}

/**
 * A view without perspective, of a box: depth 0 at `near` and 1 at `far`
 *
 * @beta
 */
export function orthoOffCenterLHToRef(left: number, right: number, bottom: number, top: number, near: number, far: number, out: Mat4): Mat4 {
	out.fill(0)
	out[0] = 2 / (right - left)
	out[5] = 2 / (top - bottom)
	out[10] = 1 / (far - near)
	out[12] = (left + right) / (left - right)
	out[13] = (top + bottom) / (bottom - top)
	out[14] = near / (near - far)
	out[15] = 1
	return out
}

/**
 * A point through a matrix into three floats of an array at `offset`, divided by its fourth (a point through a
 * projection): Babylon's `TransformCoordinates`
 *
 * @beta
 */
export function transformPointInto(m: MatrixLike, x: number, y: number, z: number, out: Float32Array | number[], offset = 0): void {
	const rx = x * m[0] + y * m[4] + z * m[8] + m[12]
	const ry = x * m[1] + y * m[5] + z * m[9] + m[13]
	const rz = x * m[2] + y * m[6] + z * m[10] + m[14]
	const rw = 1 / (x * m[3] + y * m[7] + z * m[11] + m[15])
	out[offset] = rx * rw
	out[offset + 1] = ry * rw
	out[offset + 2] = rz * rw
}

/**
 * A direction through a matrix into three floats of an array at `offset`: its turn and size, not its place
 *
 * @beta
 */
export function transformNormalInto(m: MatrixLike, x: number, y: number, z: number, out: Float32Array | number[], offset = 0): void {
	out[offset] = x * m[0] + y * m[4] + z * m[8]
	out[offset + 1] = x * m[1] + y * m[5] + z * m[9]
	out[offset + 2] = x * m[2] + y * m[6] + z * m[10]
}

/**
 * Whether two matrices are the same to within `epsilon` a float
 *
 * @beta
 */
export function equalsWithEpsilon(a: MatrixLike, b: MatrixLike, epsilon = 1e-6): boolean {
	for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > epsilon) return false
	return true
}
