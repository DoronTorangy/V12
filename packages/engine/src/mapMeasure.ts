import { footprintOf } from './defs'
import type { PlayerId } from './entity'
import { BuildGrid, footprintCell } from './grid'
import { type GameMap, mapTerrain } from './map'
import { mapCells } from './mapCheck'
import type { Vec2 } from './math'
import type { Registry } from './registry'
import { hypot } from './exactMath'

/**
 * A way on foot over a map: its length, and the points it goes through
 *
 * @beta
 */
export interface Walk {
	/** The length of the way, in cells */
	length: number
	/** The points the way goes through, from its start to its end */
	points: Vec2[]
}

/** How the cells of a map are walked: which are open, and between which a step is no cliff */
interface Walking {
	width: number
	depth: number
	open: Uint8Array
	passable(a: number, b: number): boolean
	/** The open cell nearest a point, for what stands on cells nothing walks on, or -1 */
	cellAt(point: Vec2): number
}

function walking(map: GameMap, registry: Registry): Walking {
	const { width, depth, levels, ramps } = map
	const { open } = mapCells(map, registry, mapTerrain(map), true)
	const cellAt = (point: Vec2) => {
		const cx = Math.floor(point.x)
		const cz = Math.floor(point.z)
		for (let r = 0; r <= 6; r++) {
			for (let z = cz - r; z <= cz + r; z++) {
				for (let x = cx - r; x <= cx + r; x++) {
					if (x < 0 || z < 0 || x >= width || z >= depth || Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue
					if (open[z * width + x]) return z * width + x
				}
			}
		}
		return -1
	}
	return { width, depth, open, passable: (a, b) => levels[a] === levels[b] || ramps[a] > 0 || ramps[b] > 0, cellAt }
}

/** The way on foot between two cells: A* over the cells, eight ways, corners not cut. Nothing when there is none */
function walk(walking: Walking, from: number, to: number): Walk | undefined {
	const { width, depth, open, passable } = walking
	if (from < 0 || to < 0) return undefined
	const cells = width * depth
	const cost = new Float32Array(cells).fill(Infinity)
	const came = new Int32Array(cells).fill(-1)
	const closed = new Uint8Array(cells)
	const tx = to % width
	const tz = Math.floor(to / width)
	const guess = (c: number) => {
		const dx = Math.abs((c % width) - tx)
		const dz = Math.abs(Math.floor(c / width) - tz)
		return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
	}
	// a binary heap of cells by cost and guess
	const heap: number[] = []
	const score = new Float32Array(cells)
	const push = (c: number) => {
		heap.push(c)
		let i = heap.length - 1
		while (i > 0) {
			const parent = (i - 1) >> 1
			if (score[heap[parent]] <= score[heap[i]]) break
			;[heap[parent], heap[i]] = [heap[i], heap[parent]]
			i = parent
		}
	}
	const pop = () => {
		const top = heap[0]
		const last = heap.pop()!
		if (heap.length) {
			heap[0] = last
			let i = 0
			for (;;) {
				const left = i * 2 + 1
				const right = left + 1
				let least = i
				if (left < heap.length && score[heap[left]] < score[heap[least]]) least = left
				if (right < heap.length && score[heap[right]] < score[heap[least]]) least = right
				if (least === i) break
				;[heap[least], heap[i]] = [heap[i], heap[least]]
				i = least
			}
		}
		return top
	}
	cost[from] = 0
	score[from] = guess(from)
	push(from)
	while (heap.length) {
		const c = pop()
		if (closed[c]) continue
		if (c === to) break
		closed[c] = 1
		const x = c % width
		const z = (c - x) / width
		for (let dz = -1; dz <= 1; dz++) {
			for (let dx = -1; dx <= 1; dx++) {
				if (!dx && !dz) continue
				const nx = x + dx
				const nz = z + dz
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
				const n = nz * width + nx
				if (!open[n] || closed[n] || !passable(c, n)) continue
				// a diagonal step only past two open cells: no cutting the corner of a cliff
				if (dx && dz) {
					const side1 = z * width + nx
					const side2 = nz * width + x
					if (!open[side1] || !open[side2] || !passable(c, side1) || !passable(c, side2)) continue
				}
				const next = cost[c] + (dx && dz ? Math.SQRT2 : 1)
				if (next >= cost[n]) continue
				cost[n] = next
				came[n] = c
				score[n] = next + guess(n)
				push(n)
			}
		}
	}
	if (!Number.isFinite(cost[to])) return undefined
	const points: Vec2[] = []
	for (let c = to; c >= 0; c = came[c]) points.push({ x: (c % width) + 0.5, z: Math.floor(c / width) + 0.5 })
	return { length: cost[to], points: points.reverse() }
}

/**
 * The way on foot between two points of a map, with what the checks count as in the way. Nothing when there is none
 *
 * @beta
 */
export function walkBetween(map: GameMap, registry: Registry, from: Vec2, to: Vec2): Walk | undefined {
	const cells = walking(map, registry)
	return walk(cells, cells.cellAt(from), cells.cellAt(to))
}

/**
 * How many cells each open cell is from what is not: half the width of the way there. A passage two cells wide has
 * cells 1 from its sides in its middle
 */
function clearance(walking: Walking): Float32Array {
	const { width, depth, open } = walking
	const far = new Float32Array(width * depth)
	for (let c = 0; c < far.length; c++) far[c] = open[c] ? Infinity : 0
	// two passes of a chamfer distance, eight ways
	const step = (c: number, x: number, z: number, dx: number, dz: number, weight: number) => {
		const nx = x + dx
		const nz = z + dz
		const next = nx < 0 || nz < 0 || nx >= width || nz >= depth ? 0 : far[nz * width + nx]
		if (next + weight < far[c]) far[c] = next + weight
	}
	for (let z = 0; z < depth; z++) {
		for (let x = 0; x < width; x++) {
			const c = z * width + x
			if (!far[c]) continue
			step(c, x, z, -1, 0, 1)
			step(c, x, z, 0, -1, 1)
			step(c, x, z, -1, -1, Math.SQRT2)
			step(c, x, z, 1, -1, Math.SQRT2)
		}
	}
	for (let z = depth - 1; z >= 0; z--) {
		for (let x = width - 1; x >= 0; x--) {
			const c = z * width + x
			if (!far[c]) continue
			step(c, x, z, 1, 0, 1)
			step(c, x, z, 0, 1, 1)
			step(c, x, z, 1, 1, Math.SQRT2)
			step(c, x, z, -1, 1, Math.SQRT2)
		}
	}
	return far
}

/**
 * What one player's start has around it
 *
 * @beta
 */
export interface StartMeasure {
	/** The player the start is for */
	player: PlayerId
	/** The start's name, as the map names its player */
	name: string
	/** The way on foot to the nearest mine, and how much it holds. Nothing without a mine they can walk to */
	mine?: { distance: number; amount: number; at: Vec2 }
	/** How many cells within `BUILD_REACH` of the start can be built on */
	buildable: number
	/** Trees within `BUILD_REACH` of the start */
	trees: number
}

/**
 * A number of a map a game measures of its own (`MapEditorDef.measure`): the length of the road, for a tower defense
 *
 * @beta
 */
export interface GameMeasure {
	/** The name of the measure, as the editor shows it */
	name: string
	/** The measured number or text */
	value: number | string
}

/**
 * What a map is like to play on, measured (see `measureMap`)
 *
 * @beta
 */
export interface MapReport {
	/** The way on foot between every two starts: how far a rush goes. Nothing for starts cut off from each other */
	rushes: { from: PlayerId; to: PlayerId; length?: number; points?: Vec2[] }[]
	/** The narrowest place on the ways between the starts, and how wide it is */
	narrowest?: { width: number; at: Vec2 }
	/** The measure of every player's start */
	starts: StartMeasure[]
	/** What each start has that another has more than `FAIR_MARGIN` more of: what is not fair */
	unfair: string[]
	/** The numbers the game measures of its own (`MapEditorDef.measure`) */
	game: GameMeasure[]
}

/**
 * How far around a start counts as its ground, for building and trees
 *
 * @beta
 */
export const BUILD_REACH = 16
/**
 * How much more one start can have of something than another before it is not fair, as a part
 *
 * @internal
 */
export const FAIR_MARGIN = 0.15
/** The ends of a way, in cells, where the bases stand: the narrowest place is looked for between them */
const BASE_ROOM = 8

/**
 * What a map is like to play on: the way on foot between every two starts, the narrowest place on those ways, and for
 * each start the nearest mine and how much it holds, the ground around it that can be built on, and its trees; side
 * by side, with what one start has much more of than another said. Then what the game measures of its own
 *
 * @beta
 */
export function measureMap(map: GameMap, registry: Registry): MapReport {
	const cells = walking(map, registry)
	const terrain = mapTerrain(map)
	const grid = new BuildGrid(terrain)
	const { built } = mapCells(map, registry, terrain)
	const starts = map.players.filter((player) => player.start)
	const rushes: MapReport['rushes'] = []
	for (let i = 0; i < starts.length; i++) {
		for (let j = i + 1; j < starts.length; j++) {
			const way = walk(cells, cells.cellAt(starts[i].start!), cells.cellAt(starts[j].start!))
			rushes.push({ from: starts[i].id, to: starts[j].id, ...(way && { length: Math.round(way.length * 10) / 10, points: way.points }) })
		}
	}
	// the narrowest place on the ways between the bases, not in the bases
	const far = clearance(cells)
	let narrowest: MapReport['narrowest']
	for (const rush of rushes) {
		const points = rush.points ?? []
		for (let i = BASE_ROOM; i < points.length - BASE_ROOM; i++) {
			const c = Math.floor(points[i].z) * cells.width + Math.floor(points[i].x)
			const width = Math.round((far[c] * 2 - 1) * 10) / 10
			if (!narrowest || width < narrowest.width) narrowest = { width, at: points[i] }
		}
	}
	const mines = map.objects.filter((object) => {
		if (!registry.units.has(object.type)) return false
		const def = registry.unit(object.type)
		return def.kind === 'resource' && footprintOf(def).w >= 2
	})
	const measures: StartMeasure[] = starts.map((player) => {
		const start = player.start!
		const from = cells.cellAt(start)
		let mine: StartMeasure['mine']
		for (const object of mines) {
			const way = walk(cells, from, cells.cellAt(object))
			if (!way || (mine && way.length >= mine.distance)) continue
			const def = registry.unit(object.type)
			mine = { distance: Math.round(way.length * 10) / 10, amount: object.amount ?? def.resource?.amount ?? 0, at: { x: object.x, z: object.z } }
		}
		let buildable = 0
		for (let z = Math.floor(start.z - BUILD_REACH); z <= Math.ceil(start.z + BUILD_REACH); z++) {
			for (let x = Math.floor(start.x - BUILD_REACH); x <= Math.ceil(start.x + BUILD_REACH); x++) {
				if (hypot(x + 0.5 - start.x, z + 0.5 - start.z) > BUILD_REACH) continue
				if (grid.isBuildable(x, z) && !built[z * map.width + x]) buildable++
			}
		}
		const trees = map.objects.filter((object) => {
			if (!registry.units.has(object.type) || hypot(object.x - start.x, object.z - start.z) > BUILD_REACH) return false
			const def = registry.unit(object.type)
			return def.kind === 'resource' && footprintOf(def).w < 2
		}).length
		return { player: player.id, name: player.name, ...(mine && { mine }), buildable, trees }
	})
	// what is not fair: one start with much more of something than another
	const unfair: string[] = []
	const compare = (what: string, value: (start: StartMeasure) => number | undefined, more = 'more') => {
		const values = measures.map((start) => ({ start, value: value(start) }))
		const known = values.filter((entry) => entry.value !== undefined) as { start: StartMeasure; value: number }[]
		if (known.length < 2) return
		const most = known.reduce((a, b) => (b.value > a.value ? b : a))
		const least = known.reduce((a, b) => (b.value < a.value ? b : a))
		if (most.value > least.value * (1 + FAIR_MARGIN) && most.value - least.value > 1) {
			unfair.push(`${most.start.name} has ${more} ${what} than ${least.start.name}: ${most.value} against ${least.value}`)
		}
	}
	compare('way to their nearest mine', (start) => start.mine?.distance, 'a longer')
	compare('gold in their nearest mine', (start) => start.mine?.amount)
	compare('ground to build on', (start) => start.buildable)
	compare('trees near their start', (start) => start.trees)
	return {
		rushes: rushes.map(({ points: _, ...rush }) => rush),
		...(narrowest && { narrowest }),
		starts: measures,
		unfair,
		game: registry.module?.editor?.measure?.(map, registry) ?? []
	}
}

/**
 * Seconds a unit type takes over a way on foot, at the speed it starts with
 *
 * @beta
 */
export const walkingTime = (registry: Registry, type: string, length: number): number | undefined => {
	if (!registry.units.has(type)) return undefined
	const speed = registry.unit(type).stats.moveSpeed ?? 0
	return speed > 0 ? Math.round((length / speed) * 10) / 10 : undefined
}

/** The cell of a footprint, for drawing where a mine stands */
export const footprintAt = (registry: Registry, type: string, at: Vec2) => {
	const { w, d } = footprintOf(registry.unit(type))
	return footprintCell(at.x, at.z, w, d)
}
