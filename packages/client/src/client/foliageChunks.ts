/**
 * The chunks grass and bushes are laid and drawn in (`FoliageLayer`; the bushes' models move onto it), of what draws
 * them nothing: the map cut into squares of `FOLIAGE_CHUNK` cells, which of them wait to be laid and which of their
 * cells changed, laying the waiting a few at a time within the frame's budget (`FrameBudget`, its `foliage` work) and
 * the nearest the camera first, the typed arrays a chunk's copies are written into kept for the next (`FoliagePool`),
 * and each chunk's level by its distance from the camera with some hysteresis, as the levels of detail have
 * (`DETAIL_HYSTERESIS`).
 *
 * A chunk is laid whole (the look or the graphics changed, or it was never laid), or again only where its cells changed
 * (`markCells`): what draws reads `changed` for the cells of a chunk it lays, and the chunk module clears them after.
 */
import { DETAIL_HYSTERESIS } from './WorldDetail'
import type { FrameBudget } from './frameBudget'

/**
 * Cells across a chunk of grass: a mesh a chunk, culled as a whole and laid again where its cells change. 16 against
 * 32, measured on the meadow (256 x 256, 314,576 tufts): 16 draws 0.16 M triangles to 32's 0.24 M (it
 * culls closer) for about a third of the card's time added, and lays a change of 100 cells (four chunks of either:
 * the square is across a corner) in a third of the time; 32 draws half as many meshes (10 to 12 to 23 to 26)
 *
 * @beta
 */
export const FOLIAGE_CHUNK = 16

/**
 * The levels a chunk is drawn at by its distance from the camera (`FoliageLevels`): every copy near, fewer from `mid`,
 * the fewest from `far`, none past `cull`
 *
 * @beta
 */
export const FOLIAGE_LEVEL = { near: 0, mid: 1, far: 2, none: 3 } as const

/**
 * One of the levels a chunk is drawn at (`FOLIAGE_LEVEL`)
 *
 * @beta
 */
export type FoliageLevel = (typeof FOLIAGE_LEVEL)[keyof typeof FOLIAGE_LEVEL]

/** How much closer a chunk comes back to a nearer level than it went (`DETAIL_HYSTERESIS`), read once */
const HOLD = DETAIL_HYSTERESIS

/** The fewest copies room is made for: a chunk of a few cells */
const LEAST = 64

/**
 * How many copies an array of the pool holds, at least `count`: sizes a quarter apart, so that what a chunk laid again
 * needs is mostly what it had, and no more than a fifth is room unused
 *
 * @internal
 */
export function pooledCount(count: number): number {
	let size = LEAST
	while (size < count) size = Math.ceil((size * 1.25) / 16) * 16
	return size
}

/** Arrays kept of each size at most: what a whole map laid again gives back as it takes */
const KEPT = 8

/**
 * The typed arrays a layer's chunks write their copies into, given back as a chunk is laid again or let go of and taken
 * by the next: a whole map laid again makes no garbage. By the number of floats, in the sizes of `pooledCount`
 *
 * @beta
 */
export class FoliagePool {
	private readonly free = new Map<number, Float32Array[]>()

	/** An array of room for `count` copies of `stride` floats each, at least: its own length, the pool's size */
	take(count: number, stride: number): Float32Array {
		const length = pooledCount(count) * stride
		const array = this.free.get(length)?.pop()
		return array ?? new Float32Array(length)
	}

	/** An array taken from it, given back: none for nothing */
	give(array: Float32Array | undefined): void {
		if (!array) return
		let list = this.free.get(array.length)
		if (!list) this.free.set(array.length, (list = []))
		if (list.length < KEPT) list.push(array)
	}

	/** Floats it holds, unused */
	get held(): number {
		let floats = 0
		for (const [length, list] of this.free) floats += length * list.length
		return floats
	}

	/** Everything it holds let go of */
	clear(): void {
		this.free.clear()
	}
}

/**
 * A map's cells cut into chunks of `size` cells (`FOLIAGE_CHUNK`), by key (`z * across + x` in chunks): which wait to
 * be laid, whole or where their cells changed, laid nearest a point first within the frame's budget; where what is laid
 * in each stands (its bounds), and the level each is drawn at by its distance from the camera
 *
 * @beta
 */
export class FoliageChunks {
	/** Chunks across the map */
	readonly across: number
	/** Chunks down the map */
	readonly down: number
	/** Chunks in all */
	readonly count: number
	/**
	 * Where what is laid in each chunk stands, in world units: the least x, y, z and the greatest, six numbers a chunk.
	 * The least past the greatest for a chunk with nothing
	 */
	readonly bounds: Float32Array
	/** The level each chunk is drawn at (`FOLIAGE_LEVEL`), as `level` or `measure` last said */
	readonly levels: Uint8Array
	/** How far each chunk's bounds were from the camera as `measure` last said: Infinity for a chunk with nothing */
	readonly distances: Float32Array
	/** The cells that changed since their chunk was laid, a byte a cell of the map: what is laid again of a chunk not laid whole */
	readonly changed: Uint8Array
	/** Whether each chunk waits: 0 not, 1 for its changed cells, 2 whole */
	private readonly waits: Uint8Array
	private waitingCount = 0
	/** Chunks laid since it was made, all together: what a test counts */
	laidCount = 0
	/** About the most milliseconds a chunk took to lay of late: one is not begun where it would not fit */
	private longestChunk = 0
	/** Milliseconds the laying took since `startLaying`, in how many runs, the longest run */
	readonly laying = { ms: 0, runs: 0, longest: 0, chunks: 0 }

	constructor(
		/** The map's cells across */
		readonly width: number,
		/** The map's cells down */
		readonly depth: number,
		/** Cells across a chunk */
		readonly size = FOLIAGE_CHUNK
	) {
		this.across = Math.max(1, Math.ceil(width / size))
		this.down = Math.max(1, Math.ceil(depth / size))
		this.count = this.across * this.down
		this.bounds = new Float32Array(this.count * 6)
		this.levels = new Uint8Array(this.count)
		this.distances = new Float32Array(this.count).fill(Infinity)
		this.waits = new Uint8Array(this.count)
		this.changed = new Uint8Array(width * depth)
		for (let key = 0; key < this.count; key++) this.empty(key)
	}

	/** The chunk a cell is in, by the cell's index (row by row) */
	keyOf(cell: number): number {
		const x = cell % this.width
		const z = (cell - x) / this.width
		return Math.floor(z / this.size) * this.across + Math.floor(x / this.size)
	}

	/** The first column of a chunk's cells */
	x0(key: number): number {
		return (key % this.across) * this.size
	}
	/** The first row of a chunk's cells */
	z0(key: number): number {
		return Math.floor(key / this.across) * this.size
	}
	/** Past the last column of a chunk's cells */
	x1(key: number): number {
		return Math.min(this.width, this.x0(key) + this.size)
	}
	/** Past the last row of a chunk's cells */
	z1(key: number): number {
		return Math.min(this.depth, this.z0(key) + this.size)
	}

	/** How many chunks wait to be laid */
	get pending(): number {
		return this.waitingCount
	}

	/** Whether a chunk waits to be laid, and how: 0 not, 1 where its cells changed, 2 whole */
	waiting(key: number): number {
		return this.waits[key]
	}

	/** A chunk to be laid whole */
	mark(key: number): void {
		if (!this.waits[key]) this.waitingCount++
		this.waits[key] = 2
	}

	/** Every chunk to be laid whole */
	markAll(): void {
		for (let key = 0; key < this.count; key++) this.mark(key)
	}

	/** Cells that changed: their chunks to be laid again where they did. How many chunks wait now */
	markCells(cells: readonly number[]): number {
		const { changed, waits } = this
		const all = this.width * this.depth
		for (let i = 0; i < cells.length; i++) {
			const cell = cells[i]
			if (!(cell >= 0 && cell < all)) continue
			changed[cell] = 1
			const key = this.keyOf(cell)
			if (!waits[key]) {
				waits[key] = 1
				this.waitingCount++
			}
		}
		return this.waitingCount
	}

	/** A chunk laid: it waits no more, and none of its cells is changed */
	done(key: number): void {
		if (this.waits[key]) this.waitingCount--
		this.waits[key] = 0
		const { changed, width } = this
		const x0 = this.x0(key)
		const x1 = this.x1(key)
		for (let z = this.z0(key), z1 = this.z1(key); z < z1; z++) changed.fill(0, z * width + x0, z * width + x1)
		this.laidCount++
	}

	/** The waiting chunk nearest a point of the ground (its middle's), -1 when none waits */
	nearest(x: number, z: number): number {
		if (!this.waitingCount) return -1
		const { waits, size, across } = this
		let best = -1
		let least = Infinity
		for (let key = 0; key < this.count; key++) {
			if (!waits[key]) continue
			const dx = (key % across) * size + size / 2 - x
			const dz = Math.floor(key / across) * size + size / 2 - z
			const d = dx * dx + dz * dz
			if (d < least) {
				least = d
				best = key
			}
		}
		return best
	}

	/**
	 * Lays the waiting chunks, the nearest a point first, as long as the frame's budget for it lasts (its `foliage` work),
	 * or all of them with no budget. A chunk is never cut: one is not begun where the longest laid so far would not fit
	 * in what is left of the room (one is always laid where the budget lets the work go ahead). `lay` is told each and
	 * whether whole; each is `done` after. How many it laid
	 */
	layWaiting(x: number, z: number, budget: FrameBudget | undefined, lay: (key: number, whole: boolean) => void): number {
		if (!this.waitingCount) return 0
		const started = performance.now()
		const room = budget ? budget.room('foliage') : Infinity
		const run = budget?.run('foliage')
		let laid = 0
		while (this.waitingCount) {
			if (run?.over()) break
			if (laid && performance.now() - started + this.longestChunk > room) break
			const key = this.nearest(x, z)
			const at = performance.now()
			lay(key, this.waits[key] === 2)
			this.done(key)
			this.longestChunk = Math.max(this.longestChunk * 0.98, performance.now() - at)
			laid++
		}
		run?.end()
		this.counted(performance.now() - started, laid)
		return laid
	}

	/** Lays at once the waiting chunks `test` says, whatever the budget (a few cells changed, what is in view): how many */
	layNow(test: (key: number) => boolean, lay: (key: number, whole: boolean) => void, budget?: FrameBudget): number {
		if (!this.waitingCount) return 0
		const started = performance.now()
		let laid = 0
		for (let key = 0; key < this.count && this.waitingCount; key++) {
			if (!this.waits[key] || !test(key)) continue
			lay(key, this.waits[key] === 2)
			this.done(key)
			laid++
		}
		const ms = performance.now() - started
		if (laid) budget?.spend('foliage', ms)
		this.counted(ms, laid)
		return laid
	}

	/** The counts of `laying` begun again: a new laying of the layer starts */
	startLaying(): void {
		const { laying } = this
		laying.ms = laying.runs = laying.longest = laying.chunks = 0
	}

	private counted(ms: number, laid: number): void {
		if (!laid) return
		const { laying } = this
		laying.ms += ms
		laying.runs++
		laying.chunks += laid
		laying.longest = Math.max(laying.longest, ms)
	}

	/** A chunk with nothing laid in it: its bounds empty */
	empty(key: number): void {
		const { bounds } = this
		bounds.fill(Infinity, key * 6, key * 6 + 3)
		bounds.fill(-Infinity, key * 6 + 3, key * 6 + 6)
	}

	/** Whether a chunk has anything laid in it, by its bounds */
	has(key: number): boolean {
		return this.bounds[key * 6] <= this.bounds[key * 6 + 3]
	}

	/** How far a point is from what is laid in a chunk (its bounds), in world units: 0 inside, Infinity for a chunk with nothing */
	distance(key: number, x: number, y: number, z: number): number {
		const { bounds } = this
		const at = key * 6
		if (bounds[at] > bounds[at + 3]) return Infinity
		const dx = Math.max(bounds[at] - x, 0, x - bounds[at + 3])
		const dy = Math.max(bounds[at + 1] - y, 0, y - bounds[at + 4])
		const dz = Math.max(bounds[at + 2] - z, 0, z - bounds[at + 5])
		return Math.sqrt(dx * dx + dy * dy + dz * dz)
	}

	/**
	 * Every chunk's distance from a point (the camera) and its level by it (`level`), into `distances` and `levels`: once
	 * a frame, for all of them, nothing made
	 */
	measure(x: number, y: number, z: number, edges: ArrayLike<number>): void {
		const { bounds, levels, distances } = this
		const mid = edges[0]
		const far = edges[1]
		const none = edges[2]
		for (let key = 0, at = 0; key < this.count; key++, at += 6) {
			if (bounds[at] > bounds[at + 3]) {
				distances[key] = Infinity
				continue
			}
			const dx = Math.max(bounds[at] - x, 0, x - bounds[at + 3])
			const dy = Math.max(bounds[at + 1] - y, 0, y - bounds[at + 4])
			const dz = Math.max(bounds[at + 2] - z, 0, z - bounds[at + 5])
			const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
			distances[key] = distance
			const was = levels[key]
			let level = 0
			if (distance >= mid * (was > 0 ? HOLD : 1)) level = 1
			if (distance >= far * (was > 1 ? HOLD : 1)) level = 2
			if (distance >= none * (was > 2 ? HOLD : 1)) level = 3
			levels[key] = level
		}
	}

	/**
	 * The level a chunk is drawn at, at this distance (`FOLIAGE_LEVEL`): past `edges[0]` mid, past `edges[1]` far, past
	 * `edges[2]` none (Infinity for an edge not set). A chunk comes back to a nearer level only closer than its edge by
	 * `DETAIL_HYSTERESIS`, so that it does not flicker at the edge. Kept in `levels`
	 */
	level(key: number, distance: number, edges: ArrayLike<number>): FoliageLevel {
		const was = this.levels[key]
		let level = 0
		for (let i = 0; i < 3; i++) if (distance >= edges[i] * (was > i ? HOLD : 1)) level = i + 1
		this.levels[key] = level
		return level as FoliageLevel
	}
}
