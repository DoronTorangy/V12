/**
 * The renderer's matrices: 16 floats, the translation at 12..14, a point a row vector times the matrix. The layout
 * the engine's world and the game's files use, and the one WGSL reads unchanged (`mat4x4f` of the four rows as its
 * columns, `m * v`). Left-handed, depth 0 at the near plane and 1 at the far.
 *
 * @beta
 */

export type Mat4 = Float32Array
/**
 * A point or a way: x, y and z, the first three of any array of numbers
 *
 * @beta
 */
export type Vec3 = readonly [number, number, number] | readonly number[]

/**
 * The way across both `a` and `b`, as long as the area between them (`a` × `b`)
 *
 * @beta
 */
export const cross = (a: Vec3, b: Vec3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/**
 * `a` · `b`: how far one goes along the other, times the other's length
 *
 * @beta
 */
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/**
 * `a` made of length 1, a new array (one of length 0 stays 0)
 *
 * @beta
 */
export const normalized = (a: Vec3): [number, number, number] => {
	const length = Math.hypot(a[0], a[1], a[2]) || 1
	return [a[0] / length, a[1] / length, a[2] / length]
}

/**
 * `a` then `b`
 *
 * @beta
 */
export function multiply(a: Mat4, b: Mat4, out: Mat4): Mat4 {
	for (let i = 0; i < 4; i++)
		for (let j = 0; j < 4; j++) out[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + a[i * 4 + 3] * b[12 + j]
	return out
}

/**
 * The up of a view looking along `forward` with its horizon tilted by `roll` radians (positive: clockwise as seen):
 * the level view's up turned about the way it looks, towards its left
 */
export function rolledUp(forward: Vec3, roll: number): [number, number, number] {
	const z = normalized(forward)
	// the level view's right (up × forward) and its up (forward × right); looking straight down, right is x
	const across = Math.hypot(z[0], z[2])
	const right: Vec3 = across === 0 ? [1, 0, 0] : [z[2] / across, 0, -z[0] / across]
	const up = cross(z, right)
	const sin = Math.sin(roll)
	const cos = Math.cos(roll)
	return [cos * up[0] - sin * right[0], cos * up[1] - sin * right[1], cos * up[2] - sin * right[2]]
}

/**
 * A view from `eye` looking along `forward`
 *
 * @beta
 */
export function lookTo(eye: Vec3, forward: Vec3, up: Vec3, out: Mat4): Mat4 {
	const z = normalized(forward)
	const x = normalized(cross(up, z))
	const y = cross(z, x)
	out[0] = x[0]
	out[1] = y[0]
	out[2] = z[0]
	out[3] = 0
	out[4] = x[1]
	out[5] = y[1]
	out[6] = z[1]
	out[7] = 0
	out[8] = x[2]
	out[9] = y[2]
	out[10] = z[2]
	out[11] = 0
	out[12] = -dot(x, eye)
	out[13] = -dot(y, eye)
	out[14] = -dot(z, eye)
	out[15] = 1
	return out
}

/**
 * A projection with perspective into `out`: `fov` the angle up and down in radians, `aspect` the width over the
 * height, depth 0 at `near` and 1 at `far`
 *
 * @beta
 */
export function perspective(fov: number, aspect: number, near: number, far: number, out: Mat4): Mat4 {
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
 * A projection without perspective into `out`: the box from `left`, `bottom`, `near` to `right`, `top`, `far` onto
 * the screen, depth 0 at `near` and 1 at `far`
 *
 * @beta
 */
export function orthographic(left: number, right: number, bottom: number, top: number, near: number, far: number, out: Mat4): Mat4 {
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

/** The four side planes of a view-projection (left, right, bottom, top; each a, b, c, d of length 1): what a pass
 * culls by. Near and far are left out: nothing stands behind an RTS camera, and the far plane is past the map
 *
 * @beta
 */
export function sidePlanes(m: Mat4, out: Float32Array): Float32Array {
	for (let plane = 0; plane < 4; plane++) {
		const axis = plane >> 1
		const sign = plane & 1 ? -1 : 1
		const a = m[3] + sign * m[axis]
		const b = m[7] + sign * m[4 + axis]
		const c = m[11] + sign * m[8 + axis]
		const d = m[15] + sign * m[12 + axis]
		const length = Math.hypot(a, b, c) || 1
		out[plane * 4] = a / length
		out[plane * 4 + 1] = b / length
		out[plane * 4 + 2] = c / length
		out[plane * 4 + 3] = d / length
	}
	return out
}

/**
 * A sphere around each copy of a geometry (x, y, z, radius), from the copies' matrices and the geometry's own sphere
 *
 * @beta
 */
export function copySpheres(matrices: Float32Array, count: number, centre: Vec3, radius: number, out: Float32Array = new Float32Array(count * 4)): Float32Array {
	const x = centre[0]
	const y = centre[1]
	const z = centre[2]
	for (let i = 0; i < count; i++) {
		const o = i * 16
		out[i * 4] = x * matrices[o] + y * matrices[o + 4] + z * matrices[o + 8] + matrices[o + 12]
		out[i * 4 + 1] = x * matrices[o + 1] + y * matrices[o + 5] + z * matrices[o + 9] + matrices[o + 13]
		out[i * 4 + 2] = x * matrices[o + 2] + y * matrices[o + 6] + z * matrices[o + 10] + matrices[o + 14]
		// (run for every copy drawn: the longest axis by its square, with no `hypot`, which is many times slower)
		const scale = Math.max(
			matrices[o] * matrices[o] + matrices[o + 1] * matrices[o + 1] + matrices[o + 2] * matrices[o + 2],
			matrices[o + 4] * matrices[o + 4] + matrices[o + 5] * matrices[o + 5] + matrices[o + 6] * matrices[o + 6],
			matrices[o + 8] * matrices[o + 8] + matrices[o + 9] * matrices[o + 9] + matrices[o + 10] * matrices[o + 10]
		)
		out[i * 4 + 3] = radius * Math.sqrt(scale)
	}
	return out
}

/**
 * The box of a geometry's own points: least x, y, z, then greatest (none: zeros)
 *
 * @beta
 */
export function boxOf(positions: Float32Array): Float32Array {
	const box = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
	for (let i = 0; i < positions.length; i += 3)
		for (let axis = 0; axis < 3; axis++) {
			if (positions[i + axis] < box[axis]) box[axis] = positions[i + axis]
			if (positions[i + axis] > box[axis + 3]) box[axis + 3] = positions[i + axis]
		}
	if (!positions.length) box.fill(0)
	return box
}

/**
 * The sphere around a geometry's own points
 *
 * @beta
 */
export function sphereOf(positions: Float32Array): { centre: [number, number, number]; radius: number } {
	const low = [Infinity, Infinity, Infinity]
	const high = [-Infinity, -Infinity, -Infinity]
	for (let i = 0; i < positions.length; i += 3)
		for (let axis = 0; axis < 3; axis++) {
			if (positions[i + axis] < low[axis]) low[axis] = positions[i + axis]
			if (positions[i + axis] > high[axis]) high[axis] = positions[i + axis]
		}
	return {
		centre: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2],
		radius: Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2
	}
}
