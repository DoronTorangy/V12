import type { Terrain } from '@v12-engine/engine'
import { CLIFF_RISE, cliffUp } from './groundCliffs'
import { cliffNoise, cliffPush, type CliffStyleDef } from './cliffStyles'

/**
 * How the walls of cliffs are shaped (`GameView.ground.cliffShape`, LK11): a cell of a wall (`cliffCells`) drawn finer
 * than the grid, its wall curved from the foot to the lip, pushed out and in by a noise, its corners rounded. Only what
 * is drawn: the heights the rules stand on (`Terrain.heightAt`), navigation and picks keep the grid. Left out, a wall is
 * the grid's two triangles a cell
 *
 * @beta
 */
export interface CliffShape {
	/** How many pieces a cell of a wall is cut into each way, 2 to 8: `CLIFF_DETAIL` (4) when left out */
	detail?: number
	/**
	 * How far the style pushes the wall out and in halfway up, in cells (`depth`): `CLIFF_ROUGHNESS` (0.18) when left out;
	 * 0 smooth
	 */
	roughness?: number
	/** Whether the corners of cliffs are rounded (an outer corner a quarter of a circle, an inner one too): yes when left out */
	round?: boolean
	/**
	 * The style of the walls, by id (`CliffStyleDef`): the client's `rough`, `strata`, `columns`, `boulders`, `eroded`, or
	 * a game's own (`GameView.ground.cliffStyles`). `rough` when left out
	 */
	style?: string
	/** The style's parameters, by id: each at its default where left out */
	params?: Record<string, number>
	/** What the style's noise is made from: another seed, other rocks. 1 when left out */
	seed?: number
	/** Rocks laid along the walls (`CliffRocks`): none when left out or `false` */
	rocks?: CliffRocks | false
}

/**
 * A map's shape of its cliffs (`MapCliff.shape`) over the game's (`GameView.ground.cliffShape`), field by field: the
 * game's parameters kept only for the style they are of, the rocks the map's where it says. `false` from the map: the
 * walls drawn the grid's way there. None where neither says one
 *
 * @beta
 */
export function cliffShapeOver(game: CliffShape | undefined, map: CliffShape | false | undefined): CliffShape | undefined {
	if (map === false) return undefined
	if (!map) return game
	const sameStyle = (map.style ?? game?.style) === game?.style
	const params = { ...(sameStyle ? game?.params : undefined), ...map.params }
	return {
		...game,
		...map,
		...(Object.keys(params).length ? { params } : { params: undefined }),
		rocks: map.rocks !== undefined ? map.rocks : game?.rocks
	}
}

/**
 * The map's layer of cells (`GameMap.cells`) whose values say which of the map's looks of the walls of cliffs
 * (`MapCliff.looks`) the walls of a cell take: 0 none, the map's or its top tile's
 *
 * @beta
 */
export const CLIFF_LOOKS_LAYER = 'cliffLooks'

/**
 * The walls of a part shaped each its own way (`cliffPieces`): the shapes, and which a cell of wall takes. Where two
 * cells side by side take two, the wall between their middles is pushed by both, more by the nearer
 *
 * @beta
 */
export interface CliffSlots {
	/** The shapes, each over the walls of the cells that take it; `undefined` smooth, with no rocks */
	shapes: readonly (CliffShape | undefined)[]
	/** Which of `shapes` a cell of wall takes, by its index */
	of: (cell: number) => number
}

/**
 * Rocks laid along the walls of cliffs (`CliffShape.rocks`): lumps of rock of a few shapes (`variants`), each drawn as
 * copies, set into the wall at its foot, up its face, or both
 *
 * @beta
 */
export interface CliffRocks {
	/** How many to a cell of a wall, on average: 0.6 when left out */
	density?: number
	/** How big, the least and the most, in cells: 0.25 to 0.7 when left out */
	size?: [number, number]
	/** How lumpy, 0..1: 0.35 when left out */
	lumpiness?: number
	/** How many shapes of rock there are, 1 to 8: 4 when left out */
	variants?: number
	/** Where on the wall: at its foot, up its face, or both (`both` when left out) */
	where?: 'foot' | 'wall' | 'both'
}

/**
 * How many pieces a cell of a wall is cut into each way, where its shape says none (`CliffShape.detail`)
 *
 * @beta
 */
export const CLIFF_DETAIL = 4
/**
 * How far a wall is pushed out and in halfway up, in cells, where its shape says none (`CliffShape.roughness`)
 *
 * @beta
 */
export const CLIFF_ROUGHNESS = 0.18

/**
 * A shape's numbers, each as it is used: its detail a whole number from 2 to 8
 *
 * @beta
 */
export function cliffShapeOf(shape: CliffShape): { detail: number; roughness: number; round: boolean; seed: number } {
	const detail = Math.round(shape.detail ?? CLIFF_DETAIL)
	return {
		detail: Math.min(Math.max(Number.isFinite(detail) ? detail : CLIFF_DETAIL, 2), 8),
		roughness: Math.max(shape.roughness ?? CLIFF_ROUGHNESS, 0),
		round: shape.round ?? true,
		seed: Math.round(shape.seed ?? 1)
	}
}

/**
 * The walls of cliffs of a part of the ground, shaped (`CliffShape`): a mesh's buffers, each cell of a wall its own
 * vertices (`detail + 1` a side). Where two walls meet, their vertices on the edge are at the very same places with
 * the same normals, worked out of the edge alone; where a wall meets ground that is no wall, its edge is the grid's
 * straight line, as the ground's triangles there have it. `cliff` is, a vertex, how far up the wall it is (0 at the
 * foot, 1 on the lip) and the middle of its cell, which the shader paints the wall by
 *
 * @beta
 */
export interface CliffPieces {
	/** XYZ a vertex, in the world's cells */
	positions: Float32Array
	/** Which way a vertex faces, the same for a vertex in two cells */
	normals: Float32Array
	/** RGBA a vertex, the ground's own colours (`colors` given) between the corners of its cell */
	colors: Float32Array
	/** UV a vertex, as the ground's are laid (a sixth of a cell) */
	uvs: Float32Array
	/** A vertex's height up the wall, and its cell's middle in x and z */
	cliff: Float32Array
	/** Three vertices a triangle, wound as the ground's */
	indices: Uint32Array
	/** The cells drawn, by index, in the order of their vertices: `(detail + 1)²` each */
	cells: Uint32Array
}

/** Floats a vertex of a cell being worked out: x, y, z, how far up the wall, and how much the style may push it */
const STRIDE = 5

/**
 * The walls of cliffs in the cells `x0` up to `x1` and `z0` up to `z1` (not included), shaped: `walls` the cells' walls
 * (`cliffCells`), `colors` the ground's colours a vertex of the grid (RGBA). `flipped` when the ground's triangles are
 * wound the other way (`TerrainView.update`: the engine took the other side for up). Each cell is shaped plain (the
 * curve up, the corners rounded), then pushed along its normals by the style (`CliffShape.style`, of the client's or
 * of `styles`); the cells two round the part are worked out too, so that the walls of two parts meet as one, their
 * normals the same. With `slots`, each cell of wall is pushed by its own shape's style, depth and seed, blended with
 * its neighbours' over a cell (`shape` gives the detail and the corners of all of them)
 *
 * @beta
 */
export function cliffPieces(
	terrain: Terrain,
	walls: Uint8Array,
	colors: Float32Array,
	area: { x0: number; z0: number; x1: number; z1: number },
	shape: CliffShape = {},
	flipped = false,
	styles?: Readonly<Record<string, CliffStyleDef>>,
	slots?: CliffSlots
): CliffPieces {
	const { detail: n, round } = cliffShapeOf(shape)
	const { width, depth } = terrain
	const x0 = Math.max(area.x0, 0)
	const z0 = Math.max(area.z0, 0)
	const x1 = Math.min(area.x1, width)
	const z1 = Math.min(area.z1, depth)
	const isWall = (cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < width && cz < depth && walls[cz * width + cx] > 0
	// the cells drawn; those a cell round them, pushed so that the rim's normals are whole; and those two round, whose
	// first normals the pushing goes by
	const drawn: number[] = []
	const pushed: number[] = []
	const lit: number[] = []
	for (let cz = Math.max(z0 - 2, 0); cz < Math.min(z1 + 2, depth); cz++) {
		for (let cx = Math.max(x0 - 2, 0); cx < Math.min(x1 + 2, width); cx++) {
			if (!isWall(cx, cz)) continue
			const c = cz * width + cx
			lit.push(c)
			if (cx >= x0 - 1 && cx < x1 + 1 && cz >= z0 - 1 && cz < z1 + 1) pushed.push(c)
			if (cx >= x0 && cx < x1 && cz >= z0 && cz < z1) drawn.push(c)
		}
	}
	const side = n + 1
	const per = side * side
	// the triangles of a cell's pieces, by its own vertices, wound as the ground's (`Terrain.buildMesh`)
	const triangles = new Uint16Array(n * n * 6)
	for (let j = 0, t = 0; j < n; j++)
		for (let i = 0; i < n; i++) for (const v of trianglesOf(j * side + i, side, flipped)) triangles.set(v, (t += 3) - 3)
	// the normals, summed by a vertex's place on a lattice `n` times finer than the grid over the cells lit: shared by
	// the cells it is in
	const lx0 = Math.max(x0 - 2, 0)
	const lz0 = Math.max(z0 - 2, 0)
	const latticeX = (Math.min(x1 + 2, width) - lx0) * n + 1
	const latticeSize = latticeX * ((Math.min(z1 + 2, depth) - lz0) * n + 1) * 3
	const keyOf = (cx: number, cz: number, v: number) => ((cz - lz0) * n + Math.floor(v / side)) * latticeX + (cx - lx0) * n + (v % side)
	const sum = (cells: readonly number[], sums: Float64Array) => {
		for (const c of cells) {
			const cell = shaped.get(c)!
			const cx = c % width
			const cz = Math.floor(c / width)
			for (let t = 0; t < triangles.length; t += 3) {
				const p = triangles[t]
				const q = triangles[t + 1]
				const r = triangles[t + 2]
				const ax = cell[p * STRIDE]
				const ay = cell[p * STRIDE + 1]
				const az = cell[p * STRIDE + 2]
				const ux = cell[q * STRIDE] - ax
				const uy = cell[q * STRIDE + 1] - ay
				const uz = cell[q * STRIDE + 2] - az
				const vx = cell[r * STRIDE] - ax
				const vy = cell[r * STRIDE + 1] - ay
				const vz = cell[r * STRIDE + 2] - az
				// the face's normal, as long as the triangle is large, the way the ground's are summed: as Babylon takes it of
				// a triangle's winding (`VertexData.ComputeNormals`), facing the way the ground's do
				const nx = vy * uz - vz * uy
				const ny = vz * ux - vx * uz
				const nz = vx * uy - vy * ux
				for (let k = 0; k < 3; k++) {
					const key = keyOf(cx, cz, triangles[t + k]) * 3
					sums[key] += nx
					sums[key + 1] += ny
					sums[key + 2] += nz
				}
			}
		}
		return sums
	}
	// each cell shaped plain, once
	const shaped = new Map<number, Float32Array>()
	for (const c of lit) {
		const cell = new Float32Array(per * STRIDE)
		shapeOne(terrain, walls, c % width, Math.floor(c / width), n, round, isWall, cell)
		shaped.set(c, cell)
	}
	// pushed along the plain wall's normals by the style, by where each point is in the world: the same on both sides
	// of an edge two cells share. Each shape's push by how deep it is, made once
	const shapes = slots?.shapes ?? [shape]
	const pushes = shapes.map((each) => {
		const deep = each ? cliffShapeOf(each).roughness : 0
		return deep > 0 ? { deep, push: cliffPush(each!.style, each!.params, cliffShapeOf(each!).seed, styles) } : undefined
	})
	if (pushes.some(Boolean)) {
		const slotOf = (c: number) => (slots ? slots.of(c) : 0)
		const plain = sum(lit, new Float64Array(latticeSize))
		const at = { x: 0, y: 0, z: 0, up: 0 }
		/** How far a point is pushed: the shapes of the cells of wall whose middles are round it, each by how near */
		const out = (cx: number, cz: number, own: number): number => {
			const one = pushes[own]
			// the four cells whose middles are round the point
			const fx = at.x - 0.5
			const fz = at.z - 0.5
			const ix = Math.floor(fx)
			const iz = Math.floor(fz)
			const tx = fx - ix
			const tz = fz - iz
			let same = true
			let total = 0
			let sumOut = 0
			for (let k = 0; k < 4; k++) {
				const nx = ix + (k & 1)
				const nz = iz + (k >> 1)
				if (!isWall(nx, nz)) continue
				const weight = (k & 1 ? tx : 1 - tx) * (k >> 1 ? tz : 1 - tz)
				if (weight <= 0) continue
				const slot = nx === cx && nz === cz ? own : slotOf(nz * width + nx)
				if (slot !== own) same = false
				const each = pushes[slot]
				total += weight
				if (each) sumOut += weight * each.deep * each.push(at)
			}
			if (same || total <= 0) return one ? one.deep * one.push(at) : 0
			return sumOut / total
		}
		for (const c of pushed) {
			const cell = shaped.get(c)!
			const cx = c % width
			const cz = Math.floor(c / width)
			const own = slotOf(c)
			for (let v = 0; v < per; v++) {
				const weight = cell[v * STRIDE + 4]
				if (weight <= 0) continue
				const key = keyOf(cx, cz, v) * 3
				const length = Math.hypot(plain[key], plain[key + 1], plain[key + 2]) || 1
				at.x = cell[v * STRIDE]
				at.y = cell[v * STRIDE + 1]
				at.z = cell[v * STRIDE + 2]
				at.up = cell[v * STRIDE + 3]
				const nx = plain[key] / length
				const ny = plain[key + 1] / length
				const nz = plain[key + 2] / length
				let by = weight * out(cx, cz, own)
				// kept over the cells of walls: never out over ground that is walked on, nor into the top's. By where the point
				// is alone, so the same on both sides of an edge
				const inside = (t: number) => isWall(Math.floor(at.x + nx * by * t), Math.floor(at.z + nz * by * t))
				if (by !== 0 && !inside(1)) {
					let lo = 0
					let hi = 1
					for (let k = 0; k < 8; k++) {
						const mid = (lo + hi) / 2
						if (inside(mid)) lo = mid
						else hi = mid
					}
					by *= inside(lo) ? lo : 0
				}
				cell[v * STRIDE] += nx * by
				cell[v * STRIDE + 1] += ny * by
				cell[v * STRIDE + 2] += nz * by
			}
		}
	}
	const sums = sum(pushed, new Float64Array(latticeSize))
	const count = drawn.length * per
	const pieces: CliffPieces = {
		positions: new Float32Array(count * 3),
		normals: new Float32Array(count * 3),
		colors: new Float32Array(count * 4),
		uvs: new Float32Array(count * 2),
		cliff: new Float32Array(count * 3),
		indices: new Uint32Array(drawn.length * triangles.length),
		cells: Uint32Array.from(drawn)
	}
	const { positions, normals, uvs, cliff, indices } = pieces
	const { vertsX } = terrain
	drawn.forEach((c, k) => {
		const cell = shaped.get(c)!
		const cx = c % width
		const cz = Math.floor(c / width)
		const first = k * per
		const corner = cz * vertsX + cx
		for (let v = 0; v < per; v++) {
			const at = first + v
			const x = cell[v * STRIDE]
			const z = cell[v * STRIDE + 2]
			positions[at * 3] = x
			positions[at * 3 + 1] = cell[v * STRIDE + 1]
			positions[at * 3 + 2] = z
			const key = keyOf(cx, cz, v) * 3
			const length = Math.hypot(sums[key], sums[key + 1], sums[key + 2]) || 1
			normals[at * 3] = sums[key] / length
			normals[at * 3 + 1] = sums[key + 1] / length
			normals[at * 3 + 2] = sums[key + 2] / length
			// the colour of the ground between the cell's corners, where the vertex was on the grid
			const fx = (v % side) / n
			const fz = Math.floor(v / side) / n
			const w0 = (1 - fx) * (1 - fz)
			const w1 = fx * (1 - fz)
			const w2 = (1 - fx) * fz
			const w3 = fx * fz
			for (let ch = 0; ch < 4; ch++)
				pieces.colors[at * 4 + ch] =
					colors[corner * 4 + ch] * w0 +
					colors[(corner + 1) * 4 + ch] * w1 +
					colors[(corner + vertsX) * 4 + ch] * w2 +
					colors[(corner + vertsX + 1) * 4 + ch] * w3
			uvs[at * 2] = x / 6
			uvs[at * 2 + 1] = z / 6
			cliff[at * 3] = cell[v * STRIDE + 3]
			cliff[at * 3 + 1] = cx + 0.5
			cliff[at * 3 + 2] = cz + 0.5
		}
		for (let t = 0; t < triangles.length; t++) indices[k * triangles.length + t] = first + triangles[t]
	})
	return pieces
}

/**
 * A rock laid on a wall (`cliffRocks`): which of the shapes, where its middle is, how big, turned about the up (`yaw`)
 * and tipped (`tilt`), its colour (the ground's there), and the cell of the wall it is on
 *
 * @beta
 */
export interface CliffRock {
	/** Which of the cliff's rock shapes it is */
	variant: number
	/** Its middle's x position, in world units */
	x: number
	/** Its middle's height in world units */
	y: number
	/** Its middle's z position, in world units */
	z: number
	/** How big it is, in world units */
	size: number
	/** Turned about the up axis, in radians */
	yaw: number
	/** Tipped over, in radians */
	tilt: number
	/** Its colour as red, green, blue and alpha, 0..1 */
	color: [number, number, number, number]
	/** The cell of the wall it is on, as an index */
	cell: number
}

/**
 * The rocks of the walls of a part (`CliffShape.rocks`), on the walls as `cliffPieces` shaped them: so many a cell (by
 * `density`, a cell's own chance for the part of one), each on a point of its cell's wall in the band `where` says,
 * set into it a little, of a size and a turn of its own. The same walls and seed give the same rocks. With `keep`, on
 * the cells it keeps alone (those of one look, `CliffSlots`). With `inside` (whether a point is over a cell of wall), the
 * middle of each is over the walls' cells: moved into the wall where it was out over the ground at its foot
 *
 * @beta
 */
export function cliffRocks(
	pieces: CliffPieces,
	detail: number,
	rocks: CliffRocks,
	seed = 1,
	keep?: (cell: number) => boolean,
	inside?: (x: number, z: number) => boolean
): CliffRock[] {
	const density = Math.max(rocks.density ?? 0.6, 0)
	const [least, most] = rocks.size ?? [0.25, 0.7]
	const variants = Math.min(Math.max(Math.round(rocks.variants ?? 4), 1), 8)
	const band = rocks.where === 'foot' ? [0.02, 0.3] : rocks.where === 'wall' ? [0.25, 0.85] : [0.02, 0.85]
	const side = Math.min(Math.max(Math.round(detail), 2), 8) + 1
	const per = side * side
	const noise = cliffNoise(seed)
	const out: CliffRock[] = []
	pieces.cells.forEach((cell, k) => {
		if (keep && !keep(cell)) return
		const first = k * per
		// the vertices of its wall in the band
		const candidates: number[] = []
		for (let v = 0; v < per; v++) {
			const up = pieces.cliff[(first + v) * 3]
			if (up >= band[0] && up <= band[1]) candidates.push(first + v)
		}
		if (!candidates.length) return
		const whole = Math.floor(density)
		const count = whole + (noise.random(cell, 1) < density - whole ? 1 : 0)
		for (let r = 0; r < count; r++) {
			const pick = (salt: number) => noise.random(cell * 8 + r, salt)
			const at = candidates[Math.min(Math.floor(pick(2) * candidates.length), candidates.length - 1)]
			const size = least + (most - least) * pick(3)
			const p = pieces.positions
			const n = pieces.normals
			// set into the wall: a third of it out
			const into = size * 0.15
			let x = p[at * 3] + n[at * 3] * into
			let z = p[at * 3 + 2] + n[at * 3 + 2] * into
			if (inside && !inside(x, z)) {
				// back into the wall, against which way it faces, as far as it has to
				const across = Math.hypot(n[at * 3], n[at * 3 + 2]) || 1
				for (let k = 0; k < 8 && !inside(x, z); k++) {
					x -= (n[at * 3] / across) * 0.08
					z -= (n[at * 3 + 2] / across) * 0.08
				}
				if (!inside(x, z)) continue
			}
			out.push({
				variant: Math.min(Math.floor(pick(4) * variants), variants - 1),
				x,
				y: p[at * 3 + 1] + n[at * 3 + 1] * into - size * 0.1,
				z,
				size,
				yaw: pick(5) * Math.PI * 2,
				tilt: (pick(6) - 0.5) * 0.6,
				color: [pieces.colors[at * 4], pieces.colors[at * 4 + 1], pieces.colors[at * 4 + 2], 1],
				cell
			})
		}
	})
	return out
}

/** The two triangles of a piece of a cell whose first vertex is `a`, wound as the ground's are (`Terrain.buildMesh`) */
function trianglesOf(a: number, side: number, flipped: boolean): [number, number, number][] {
	const b = a + 1
	const c = a + side
	const d = c + 1
	return flipped
		? [
				[a, b, c],
				[b, d, c]
			]
		: [
				[a, c, b],
				[b, c, d]
			]
}

/** A wall's curve from its foot to its lip: flat at both, steepest halfway */
const curve = (u: number) => u * u * (3 - 2 * u)
/** How much of the noise a point of a wall is pushed by: none at the foot and the lip, all of it halfway */
const bulge = (u: number) => 4 * u * (1 - u)

/**
 * Works one cell of a wall out into `out` (x, y, z and how far up the wall, a vertex of `n + 1` a side): what its corners
 * and their heights make of its middle (the curve up, rounded at a corner, the noise), its edges of the edge alone,
 * and the middle bent to meet them (a Coons patch of how far the edges are from what the middle made of them)
 */
function shapeOne(
	terrain: Terrain,
	walls: Uint8Array,
	cx: number,
	cz: number,
	n: number,
	round: boolean,
	isWall: (cx: number, cz: number) => boolean,
	out: Float32Array
): void {
	const { heights, vertsX, width } = terrain
	const bits = walls[cz * width + cx]
	const at = cz * vertsX + cx
	const h = [heights[at], heights[at + 1], heights[at + vertsX], heights[at + vertsX + 1]]
	const tops: number[] = []
	const feet: number[] = []
	for (let k = 0; k < 4; k++) (bits & (1 << k) ? tops : feet).push(k)
	// the foot's height and the lip's at each corner: a corner on the top stands over the lowest foot, one at the foot
	// under the highest lip
	const footOf = feet.length ? Math.min(...feet.map((k) => h[k])) : Math.min(...h)
	const lipOf = tops.length ? Math.max(...tops.map((k) => h[k])) : Math.max(...h)
	const low = h.map((height, k) => (bits & (1 << k) ? footOf : height))
	const high = h.map((height, k) => (bits & (1 << k) ? height : lipOf))
	const bilinear = (values: number[], fx: number, fz: number) =>
		values[0] * (1 - fx) * (1 - fz) + values[1] * fx * (1 - fz) + values[2] * (1 - fx) * fz + values[3] * fx * fz
	// how far up the wall: the grid's, or, at a corner of a cliff, by the distance from the one corner that is unlike
	// the other three, a quarter of a circle
	const upOf = (fx: number, fz: number) => {
		if (round && tops.length === 1) return 1 - Math.min(Math.hypot(fx - (tops[0] & 1), fz - (tops[0] >> 1)), 1)
		if (round && tops.length === 3) return Math.min(Math.hypot(fx - (feet[0] & 1), fz - (feet[0] >> 1)), 1)
		return cliffUp(bits, fx, fz)
	}
	const side = n + 1
	const write = (v: number, x: number, z: number, y: number, up: number) => {
		out[v * STRIDE] = x
		out[v * STRIDE + 1] = y
		out[v * STRIDE + 2] = z
		out[v * STRIDE + 3] = up
	}
	// the middle, as the corners make it
	for (let j = 0; j <= n; j++) {
		for (let i = 0; i <= n; i++) {
			const fx = i / n
			const fz = j / n
			const up = upOf(fx, fz)
			const foot = bilinear(low, fx, fz)
			write(j * side + i, cx + fx, cz + fz, foot + (bilinear(high, fx, fz) - foot) * curve(up), up)
		}
	}
	// the edges, of the edge alone: the same from the cells on both sides of it. A wall's curve where the cell across is
	// a wall too and the edge rises a cliff; else the grid's straight line
	const edge = new Float32Array(side * 4 * 4)
	const edges: [number, number, number, number, boolean][] = [
		// its corners, the cell across, and whether it runs along x
		[0, 1, cx, cz - 1, true],
		[2, 3, cx, cz + 1, true],
		[0, 2, cx - 1, cz, false],
		[1, 3, cx + 1, cz, false]
	]
	const edgeCliff = [false, false, false, false]
	edges.forEach(([p, q, ax, az, alongX], e) => {
		const h0 = h[p]
		const h1 = h[q]
		const cliff = isWall(ax, az) && Math.abs(h1 - h0) >= CLIFF_RISE
		edgeCliff[e] = cliff
		const up0 = (bits >> p) & 1
		const up1 = (bits >> q) & 1
		for (let s = 0; s <= n; s++) {
			const t = s / n
			const x = cx + (alongX ? t : p & 1)
			const z = cz + (alongX ? p >> 1 : t)
			const at = (e * side + s) * 4
			if (cliff) {
				edge[at] = x
				edge[at + 1] = h0 + (h1 - h0) * curve(t)
				edge[at + 2] = z
				edge[at + 3] = h1 > h0 ? t : 1 - t
			} else {
				edge[at] = x
				edge[at + 1] = h0 + (h1 - h0) * t
				edge[at + 2] = z
				edge[at + 3] = up0 + (up1 - up0) * t
			}
		}
	})
	// how far each edge's points are from the middle's there, laid over the middle (the corners are where both say)
	const miss = (e: number, s: number, ch: number) => {
		const [p, , , , alongX] = edges[e]
		const i = alongX ? s : (p & 1) * n
		const j = alongX ? (p >> 1) * n : s
		return edge[(e * side + s) * 4 + ch] - out[(j * side + i) * STRIDE + ch]
	}
	const fixes = new Float32Array(side * side * 4)
	for (let j = 0; j <= n; j++) {
		for (let i = 0; i <= n; i++) {
			const u = i / n
			const v = j / n
			for (let ch = 0; ch < 4; ch++) {
				const corners = (1 - u) * (1 - v) * miss(0, 0, ch) + u * (1 - v) * miss(0, n, ch) + (1 - u) * v * miss(1, 0, ch) + u * v * miss(1, n, ch)
				fixes[(j * side + i) * 4 + ch] = (1 - v) * miss(0, i, ch) + v * miss(1, i, ch) + (1 - u) * miss(2, j, ch) + u * miss(3, j, ch) - corners
			}
		}
	}
	for (let v = 0; v < side * side; v++) for (let ch = 0; ch < 4; ch++) out[v * STRIDE + ch] += fixes[v * 4 + ch]
	// how much a style may push each point: as it is up the wall, none on an edge it shares with ground that is no wall
	// (the grid's straight line there) nor at the foot and the lip
	for (let j = 0; j <= n; j++) {
		for (let i = 0; i <= n; i++) {
			const v = j * side + i
			const plain = (j === 0 && !edgeCliff[0]) || (j === n && !edgeCliff[1]) || (i === 0 && !edgeCliff[2]) || (i === n && !edgeCliff[3])
			out[v * STRIDE + 4] = plain ? 0 : bulge(Math.min(Math.max(out[v * STRIDE + 3], 0), 1))
		}
	}
}
