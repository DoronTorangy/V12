import type { Terrain } from './terrain'

/**
 * Min cell of a footprint centered as close as possible to the given point
 *
 * @beta
 */
export const footprintCell = (x: number, z: number, w: number, d: number) => ({ x: Math.round(x - w / 2), z: Math.round(z - d / 2) })

export interface GridOptions {
	/** Steepest slope (radians) that can be built on */
	maxBuildSlope?: number
}

/**
 * Placement grid. One cell per world unit, tracking where structures stand and
 * where the ground is flat enough to build.
 *
 * @beta
 */
export class BuildGrid {
	/** The grid's width in cells, the map's width */
	readonly width: number
	/** The grid's depth in cells, the map's depth */
	readonly depth: number
	/** Id of the structure occupying each cell, 0 when free */
	private readonly occupant: Int32Array
	private readonly buildable: Uint8Array

	/** The steepest a cell is built on */
	private readonly maxBuildSlope: number

	constructor(
		private readonly terrain: Terrain,
		options: GridOptions = {}
	) {
		this.maxBuildSlope = options.maxBuildSlope ?? 0.3
		this.width = terrain.width
		this.depth = terrain.depth
		this.occupant = new Int32Array(this.width * this.depth)
		this.buildable = new Uint8Array(this.width * this.depth)
		this.groundChanged({ x: 0, z: 0, width: this.width, depth: this.depth })
	}

	/**
	 * Works out again where can be built, in a rectangle of cells and the ring about it (a slope is of the vertices about a
	 * cell): after the ground was reshaped there (`World.reshapeGround`). What stands there stays where it is
	 */
	groundChanged(rect: { x: number; z: number; width: number; depth: number }): void {
		const { terrain } = this
		const x0 = Math.max(rect.x - 1, 0)
		const z0 = Math.max(rect.z - 1, 0)
		const x1 = Math.min(rect.x + rect.width + 1, this.width)
		const z1 = Math.min(rect.z + rect.depth + 1, this.depth)
		for (let z = z0; z < z1; z++) {
			for (let x = x0; x < x1; x++) {
				const edge = x < 1 || z < 1 || x >= this.width - 1 || z >= this.depth - 1 || !terrain.inPlay(x, z) || terrain.blocked[z * this.width + x] > 0
				const wet = terrain.water[z * this.width + x] !== 0
				this.buildable[z * this.width + x] = !edge && !wet && terrain.slopeAt(x + 0.5, z + 0.5) <= this.maxBuildSlope ? 1 : 0
			}
		}
	}

	/** Whether the cell `(x, z)` is on the grid */
	inBounds(x: number, z: number): boolean {
		return x >= 0 && z >= 0 && x < this.width && z < this.depth
	}

	/** The id of the structure standing on the cell, 0 when none does and -1 when the cell is off the grid */
	occupantAt(x: number, z: number): number {
		return this.inBounds(x, z) ? this.occupant[z * this.width + x] : -1
	}

	/** Whether a structure may be put on the cell by the ground alone: on the grid, flat enough, dry, not at the edge or blocked */
	isBuildable(x: number, z: number): boolean {
		return this.inBounds(x, z) && this.buildable[z * this.width + x] === 1
	}

	/** Whether the cell is buildable and has no structure on it */
	isFree(x: number, z: number): boolean {
		return this.isBuildable(x, z) && this.occupant[z * this.width + x] === 0
	}

	/** Min cell of a footprint centered as close as possible to the given point */
	cellFor(x: number, z: number, w: number, d: number): { x: number; z: number } {
		return footprintCell(x, z, w, d)
	}

	/** Whether a footprint of `w` by `d` cells with its first cell at `(cellX, cellZ)` is free and on ground level enough to build on */
	canPlace(cellX: number, cellZ: number, w: number, d: number): boolean {
		let min = Infinity
		let max = -Infinity
		for (let z = cellZ; z < cellZ + d; z++) {
			for (let x = cellX; x < cellX + w; x++) {
				if (!this.isFree(x, z)) return false
			}
		}
		for (let z = cellZ; z <= cellZ + d; z++) {
			for (let x = cellX; x <= cellX + w; x++) {
				const h = this.terrain.vertexHeight(x, z)
				if (h < min) min = h
				if (h > max) max = h
			}
		}
		return max - min <= 0.2 * Math.max(w, d) + 0.4
	}

	/** Marks the footprint's cells as taken by the structure `id`; cells off the grid are skipped */
	occupy(cellX: number, cellZ: number, w: number, d: number, id: number): void {
		for (let z = cellZ; z < cellZ + d; z++) {
			for (let x = cellX; x < cellX + w; x++) {
				if (this.inBounds(x, z)) this.occupant[z * this.width + x] = id
			}
		}
	}

	/** Frees the footprint's cells that the structure `id` holds; cells held by another id are left */
	release(cellX: number, cellZ: number, w: number, d: number, id: number): void {
		for (let z = cellZ; z < cellZ + d; z++) {
			for (let x = cellX; x < cellX + w; x++) {
				if (this.inBounds(x, z) && this.occupant[z * this.width + x] === id) this.occupant[z * this.width + x] = 0
			}
		}
	}
}
