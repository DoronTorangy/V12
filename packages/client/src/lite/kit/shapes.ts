/**
 * The shapes a game's own renderers draw, as points, normals and triangles with no renderer: what Babylon's builders
 * gave them (`CreateTorus`, `CreateCylinder`, `CreateDisc`, `CreateBox`, `CreateLines`), each at its own size and in
 * the builder's own frame, so that a copy placed as the Babylon mesh was (`CopyPlace`: a place, a yaw, a pitch, a
 * roll, a size) stands where the mesh stood:
 * - a torus lies flat, round the y axis;
 * - a cylinder stands along y, its middle at the origin (a top of no width is a cone);
 * - a disc is in the plane of x and y facing -z, its arc opening from the x axis (pitched a quarter turn it lies on
 *   the ground facing up);
 * - a plane is a square in the plane of x and y facing -z, as a disc is;
 * - a box is about the origin;
 * - a panel is a slab about the origin, its face in the plane of x and y facing -z as a plane's, its corners rounded:
 *   what a button or a sign in the world is;
 * - a line is a strip on the ground, `wide` across, through points of the world: Babylon's was a pixel wide at any
 *   distance, which the renderer has no topology for.
 *
 * Triangles are wound as the units' solids are, the renderer's way (the first edge crossed with the second points
 * away from the normal). A flat shape (`flat`) is drawn from both of its sides: a disc laid on the ground as Babylon's was, wound so,
 * was left out by the renderer's culling when looked at from above, and which side of one a card takes for its front
 * was not settled. TODO: settle it, and a flat shape is one-sided where its look says, as Babylon's was.
 *
 * @beta
 */

export interface KitShape {
	/** Its points, three numbers each */
	positions: Float32Array
	/** The way each point faces, three numbers each */
	normals: Float32Array
	/** Its triangles, three points each, wound the renderer's way */
	indices: Uint32Array
	/**
	 * Where on a picture each point is (`KitLook.picture`), two numbers each, from its top left (0, 0) to its bottom
	 * right (1, 1). The builders' shapes have them; a shape without is drawn with the picture's top left corner alone
	 */
	uvs?: Float32Array
	/** A shape with no inside (a disc, a plane, a strip): drawn from both of its sides, lit on the one that is seen */
	flat?: boolean
}

class Builder {
	readonly positions: number[] = []
	readonly normals: number[] = []
	readonly indices: number[] = []
	readonly uvs: number[] = []

	vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, v = 0): number {
		const length = Math.hypot(nx, ny, nz) || 1
		this.positions.push(x, y, z)
		this.normals.push(nx / length, ny / length, nz / length)
		this.uvs.push(u, v)
		return this.positions.length / 3 - 1
	}

	/** A triangle, turned if need be so that it faces where its corners' normals do */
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
		if (x * x + y * y + z * z < 1e-16) return
		const facing =
			x * (n[a * 3] + n[b * 3] + n[c * 3]) + y * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + z * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2])
		// (wound as the renderer takes a front face: (b - a) x (c - a) away from the normal, Babylon's way in this
		// left-handed world: the other way, every copy with its back faces culled was drawn inside out)
		if (facing >= 0) this.indices.push(a, c, b)
		else this.indices.push(a, b, c)
	}

	quad(a: number, b: number, c: number, d: number): void {
		this.triangle(a, b, c)
		this.triangle(a, c, d)
	}

	done(flat = false): KitShape {
		return {
			positions: Float32Array.from(this.positions),
			normals: Float32Array.from(this.normals),
			indices: Uint32Array.from(this.indices),
			uvs: Float32Array.from(this.uvs),
			...(flat && { flat })
		}
	}
}

/**
 * A torus lying flat: `diameter` across its middle line, its tube `thickness` across, `tessellation` steps round (16)
 *
 * @beta
 */
export function torus(options: { diameter?: number; thickness?: number; tessellation?: number } = {}): KitShape {
	const radius = (options.diameter ?? 1) / 2
	const tube = (options.thickness ?? 0.5) / 2
	const steps = Math.max(3, Math.round(options.tessellation ?? 16))
	// (the tube itself needs few sides: it is seen from above, a hand across)
	const sides = Math.min(steps, 12)
	const made = new Builder()
	const rows: number[][] = []
	for (let i = 0; i <= steps; i++) {
		const round = (i / steps) * Math.PI * 2
		const [cx, cz] = [Math.cos(round), Math.sin(round)]
		const row: number[] = []
		for (let j = 0; j <= sides; j++) {
			const about = (j / sides) * Math.PI * 2
			const out = Math.cos(about)
			const up = Math.sin(about)
			row.push(made.vertex((radius + tube * out) * cx, tube * up, (radius + tube * out) * cz, out * cx, up, out * cz))
		}
		rows.push(row)
	}
	for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) made.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
	return made.done()
}

/**
 * A ball about the origin: `diameter` across, `segments` rings from pole to pole (Babylon's `CreateSphere`; 16)
 *
 * @beta
 */
export function sphere(options: { diameter?: number; segments?: number } = {}): KitShape {
	const radius = (options.diameter ?? 1) / 2
	const rings = Math.max(2, Math.round(options.segments ?? 16))
	const round = rings * 2
	const made = new Builder()
	const rows: number[][] = []
	for (let i = 0; i <= rings; i++) {
		const down = (i / rings) * Math.PI
		const [y, across] = [Math.cos(down), Math.sin(down)]
		const row: number[] = []
		for (let j = 0; j <= round; j++) {
			const about = (j / round) * Math.PI * 2
			const [x, z] = [across * Math.cos(about), across * Math.sin(about)]
			row.push(made.vertex(x * radius, y * radius, z * radius, x, y, z))
		}
		rows.push(row)
	}
	for (let i = 0; i < rings; i++) for (let j = 0; j < round; j++) made.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
	return made.done()
}

/**
 * A cylinder standing along y about the origin: `height` tall, `diameterTop` and `diameterBottom` across (a top of 0
 * is a cone), `tessellation` sides (24), capped where an end has a width
 *
 * @beta
 */
export function cylinder(options: { height?: number; diameter?: number; diameterTop?: number; diameterBottom?: number; tessellation?: number } = {}): KitShape {
	const height = options.height ?? 2
	const top = (options.diameterTop ?? options.diameter ?? 1) / 2
	const bottom = (options.diameterBottom ?? options.diameter ?? 1) / 2
	const sides = Math.max(3, Math.round(options.tessellation ?? 24))
	const made = new Builder()
	// the side's normal leans by how much it narrows
	const lean = (bottom - top) / (height || 1)
	const low: number[] = []
	const high: number[] = []
	for (let i = 0; i <= sides; i++) {
		const round = (i / sides) * Math.PI * 2
		const [x, z] = [Math.cos(round), Math.sin(round)]
		low.push(made.vertex(x * bottom, -height / 2, z * bottom, x, lean, z))
		high.push(made.vertex(x * top, height / 2, z * top, x, lean, z))
	}
	for (let i = 0; i < sides; i++) made.quad(low[i], low[i + 1], high[i + 1], high[i])
	const cap = (radius: number, y: number, up: number) => {
		if (!(radius > 0)) return
		const middle = made.vertex(0, y, 0, 0, up, 0)
		const rim: number[] = []
		for (let i = 0; i <= sides; i++) {
			const round = (i / sides) * Math.PI * 2
			rim.push(made.vertex(Math.cos(round) * radius, y, Math.sin(round) * radius, 0, up, 0))
		}
		for (let i = 0; i < sides; i++) made.triangle(middle, rim[i], rim[i + 1])
	}
	cap(bottom, -height / 2, -1)
	cap(top, height / 2, 1)
	return made.done()
}

/**
 * A disc in the plane of x and y, facing -z: `radius`, `tessellation` steps round the whole (64), and of it the `arc`
 * from the x axis on (0 to 1: 1, all of it)
 *
 * @beta
 */
export function disc(options: { radius?: number; tessellation?: number; arc?: number } = {}): KitShape {
	const radius = options.radius ?? 0.5
	const steps = Math.max(3, Math.round(options.tessellation ?? 64))
	const arc = options.arc !== undefined && options.arc > 0 && options.arc <= 1 ? options.arc : 1
	const made = new Builder()
	const middle = made.vertex(0, 0, 0, 0, 0, -1)
	const rim: number[] = []
	for (let i = 0; i <= steps; i++) {
		const round = (i / steps) * Math.PI * 2 * arc
		rim.push(made.vertex(Math.cos(round) * radius, Math.sin(round) * radius, 0, 0, 0, -1))
	}
	for (let i = 0; i < steps; i++) made.triangle(middle, rim[i], rim[i + 1])
	return made.done(true)
}

/**
 * A square in the plane of x and y about the origin, facing -z: `size` a side (`CreatePlane`)
 *
 * @beta
 */
export function plane(options: { size?: number } = {}): KitShape {
	const half = (options.size ?? 1) / 2
	const made = new Builder()
	// (the picture upright as the face is seen: its top up, its left on the left of a camera looking along +z)
	made.quad(
		made.vertex(-half, -half, 0, 0, 0, -1, 0, 1),
		made.vertex(half, -half, 0, 0, 0, -1, 1, 1),
		made.vertex(half, half, 0, 0, 0, -1, 1, 0),
		made.vertex(-half, half, 0, 0, 0, -1, 0, 0)
	)
	return made.done(true)
}

/**
 * A box about the origin: `width` along x, `height` along y, `depth` along z (each `size`, 1, where left out)
 *
 * @beta
 */
export function box(options: { size?: number; width?: number; height?: number; depth?: number } = {}): KitShape {
	const [hx, hy, hz] = [(options.width ?? options.size ?? 1) / 2, (options.height ?? options.size ?? 1) / 2, (options.depth ?? options.size ?? 1) / 2]
	const made = new Builder()
	const face = (nx: number, ny: number, nz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number) => {
		// (each face the whole picture, as Babylon's box was)
		const corner = (u: number, v: number) =>
			made.vertex(nx * hx + u * ux * hx + v * vx * hx, ny * hy + u * uy * hy + v * vy * hy, nz * hz + u * uz * hz + v * vz * hz, nx, ny, nz, (u + 1) / 2, (1 - v) / 2)
		made.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1))
	}
	face(1, 0, 0, 0, 1, 0, 0, 0, 1)
	face(-1, 0, 0, 0, 1, 0, 0, 0, 1)
	face(0, 1, 0, 1, 0, 0, 0, 0, 1)
	face(0, -1, 0, 1, 0, 0, 0, 0, 1)
	face(0, 0, 1, 1, 0, 0, 0, 1, 0)
	face(0, 0, -1, 1, 0, 0, 0, 1, 0)
	return made.done()
}

/**
 * A slab about the origin with its corners rounded: `width` along x, `height` along y, `depth` along z (1, 1 and 0.1),
 * its corners `radius` round (0.1; none at 0) in `segments` steps each (6). Its face is the side towards -z, as a
 * plane's: the whole picture lies on it upright (`KitShape.uvs`), and its back shows it as from behind; its edge
 * takes the colour of the picture's edge where it is, so that a frame painted round the picture goes round the
 * slab's sides too. A button, a sign, a card in the world
 *
 * @beta
 */
export function panel(options: { width?: number; height?: number; depth?: number; radius?: number; segments?: number } = {}): KitShape {
	const [hx, hy, hz] = [(options.width ?? 1) / 2, (options.height ?? 1) / 2, (options.depth ?? 0.1) / 2]
	const radius = Math.min(Math.max(options.radius ?? 0.1, 0), hx, hy)
	const steps = radius > 0 ? Math.max(1, Math.round(options.segments ?? 6)) : 0
	// the outline round the face, anticlockwise as seen from -z (from +x through +y), each point with the way out of it
	const outline: { x: number; y: number; nx: number; ny: number }[] = []
	const corners = [
		[hx - radius, hy - radius, 0],
		[-hx + radius, hy - radius, Math.PI / 2],
		[-hx + radius, -hy + radius, Math.PI],
		[hx - radius, -hy + radius, (Math.PI * 3) / 2]
	] as const
	for (const [cx, cy, from] of corners) {
		if (!steps) {
			outline.push({ x: cx, y: cy, nx: Math.sign(cx), ny: Math.sign(cy) })
			continue
		}
		for (let i = 0; i <= steps; i++) {
			const angle = from + (i / steps) * (Math.PI / 2)
			const [nx, ny] = [Math.cos(angle), Math.sin(angle)]
			outline.push({ x: cx + nx * radius, y: cy + ny * radius, nx, ny })
		}
	}
	const u = (x: number) => (x + hx) / (2 * hx)
	const v = (y: number) => (hy - y) / (2 * hy)
	const made = new Builder()
	// the face and the back: fans from their middles (the outline is convex)
	for (const [z, facing] of [
		[-hz, -1],
		[hz, 1]
	] as const) {
		const middle = made.vertex(0, 0, z, 0, 0, facing, 0.5, 0.5)
		const ring = outline.map((point) => made.vertex(point.x, point.y, z, 0, 0, facing, facing < 0 ? u(point.x) : 1 - u(point.x), v(point.y)))
		for (let i = 0; i < ring.length; i++) made.triangle(middle, ring[i], ring[(i + 1) % ring.length])
	}
	// the edge: round where the corners are, each straight side flat
	for (let i = 0; i < outline.length; i++) {
		const a = outline[i]
		const b = outline[(i + 1) % outline.length]
		const flat = !steps || (a.nx === b.nx && a.ny === b.ny) || Math.hypot(a.x - b.x, a.y - b.y) > radius * 1.01 + 1e-6
		const [ax, ay, bx, by] = flat ? edgeNormal(a, b) : [a.nx, a.ny, b.nx, b.ny]
		made.quad(
			made.vertex(a.x, a.y, -hz, ax, ay, 0, u(a.x), v(a.y)),
			made.vertex(b.x, b.y, -hz, bx, by, 0, u(b.x), v(b.y)),
			made.vertex(b.x, b.y, hz, bx, by, 0, u(b.x), v(b.y)),
			made.vertex(a.x, a.y, hz, ax, ay, 0, u(a.x), v(a.y))
		)
	}
	return made.done()
}

/** The way out of a straight stretch of an outline wound anticlockwise, for both of its ends */
function edgeNormal(a: { x: number; y: number }, b: { x: number; y: number }): [number, number, number, number] {
	const [dx, dy] = [b.x - a.x, b.y - a.y]
	const length = Math.hypot(dx, dy) || 1
	return [dy / length, -dx / length, dy / length, -dx / length]
}

/**
 * A shape turned about y and moved: what `merged` is given of each of its pieces
 *
 * @beta
 */
export interface PlacedShape {
	/** The piece */
	shape: KitShape
	/** Where it is moved to: across */
	x: number
	/** Up */
	y: number
	/** Along */
	z: number
	/** Turned about y as a Babylon node's `rotation.y` turns it */
	yaw?: number
}

/**
 * Several shapes as one, each where it is put: one draw for a line of dashes (`Mesh.MergeMeshes`)
 *
 * @beta
 */
export function merged(pieces: readonly PlacedShape[]): KitShape {
	let points = 0
	let corners = 0
	for (const { shape } of pieces) {
		points += shape.positions.length
		corners += shape.indices.length
	}
	const positions = new Float32Array(points)
	const normals = new Float32Array(points)
	const indices = new Uint32Array(corners)
	const uvs = new Float32Array((points / 3) * 2)
	let at = 0
	let index = 0
	for (const { shape, x, y, z, yaw = 0 } of pieces) {
		const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
		const first = at / 3
		if (shape.uvs) uvs.set(shape.uvs, first * 2)
		for (let i = 0; i < shape.positions.length; i += 3) {
			const [px, py, pz] = [shape.positions[i], shape.positions[i + 1], shape.positions[i + 2]]
			const [nx, ny, nz] = [shape.normals[i], shape.normals[i + 1], shape.normals[i + 2]]
			positions[at] = px * c + pz * s + x
			positions[at + 1] = py + y
			positions[at + 2] = -px * s + pz * c + z
			normals[at] = nx * c + nz * s
			normals[at + 1] = ny
			normals[at + 2] = -nx * s + nz * c
			at += 3
		}
		for (let i = 0; i < shape.indices.length; i++) indices[index++] = shape.indices[i] + first
	}
	return { positions, normals, indices, uvs, ...(pieces.length > 0 && pieces.every(({ shape }) => shape.flat) && { flat: true }) }
}

/**
 * A line through points of the world as a strip lying flat, `wide` across (0.08), facing up: each stretch a quad
 * with its neighbours' corners joined
 *
 * @beta
 */
export function strip(points: readonly { x: number; y: number; z: number }[], wide = 0.08): KitShape {
	const made = new Builder()
	const half = wide / 2
	const left: number[] = []
	const right: number[] = []
	for (let i = 0; i < points.length; i++) {
		const before = points[Math.max(i - 1, 0)]
		const after = points[Math.min(i + 1, points.length - 1)]
		let [dx, dz] = [after.x - before.x, after.z - before.z]
		const length = Math.hypot(dx, dz) || 1
		dx /= length
		dz /= length
		const { x, y, z } = points[i]
		left.push(made.vertex(x - dz * half, y, z + dx * half, 0, 1, 0))
		right.push(made.vertex(x + dz * half, y, z - dx * half, 0, 1, 0))
	}
	for (let i = 0; i + 1 < points.length; i++) made.quad(left[i], right[i], right[i + 1], left[i + 1])
	return made.done(true)
}
