/**
 * The solids a unit's parts are made of (`ShapeDef.shape`, the client's `kit.shape`), each a unit across, as points,
 * normals and triangles with no renderer: a box, a cylinder of 14 sides, a cone, a pyramid of four flat sides, a
 * sphere of 12 by 24, and the ring of the selection (a torus a unit across, 0.09 thick, 40 round).
 *
 * The same shapes Babylon's builders give the client (`CreateBox`, `CreateCylinder`, `CreateSphere`, `CreateTorus`
 * with the client's numbers), wound the renderer's way: a face's corners go round so that the first edge crossed
 * with the second points away from its normal, Babylon's way in this left-handed world (a model's file read by
 * `scenery/gltf.ts` and `units/gltfSkin.ts` is wound so too). The other way, every copy drawn with its back faces
 * culled showed the inside of its far side, lit from behind.
 */
import type { ShapeKind } from '#client/client/looks'

export type SolidKind = ShapeKind | 'ring'

export interface Solid {
	positions: Float32Array
	normals: Float32Array
	indices: Uint32Array
}

class Builder {
	readonly positions: number[] = []
	readonly normals: number[] = []
	readonly indices: number[] = []

	vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
		const length = Math.hypot(nx, ny, nz) || 1
		this.positions.push(x, y, z)
		this.normals.push(nx / length, ny / length, nz / length)
		return this.positions.length / 3 - 1
	}

	/** A triangle, turned if need be so that it faces where its first corner's normal does */
	triangle(a: number, b: number, c: number): void {
		const p = this.positions
		const n = this.normals
		const e1x = p[b * 3] - p[a * 3]
		const e1y = p[b * 3 + 1] - p[a * 3 + 1]
		const e1z = p[b * 3 + 2] - p[a * 3 + 2]
		const e2x = p[c * 3] - p[a * 3]
		const e2y = p[c * 3 + 1] - p[a * 3 + 1]
		const e2z = p[c * 3 + 2] - p[a * 3 + 2]
		const x = e1y * e2z - e1z * e2y
		const y = e1z * e2x - e1x * e2z
		const z = e1x * e2y - e1y * e2x
		// (the mean of its corners' normals: a sphere's pole and a cone's tip have one that says little alone)
		const facing =
			x * (n[a * 3] + n[b * 3] + n[c * 3]) + y * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + z * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2])
		if (x * x + y * y + z * z < 1e-14) return
		// (wound as the renderer takes a front face: (b - a) x (c - a) away from the normal, Babylon's way in this
		// left-handed world: the other way, every copy with its back faces culled was drawn inside out)
		if (facing >= 0) this.indices.push(a, c, b)
		else this.indices.push(a, b, c)
	}

	quad(a: number, b: number, c: number, d: number): void {
		this.triangle(a, b, c)
		this.triangle(a, c, d)
	}

	done(): Solid {
		return { positions: Float32Array.from(this.positions), normals: Float32Array.from(this.normals), indices: Uint32Array.from(this.indices) }
	}
}

function box(): Solid {
	const made = new Builder()
	const faces: [number[], number[], number[]][] = [
		[[1, 0, 0], [0, 1, 0], [0, 0, 1]],
		[[-1, 0, 0], [0, 1, 0], [0, 0, 1]],
		[[0, 1, 0], [1, 0, 0], [0, 0, 1]],
		[[0, -1, 0], [1, 0, 0], [0, 0, 1]],
		[[0, 0, 1], [1, 0, 0], [0, 1, 0]],
		[[0, 0, -1], [1, 0, 0], [0, 1, 0]]
	]
	for (const [n, u, v] of faces) {
		const corner = (su: number, sv: number) =>
			made.vertex(n[0] * 0.5 + u[0] * su + v[0] * sv, n[1] * 0.5 + u[1] * su + v[1] * sv, n[2] * 0.5 + u[2] * su + v[2] * sv, n[0], n[1], n[2])
		made.quad(corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5))
	}
	return made.done()
}

/** A cylinder a unit high whose ends are `bottom` and `top` across: its side smooth, its ends flat */
function cylinder(bottom: number, top: number, sides: number): Solid {
	const made = new Builder()
	const rb = bottom / 2
	const rt = top / 2
	const low: number[] = []
	const high: number[] = []
	for (let i = 0; i <= sides; i++) {
		const angle = (i / sides) * Math.PI * 2
		const c = Math.cos(angle)
		const s = -Math.sin(angle)
		// (the side leans by how much narrower it gets a unit up)
		low.push(made.vertex(rb * c, -0.5, rb * s, c, rb - rt, s))
		high.push(made.vertex(rt * c, 0.5, rt * s, c, rb - rt, s))
	}
	for (let i = 0; i < sides; i++) made.quad(low[i], low[i + 1], high[i + 1], high[i])
	const cap = (radius: number, y: number) => {
		if (radius <= 0) return
		const centre = made.vertex(0, y, 0, 0, y, 0)
		const ring: number[] = []
		for (let i = 0; i <= sides; i++) {
			const angle = (i / sides) * Math.PI * 2
			ring.push(made.vertex(radius * Math.cos(angle), y, -radius * Math.sin(angle), 0, y, 0))
		}
		for (let i = 0; i < sides; i++) made.triangle(centre, ring[i], ring[i + 1])
	}
	cap(rb, -0.5)
	cap(rt, 0.5)
	return made.done()
}

/** A pyramid on a square a unit across, a unit high: every face flat (the client's four-sided cone, turned an eighth, flat shaded) */
function pyramid(): Solid {
	const made = new Builder()
	const base = [
		[-0.5, -0.5],
		[0.5, -0.5],
		[0.5, 0.5],
		[-0.5, 0.5]
	]
	for (let i = 0; i < 4; i++) {
		const [ax, az] = base[i]
		const [bx, bz] = base[(i + 1) % 4]
		// the face's normal: out from the middle of its edge, leaning up by half
		const nx = ax + bx
		const nz = az + bz
		const a = made.vertex(ax, -0.5, az, nx, 0.5, nz)
		const b = made.vertex(bx, -0.5, bz, nx, 0.5, nz)
		const tip = made.vertex(0, 0.5, 0, nx, 0.5, nz)
		made.triangle(a, b, tip)
	}
	const under = base.map(([x, z]) => made.vertex(x, -0.5, z, 0, -1, 0))
	made.quad(under[0], under[1], under[2], under[3])
	return made.done()
}

/** A sphere a unit across: `segments + 2` steps from pole to pole, twice that round (Babylon's `CreateSphere`) */
function sphere(segments: number): Solid {
	const made = new Builder()
	const down = segments + 2
	const round = down * 2
	const rows: number[][] = []
	for (let i = 0; i <= down; i++) {
		const polar = (i / down) * Math.PI
		const row: number[] = []
		for (let j = 0; j <= round; j++) {
			const angle = (j / round) * Math.PI * 2
			const x = Math.sin(polar) * Math.cos(angle)
			const y = Math.cos(polar)
			const z = Math.sin(polar) * Math.sin(angle)
			row.push(made.vertex(x * 0.5, y * 0.5, z * 0.5, x, y, z))
		}
		rows.push(row)
	}
	for (let i = 0; i < down; i++) for (let j = 0; j < round; j++) made.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
	return made.done()
}

/** A ring lying flat, a unit across to the middle of its tube */
function torus(thickness: number, steps: number): Solid {
	const made = new Builder()
	const rows: number[][] = []
	for (let i = 0; i <= steps; i++) {
		const around = (i / steps) * Math.PI * 2
		const row: number[] = []
		for (let j = 0; j <= steps; j++) {
			const tube = (j / steps) * Math.PI * 2
			const out = Math.cos(tube)
			const nx = out * Math.cos(around)
			const ny = Math.sin(tube)
			const nz = out * Math.sin(around)
			row.push(made.vertex(0.5 * Math.cos(around) + nx * thickness * 0.5, ny * thickness * 0.5, 0.5 * Math.sin(around) + nz * thickness * 0.5, nx, ny, nz))
		}
		rows.push(row)
	}
	for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) made.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
	return made.done()
}

const made = new Map<SolidKind, Solid>()

/**
 * A solid, a unit across: made once
 *
 * @beta
 */
export function solid(kind: SolidKind): Solid {
	let data = made.get(kind)
	if (!data) {
		data =
			kind === 'box'
				? box()
				: kind === 'cylinder'
					? cylinder(1, 1, 14)
					: kind === 'cone'
						? cylinder(1, 0, 14)
						: kind === 'pyramid'
							? pyramid()
							: kind === 'sphere'
								? sphere(10)
								: torus(0.09, 40)
		made.set(kind, data)
	}
	return data
}
