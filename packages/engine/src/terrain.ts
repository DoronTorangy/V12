import { clamp, smoothstep, TAU, type Vec2 } from './math'
import { Rng } from './rng'
import { atan, atan2, cos, hypot, sin } from './exactMath'

/**
 * A triangle mesh of the ground: vertex positions and the triangles' indices
 *
 * @beta
 */
export interface TerrainMesh {
	/** Vertex positions as x, y, z triples */
	positions: Float32Array
	/** Vertex indices, three to a triangle */
	indices: Uint32Array
}

/**
 * What covers a cell: nothing, water that can be waded through, or water nothing on foot crosses
 *
 * @beta
 */
export const WATER_NONE = 0
/**
 * Water that can be waded through, a `Terrain.water` value
 *
 * @beta
 */
export const WATER_SHALLOW = 1
/**
 * Water that nothing on foot crosses, a `Terrain.water` value
 *
 * @beta
 */
export const WATER_DEEP = 2

/**
 * Water and paint of a terrain, next to its shape. Left out for plain ground
 *
 * @beta
 */
export interface TerrainSurface {
	/** `WATER_*` per cell, row by row */
	water?: Uint8Array
	/** Height of the surface of the water per vertex, for drawing it. Only means something around wet cells */
	waterHeights?: Float32Array
	/** What the ground is painted with per cell, row by row. 0 is left to the slope, what the rest are is up to the client */
	tiles?: Uint8Array
	/** What scenery keeps off each cell (`BLOCKS_BUILD`, `BLOCKS_WALK`), row by row: see `MapDoodad.blocks` */
	blocked?: Uint8Array
	/** The game's own layers of cells (`CellLayerDef`), by id: a value per cell, row by row */
	cells?: Record<string, Uint8Array>
}

/**
 * Whether one on foot may walk a cell, as the ground's walkable mesh has it (`Terrain.buildMesh(true)`): not deep
 * water unless a bridge (3) crosses it, nothing that blocks walking (2), and in play. What the navigation's tiles
 * cut alone are made of too (`RecastNavigation.groundChanged`)
 */
export function walkedCell(terrain: Terrain, ix: number, iz: number): boolean {
	const cell = iz * terrain.width + ix
	const blocked = terrain.blocked[cell]
	return !((terrain.water[cell] === WATER_DEEP && blocked !== 3) || blocked === 2 || !terrain.inPlay(ix, iz))
}

/**
 * Heightfield ground. World space spans [0, width] x [0, depth] with one height sample per unit.
 * Rendering, navigation and the simulation all read from this same data.
 *
 * Next to the height, every cell has a level: the ground floor is 0, each cliff up is one more. The height is
 * what things stand on and where the eye sees a cliff, the level is what the rules go by: who sees whom
 * and who shoots uphill. Ramps belong to the lower level until halfway up.
 *
 * @beta
 */
export class Terrain {
	/** Height samples across the map: `width` + 1 */
	readonly vertsX: number
	/** Height samples along the map: `depth` + 1 */
	readonly vertsZ: number
	/** Level per cell, row by row. The fog works out what is seen from them once: `world.fog.levelsChanged()` after writing to them in a running world */
	readonly levels: Uint8Array
	/** `WATER_*` per cell, row by row */
	readonly water: Uint8Array
	/** Height of the surface of the water per vertex */
	readonly waterHeights: Float32Array
	/** Paint per cell, row by row */
	readonly tiles: Uint8Array
	/** What scenery keeps off each cell, row by row: 1 building there, 2 walking and building (see `MapDoodad.blocks`) */
	readonly blocked: Uint8Array
	/**
	 * The game's own layers of cells, by id (`CellLayerDef`): where the bushes are, what burns. A value per cell, row by
	 * row; a layer nobody has painted is not there, and reads 0 everywhere (`cellAt`)
	 */
	readonly cells: Record<string, Uint8Array>
	/**
	 * The part of the map play happens in, in cells, when it is not all of it (`GameMap.bounds`): nothing on foot goes
	 * outside it, nothing is built there, and the camera keeps to it. The edge beyond is scenery
	 */
	bounds?: { x: number; z: number; width: number; depth: number }

	constructor(
		/** Cells across the map, east-west */
		readonly width: number,
		/** Cells along the map, north-south */
		readonly depth: number,
		/** Height per vertex, row by row, (`width` + 1) by (`depth` + 1) */
		readonly heights: Float32Array,
		levels?: Uint8Array,
		surface: TerrainSurface = {}
	) {
		this.vertsX = width + 1
		this.vertsZ = depth + 1
		const cells = width * depth
		if (heights.length !== this.vertsX * this.vertsZ) throw new Error('Terrain: heights do not match the size')
		if (levels && levels.length !== cells) throw new Error('Terrain: levels do not match the size')
		if (surface.water && surface.water.length !== cells) throw new Error('Terrain: water does not match the size')
		if (surface.tiles && surface.tiles.length !== cells) throw new Error('Terrain: tiles do not match the size')
		this.levels = levels ?? new Uint8Array(cells)
		this.water = surface.water ?? new Uint8Array(cells)
		this.waterHeights = surface.waterHeights ?? new Float32Array(heights.length)
		this.tiles = surface.tiles ?? new Uint8Array(cells)
		if (surface.blocked && surface.blocked.length !== cells) throw new Error('Terrain: what is blocked does not match the size')
		this.blocked = surface.blocked ?? new Uint8Array(cells)
		this.cells = {}
		for (const [id, layer] of Object.entries(surface.cells ?? {})) {
			if (layer.length !== cells) throw new Error(`Terrain: the cells of ${id} do not match the size`)
			this.cells[id] = layer
		}
	}

	/** The value of a layer of cells (`cells`) at a point: 0 off the ground, or where the layer is not there */
	cellAt(layer: string, x: number, z: number): number {
		const cells = this.cells[layer]
		if (!cells || x < 0 || z < 0 || x >= this.width || z >= this.depth) return 0
		return cells[Math.floor(z) * this.width + Math.floor(x)]
	}

	/** A layer of cells, made empty when it is not there yet */
	cellLayer(layer: string): Uint8Array {
		return (this.cells[layer] ??= new Uint8Array(this.width * this.depth))
	}

	/**
	 * Becomes another terrain, of whatever size, in place: what holds on to this one (the camera, what draws the ground)
	 * sees the new one. For the editor, when a map is resized
	 */
	replace(other: Terrain): void {
		Object.assign(this, {
			width: other.width,
			depth: other.depth,
			vertsX: other.vertsX,
			vertsZ: other.vertsZ,
			heights: other.heights,
			levels: other.levels,
			water: other.water,
			waterHeights: other.waterHeights,
			tiles: other.tiles,
			blocked: other.blocked,
			cells: other.cells,
			bounds: other.bounds
		})
	}

	/** Whether a cell is in the part of the map play happens in (`bounds`) */
	inPlay(cx: number, cz: number): boolean {
		const { bounds } = this
		return !bounds || (cx >= bounds.x && cz >= bounds.z && cx < bounds.x + bounds.width && cz < bounds.z + bounds.depth)
	}

	/** `WATER_*` of the cell a point is in */
	waterAt(x: number, z: number): number {
		const cx = clamp(Math.floor(x), 0, this.width - 1)
		const cz = clamp(Math.floor(z), 0, this.depth - 1)
		return this.water[cz * this.width + cx]
	}

	/** The height at a vertex, its indices clamped to the map */
	vertexHeight(ix: number, iz: number): number {
		return this.heights[clamp(iz, 0, this.depth) * this.vertsX + clamp(ix, 0, this.width)]
	}

	/** Level of the cell a point is in */
	levelAt(x: number, z: number): number {
		const cx = clamp(Math.floor(x), 0, this.width - 1)
		const cz = clamp(Math.floor(z), 0, this.depth - 1)
		return this.levels[cz * this.width + cx]
	}

	/** Whether a point is inside the map */
	contains(x: number, z: number): boolean {
		return x >= 0 && z >= 0 && x <= this.width && z <= this.depth
	}

	/** Height at any point, interpolated over the same triangles `buildMesh` produces. */
	heightAt(x: number, z: number): number {
		x = clamp(x, 0, this.width)
		z = clamp(z, 0, this.depth)
		const ix = Math.min(Math.floor(x), this.width - 1)
		const iz = Math.min(Math.floor(z), this.depth - 1)
		const fx = x - ix
		const fz = z - iz
		const i = iz * this.vertsX + ix
		const a = this.heights[i]
		const b = this.heights[i + 1]
		const c = this.heights[i + this.vertsX]
		const d = this.heights[i + this.vertsX + 1]
		if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz
		return d + (c - d) * (1 - fx) + (b - d) * (1 - fz)
	}

	/** Surface normal (unnormalized y is always positive). */
	normalAt(x: number, z: number, out: { x: number; y: number; z: number }): void {
		const e = 0.5
		const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z)
		const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e)
		const len = Math.sqrt(dx * dx + dz * dz + 1)
		out.x = -dx / len
		out.y = 1 / len
		out.z = -dz / len
	}

	/** Steepness in radians, 0 = flat. */
	slopeAt(x: number, z: number): number {
		const e = 0.5
		const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z)
		const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e)
		return atan(Math.sqrt(dx * dx + dz * dz))
	}

	/** First intersection of a ray with the ground, or null. */
	raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist = 500): { x: number; y: number; z: number } | null {
		const step = 0.5
		let prevT = 0
		let prevAbove = oy - this.heightAt(ox, oz) > 0 || !this.contains(ox, oz)
		for (let t = step; t <= maxDist; t += step) {
			const x = ox + dx * t
			const z = oz + dz * t
			const inside = this.contains(x, z)
			const above = !inside || oy + dy * t > this.heightAt(x, z)
			if (prevAbove && !above) {
				// crossed the surface between prevT and t
				let lo = prevT
				let hi = t
				for (let i = 0; i < 12; i++) {
					const mid = (lo + hi) / 2
					const mx = ox + dx * mid
					const mz = oz + dz * mid
					if (oy + dy * mid > this.heightAt(mx, mz)) lo = mid
					else hi = mid
				}
				const x2 = ox + dx * hi
				const z2 = oz + dz * hi
				return { x: x2, y: this.heightAt(x2, z2), z: z2 }
			}
			prevAbove = above
			prevT = t
		}
		return null
	}

	/**
	 * Builds the triangle mesh of the ground; `walkable` leaves out what nothing on foot may cross
	 *
	 * @param walkable leaves out what nothing on foot may cross, for the navigation
	 */
	buildMesh(walkable = false): TerrainMesh {
		const { vertsX, vertsZ, width, depth } = this
		const positions = new Float32Array(vertsX * vertsZ * 3)
		for (let iz = 0; iz < vertsZ; iz++) {
			for (let ix = 0; ix < vertsX; ix++) {
				const i = iz * vertsX + ix
				positions[i * 3] = ix
				positions[i * 3 + 1] = this.heights[i]
				positions[i * 3 + 2] = iz
			}
		}
		const indices = new Uint32Array(width * depth * 6)
		let n = 0
		for (let iz = 0; iz < depth; iz++) {
			for (let ix = 0; ix < width; ix++) {
				if (walkable && !walkedCell(this, ix, iz)) continue
				const a = iz * vertsX + ix
				const b = a + 1
				const c = a + vertsX
				const d = c + 1
				indices[n++] = a
				indices[n++] = c
				indices[n++] = b
				indices[n++] = b
				indices[n++] = c
				indices[n++] = d
			}
		}
		return { positions, indices: n === indices.length ? indices : indices.slice(0, n) }
	}

	/** Whether any cell is deep water: what boats go on */
	get hasDeepWater(): boolean {
		return this.water.includes(WATER_DEEP)
	}

	/**
	 * The deep water as a mesh, at its surface: where what goes on water can go (`UnitTypeDef.naval`). Under a bridge
	 * too. Empty where the map has no deep water
	 */
	buildWaterMesh(): TerrainMesh {
		const { vertsX, vertsZ, width, depth } = this
		const positions = new Float32Array(vertsX * vertsZ * 3)
		for (let iz = 0; iz < vertsZ; iz++) {
			for (let ix = 0; ix < vertsX; ix++) {
				const i = iz * vertsX + ix
				positions[i * 3] = ix
				positions[i * 3 + 1] = this.waterHeights[i]
				positions[i * 3 + 2] = iz
			}
		}
		const indices: number[] = []
		for (let iz = 0; iz < depth; iz++) {
			for (let ix = 0; ix < width; ix++) {
				if (this.water[iz * width + ix] !== WATER_DEEP || !this.inPlay(ix, iz)) continue
				const a = iz * vertsX + ix
				indices.push(a, a + vertsX, a + 1, a + 1, a + vertsX, a + vertsX + 1)
			}
		}
		return { positions, indices: Uint32Array.from(indices) }
	}

	/** The height of the water's surface at a point, over the same triangles as the ground */
	waterHeightAt(x: number, z: number): number {
		x = clamp(x, 0, this.width)
		z = clamp(z, 0, this.depth)
		const ix = Math.min(Math.floor(x), this.width - 1)
		const iz = Math.min(Math.floor(z), this.depth - 1)
		const fx = x - ix
		const fz = z - iz
		const i = iz * this.vertsX + ix
		const a = this.waterHeights[i]
		const b = this.waterHeights[i + 1]
		const c = this.waterHeights[i + this.vertsX]
		const d = this.waterHeights[i + this.vertsX + 1]
		if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz
		return d + (c - d) * (1 - fx) + (b - d) * (1 - fz)
	}
}

/**
 * A way up a plateau
 *
 * @beta
 */
export interface RampSpec {
	/** The ramp comes down on the side of the plateau that faces this point */
	towards: Vec2
	/** How wide it is, in world units */
	width?: number
}

/**
 * High ground: a roughly round area lifted by whole levels, with cliffs all around except where a ramp leads up
 *
 * @beta
 */
export interface PlateauSpec {
	/** East-west centre of the plateau, in world units */
	x: number
	/** North-south centre of the plateau, in world units */
	z: number
	/** How far the plateau reaches from its centre, in world units */
	radius: number
	/** How many levels it rises above what is around it. One when left out */
	levels?: number
	/** The ramps that lead up to it; cliffs everywhere else */
	ramps?: RampSpec[]
}

/**
 * What `generateTerrain` makes ground from: size, seed, hills, rocks, flats and plateaus
 *
 * @beta
 */
export interface TerrainGenOptions {
	/** Cells across the map */
	width: number
	/** Cells along the map */
	depth: number
	/** Seed for the generator, so the same options make the same ground */
	seed: number
	/** Height of the rolling hills */
	hillHeight?: number
	/** Size of the hills in world units */
	hillScale?: number
	/** Steep unwalkable rock formations */
	rocks?: { x: number; z: number; radius: number; height: number }[]
	/** Areas levelled to a constant height, for bases */
	flats?: { x: number; z: number; radius: number }[]
	/** High ground with cliffs and ramps */
	plateaus?: PlateauSpec[]
	/** How much higher one level stands than the one below */
	cliffHeight?: number
}

/** A ramp is this many times as long as it is high. Gentle enough to walk, too steep to build on */
const RAMP_SLOPE = 2.5
const RAMP_WIDTH = 6

/**
 * How far up the plateau a point is: 1 on top, 0 below, in between on a ramp.
 * The edge wobbles a little so plateaus are not perfect circles.
 */
function plateauShape(plateau: PlateauSpec, cliffHeight: number, rng: Rng): (x: number, z: number) => number {
	const { levels = 1 } = plateau
	const length = levels * cliffHeight * RAMP_SLOPE
	const wobble = [rng.next() * TAU, rng.next() * TAU]
	const edgeAt = (angle: number) => plateau.radius * (1 + 0.05 * sin(3 * angle + wobble[0]) + 0.03 * sin(5 * angle + wobble[1]))
	const ramps = (plateau.ramps ?? []).map((ramp) => {
		const angle = atan2(ramp.towards.x - plateau.x, ramp.towards.z - plateau.z)
		return { sin: sin(angle), cos: cos(angle), halfWidth: (ramp.width ?? RAMP_WIDTH) / 2, edge: edgeAt(angle) }
	})
	return (x, z) => {
		const dx = x - plateau.x
		const dz = z - plateau.z
		for (const ramp of ramps) {
			const across = Math.abs(dx * ramp.cos - dz * ramp.sin)
			const along = dx * ramp.sin + dz * ramp.cos
			// the ramp straddles the edge, half of it on top of the plateau and half below
			const top = ramp.edge - length / 2
			if (across > ramp.halfWidth || along < top) continue
			return 1 - smoothstep(0, 1, (along - top) / length)
		}
		return hypot(dx, dz) < edgeAt(atan2(dx, dz)) ? 1 : 0
	}
}

/**
 * Makes ground from the options: rolling hills, rocks, flat spots and plateaus, from their seed
 *
 * @beta
 */
export function generateTerrain(options: TerrainGenOptions): Terrain {
	const { width, depth, seed, hillHeight = 2.5, hillScale = 28, rocks = [], flats = [], plateaus = [], cliffHeight = 3 } = options
	const rng = new Rng(seed)

	const latticeSize = 64
	const lattice = new Float32Array(latticeSize * latticeSize)
	for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next()
	// after the hills, so that adding a plateau leaves the rest of the map as it was
	const shapes = plateaus.map((plateau) => ({ levels: plateau.levels ?? 1, shape: plateauShape(plateau, cliffHeight, rng) }))
	const latticeAt = (x: number, z: number) =>
		lattice[(((z % latticeSize) + latticeSize) % latticeSize) * latticeSize + (((x % latticeSize) + latticeSize) % latticeSize)]
	const noise = (x: number, z: number) => {
		const ix = Math.floor(x)
		const iz = Math.floor(z)
		const fx = smoothstep(0, 1, x - ix)
		const fz = smoothstep(0, 1, z - iz)
		const top = latticeAt(ix, iz) + (latticeAt(ix + 1, iz) - latticeAt(ix, iz)) * fx
		const bottom = latticeAt(ix, iz + 1) + (latticeAt(ix + 1, iz + 1) - latticeAt(ix, iz + 1)) * fx
		return top + (bottom - top) * fz
	}

	const vertsX = width + 1
	const heights = new Float32Array(vertsX * (depth + 1))
	for (let iz = 0; iz <= depth; iz++) {
		for (let ix = 0; ix <= width; ix++) {
			let h = 0
			let amplitude = 1
			let frequency = 1 / hillScale
			let total = 0
			for (let octave = 0; octave < 3; octave++) {
				h += noise(ix * frequency, iz * frequency) * amplitude
				total += amplitude
				amplitude *= 0.4
				frequency *= 2.3
			}
			h = (h / total) * hillHeight

			for (const flat of flats) {
				const d = hypot(ix - flat.x, iz - flat.z)
				const flatHeight = hillHeight * 0.5
				const blend = smoothstep(0, 1, (d - flat.radius) / (flat.radius * 0.6))
				h = flatHeight + (h - flatHeight) * blend
			}
			// the hills go on on top of the plateaus, which is why these come after the flats
			for (const { levels, shape } of shapes) h += shape(ix, iz) * levels * cliffHeight
			for (const rock of rocks) {
				const d = hypot(ix - rock.x, iz - rock.z)
				if (d < rock.radius) h += rock.height * smoothstep(0, 1, 1 - d / rock.radius)
			}
			heights[iz * vertsX + ix] = h
		}
	}

	const levels = new Uint8Array(width * depth)
	if (shapes.length) {
		for (let cz = 0; cz < depth; cz++) {
			for (let cx = 0; cx < width; cx++) {
				let level = 0
				for (const shape of shapes) if (shape.shape(cx + 0.5, cz + 0.5) >= 0.5) level += shape.levels
				levels[cz * width + cx] = level
			}
		}
	}
	return new Terrain(width, depth, heights, levels)
}
