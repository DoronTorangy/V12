/**
 * What the ground is drawn with, worked out from the terrain (`TerrainView.ts`' `GroundBuffers`, as it was, less
 * Babylon: the normals are worked out here as Babylon's `VertexData.ComputeNormals` does, and the triangles are wound
 * the way the renderer's front faces go from the start, so nothing is flipped after the first update).
 */
import { smoothstep, type Terrain } from '@v12-engine/engine'
import { cliffCells } from '#client/client/groundCliffs'
import { DRY_HEIGHT, groundColorOf, mix, ROCK, UNKNOWN_TILE } from '#client/client/groundColors'
import type { GroundPatch } from '#client/client/groundLooks'

import type { Rgb } from '#client/client/render/kit'

/** The bed of a river or a lake, and how deep under the water it has all of its colour */
export const BED: Rgb = [0.36, 0.32, 0.22]
const BED_DEPTH = 0.6

/**
 * Which way each vertex of a mesh faces: the sum of the faces round it, each as long as one (Babylon's
 * `VertexData.ComputeNormals`, left-handed: a triangle wound clockwise seen from its front)
 */
export function computeNormals(positions: ArrayLike<number>, indices: ArrayLike<number>, normals: Float32Array): void {
	normals.fill(0)
	for (let i = 0; i < indices.length; i += 3) {
		const a = indices[i] * 3
		const b = indices[i + 1] * 3
		const c = indices[i + 2] * 3
		const ux = positions[a] - positions[b]
		const uy = positions[a + 1] - positions[b + 1]
		const uz = positions[a + 2] - positions[b + 2]
		const vx = positions[c] - positions[b]
		const vy = positions[c + 1] - positions[b + 1]
		const vz = positions[c + 2] - positions[b + 2]
		let nx = uy * vz - uz * vy
		let ny = uz * vx - ux * vz
		let nz = ux * vy - uy * vx
		const length = Math.hypot(nx, ny, nz) || 1
		nx /= length
		ny /= length
		nz /= length
		for (const at of [a, b, c]) {
			normals[at] += nx
			normals[at + 1] += ny
			normals[at + 2] += nz
		}
	}
	for (let i = 0; i < normals.length; i += 3) {
		const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
		normals[i] /= length
		normals[i + 1] /= length
		normals[i + 2] /= length
	}
}

/**
 * What the ground is drawn with, worked out from the terrain: where each vertex is, its colour, and which way it
 * faces. All of it, or a patch: a brush changes a few cells, and working the whole map out again on every step of a
 * stroke is what makes a big map slow to paint. A patch gives the very numbers the whole would
 */
export class GroundBuffers {
	readonly positions: Float32Array
	readonly colors: Float32Array
	readonly normals: Float32Array
	/**
	 * Whether the paint is in the colours of the vertices, blended from cell to cell. Not when the ground has its
	 * tiles drawn with textures (the `ground` kind): the colours are the ground's own then, and the shader paints
	 */
	paintInVertices = true
	/** The colour of unpainted ground at a slope and a height (`GameView.ground.colors`) */
	natural: (slope: number, height: number) => Rgb = groundColorOf()
	/** The colour of a bed under water */
	bed: Rgb = BED
	/** How high the ground goes from lush to dry: the jitter of the colours along the height is a part of it */
	dryHeight = DRY_HEIGHT
	/** Which cells are the walls of cliffs (`cliffCells`), as the colours were last worked out: the shader is handed them too */
	readonly walls: Uint8Array<ArrayBuffer>
	/** The rows of vertices the last `update` changed, the first and the last: what is handed to the card again */
	readonly rows = { from: 0, to: 0 }
	/**
	 * Whether the walls of cliffs are drawn shaped, by meshes of their own (`CliffShape`, `cliffPieces`): their cells'
	 * triangles here are none (all three corners at one vertex)
	 */
	shaped = false
	/** The triangles are wound the other way from `Terrain.buildMesh`'s: clockwise seen from above, the renderer's front (`groundTriangles`) */
	readonly flipped = true
	/** The rows of cells whose triangles the last `update` changed, the first and past the last: none when equal */
	readonly indexRows = { from: 0, to: 0 }
	/** Whether the triangles leave the walls out, as they were last laid */
	private laidShaped = false

	constructor(
		private readonly terrain: Terrain,
		/** The triangles, three vertices each, two to a cell in the order of the cells (`groundTriangles`) */
		public indices: Uint32Array,
		/** Per vertex: the brightness of the grain, and how far its colour is moved along the height */
		private readonly shades: Float32Array,
		private readonly jitter: Float32Array
	) {
		const count = terrain.heights.length
		this.positions = new Float32Array(count * 3)
		this.colors = new Float32Array(count * 4)
		this.normals = new Float32Array(count * 3)
		this.walls = new Uint8Array(terrain.width * terrain.depth)
		for (let i = 0; i < count; i++) {
			this.positions[i * 3] = i % terrain.vertsX
			this.positions[i * 3 + 2] = Math.floor(i / terrain.vertsX)
		}
	}

	/**
	 * Works the ground out again: all of it, or what a change to `patch` can have changed. Returns whether it was all
	 * of it. `colors` are the tiles' by their index
	 */
	update(colors: readonly Rgb[], patch?: GroundPatch): boolean {
		const { terrain } = this
		const { heights, vertsX, width, depth } = terrain
		const full = !patch
		// the corners of the cells that changed; their colours reach a vertex further, and their normals two
		const x0 = full ? 0 : Math.max(Math.floor(patch.x), 0)
		const z0 = full ? 0 : Math.max(Math.floor(patch.z), 0)
		const x1 = full ? width : Math.min(Math.ceil(patch.x + patch.width), width)
		const z1 = full ? depth : Math.min(Math.ceil(patch.z + patch.depth), depth)
		for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) this.positions[(iz * vertsX + ix) * 3 + 1] = heights[iz * vertsX + ix]
		cliffCells(terrain, this.walls, patch)
		// the triangles of the cells whose walls a change can have changed (`cliffCells`: a cell round the patch), where the
		// walls are shaped or were; all of them where that changed
		this.indexRows.from = this.indexRows.to = 0
		if (this.shaped || this.laidShaped) {
			const whole = full || this.shaped !== this.laidShaped
			this.layTriangles(
				whole ? 0 : Math.max(x0 - 1, 0),
				whole ? 0 : Math.max(z0 - 1, 0),
				whole ? width : Math.min(x1 + 1, width),
				whole ? depth : Math.min(z1 + 1, depth)
			)
			this.laidShaped = this.shaped
		}
		const grow = (by: number) => ({
			x0: Math.max(x0 - by, 0),
			z0: Math.max(z0 - by, 0),
			x1: Math.min(x1 + by, width),
			z1: Math.min(z1 + by, depth)
		})
		const coloured = grow(1)
		for (let iz = coloured.z0; iz <= coloured.z1; iz++) for (let ix = coloured.x0; ix <= coloured.x1; ix++) this.colorVertex(colors, iz * vertsX + ix)
		this.normalsOf(grow(1))
		// the heights' rows, the colours' and the normals' a row further
		this.rows.from = coloured.z0
		this.rows.to = coloured.z1
		return full
	}

	/**
	 * Lays the triangles of the cells `x0` up to `x1`, `z0` up to `z1` (not included) again: a wall's none where the walls
	 * are shaped, else the grid's two, wound as the rest. The rows whose triangles changed in `indexRows`
	 */
	private layTriangles(x0: number, z0: number, x1: number, z1: number): void {
		const { indices, walls, flipped } = this
		const { width, vertsX } = this.terrain
		let from = Infinity
		let to = -1
		for (let cz = z0; cz < z1; cz++) {
			for (let cx = x0; cx < x1; cx++) {
				const cell = cz * width + cx
				const at = cell * 6
				const a = cz * vertsX + cx
				const b = a + 1
				const c = a + vertsX
				const d = c + 1
				const none = this.shaped && walls[cell] > 0
				const laid = none ? [a, a, a, a, a, a] : flipped ? [a, b, c, b, d, c] : [a, c, b, b, c, d]
				let changed = false
				for (let k = 0; k < 6; k++) {
					if (indices[at + k] === laid[k]) continue
					indices[at + k] = laid[k]
					changed = true
				}
				if (!changed) continue
				from = Math.min(from, cz)
				to = Math.max(to, cz + 1)
			}
		}
		if (to < 0) return
		this.indexRows.from = from
		this.indexRows.to = to
	}

	/** Whether a cell around a vertex is water */
	private nearWater(x: number, z: number): boolean {
		const { width, depth, water } = this.terrain
		for (let cz = z - 1; cz <= z; cz++)
			for (let cx = x - 1; cx <= x; cx++) if (cx >= 0 && cz >= 0 && cx < width && cz < depth && water[cz * width + cx]) return true
		return false
	}

	/** Whether a cell around a vertex is the wall of a cliff */
	private atWall(x: number, z: number): boolean {
		const { width, depth } = this.terrain
		for (let cz = z - 1; cz <= z; cz++)
			for (let cx = x - 1; cx <= x; cx++) if (cx >= 0 && cz >= 0 && cx < width && cz < depth && this.walls[cz * width + cx]) return true
		return false
	}

	private colorVertex(colors: readonly Rgb[], i: number): void {
		const { terrain, positions } = this
		const { width, depth, tiles } = terrain
		const x = positions[i * 3]
		const y = positions[i * 3 + 1]
		const z = positions[i * 3 + 2]
		// where the shader paints, a vertex on a cliff's top or at its foot is the colour of flat ground: the wall between
		// is rock in the shader, and the top's ground hangs over its lip in the colour of the top
		const slope = !this.paintInVertices && this.atWall(x, z) ? 0 : terrain.slopeAt(x, z)
		// under water: the bed, the deeper the more
		const under = terrain.waterHeights[i] - y
		const wet = under > 0 && this.nearWater(x, z)
		const natural = mix(this.natural(slope, y + this.jitter[i] * this.dryHeight), this.bed, wet ? smoothstep(BED_DEPTH * 0.3, BED_DEPTH, under) : 0)
		// the paint of the cells around the vertex, blended
		let r = 0
		let g = 0
		let b = 0
		let count = 0
		for (let cz = z - 1; cz <= z; cz++) {
			for (let cx = x - 1; cx <= x; cx++) {
				if (cx < 0 || cz < 0 || cx >= width || cz >= depth) continue
				const tile = this.paintInVertices ? tiles[cz * width + cx] : 0
				// cliff faces stay rock whatever the paint says
				const color = tile ? mix(colors[tile] ?? UNKNOWN_TILE, ROCK, smoothstep(0.6, 0.9, slope)) : natural
				r += color[0]
				g += color[1]
				b += color[2]
				count++
			}
		}
		const shade = this.shades[i] / Math.max(count, 1)
		this.colors[i * 4] = r * shade
		this.colors[i * 4 + 1] = g * shade
		this.colors[i * 4 + 2] = b * shade
		this.colors[i * 4 + 3] = 1
	}

	/**
	 * The normals of the vertices in a range, as they are worked out over the whole mesh: from the triangles of
	 * the cells around them, a ring of cells further than the range, so that each has all of its own
	 */
	private normalsOf(range: { x0: number; z0: number; x1: number; z1: number }): void {
		const { terrain, positions, indices } = this
		const { vertsX, width, depth } = terrain
		if (range.x0 === 0 && range.z0 === 0 && range.x1 === width && range.z1 === depth) {
			computeNormals(positions, indices, this.normals)
			return
		}
		const cx0 = Math.max(range.x0 - 1, 0)
		const cz0 = Math.max(range.z0 - 1, 0)
		const cx1 = Math.min(range.x1 + 1, width)
		const cz1 = Math.min(range.z1 + 1, depth)
		// the vertices of those cells, numbered in the patch
		const row = cx1 - cx0 + 1
		const local = new Float32Array(row * (cz1 - cz0 + 1) * 3)
		for (let iz = cz0; iz <= cz1; iz++) {
			for (let ix = cx0; ix <= cx1; ix++) {
				const g = (iz * vertsX + ix) * 3
				const l = ((iz - cz0) * row + (ix - cx0)) * 3
				local[l] = positions[g]
				local[l + 1] = positions[g + 1]
				local[l + 2] = positions[g + 2]
			}
		}
		// their triangles, as the mesh has them: the same winding, whichever way it was turned
		const triangles = new Uint32Array((cx1 - cx0) * (cz1 - cz0) * 6)
		let n = 0
		for (let cz = cz0; cz < cz1; cz++) {
			for (let cx = cx0; cx < cx1; cx++) {
				const at = (cz * width + cx) * 6
				for (let k = 0; k < 6; k++) {
					const v = indices[at + k]
					triangles[n++] = (Math.floor(v / vertsX) - cz0) * row + ((v % vertsX) - cx0)
				}
			}
		}
		const normals = new Float32Array(local.length)
		computeNormals(local, triangles, normals)
		// only the range: the vertices on the rim of the patch miss the triangles beyond it
		for (let iz = range.z0; iz <= range.z1; iz++) {
			for (let ix = range.x0; ix <= range.x1; ix++) {
				const g = (iz * vertsX + ix) * 3
				const l = ((iz - cz0) * row + (ix - cx0)) * 3
				this.normals[g] = normals[l]
				this.normals[g + 1] = normals[l + 1]
				this.normals[g + 2] = normals[l + 2]
			}
		}
	}
}

/** The ground's triangles, two a cell in the order of the cells, their front up: a, b, c and b, d, c of each cell's corners */
export function groundTriangles(terrain: Terrain): Uint32Array {
	const { width, depth, vertsX } = terrain
	const indices = new Uint32Array(width * depth * 6)
	let n = 0
	for (let cz = 0; cz < depth; cz++) {
		for (let cx = 0; cx < width; cx++) {
			const a = cz * vertsX + cx
			const b = a + 1
			const c = a + vertsX
			const d = c + 1
			indices[n++] = a
			indices[n++] = b
			indices[n++] = c
			indices[n++] = b
			indices[n++] = d
			indices[n++] = c
		}
	}
	return indices
}
