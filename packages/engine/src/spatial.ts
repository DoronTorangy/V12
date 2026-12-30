import type { Entity, PlayerId } from './entity'

/**
 * Uniform grid for "what is near this point" queries. The map is cut into square cells and every entity is
 * filed under the cells it is in, so a query only looks at the few cells around the point instead of at every
 * entity in the world.
 *
 * There are two layers:
 * - Units move, so they are filed again from scratch every tick (`rebuild`), which is simpler and cheaper than
 *   following every unit from cell to cell. A unit is filed by its center only, so queries look a little
 *   further than asked, by the radius of the biggest ordinary unit, not to miss one whose edge is in range. The
 *   few units bigger than that (`BIG_RADIUS`: a boss, a siege engine) are kept in a short list besides, which
 *   every query goes through, each looked for as far as its own radius: one of them on the map does not make every
 *   query near a crowd of small ones go through more cells. Above `MAX_BIG` of them, it is not worth it, and
 *   queries look as far as the biggest unit again. Either way an answer is in the same order: by cell, and by
 *   filing within a cell.
 * - Structures (buildings, trees, mines) never move, so they are filed once when they appear and taken out when
 *   they go (`insertStatic`, `removeStatic`). They are filed under every cell their footprint covers, so a query
 *   finds them by any part of them without looking further than asked. That matters: padding queries by the
 *   size of the biggest building would make every query near a forest go through far more trees.
 */
/** Units with a bigger radius than this are big: kept besides in a short list, not making every query look further */
const BIG_RADIUS = 1
/** Above so many big units filed in a tick, queries look as far as the biggest one instead, as though there were none */
const MAX_BIG = 32

export class SpatialIndex {
	/** Told of every structure and tree that comes to stand, or goes */
	onStatic?: (entity: Entity, stands: boolean) => void
	private readonly cols: number
	private readonly rows: number
	private readonly cells: Entity[][]
	private readonly staticCells: Entity[][]
	/**
	 * By cell, the one owner of every unit filed in it this tick, or -1 for none or more than one: what a search that
	 * passes over a side's own leaves out cell by cell (`query`'s `skip`). Not to be gone by once an owner changed
	 * since (`ownerChanged`), until the next filing
	 */
	private readonly soleOwner: Int32Array
	/** By cell, how many units were filed in it so far this filing (`rebuild`) */
	private readonly filed: Int32Array
	private ownersMoved = false
	/** Radius of the biggest unit filed this tick */
	private maxRadius = 0
	/** Radius of the biggest unit filed this tick that is not big (`BIG_RADIUS`) */
	private maxSmallRadius = 0
	/**
	 * The big units filed this tick (they are in `cells` as well), in the order a query finds them: by cell, then
	 * as filed. Each one's cell, column and row alongside. Only up to `MAX_BIG`: `bigCount` counts them all
	 */
	private readonly big: Entity[] = []
	private readonly bigAt = new Int32Array(MAX_BIG)
	private readonly bigCol = new Int32Array(MAX_BIG)
	private readonly bigRow = new Int32Array(MAX_BIG)
	private bigCount = 0
	/** In a query, the first big unit in the list not yet gone by */
	private bigNext = 0
	/** Counts queries. A structure that covers several cells is marked with it when found, so it is only found once */
	private stamp = 0

	constructor(
		width: number,
		depth: number,
		private readonly cellSize = 4
	) {
		this.cols = Math.ceil(width / cellSize)
		this.rows = Math.ceil(depth / cellSize)
		this.cells = Array.from({ length: this.cols * this.rows }, () => [])
		this.staticCells = Array.from({ length: this.cols * this.rows }, () => [])
		this.soleOwner = new Int32Array(this.cols * this.rows).fill(-1)
		this.filed = new Int32Array(this.cols * this.rows)
	}

	private col(x: number): number {
		return Math.min(Math.max(Math.floor(x / this.cellSize), 0), this.cols - 1)
	}

	private row(z: number): number {
		return Math.min(Math.max(Math.floor(z / this.cellSize), 0), this.rows - 1)
	}

	/**
	 * Files every unit again. Called once per tick, before the systems run. Structures in `entities` are passed over.
	 *
	 * Each cell is written over from its start and cut to what it got at the end, not emptied first: a list emptied
	 * (`length = 0`) lets go of its room, and filling it again would make it all anew, every cell, every tick
	 */
	rebuild(entities: Iterable<Entity>): void {
		this.maxRadius = 0
		this.maxSmallRadius = 0
		this.bigCount = 0
		this.ownersMoved = false
		const sole = this.soleOwner
		sole.fill(-1)
		const filed = this.filed
		filed.fill(0)
		for (const entity of entities) {
			if (!entity.alive || entity.hidden || entity.isStructure) continue
			const at = this.row(entity.pos.z) * this.cols + this.col(entity.pos.x)
			sole[at] = filed[at] === 0 || sole[at] === entity.owner ? entity.owner : -1
			this.cells[at][filed[at]++] = entity
			const radius = entity.def.radius
			if (radius > this.maxRadius) this.maxRadius = radius
			if (radius <= BIG_RADIUS) {
				if (radius > this.maxSmallRadius) this.maxSmallRadius = radius
			} else if (this.bigCount++ < MAX_BIG) this.fileBig(entity, at)
		}
		const { cells } = this
		for (let i = 0; i < cells.length; i++) if (cells[i].length !== filed[i]) cells[i].length = filed[i]
		this.big.length = Math.min(this.bigCount, MAX_BIG)
	}

	/** Into the list of big units, after every one in a cell before its own or in the same: as it is in the cells */
	private fileBig(entity: Entity, at: number): void {
		const { big, bigAt, bigCol, bigRow } = this
		let i = this.bigCount - 1
		for (; i > 0 && bigAt[i - 1] > at; i--) {
			big[i] = big[i - 1]
			bigAt[i] = bigAt[i - 1]
			bigCol[i] = bigCol[i - 1]
			bigRow[i] = bigRow[i - 1]
		}
		big[i] = entity
		bigAt[i] = at
		bigCol[i] = at % this.cols
		bigRow[i] = (at - bigCol[i]) / this.cols
	}

	/** A unit filed this tick has another owner now: no cell's one owner is gone by until the next filing */
	ownerChanged(): void {
		this.ownersMoved = true
	}

	/** Files a structure under every cell it covers, for as long as it stands */
	insertStatic(entity: Entity): void {
		this.onStatic?.(entity, true)
		this.forCellsOf(entity, (cell) => cell.push(entity))
	}

	removeStatic(entity: Entity): void {
		this.onStatic?.(entity, false)
		this.forCellsOf(entity, (cell) => {
			const index = cell.indexOf(entity)
			if (index < 0) return
			// the others keep their order (insertion order, which a load restores): ties between targets break by it
			cell.splice(index, 1)
		})
	}

	private forCellsOf(entity: Entity, fn: (cell: Entity[]) => void): void {
		const { x, z, hw, hd } = entity.rect
		const maxX = this.col(x + hw)
		const maxZ = this.row(z + hd)
		for (let cz = this.row(z - hd); cz <= maxZ; cz++) {
			for (let cx = this.col(x - hw); cx <= maxX; cx++) fn(this.staticCells[cz * this.cols + cx])
		}
	}

	/**
	 * Entities that could be within `radius` of the point: every structure that has a part in the square around it,
	 * and every unit whose center is close enough for its edge to be. Callers do the exact distance check.
	 *
	 * The answer is written into `out`, which callers keep around and pass again so that nothing is allocated: over what
	 * it held, then cut to the answer (emptied first, a list lets go of its room and grows it again). While going
	 * through the answer, a caller that does something which can lead to another query with the same `out` (dealing damage
	 * can set off effects that look around) has to go through a copy instead: the other query would overwrite it.
	 *
	 * `skip`: owners whose units the caller passes over anyway (a side's own, as it picks a target): a cell of units of
	 * one such owner alone is left out. What is left is what the full answer had, in the same order, less some of theirs
	 */
	query(x: number, z: number, radius: number, out: Entity[] = [], skip?: (owner: PlayerId) => boolean): Entity[] {
		let found = 0
		const stamp = ++this.stamp
		const sole = skip && !this.ownersMoved ? this.soleOwner : undefined

		// a few big units: the cells as far as the biggest of the others, and the big ones each as far as its own radius,
		// found among them in the cells' order. Many: as far as the biggest of all
		const bigs = this.bigCount <= MAX_BIG ? this.bigCount : 0
		let r = radius + (bigs ? this.maxSmallRadius : this.maxRadius)
		const minX = this.col(x - r)
		const minZ = this.row(z - r)
		let maxX = this.col(x + r)
		let maxZ = this.row(z + r)
		this.bigNext = 0
		for (let cz = minZ; cz <= maxZ; cz++) {
			for (let cx = minX; cx <= maxX; cx++) {
				const at = cz * this.cols + cx
				if (this.bigNext < bigs && this.bigAt[this.bigNext] < at) found = this.addBigs(x, z, radius, minX, maxX, minZ, maxZ, at, out, found, skip)
				if (sole && sole[at] >= 0 && skip!(sole[at])) continue
				const cell = this.cells[at]
				for (let i = 0; i < cell.length; i++) out[found++] = cell[i]
			}
		}
		if (this.bigNext < bigs) found = this.addBigs(x, z, radius, minX, maxX, minZ, maxZ, Infinity, out, found, skip)

		r = radius
		maxX = this.col(x + r)
		maxZ = this.row(z + r)
		for (let cz = this.row(z - r); cz <= maxZ; cz++) {
			for (let cx = this.col(x - r); cx <= maxX; cx++) {
				const cell = this.staticCells[cz * this.cols + cx]
				for (let i = 0; i < cell.length; i++) {
					const entity = cell[i]
					if (entity.spatialStamp === stamp) continue
					entity.spatialStamp = stamp
					out[found++] = entity
				}
			}
		}
		out.length = found
		return out
	}

	/**
	 * Adds to a query's answer, from `bigNext` on, the big units in cells before `before` that the cells it goes
	 * through (`minX`..`maxZ`) leave out but that reach within `radius` of the point by their own radius: where they would
	 * have been in an answer that went through more cells. Those in a cell it goes through are found there. Returns how
	 * many the answer has now
	 */
	private addBigs(
		x: number,
		z: number,
		radius: number,
		minX: number,
		maxX: number,
		minZ: number,
		maxZ: number,
		before: number,
		out: Entity[],
		found: number,
		skip: ((owner: PlayerId) => boolean) | undefined
	): number {
		const { big, bigAt, bigCol, bigRow, soleOwner } = this
		const sole = skip && !this.ownersMoved ? soleOwner : undefined
		const count = Math.min(this.bigCount, MAX_BIG)
		let i = this.bigNext
		for (; i < count && bigAt[i] < before; i++) {
			const cx = bigCol[i]
			const cz = bigRow[i]
			if (cx >= minX && cx <= maxX && cz >= minZ && cz <= maxZ) continue
			const r = radius + big[i].def.radius
			if (cx < this.col(x - r) || cx > this.col(x + r) || cz < this.row(z - r) || cz > this.row(z + r)) continue
			const at = bigAt[i]
			if (sole && sole[at] >= 0 && skip!(sole[at])) continue
			out[found++] = big[i]
		}
		this.bigNext = i
		return found
	}

	/**
	 * Only the structures that have a part in the square around the point: buildings, trees, mines, every kind but a
	 * unit. For who looks for those alone, among crowds of units that would otherwise all be gone through. Into `out`,
	 * as `query`
	 */
	queryStatic(x: number, z: number, radius: number, out: Entity[] = []): Entity[] {
		let found = 0
		const stamp = ++this.stamp
		const maxX = this.col(x + radius)
		const maxZ = this.row(z + radius)
		for (let cz = this.row(z - radius); cz <= maxZ; cz++) {
			for (let cx = this.col(x - radius); cx <= maxX; cx++) {
				const cell = this.staticCells[cz * this.cols + cx]
				for (let i = 0; i < cell.length; i++) {
					const entity = cell[i]
					if (entity.spatialStamp === stamp) continue
					entity.spatialStamp = stamp
					out[found++] = entity
				}
			}
		}
		out.length = found
		return out
	}
}
