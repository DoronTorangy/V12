/** How the map's own water lies, by the map's vertices: how high, how deep, how far from its shore, which way it flows, and what the shader is told of it */
import type { Terrain } from '@v12-engine/engine'
import { bakingShoreField, type ShoreField } from '@v12-engine/client'
import { UNDER } from './seaShader'
import { edgeHeight } from './shape'

/** Vertices from the first corner up to the second, which is not one of them */
export interface Box {
	x0: number
	z0: number
	x1: number
	z1: number
}

/** How far from a change the nearest water may be another, in cells: past it nobody looks */
const REACH = 12
/** Changes nearer to each other than this, in cells, are one: what is worked out again round them would be the same */
const ONE = 16
/** How many cells across a piece of a change is worked out in one go, at most */
const GO = 48
/** How often the way to the shore is blurred, a cell each way each time: its breakers have no corners */
const BLURS = 4

/** Water whose shore is this far, in cells, is wide: waves run on it and break */
const WIDE = 7
/** Fewer cells of water than this, all of one body, are no sea and no great lake: no swell runs on a pool */
const BODY = 1100
/** Ground that stands this much over the water at its edge is a wall: waves run on into it and break there, not before it */
const WALL = 0.8
/** How much further its shore is told to be than it is, in cells */
const RUNS_ON = 14
/** Ground this much lower than the water beside it is no bank of it */
const LOW = 0.6

type Wet = Pick<Terrain, 'width' | 'depth' | 'vertsX' | 'water' | 'waterHeights'>

/** Puts a box to those there are, one with whatever lies near it: what is far apart stays apart, so that nothing between is touched */
export function join(boxes: readonly Box[], box: Box): Box[] {
	const apart = (a: Box) => a.x0 - ONE > box.x1 || box.x0 - ONE > a.x1 || a.z0 - ONE > box.z1 || box.z0 - ONE > a.z1
	const near = boxes.findIndex((a) => !apart(a))
	if (near < 0) return [...boxes, box]
	const a = boxes[near]
	const both = { x0: Math.min(a.x0, box.x0), z0: Math.min(a.z0, box.z0), x1: Math.max(a.x1, box.x1), z1: Math.max(a.z1, box.z1) }
	return join(
		boxes.filter((_, i) => i !== near),
		both
	)
}

/** The same in pieces, none of them more than a frame has time for */
export function* pieces(boxes: readonly Box[]): Generator<Box> {
	for (const { x0, z0, x1, z1 } of boxes) {
		for (let z = z0; z < z1; z += GO) for (let x = x0; x < x1; x += GO) yield { x0: x, z0: z, x1: Math.min(x + GO, x1), z1: Math.min(z + GO, z1) }
	}
}

/** Whether a vertex is a corner of a wet cell */
function isWet({ width, depth, water }: Wet, x: number, z: number): boolean {
	const cell = (cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < width && cz < depth && water[cz * width + cx] > 0
	return cell(x, z) || cell(x - 1, z) || cell(x, z - 1) || cell(x - 1, z - 1)
}

/**
 * How high the water stands at a vertex. The engine has the ground's own height, near enough, where nothing is wet: water drawn to
 * that climbs whatever wall it stands under. Here it goes on level into its bank, as high as at the wet corners round
 */
export function levelAt(terrain: Wet, x: number, z: number): number {
	const { width, depth, vertsX, waterHeights } = terrain
	const own = waterHeights[z * vertsX + x]
	if (isWet(terrain, x, z)) return own
	let [sum, count] = [0, 0]
	for (let nz = Math.max(z - 1, 0); nz <= Math.min(z + 1, depth); nz++) {
		for (let nx = Math.max(x - 1, 0); nx <= Math.min(x + 1, width); nx++) {
			if (!isWet(terrain, nx, nz)) continue
			sum += waterHeights[nz * vertsX + nx]
			count++
		}
	}
	return count ? sum / count : own
}

export class WaterSurface {
	readonly heights: Float32Array
	/** How deep it is: under nothing on land */
	readonly depths: Float32Array
	/** How high it would stand anywhere: the height of the nearest water */
	readonly levels: Float32Array
	/** How far that is, in cells */
	private readonly to: Float32Array
	/** How open each place lies to a sea or a wide lake, 0..1: a pool and a ditch have no surf */
	exposed: Float32Array
	/** Whether the shore nearest to each place is a wall, 0 or 1 */
	private walled: Uint8Array
	/** Whether a sea runs here that is high enough to run on into its walls (`RUNS_ON`): a lake lies still at its steepest bank */
	runsOn = true
	field?: ShoreField
	/** The ground, the water's height and which cells are wet, as they were when somebody last asked what is new */
	private readonly known: { ground: Float32Array; water: Float32Array; wet: Uint8Array }

	constructor(private readonly terrain: Terrain) {
		const { heights, waterHeights, water } = terrain
		this.known = { ground: heights.slice(), water: waterHeights.slice(), wet: water.map((kind) => (kind ? 1 : 0)) as Uint8Array }
		const count = terrain.waterHeights.length
		this.heights = new Float32Array(count)
		this.depths = new Float32Array(count)
		this.levels = new Float32Array(count)
		this.exposed = new Float32Array(count)
		this.walled = new Uint8Array(count)
		this.to = new Float32Array(count).fill(Infinity)
	}

	/**
	 * Where the water lies otherwise in these cells than when this was last asked: wet or dry, higher or lower, or the ground by it.
	 * None where tiles were painted, cells shut, or ground changed that no water is near
	 */
	news({ x0, z0, x1, z1 }: Box = this.all): Box[] {
		const { terrain, to } = this
		const { ground, water: stood, wet } = this.known
		const { vertsX, vertsZ, width, depth, heights, waterHeights, water } = terrain
		let found: Box[] = []
		// (each piece by itself: what changed at two ends of a wide area is two changes)
		for (const piece of pieces([{ x0, z0, x1, z1 }])) {
			let [left, top, right, bottom] = [Infinity, Infinity, 0, 0]
			for (let z = piece.z0; z < piece.z1; z++) {
				for (let x = piece.x0; x < piece.x1; x++) {
					const i = z * vertsX + x
					const cell = z * width + x
					const is = x < width && z < depth && water[cell] ? 1 : 0
					const turned = x < width && z < depth && wet[cell] !== is
					if (!turned && stood[i] === waterHeights[i] && ground[i] === heights[i]) continue
					if (turned) wet[cell] = is
					// (where nothing is wet its water only follows the ground, and ground far from any is nothing to it)
					const rose = stood[i] !== waterHeights[i] && isWet(terrain, x, z)
					const by = ground[i] !== heights[i] && to[i] <= REACH
					stood[i] = waterHeights[i]
					ground[i] = heights[i]
					if (!turned && !rose && !by) continue
					left = Math.min(left, x)
					top = Math.min(top, z)
					right = Math.max(right, x + (turned ? 2 : 1))
					bottom = Math.max(bottom, z + (turned ? 2 : 1))
				}
			}
			if (right) found = join(found, { x0: left, z0: top, x1: Math.min(right, vertsX), z1: Math.min(bottom, vertsZ) })
		}
		return found
	}

	/** How high and how deep it is, all of it or where the ground or the water changed: gives back where it may be another now */
	settle(changed: Box = this.all): Box {
		const { terrain } = this
		const { width, depth, heights } = terrain
		// (a cell further: the surface goes on into the bank by one)
		const near = this.grown(changed, 1)
		this.each(near, (x, z, i) => {
			this.heights[i] = levelAt(terrain, x, z)
			// (the engine raises the bed at the map's very edge)
			const inside = x > 0 && z > 0 && x < width && z < depth
			this.depths[i] = this.heights[i] - (inside ? heights[i] : edgeHeight(terrain, x, z))
		})
		const seen = this.grown(near, REACH)
		this.spread(seen)
		return seen
	}

	/** Where its shores are and which way it flows, all of it or round what changed: by far the dearer of the two */
	bake(changed?: Box): void {
		for (const _ of this.baking(changed && [changed], []));
	}

	/** The same a step at a time, for a game that runs meanwhile: puts where it may be another now to `areas` */
	*baking(changed: readonly Box[] | undefined, areas: Box[]): Generator<void> {
		for (const box of changed ? pieces(changed) : [undefined]) {
			const { field, area } = yield* bakingShoreField(this.terrain, box && this.field, box)
			this.field = field
			areas.push(area)
			yield
		}
		const body = this.bodies()
		yield
		yield* this.expose(body)
	}

	/** Carries how far the nearest wide water is over all of the map */
	private *expose(body: Uint32Array): Generator<void> {
		const { vertsX, vertsZ } = this.terrain
		const { distance } = this.field!
		const far = new Float32Array(distance.length)
		for (let i = 0; i < far.length; i++) far[i] = distance[i] >= WIDE && body[i] >= BODY ? 0 : 1e3
		for (const way of [1, -1]) {
			for (let n = 0; n < far.length; n++) {
				const i = way > 0 ? n : far.length - 1 - n
				const x = i % vertsX
				const z = (i - x) / vertsX
				if (way > 0 ? x > 0 : x < vertsX - 1) far[i] = Math.min(far[i], far[i - way] + 1)
				if (way > 0 ? z > 0 : z < vertsZ - 1) far[i] = Math.min(far[i], far[i - way * vertsX] + 1)
			}
		}
		yield
		this.wall()
		// (past its shore by a few steps: the wash runs up there)
		for (let i = 0; i < far.length; i++) this.exposed[i] = Math.min(Math.max((WIDE * 2.6 - far[i]) / WIDE, 0), 1)
	}

	/** How large the water is that each vertex is of, in vertices; what lies at the map's edge goes on past it */
	private bodies(): Uint32Array {
		const { vertsX, vertsZ } = this.terrain
		const { distance } = this.field!
		const size = new Uint32Array(distance.length)
		const all = new Uint32Array(distance.length)
		for (let first = 0; first < size.length; first++) {
			if (size[first] || distance[first] <= 0) continue
			let [count, edge] = [1, 0]
			all[0] = first
			size[first] = 1
			const take = (next: number) => {
				if (size[next] || distance[next] <= 0) return
				size[next] = 1
				all[count++] = next
			}
			for (let n = 0; n < count; n++) {
				const i = all[n]
				const x = i % vertsX
				const z = (i - x) / vertsX
				if (x === 0 || z === 0 || x === vertsX - 1 || z === vertsZ - 1) edge++
				if (x > 0) take(i - 1)
				if (x < vertsX - 1) take(i + 1)
				if (z > 0) take(i - vertsX)
				if (z < vertsZ - 1) take(i + vertsX)
			}
			const whole = count + edge * 30
			for (let n = 0; n < count; n++) size[all[n]] = whole
		}
		return size
	}

	/** Finds the walls the sea stands at, and carries which shore is one over the water by it */
	private wall(): void {
		const { vertsX, vertsZ, heights } = this.terrain
		const { distance } = this.field!
		const away = new Float32Array(distance.length).fill(Infinity)
		for (let i = 0; i < away.length; i++) {
			if (distance[i] <= 0 || distance[i] > 1.5) continue
			const x = i % vertsX
			let top = -Infinity
			for (const step of [-2, -1, 1, 2]) {
				if (x + step >= 0 && x + step < vertsX) top = Math.max(top, heights[i + step])
				if (heights[i + step * vertsX] !== undefined) top = Math.max(top, heights[i + step * vertsX])
			}
			away[i] = 0
			this.walled[i] = top - this.levels[i] > WALL ? 1 : 0
		}
		for (const way of [1, -1]) {
			for (let n = 0; n < away.length; n++) {
				const i = way > 0 ? n : away.length - 1 - n
				const x = i % vertsX
				const z = (i - x) / vertsX
				const take = (from: number) => {
					if (away[from] + 1 < away[i]) [away[i], this.walled[i]] = [away[from] + 1, this.walled[from]]
				}
				if (way > 0 ? x > 0 : x < vertsX - 1) take(i - way)
				if (way > 0 ? z > 0 : z < vertsZ - 1) take(i - way * vertsX)
			}
		}
	}

	/** Which way it flows at a vertex, as long as it is fast: narrow water on level ground hardly moves */
	flowAt(vertex: number): [x: number, z: number] {
		const { vertsX, vertsZ } = this.terrain
		const { flow } = this.field!
		const [x, z] = [flow[vertex * 2], flow[vertex * 2 + 1]]
		if (!x && !z) return [0, 0]
		// (its fall over a few cells either way, in cells a cell)
		const at = (reach: number) => {
			const px = Math.min(Math.max(Math.round((vertex % vertsX) + x * reach), 0), vertsX - 1)
			const pz = Math.min(Math.max(Math.round(Math.floor(vertex / vertsX) + z * reach), 0), vertsZ - 1)
			return this.levels[pz * vertsX + px]
		}
		const fast = 0.3 + 0.7 * Math.min(Math.abs(at(-4) - at(4)) / 0.35, 1)
		return [x * fast, z * fast]
	}

	/** How far a vertex is from the nearest water, in cells */
	near(vertex: number): number {
		return this.to[vertex]
	}

	get all(): Box {
		return { x0: 0, z0: 0, x1: this.terrain.vertsX, z1: this.terrain.vertsZ }
	}

	/** The height of the nearest water over the ground of a box: carried from each vertex to the next, there and back */
	private spread(box: Box): void {
		const { terrain, levels, to } = this
		const { vertsX } = terrain
		this.each(box, (x, z, i) => {
			const wet = isWet(terrain, x, z)
			to[i] = wet ? 0 : Infinity
			levels[i] = this.heights[i]
		})
		const read = this.grown(box, 1)
		const take = (i: number, x: number, z: number, step: number) => {
			if (x < read.x0 || z < read.z0 || x >= read.x1 || z >= read.z1) return
			const from = z * vertsX + x
			if (to[from] + step < to[i]) [to[i], levels[i]] = [to[from] + step, levels[from]]
		}
		const pass = (x: number, z: number, i: number, way: 1 | -1) => {
			take(i, x - way, z, 1)
			take(i, x, z - way, 1)
			take(i, x - way, z - way, Math.SQRT2)
			take(i, x + way, z - way, Math.SQRT2)
		}
		this.each(box, (x, z, i) => pass(x, z, i, 1))
		for (let z = box.z1 - 1; z >= box.z0; z--) for (let x = box.x1 - 1; x >= box.x0; x--) pass(x, z, z * vertsX + x, -1)
	}

	/**
	 * What the shader reads of a box, four numbers a vertex: the water's height, the ground's (`UNDER` less where it is dry and lies
	 * lower than the water by it, as behind a dyke), how far the shore is, and how much surf rolls in there
	 */
	lie(box: Box): Float32Array {
		const { terrain } = this
		const { width, depth, heights } = terrain
		const row = box.x1 - box.x0
		const out = new Float32Array(row * (box.z1 - box.z0) * 4)
		// (one further than is asked, so that a part of the map has at its edge what the part beside it has)
		const wide = this.grown(box, 1)
		const shore = this.shores(wide)
		const wideRow = wide.x1 - wide.x0
		this.each(box, (x, z, i) => {
			const inside = x > 0 && z > 0 && x < width && z < depth
			const ground = inside ? heights[i] : edgeHeight(terrain, x, z)
			const level = this.levels[i]
			const under = isWet(terrain, x, z) ? 0 : level - ground
			const at = (z - box.z0) * row + x - box.x0
			// (a step of ground a little lower than the water beside it is its bank)
			// (breakers go towards a shore: midway between two there are none)
			const here = (z - wide.z0) * wideRow + x - wide.x0
			const slope = (step: number, low: boolean, high: boolean) =>
				((high ? shore[here + step] : shore[here]) - (low ? shore[here - step] : shore[here])) / (low && high ? 2 : 1)
			const towards = Math.hypot(slope(1, x > wide.x0, x < wide.x1 - 1), slope(wideRow, z > wide.z0, z < wide.z1 - 1))
			const surf = (this.walled[i] ? 0 : this.exposed[i]) * Math.min(Math.max((towards - 0.45) / 0.35, 0), 1)
			out.set([level, under >= LOW ? ground - UNDER : under > 0 ? level + 0.06 : ground, shore[here], surf], at * 4)
		})
		return out
	}

	/** How far the shore is in a box (a wall is told to be further: see `RUNS_ON`), blurred: each the mean of itself and those round it, over and over */
	private shores(box: Box): Float32Array {
		const read = this.grown(box, BLURS)
		const row = read.x1 - read.x0
		const rows = read.z1 - read.z0
		let from = new Float32Array(row * rows)
		this.each(read, (x, z, i) => void (from[(z - read.z0) * row + x - read.x0] = this.toShore(i)))
		let to = new Float32Array(from.length)
		for (let time = 0; time < BLURS * 2; time++) {
			// along, then down
			const [step, last, across] = time % 2 ? [row, rows - 1, false] : [1, row - 1, true]
			for (let z = 0; z < rows; z++) {
				for (let x = 0; x < row; x++) {
					const i = z * row + x
					const along = across ? x : z
					to[i] = (from[along ? i - step : i] + from[i] + from[along < last ? i + step : i]) / 3
				}
			}
			;[from, to] = [to, from]
		}
		const out = new Float32Array((box.x1 - box.x0) * (box.z1 - box.z0))
		let next = 0
		this.each(box, (x, z) => void (out[next++] = from[(z - read.z0) * row + x - read.x0]))
		return out
	}

	private toShore(vertex: number): number {
		const far = this.field?.distance[vertex] ?? 0
		return far > 0 && this.runsOn ? far + this.walled[vertex] * this.exposed[vertex] * RUNS_ON : far
	}

	private grown({ x0, z0, x1, z1 }: Box, by: number): Box {
		const { vertsX, vertsZ } = this.terrain
		return { x0: Math.max(x0 - by, 0), z0: Math.max(z0 - by, 0), x1: Math.min(x1 + by, vertsX), z1: Math.min(z1 + by, vertsZ) }
	}

	private each({ x0, z0, x1, z1 }: Box, what: (x: number, z: number, vertex: number) => void): void {
		const { vertsX } = this.terrain
		for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) what(x, z, z * vertsX + x)
	}
}
