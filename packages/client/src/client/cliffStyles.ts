import type { PatternParamDef } from './groundTextures'

/*
 * The shapes of the walls of cliffs (LK16): a style says how far each point of a wall is pushed out of it or into it, as
 * a pattern says how light each point of a ground's picture is (`PatternDef`). Built in: rough, strata, columns,
 * boulders, eroded; a game adds its own (`GameView.ground.cliffStyles`, `defineCliffStyle`), and the Ground editor gives
 * each style's parameters as sliders. And the rocks laid along the walls (`rockShape`): lumps of a sphere, made once
 */

/**
 * Noise in three dimensions to shape a wall with (`CliffStyleDef.push`): by where a point is in the world, so that the
 * walls of two cells meet. Each is the same for the same seed and salt
 *
 * @beta
 */
export interface CliffNoise {
	/** The seed the noise was made from; the same seed and salt give the same values */
	readonly seed: number
	/** A smooth noise, 0..1, about a cell across at a frequency of 1 */
	value(x: number, y: number, z: number, salt?: number): number
	/** Several, each twice as fine and half as strong: what looks like rock and not like a pattern. 0..1 */
	layered(x: number, y: number, z: number, octaves?: number, salt?: number): number
	/** Several, each folded about its middle: sharp ridges, the lines of cracks and gullies. 0..1, 1 on a ridge */
	ridged(x: number, y: number, z: number, octaves?: number, salt?: number): number
	/**
	 * Cells about points scattered through space, a cell apart at a frequency of 1 (Worley noise): how far a point is
	 * from its cell's middle (`near`), from the border with the next (`edge`), and a number of its cell (`cell`, 0..1)
	 */
	worley(x: number, y: number, z: number, salt?: number): { near: number; edge: number; cell: number }
	/** A number of its own for each whole number, 0..1 */
	random(index: number, salt?: number): number
}

/**
 * Where a point of a wall is, for a style: in the world (`x`, `y` up, `z`), and how far up the wall (`up`, 0 at its
 * foot and 1 on its lip)
 *
 * @beta
 */
export interface WallPoint {
	/** The point's x position in world cells */
	x: number
	/** The point's height in the world, y up */
	y: number
	/** The point's z position in world cells */
	z: number
	/** How far up the wall the point is: 0 at its foot, 1 on its lip */
	up: number
}

/**
 * A style of the walls of cliffs (`defineCliffStyle`): its name and parameters (each a slider of the Ground editor, and
 * a field of `CliffShape.params`), and how far a point of a wall is pushed out of it, about -1..1 (times the shape's
 * `depth`): out where it is more, in where less. It is let off at the foot and the lip by itself, so that the wall
 * meets the ground
 *
 * @beta
 */
export interface CliffStyleDef {
	/** The style's name, as the Ground editor lists it and `CliffShape` refers to it */
	name: string
	/** A sentence on what the style looks like, for the editor */
	description?: string
	/** The style's parameters by name; each is a slider of the Ground editor and a field of `CliffShape.params` */
	params?: Record<string, PatternParamDef>
	/** Gives the function that pushes a point of a wall out of (positive) or into (negative) the wall, about -1..1, for these params and noise */
	push(params: Readonly<Record<string, number>>, noise: CliffNoise): (at: WallPoint) => number
}

/**
 * Typed help for writing a style of cliffs
 *
 * @beta
 */
export const defineCliffStyle = (def: CliffStyleDef): CliffStyleDef => def

function hash3(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 1103515245) ^ Math.imul(z, 668265263) ^ Math.imul(seed + 1, 2147483647)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const fade = (t: number) => t * t * (3 - 2 * t)

/**
 * The noise a style is written with, for a seed
 *
 * @beta
 */
export function cliffNoise(seed = 1): CliffNoise {
	const value = (x: number, y: number, z: number, salt = 0) => {
		const ix = Math.floor(x)
		const iy = Math.floor(y)
		const iz = Math.floor(z)
		const fx = fade(x - ix)
		const fy = fade(y - iy)
		const fz = fade(z - iz)
		const s = seed * 31 + salt
		const corner = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz, s)
		const x00 = corner(0, 0, 0) + (corner(1, 0, 0) - corner(0, 0, 0)) * fx
		const x10 = corner(0, 1, 0) + (corner(1, 1, 0) - corner(0, 1, 0)) * fx
		const x01 = corner(0, 0, 1) + (corner(1, 0, 1) - corner(0, 0, 1)) * fx
		const x11 = corner(0, 1, 1) + (corner(1, 1, 1) - corner(0, 1, 1)) * fx
		const y0 = x00 + (x10 - x00) * fy
		const y1 = x01 + (x11 - x01) * fy
		return y0 + (y1 - y0) * fz
	}
	const octaves =
		(fold: boolean) =>
		(x: number, y: number, z: number, count = 3, salt = 0) => {
			let sum = 0
			let weight = 0
			let strength = 1
			let frequency = 1
			for (let i = 0; i < count; i++) {
				const n = value(x * frequency, y * frequency, z * frequency, salt + i * 7)
				sum += (fold ? 1 - Math.abs(n * 2 - 1) : n) * strength
				weight += strength
				strength /= 2
				frequency *= 2
			}
			return sum / weight
		}
	const found = { near: 0, edge: 0, cell: 0 }
	const worley = (x: number, y: number, z: number, salt = 0) => {
		const ix = Math.floor(x)
		const iy = Math.floor(y)
		const iz = Math.floor(z)
		const s = seed * 31 + salt
		let first = Infinity
		let second = Infinity
		let cell = 0
		for (let dz = -1; dz <= 1; dz++)
			for (let dy = -1; dy <= 1; dy++)
				for (let dx = -1; dx <= 1; dx++) {
					const cx = ix + dx
					const cy = iy + dy
					const cz = iz + dz
					const px = cx + hash3(cx, cy, cz, s)
					const py = cy + hash3(cx, cy, cz, s + 1)
					const pz = cz + hash3(cx, cy, cz, s + 2)
					const d = Math.hypot(x - px, y - py, z - pz)
					if (d < first) {
						second = first
						first = d
						cell = hash3(cx, cy, cz, s + 3)
					} else if (d < second) second = d
				}
		found.near = first
		found.edge = (second - first) / 2
		found.cell = cell
		return found
	}
	return {
		seed,
		value,
		layered: octaves(false),
		ridged: octaves(true),
		worley,
		random: (index, salt = 0) => hash3(index, 0, 0, seed * 31 + salt + 101)
	}
}

/** A parameter of a style: a slider */
const param = (name: string, min: number, max: number, value: number, description?: string): PatternParamDef => ({
	name,
	min,
	max,
	default: value,
	...(description && { description })
})

/**
 * The client's styles of cliffs, by id: `rough` (the default: rock bumped all over), `strata` (shelves of rock laid one
 * on another, each standing out its own way), `columns` (upright columns, as basalt cools), `boulders` (round blocks
 * piled), `eroded` (gullies run down by rain). A game's of the same id take their place (`GameView.ground.cliffStyles`)
 *
 * @beta
 */
export const CLIFF_STYLES: Readonly<Record<string, CliffStyleDef>> = {
	rough: defineCliffStyle({
		name: 'Rough',
		description: 'Rock bumped all over, bigger bumps and smaller',
		params: { size: param('Size', 0.3, 4, 1.2, 'How big the bumps are, in cells') },
		push:
			({ size }, noise) =>
			({ x, y, z }) =>
				noise.layered(x / size, y / size, z / size, 3) * 2 - 1
	}),
	strata: defineCliffStyle({
		name: 'Strata',
		description: 'Shelves of rock laid one on another, each standing out of the wall its own way',
		params: {
			thickness: param('Thickness', 0.2, 2, 0.6, 'How high each shelf is'),
			jag: param('Jagged', 0, 1, 0.35, 'How rough each shelf’s face is')
		},
		push:
			({ thickness, jag }, noise) =>
			({ x, y, z }) => {
				const layer = Math.floor(y / thickness)
				const within = y / thickness - layer
				// each shelf its own way out, its top edge rounded off
				const shelf = noise.random(layer) * 2 - 1
				const lip = Math.min(within * 6, 1)
				return shelf * 0.8 * lip + (noise.layered(x * 1.5, y * 4, z * 1.5, 2, 5) - 0.5) * jag * 2
			}
	}),
	columns: defineCliffStyle({
		name: 'Columns',
		description: 'Upright columns of rock side by side, as basalt cools: each standing out its own way',
		params: {
			width: param('Width', 0.3, 3, 0.9, 'How wide a column is, in cells'),
			seams: param('Seams', 0, 1, 0.6, 'How deep the seams between them are')
		},
		push:
			({ width, seams }, noise) =>
			({ x, y, z }) => {
				// cells in the ground's plane only: they run straight up the wall
				const cell = noise.worley(x / width, 0, z / width)
				const seam = Math.min(cell.edge * 4, 1)
				return (cell.cell * 2 - 1) * 0.6 + (seam - 1) * seams + (noise.value(x, y * 0.5, z, 9) - 0.5) * 0.2
			}
	}),
	boulders: defineCliffStyle({
		name: 'Boulders',
		description: 'Round blocks of rock piled in the wall',
		params: { size: param('Size', 0.3, 3, 1, 'How big a boulder is, in cells') },
		push:
			({ size }, noise) =>
			({ x, y, z }) => {
				const block = noise.worley(x / size, y / size, z / size)
				return 1 - Math.min(block.near * 1.6, 1.6)
			}
	}),
	eroded: defineCliffStyle({
		name: 'Eroded',
		description: 'Gullies run down the wall by rain, sharp ridges between',
		params: {
			width: param('Width', 0.3, 3, 1, 'How far apart the gullies are, in cells'),
			length: param('Length', 1, 8, 4, 'How long they run down the wall: more is straighter')
		},
		push:
			({ width, length }, noise) =>
			({ x, y, z }) =>
				noise.ridged(x / width, y / (width * length), z / width, 3) * 2 - 1.2
	})
}

/**
 * The styles there are, the game's first, by id: those the Ground editor offers
 *
 * @beta
 */
export function cliffStyleDefs(own?: Readonly<Record<string, CliffStyleDef>>): { id: string; def: CliffStyleDef }[] {
	const all = { ...CLIFF_STYLES, ...own }
	return [...Object.keys(own ?? {}), ...Object.keys(CLIFF_STYLES).filter((id) => !own?.[id])].map((id) => ({ id, def: all[id] }))
}

/**
 * A style's push for its parameters (each at its default where not given) and a seed: the client's `rough` for a style
 * there is not
 *
 * @beta
 */
export function cliffPush(
	style: string | undefined,
	params: Readonly<Record<string, number>> | undefined,
	seed: number,
	own?: Readonly<Record<string, CliffStyleDef>>
): (at: WallPoint) => number {
	const def = own?.[style ?? ''] ?? CLIFF_STYLES[style ?? ''] ?? CLIFF_STYLES.rough
	const values: Record<string, number> = {}
	for (const [id, each] of Object.entries(def.params ?? {})) values[id] = params?.[id] ?? each.default
	return def.push(values, cliffNoise(seed))
}

/**
 * A rock: a sphere of `20 × 4^subdivisions` triangles bumped by a noise (`lumpiness`, 0..1), its bottom flattened, a
 * unit across: its corners, which way each faces, and its triangles (wound as Babylon takes them to face out)
 *
 * @beta
 */
export function rockShape(
	seed: number,
	lumpiness = 0.35,
	subdivisions = 2
): { positions: Float32Array; normals: Float32Array; indices: Uint32Array } {
	// an icosahedron, each triangle cut into four, again and again, its new corners pushed out onto the sphere
	const t = (1 + Math.sqrt(5)) / 2
	const corners: number[][] = [
		[-1, t, 0],
		[1, t, 0],
		[-1, -t, 0],
		[1, -t, 0],
		[0, -1, t],
		[0, 1, t],
		[0, -1, -t],
		[0, 1, -t],
		[t, 0, -1],
		[t, 0, 1],
		[-t, 0, -1],
		[-t, 0, 1]
	].map(([x, y, z]) => {
		const l = Math.hypot(x, y, z)
		return [x / l, y / l, z / l]
	})
	let faces = [
		[0, 11, 5],
		[0, 5, 1],
		[0, 1, 7],
		[0, 7, 10],
		[0, 10, 11],
		[1, 5, 9],
		[5, 11, 4],
		[11, 10, 2],
		[10, 7, 6],
		[7, 1, 8],
		[3, 9, 4],
		[3, 4, 2],
		[3, 2, 6],
		[3, 6, 8],
		[3, 8, 9],
		[4, 9, 5],
		[2, 4, 11],
		[6, 2, 10],
		[8, 6, 7],
		[9, 8, 1]
	]
	for (let s = 0; s < subdivisions; s++) {
		const middles = new Map<string, number>()
		const middle = (a: number, b: number) => {
			const key = a < b ? `${a}:${b}` : `${b}:${a}`
			let at = middles.get(key)
			if (at === undefined) {
				const [x, y, z] = corners[a].map((v, i) => (v + corners[b][i]) / 2)
				const l = Math.hypot(x, y, z)
				at = corners.push([x / l, y / l, z / l]) - 1
				middles.set(key, at)
			}
			return at
		}
		faces = faces.flatMap(([a, b, c]) => {
			const ab = middle(a, b)
			const bc = middle(b, c)
			const ca = middle(c, a)
			return [
				[a, ab, ca],
				[b, bc, ab],
				[c, ca, bc],
				[ab, bc, ca]
			]
		})
	}
	const noise = cliffNoise(seed)
	// squashed a little, and of no two the same proportions
	const stretch = [0.8 + noise.random(1) * 0.5, 0.75 + noise.random(2) * 0.4, 0.8 + noise.random(3) * 0.5]
	const positions = new Float32Array(corners.length * 3)
	corners.forEach(([x, y, z], i) => {
		const bump = 1 + (noise.layered(x * 1.6 + 3, y * 1.6, z * 1.6, 3) - 0.5) * 2 * lumpiness
		positions[i * 3] = x * bump * stretch[0] * 0.5
		// what is under the middle sits flat
		positions[i * 3 + 1] = Math.max(y * bump * stretch[1] * 0.5, -0.15)
		positions[i * 3 + 2] = z * bump * stretch[2] * 0.5
	})
	// the triangles, the way Babylon takes their faces to look out (`VertexData.ComputeNormals`)
	const indices = Uint32Array.from(faces.flatMap(([a, b, c]) => [a, c, b]))
	const normals = new Float32Array(positions.length)
	for (let f = 0; f < indices.length; f += 3) {
		const [a, b, c] = [indices[f], indices[f + 1], indices[f + 2]]
		const ux = positions[a * 3] - positions[b * 3]
		const uy = positions[a * 3 + 1] - positions[b * 3 + 1]
		const uz = positions[a * 3 + 2] - positions[b * 3 + 2]
		const vx = positions[c * 3] - positions[b * 3]
		const vy = positions[c * 3 + 1] - positions[b * 3 + 1]
		const vz = positions[c * 3 + 2] - positions[b * 3 + 2]
		const nx = uy * vz - uz * vy
		const ny = uz * vx - ux * vz
		const nz = ux * vy - uy * vx
		for (const v of [a, b, c]) {
			normals[v * 3] += nx
			normals[v * 3 + 1] += ny
			normals[v * 3 + 2] += nz
		}
	}
	for (let v = 0; v < normals.length; v += 3) {
		const l = Math.hypot(normals[v], normals[v + 1], normals[v + 2]) || 1
		normals[v] /= l
		normals[v + 1] /= l
		normals[v + 2] /= l
	}
	return { positions, normals, indices }
}
