/**
 * The shapes a tuft of grass is made in (`FoliageShape`; the client's `foliageShapes.ts` less Babylon): its vertices
 * made in code, a tuft a unit tall, once for a layer, whatever the number of styles drawn with it. Styles that differ
 * only in what each copy carries (its size, turn, colour) or in what the style table says draw with the same shape,
 * and so with the same batch a chunk: a shape is what costs a draw more. And the patches of noise the layout of a
 * field reads (size, colour, how thick it grows), the same for the same seed on every machine.
 *
 * Every vertex's colour is a shade of grey that says how far up its blade it is (0.62 at the foot to 1 at the tip):
 * the darker foot the grass always had, and what the shader reads a blade's height from where a style has colours up
 * its blades (`FoliageColors.stops`).
 *
 * A shape that is lighter further off (blades of fewer parts) is one geometry of its three levels' vertices, a run
 * of its indices a level (`shapeLevels`): a chunk's batch draws the run of its level (`Batch.range`).
 */
import type { FoliageLight, FoliageShape } from '#client/client/foliageLook'

/** A tuft's vertices: positions, normals and shades three floats a vertex, uvs two (cards and models), triangles */
export interface TuftData {
	positions: number[]
	indices: number[]
	normals: number[]
	colors: number[]
	uvs?: number[]
}

/**
 * The shade of a vertex at the foot of a blade, of its copy's colour: the tip's is 1. What the shader reads how far up a
 * blade a vertex is from (`(shade - FOOT_SHADE) / (1 - FOOT_SHADE)`)
 */
export const FOOT_SHADE = 0.62

/**
 * A shape as it is made: every field of `FoliageShape` that makes vertices, filled in, and how it is lit where that
 * makes another mesh or material (`FoliageLight.normals`, `shadows`)
 */
export interface MadeShape {
	kind: 'tuft' | 'blade' | 'cross' | 'mesh'
	blades: number
	width: number
	taper: number
	curve: number
	droop: number
	spread: number
	/** Parts along a blade near, further and far */
	segments: readonly [number, number, number]
	cards: 2 | 3
	texture?: string
	alphaCutoff: number
	src?: string
	normals: 'up' | 'true'
	shadows: boolean
}

const clampInt = (value: number, least: number, most: number) => Math.min(most, Math.max(least, Math.round(value)))

/**
 * A look's shape and light, filled in where they say nothing: the tuft the grass always was, lit as it always was
 * (soft, no shadows on it)
 */
export function madeShape(shape: FoliageShape | undefined, light: FoliageLight | undefined): MadeShape {
	const kind = shape?.kind ?? 'tuft'
	const segments = shape?.segments
	const levels: [number, number, number] =
		segments === undefined
			? kind === 'blade'
				? [3, 2, 1]
				: [1, 1, 1]
			: typeof segments === 'number'
				? [clampInt(segments, 1, 4), clampInt(segments, 1, 4), clampInt(segments, 1, 4)]
				: [clampInt(segments[0], 1, 4), clampInt(segments[1], 1, 4), clampInt(segments[2], 1, 4)]
	return {
		kind,
		blades: clampInt(shape?.blades ?? 5, 1, 16),
		width: Math.max(0.001, shape?.width ?? 0.09),
		taper: Math.min(1, Math.max(0, shape?.taper ?? 1)),
		curve: shape?.curve ?? 0.3,
		droop: Math.min(1, Math.max(0, shape?.droop ?? 0)),
		spread: Math.max(0, shape?.spread ?? 0),
		segments: kind === 'blade' ? levels : [1, 1, 1],
		cards: shape?.cards === 3 ? 3 : 2,
		texture: kind === 'cross' ? shape?.texture : undefined,
		alphaCutoff: Math.min(1, Math.max(0, shape?.alphaCutoff ?? 0.5)),
		src: kind === 'mesh' ? shape?.src : undefined,
		normals: light?.normals === 'true' ? 'true' : 'up',
		shadows: light?.shadows === true
	}
}

/**
 * What makes a shape another mesh or material than another's: two styles of the same key draw with the same meshes,
 * a draw call a chunk
 */
export function shapeKey(shape: MadeShape): string {
	const { kind, blades, width, taper, curve, droop, spread, segments, cards, texture, alphaCutoff, src, normals, shadows } = shape
	const lit = `${normals}|${shadows ? 1 : 0}`
	if (kind === 'cross') return `cross|${cards}|${texture ?? ''}|${alphaCutoff}|${lit}`
	if (kind === 'mesh') return `mesh|${src ?? ''}|${lit}`
	if (kind === 'tuft') return `tuft|${blades}|${width}|${curve}|${spread}|${lit}`
	return `blade|${blades}|${width}|${taper}|${curve}|${droop}|${spread}|${segments.join(',')}|${lit}`
}

/** Whether a shape is made lighter further off: a blade of fewer parts. Other shapes are the same at every level */
export const hasLighterLevels = (shape: MadeShape): boolean =>
	shape.kind === 'blade' && (shape.segments[1] !== shape.segments[0] || shape.segments[2] !== shape.segments[0])

/** Where a blade of a tuft leans out to and how high it goes: the tuft the grass always was, its blades of two heights */
function bladeOf(i: number, blades: number, curve: number): { ax: number; az: number; lean: number; height: number } {
	const angle = (i / blades) * Math.PI * 2 + (i % 2) * 0.4
	// (today's 0.22 to 0.38, of a curve of 0.3: the same numbers where the look says none)
	const lean = curve === 0.3 ? 0.22 + (i % 3) * 0.08 : (curve / 0.3) * (0.22 + (i % 3) * 0.08)
	return { ax: Math.cos(angle), az: Math.sin(angle), lean, height: 0.75 + (i % 2) * 0.25 }
}

/** A face's normal, as a blade faces: across its foot by up it */
function faceNormal(ax: number, ay: number, az: number, bx: number, by: number, bz: number): [number, number, number] {
	const nx = ay * bz - az * by
	const ny = az * bx - ax * bz
	const nz = ax * by - ay * bx
	const length = Math.hypot(nx, ny, nz) || 1
	// facing up rather than down: lit from above either way (both faces are drawn)
	const sign = ny < 0 ? -1 : 1
	return [(nx / length) * sign, (ny / length) * sign, (nz / length) * sign]
}

/**
 * A tuft of grass (`tuft`): flat blades leaning out every way from one foot, a unit tall, a unit across at most. With
 * the look's numbers left out, the very tuft the grass always was
 */
export function tuftData(shape: MadeShape): TuftData {
	const positions: number[] = []
	const indices: number[] = []
	const normals: number[] = []
	const colors: number[] = []
	const { blades, width, spread } = shape
	for (let i = 0; i < blades; i++) {
		const { ax, az, lean, height } = bladeOf(i, blades, shape.curve)
		const fx = ax * spread * 0.5
		const fz = az * spread * 0.5
		// the foot, two corners across the blade, and the tip leaning out
		const sx = -az * width
		const sz = ax * width
		const base = positions.length / 3
		positions.push(fx + sx, 0, fz + sz, fx - sx, 0, fz - sz, fx + ax * lean, height, fz + az * lean)
		if (shape.normals === 'true') {
			const n = faceNormal(-2 * sx, 0, -2 * sz, ax * lean - sx, height, az * lean - sz)
			for (let k = 0; k < 3; k++) normals.push(n[0], n[1], n[2])
		} else for (let k = 0; k < 3; k++) normals.push(ax * 0.3, 0.9, az * 0.3)
		// darker at the foot: the shade of the grass around it
		colors.push(FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, 1, 1, 1)
		indices.push(base, base + 1, base + 2)
	}
	return vertexData(positions, indices, normals, colors)
}

/**
 * Blades that taper and curve (`blade`), of `parts` parts each: a strip up each blade, narrowing to its tip by `taper`
 * (a point at 1), bending out by `curve` and hanging its tip down by `droop`
 */
export function bladeData(shape: MadeShape, parts: number): TuftData {
	const positions: number[] = []
	const indices: number[] = []
	const normals: number[] = []
	const colors: number[] = []
	const { blades, width, taper, droop, spread } = shape
	for (let i = 0; i < blades; i++) {
		const { ax, az, lean, height } = bladeOf(i, blades, shape.curve)
		const fx = ax * spread * 0.5
		const fz = az * spread * 0.5
		// across the blade, at right angles to the way it leans
		const cx = -az
		const cz = ax
		const point = taper >= 1
		const rows: number[] = []
		for (let row = 0; row <= parts; row++) {
			const t = row / parts
			// out along its lean the more the higher (a curve), up less towards its tip the more it droops
			const out = lean * t * t * (1 + droop)
			const up = height * (t + droop * (t - 2 * t * t))
			const half = width * (1 - taper * t)
			const shade = FOOT_SHADE + (1 - FOOT_SHADE) * t
			// the blade's way up here, for a true normal: the spine's tangent
			const tx = ax * lean * 2 * t * (1 + droop)
			const ty = height * (1 + droop * (1 - 4 * t))
			const tz = az * lean * 2 * t * (1 + droop)
			const n = shape.normals === 'true' ? faceNormal(cx, 0, cz, tx, ty, tz) : [ax * 0.3, 0.9, az * 0.3]
			rows.push(positions.length / 3)
			if (point && row === parts) {
				positions.push(fx + ax * out, up, fz + az * out)
				normals.push(n[0], n[1], n[2])
				colors.push(shade, shade, shade)
				continue
			}
			positions.push(fx + ax * out + cx * half, up, fz + az * out + cz * half, fx + ax * out - cx * half, up, fz + az * out - cz * half)
			normals.push(n[0], n[1], n[2], n[0], n[1], n[2])
			colors.push(shade, shade, shade, shade, shade, shade)
		}
		for (let row = 0; row < parts; row++) {
			const a = rows[row]
			const b = rows[row + 1]
			if (point && row === parts - 1) indices.push(a, a + 1, b)
			else indices.push(a, a + 1, b + 1, a, b + 1, b)
		}
	}
	return vertexData(positions, indices, normals, colors)
}

/**
 * Two or three cards crossed (`cross`), each a unit across and tall, standing on the copy's foot, with a picture on
 * them (the material's)
 */
export function crossData(shape: MadeShape): TuftData {
	const positions: number[] = []
	const indices: number[] = []
	const normals: number[] = []
	const colors: number[] = []
	const uvs: number[] = []
	for (let i = 0; i < shape.cards; i++) {
		const angle = (i / shape.cards) * Math.PI
		const ax = Math.cos(angle) * 0.5
		const az = Math.sin(angle) * 0.5
		const base = positions.length / 3
		positions.push(-ax, 0, -az, ax, 0, az, ax, 1, az, -ax, 1, -az)
		// (the card's picture starts at its top, as a model's does)
		uvs.push(0, 1, 1, 1, 1, 0, 0, 0)
		const n = shape.normals === 'true' ? [-az * 2, 0, ax * 2] : [0, 1, 0]
		for (let k = 0; k < 4; k++) normals.push(n[0], n[1], n[2])
		colors.push(FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, FOOT_SHADE, 1, 1, 1, 1, 1, 1)
		indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
	}
	return vertexData(positions, indices, normals, colors, uvs)
}

function vertexData(positions: number[], indices: number[], normals: number[], colors: number[], uvs?: number[]): TuftData {
	return { positions, indices, normals, colors, uvs }
}

/**
 * A model of the game's as a tuft (`mesh`), from its triangles as they stand in the world: stood on its foot (the
 * middle of its bottom) and made a unit tall, a vertex's shade by how far up it is as the grass's are. None for a
 * model with no triangles or no height
 */
export function modelData(model: {
	positions: ArrayLike<number>
	normals?: ArrayLike<number>
	uvs?: ArrayLike<number>
	indices: ArrayLike<number>
}): TuftData | undefined {
	const { positions, indices, normals, uvs } = model
	if (!positions.length || !indices.length) return undefined
	const count = positions.length / 3
	let minX = Infinity
	let minY = Infinity
	let minZ = Infinity
	let maxX = -Infinity
	let maxY = -Infinity
	let maxZ = -Infinity
	for (let i = 0; i < count; i++) {
		minX = Math.min(minX, positions[i * 3])
		maxX = Math.max(maxX, positions[i * 3])
		minY = Math.min(minY, positions[i * 3 + 1])
		maxY = Math.max(maxY, positions[i * 3 + 1])
		minZ = Math.min(minZ, positions[i * 3 + 2])
		maxZ = Math.max(maxZ, positions[i * 3 + 2])
	}
	const tall = maxY - minY
	if (!(tall > 0)) return undefined
	const cx = (minX + maxX) / 2
	const cz = (minZ + maxZ) / 2
	const out: number[] = []
	const colors: number[] = []
	const turned: number[] = []
	for (let i = 0; i < count; i++) {
		const t = (positions[i * 3 + 1] - minY) / tall
		out.push((positions[i * 3] - cx) / tall, t, (positions[i * 3 + 2] - cz) / tall)
		const shade = FOOT_SHADE + (1 - FOOT_SHADE) * t
		colors.push(shade, shade, shade)
		if (normals) turned.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2])
		else turned.push(0, 1, 0)
	}
	return vertexData(out, Array.from(indices), turned, colors, uvs ? Array.from(uvs) : undefined)
}

/** A shape's levels as one geometry: every level's vertices one after another, and the run of indices each is */
export interface ShapeLevels {
	positions: Float32Array
	normals: Float32Array
	colors: Float32Array
	uvs: Float32Array
	indices: Uint32Array
	/** The first index and how many, near, mid and far */
	runs: [number, number][]
}

/** The tufts of a shape's levels (one, or three: near, mid, far) joined into one geometry's arrays */
export function shapeLevels(levels: readonly TuftData[]): ShapeLevels {
	let vertices = 0
	let triangles = 0
	for (const level of levels) {
		vertices += level.positions.length / 3
		triangles += level.indices.length
	}
	const out: ShapeLevels = {
		positions: new Float32Array(vertices * 3),
		normals: new Float32Array(vertices * 3),
		colors: new Float32Array(vertices * 3),
		uvs: new Float32Array(vertices * 2),
		indices: new Uint32Array(triangles),
		runs: []
	}
	let vertex = 0
	let index = 0
	for (const level of levels) {
		out.positions.set(level.positions, vertex * 3)
		out.normals.set(level.normals, vertex * 3)
		out.colors.set(level.colors, vertex * 3)
		if (level.uvs) out.uvs.set(level.uvs, vertex * 2)
		for (let i = 0; i < level.indices.length; i++) out.indices[index + i] = level.indices[i] + vertex
		out.runs.push([index, level.indices.length])
		vertex += level.positions.length / 3
		index += level.indices.length
	}
	while (out.runs.length < 3) out.runs.push(out.runs[out.runs.length - 1])
	return out
}

/** A shape's tuft at a level (0 near, 1 mid, 2 far) */
export function tuftOf(shape: MadeShape, level: number): TuftData {
	return shape.kind === 'blade' ? bladeData(shape, shape.segments[level]) : shape.kind === 'cross' ? crossData(shape) : tuftData(shape)
}

/**
 * A number of 0 to 1 from two whole numbers and a seed: the same on every machine (whole-number arithmetic alone)
 */
export function latticeHash(x: number, z: number, seed: number): number {
	let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	h ^= h >>> 16
	return (h >>> 0) / 4294967296
}

/**
 * Smooth noise of 0 to 1 over the ground, in patches about `scale` cells across: value noise of two octaves, the second
 * finer and fainter, so that the patches have ragged edges. The same for the same point, scale and seed on every machine
 */
export function foliageNoise(x: number, z: number, scale: number, seed: number): number {
	let sum = 0
	let s = Math.max(scale, 0.01)
	for (let octave = 0; octave < 2; octave++) {
		const fx = x / s
		const fz = z / s
		const ix = Math.floor(fx)
		const iz = Math.floor(fz)
		const tx = fx - ix
		const tz = fz - iz
		const sx = tx * tx * (3 - 2 * tx)
		const sz = tz * tz * (3 - 2 * tz)
		const salt = seed + octave * 101
		const a = latticeHash(ix, iz, salt)
		const b = latticeHash(ix + 1, iz, salt)
		const c = latticeHash(ix, iz + 1, salt)
		const d = latticeHash(ix + 1, iz + 1, salt)
		sum += (a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz) * (octave ? 0.3 : 0.7)
		s /= 2.5
	}
	return sum
}
