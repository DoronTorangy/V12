/**
 * Shapes of the menus' own things, put together from blocks and rods: a board on its chains, a post with its arms, a
 * weight on a rope. A shape is what the client's kit draws (`KitShape`): points, the way each faces, triangles, and where
 * on its picture each point is. The picture is painted for the shape (`paint.ts`), a part of it for each kind of face
 */
import type { KitShape } from '@v12-engine/client'

/** A part of a picture, from its top left (0, 0) to its bottom right (1, 1) */
export interface Patch {
	u: number
	v: number
	w: number
	h: number
}

export const WHOLE: Patch = { u: 0, v: 0, w: 1, h: 1 }

type Triple = readonly [number, number, number]

export class Mesh {
	private readonly positions: number[] = []
	private readonly normals: number[] = []
	private readonly uvs: number[] = []
	private readonly indices: number[] = []

	private vertex(at: Triple, normal: Triple, u: number, v: number): number {
		this.positions.push(...at)
		this.normals.push(...normal)
		this.uvs.push(u, v)
		return this.positions.length / 3 - 1
	}

	/** Four corners round a face, seen from where it faces: bottom left, bottom right, top right, top left */
	face(corners: readonly [Triple, Triple, Triple, Triple], normal: Triple, patch: Patch): this {
		const [a, b, c, d] = [
			this.vertex(corners[0], normal, patch.u, patch.v + patch.h),
			this.vertex(corners[1], normal, patch.u + patch.w, patch.v + patch.h),
			this.vertex(corners[2], normal, patch.u + patch.w, patch.v),
			this.vertex(corners[3], normal, patch.u, patch.v)
		]
		this.triangle(a, b, c, normal)
		this.triangle(a, c, d, normal)
		return this
	}

	/** Wound as the renderer takes a front: the first edge crossed with the second points away from where it faces */
	private triangle(a: number, b: number, c: number, normal: Triple): void {
		const p = this.positions
		const edge = (from: number, to: number): Triple => [p[to * 3] - p[from * 3], p[to * 3 + 1] - p[from * 3 + 1], p[to * 3 + 2] - p[from * 3 + 2]]
		const [e1, e2] = [edge(a, b), edge(a, c)]
		const facing =
			(e1[1] * e2[2] - e1[2] * e2[1]) * normal[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * normal[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * normal[2]
		if (facing >= 0) this.indices.push(a, c, b)
		else this.indices.push(a, b, c)
	}

	/**
	 * A block about `at`, `size` across, up and deep. Its front is the side towards -z, as a kit's panel's: `front` lies on it
	 * upright, `sides` on the rest (the front's own where left out), `back` behind (the sides' where left out)
	 */
	block(at: Triple, size: Triple, front: Patch, sides: Patch = front, back: Patch = sides): this {
		const [x, y, z] = at
		const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2]
		const corner = (sx: number, sy: number, sz: number): Triple => [x + sx * hx, y + sy * hy, z + sz * hz]
		this.face([corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1)], [0, 0, -1], front)
		this.face([corner(1, -1, 1), corner(-1, -1, 1), corner(-1, 1, 1), corner(1, 1, 1)], [0, 0, 1], back)
		this.face([corner(1, -1, -1), corner(1, -1, 1), corner(1, 1, 1), corner(1, 1, -1)], [1, 0, 0], sides)
		this.face([corner(-1, -1, 1), corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1)], [-1, 0, 0], sides)
		this.face([corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)], [0, 1, 0], sides)
		this.face([corner(-1, -1, 1), corner(1, -1, 1), corner(1, -1, -1), corner(-1, -1, -1)], [0, -1, 0], sides)
		return this
	}

	/**
	 * A rod from one point to another, `across` thick, with `sides` flat sides (4: a beam, 8 and more: a pole), its picture
	 * wrapped round it, `taper` times as thick at its far end
	 */
	rod(from: Triple, to: Triple, across: number, patch: Patch, sides = 6, taper = 1): this {
		const along: Triple = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
		const length = Math.hypot(...along) || 1
		const way: Triple = [along[0] / length, along[1] / length, along[2] / length]
		// two ways across it, square to it and to each other
		const other: Triple = Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
		const side = unit(cross(way, other))
		const up = cross(side, way)
		const ring = (centre: Triple, radius: number, turn: number): Triple => {
			const [c, s] = [Math.cos(turn) * radius, Math.sin(turn) * radius]
			return [centre[0] + side[0] * c + up[0] * s, centre[1] + side[1] * c + up[1] * s, centre[2] + side[2] * c + up[2] * s]
		}
		for (let i = 0; i < sides; i++) {
			const [t0, t1] = [((i + 0.5) / sides) * Math.PI * 2, ((i + 1.5) / sides) * Math.PI * 2]
			const mid = (t0 + t1) / 2
			const normal: Triple = [
				side[0] * Math.cos(mid) + up[0] * Math.sin(mid),
				side[1] * Math.cos(mid) + up[1] * Math.sin(mid),
				side[2] * Math.cos(mid) + up[2] * Math.sin(mid)
			]
			const strip: Patch = { u: patch.u + (patch.w * i) / sides, v: patch.v, w: patch.w / sides, h: patch.h }
			this.face(
				[ring(from, across / 2, t0), ring(from, across / 2, t1), ring(to, (across / 2) * taper, t1), ring(to, (across / 2) * taper, t0)],
				normal,
				strip
			)
		}
		// its ends, closed with a fan each
		for (const [centre, radius, facing] of [
			[from, across / 2, -1],
			[to, (across / 2) * taper, 1]
		] as const) {
			const normal: Triple = [way[0] * facing, way[1] * facing, way[2] * facing]
			const middle = this.vertex(centre, normal, patch.u + patch.w / 2, patch.v + patch.h / 2)
			const rim = Array.from({ length: sides }, (_, i) =>
				this.vertex(ring(centre, radius, ((i + 0.5) / sides) * Math.PI * 2), normal, patch.u + patch.w / 2, patch.v + patch.h / 2)
			)
			for (let i = 0; i < sides; i++) this.triangle(middle, rim[i], rim[(i + 1) % sides], normal)
		}
		return this
	}

	/**
	 * A slab cut to an outline (its corners in order round it, across and up, bulging nowhere inwards), from `near` to `far`
	 * deep. `front` lies on the side towards -z, stretched over the box the outline is in; `sides` round its edge; `back` behind
	 */
	slab(outline: readonly (readonly [number, number])[], near: number, far: number, front: Patch, sides: Patch = front, back: Patch = sides): this {
		const xs = outline.map(([x]) => x)
		const ys = outline.map(([, y]) => y)
		const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
		const middle: readonly [number, number] = [(left + right) / 2, (bottom + top) / 2]
		for (const [z, facing, patch] of [
			[near, -1, front],
			[far, 1, back]
		] as const) {
			const normal: Triple = [0, 0, facing]
			// (the back shows its picture the right way round to who stands behind it)
			const u = (x: number) => patch.u + patch.w * (facing < 0 ? (x - left) / (right - left) : (right - x) / (right - left))
			const v = (y: number) => patch.v + patch.h * ((top - y) / (top - bottom))
			const hub = this.vertex([middle[0], middle[1], z], normal, u(middle[0]), v(middle[1]))
			const rim = outline.map(([x, y]) => this.vertex([x, y, z], normal, u(x), v(y)))
			for (let i = 0; i < rim.length; i++) this.triangle(hub, rim[i], rim[(i + 1) % rim.length], normal)
		}
		for (let i = 0; i < outline.length; i++) {
			const [a, b] = [outline[i], outline[(i + 1) % outline.length]]
			const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
			const length = Math.hypot(dx, dy) || 1
			// out of the outline: to the right of the way round it, or to the left, whichever points away from its middle
			let normal: Triple = [dy / length, -dx / length, 0]
			if (normal[0] * ((a[0] + b[0]) / 2 - middle[0]) + normal[1] * ((a[1] + b[1]) / 2 - middle[1]) < 0) normal = [-normal[0], -normal[1], 0]
			this.face(
				[
					[a[0], a[1], near],
					[b[0], b[1], near],
					[b[0], b[1], far],
					[a[0], a[1], far]
				],
				normal,
				sides
			)
		}
		return this
	}

	/**
	 * A sheet of so many cells across and down, bent as `at` says: for each share across the picture (0 to 1) and down it
	 * (0 to 1) a point, and which way the sheet faces there. A land in relief, a cloth
	 */
	grid(columns: number, rows: number, at: (u: number, v: number) => Triple, normal: (u: number, v: number) => Triple, patch: Patch = WHOLE): this {
		const first = this.positions.length / 3
		for (let row = 0; row <= rows; row++)
			for (let column = 0; column <= columns; column++) {
				const [u, v] = [column / columns, row / rows]
				this.vertex(at(u, v), unit(normal(u, v)), patch.u + patch.w * u, patch.v + patch.h * v)
			}
		const index = (column: number, row: number) => first + row * (columns + 1) + column
		for (let row = 0; row < rows; row++)
			for (let column = 0; column < columns; column++) {
				const facing = normal((column + 0.5) / columns, (row + 0.5) / rows)
				this.triangle(index(column, row), index(column + 1, row), index(column + 1, row + 1), facing)
				this.triangle(index(column, row), index(column + 1, row + 1), index(column, row + 1), facing)
			}
		return this
	}

	done(): KitShape {
		return {
			positions: Float32Array.from(this.positions),
			normals: Float32Array.from(this.normals),
			indices: Uint32Array.from(this.indices),
			uvs: Float32Array.from(this.uvs)
		}
	}
}

const cross = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Triple): Triple => {
	const length = Math.hypot(...a) || 1
	return [a[0] / length, a[1] / length, a[2] / length]
}
