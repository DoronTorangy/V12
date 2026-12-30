/*
 * The shore as the waves see it (WT1): for every vertex of the map, how far it is from where the water meets the bank
 * (in the water, a positive number of cells; on land, a negative one), and which way the water flows there (a river's
 * way downstream; nothing in still water). Worked out from the terrain's heights and its water's, once a map and again
 * where the ground or the water is changed. No Babylon here, so it is tested and measured without a screen
 */
import { smoothstep } from '@v12-engine/engine'

/** How far from the shore the field is worked out, in cells: past it, the open water is as far as it gets */
export const SHORE_REACH = 24
/** How far onto the land the field goes below zero, in cells: the waves' foam runs a little up the bank */
export const SHORE_BELOW = 2
/** How much the water's surface falls a cell before it flows downhill at all, and before it flows as fast as it gets */
const SLOPE_STILL = 0.01
const SLOPE_FLOWING = 0.05
/** How wide water is, across, at most, to flow along its banks as a river rather than break on them, in cells */
export const RIVER_WIDTH = 7

/**
 * The heights the field is worked out from: a `Terrain`'s
 *
 * @beta
 */
export interface WaterGround {
	/** How many vertices it has across, west to east */
	readonly vertsX: number
	/** How many it has north to south */
	readonly vertsZ: number
	/** The ground's height, a vertex each, row by row */
	readonly heights: ArrayLike<number>
	/** The water's surface, the same way */
	readonly waterHeights: ArrayLike<number>
}

/**
 * The field: a number and a direction for every vertex, row by row
 *
 * @beta
 */
export interface ShoreField {
	/** How many vertices it has across, west to east */
	readonly vertsX: number
	/** How many it has north to south */
	readonly vertsZ: number
	/** How far from the shore, in cells: up to `SHORE_REACH` in the water, down to `-SHORE_BELOW` on land */
	readonly distance: Float32Array
	/** Which way the water flows, two a vertex (x, z), as long as it is fast: 0 still, 1 a river */
	readonly flow: Float32Array
}

/** A vertex is in the water where the water's surface is over the ground there */
const wetAt = (ground: WaterGround, v: number) => ground.waterHeights[v] > ground.heights[v]

/**
 * The vertices a change touched: those `x0` up to `x1` and `z0` up to `z1` (the ends not included)
 *
 * @beta
 */
export interface FieldArea {
	/** Its west edge */
	x0: number
	/** Its north edge */
	z0: number
	/** Its east edge */
	x1: number
	/** Its south edge */
	z1: number
}

/** The part of the map worked out from, in vertices: its corner, and how many across and down */
interface ReadBox {
	x0: number
	z0: number
	width: number
	height: number
}

/**
 * Works the field out: all of it, or the vertices a change to `area` can have touched, into the field given (the same
 * size) in place. A vertex is touched as far as the field reaches round the change (a river's banks a little further);
 * what it is worked out from reaches as far again, so a part gives the very numbers the whole would. Gives back the
 * vertices it wrote
 *
 * @beta
 */
export function bakeShoreField(ground: WaterGround, field?: ShoreField, area?: FieldArea): { field: ShoreField; area: FieldArea } {
	const work = bakingShoreField(ground, field, area)
	for (;;) {
		const { done, value } = work.next()
		if (done) return value
	}
}

/**
 * The same a step at a time (`bakeShoreField`), for a game whose water rises while it is played: a step a frame. The field
 * is written in the last step, at once
 *
 * @beta
 */
export function* bakingShoreField(
	ground: WaterGround,
	field?: ShoreField,
	area?: FieldArea
): Generator<void, { field: ShoreField; area: FieldArea }, void> {
	const { vertsX, vertsZ } = ground
	const whole = !field || field.vertsX !== vertsX || field.vertsZ !== vertsZ || !area
	const out: ShoreField =
		field && field.vertsX === vertsX && field.vertsZ === vertsZ
			? field
			: { vertsX, vertsZ, distance: new Float32Array(vertsX * vertsZ), flow: new Float32Array(vertsX * vertsZ * 2) }
	const reach = SHORE_REACH + RIVER_WIDTH
	const grow = (box: FieldArea): FieldArea => ({
		x0: Math.max(box.x0 - reach, 0),
		z0: Math.max(box.z0 - reach, 0),
		x1: Math.min(box.x1 + reach, vertsX),
		z1: Math.min(box.z1 + reach, vertsZ)
	})
	const write = whole ? { x0: 0, z0: 0, x1: vertsX, z1: vertsZ } : grow(area!)
	const read = whole ? write : grow(write)
	const box: ReadBox = { x0: read.x0, z0: read.z0, width: read.x1 - read.x0, height: read.z1 - read.z0 }
	if (box.width <= 0 || box.height <= 0) return { field: out, area: write }
	const wet = new Uint8Array(box.width * box.height)
	for (let z = 0; z < box.height; z++)
		for (let x = 0; x < box.width; x++) wet[z * box.width + x] = wetAt(ground, (z + box.z0) * vertsX + x + box.x0) ? 1 : 0
	// in the water, the way to the nearest dry vertex; on land, to the nearest wet one
	const toDry = nearest(wet, box.width, box.height, 0)
	yield
	const toWet = nearest(wet, box.width, box.height, 1)
	yield
	const flow = flowOf(ground, wet, toDry, box, whole ? undefined : out.flow)
	yield
	for (let z = write.z0; z < write.z1; z++) {
		for (let x = write.x0; x < write.x1; x++) {
			const local = (z - box.z0) * box.width + x - box.x0
			const v = z * vertsX + x
			out.distance[v] = wet[local]
				? Math.min(Math.hypot(toDry.dx[local], toDry.dz[local]), SHORE_REACH)
				: -Math.min(Math.hypot(toWet.dx[local], toWet.dz[local]), SHORE_BELOW)
			out.flow[v * 2] = flow[local * 2]
			out.flow[v * 2 + 1] = flow[local * 2 + 1]
		}
	}
	return { field: out, area: write }
}

/** Far: no vertex of the kind sought within the part worked out */
const FAR = 16384

/**
 * The way from every vertex to the nearest vertex whose `mask` is `kind` (Danielsson's two passes, eight neighbours: a
 * vector a vertex, each taken from a neighbour's plus the step to it). Off the part, nothing is of either kind: water
 * that runs off the map is open water, not shore
 */
function nearest(mask: Uint8Array, width: number, height: number, kind: number): { dx: Int16Array; dz: Int16Array } {
	const dx = new Int16Array(width * height)
	const dz = new Int16Array(width * height)
	for (let i = 0; i < mask.length; i++) if (mask[i] !== kind) dx[i] = dz[i] = FAR
	const length = (i: number) => dx[i] * dx[i] + dz[i] * dz[i]
	const take = (i: number, from: number, ox: number, oz: number) => {
		if (dx[from] === FAR) return
		const x = dx[from] + ox
		const z = dz[from] + oz
		if (x * x + z * z < length(i)) {
			dx[i] = x
			dz[i] = z
		}
	}
	for (let z = 0; z < height; z++) {
		for (let x = 0; x < width; x++) {
			const i = z * width + x
			if (x > 0) take(i, i - 1, -1, 0)
			if (z > 0) {
				take(i, i - width, 0, -1)
				if (x > 0) take(i, i - width - 1, -1, -1)
				if (x < width - 1) take(i, i - width + 1, 1, -1)
			}
		}
		for (let x = width - 2; x >= 0; x--) take(z * width + x, z * width + x + 1, 1, 0)
	}
	for (let z = height - 1; z >= 0; z--) {
		for (let x = width - 1; x >= 0; x--) {
			const i = z * width + x
			if (x < width - 1) take(i, i + 1, 1, 0)
			if (z < height - 1) {
				take(i, i + width, 0, 1)
				if (x < width - 1) take(i, i + width + 1, 1, 1)
				if (x > 0) take(i, i + width - 1, -1, 1)
			}
		}
		for (let x = 1; x < width; x++) take(z * width + x, z * width + x - 1, -1, 0)
	}
	return { dx, dz }
}

/**
 * Which way the water flows, a vertex at a time, in the part read (`box`, a vertex a value): downhill where its surface
 * falls (a river down a valley), and along its banks where it is narrow (a river on level ground), each narrow stretch
 * one way along all of it: the way its surface falls, else the way it flowed before it was worked out again (`before`,
 * the whole field's), else east, else south
 */
function flowOf(
	ground: WaterGround,
	wet: Uint8Array,
	toDry: { dx: Int16Array; dz: Int16Array },
	box: ReadBox,
	before: Float32Array | undefined
): Float32Array {
	const { vertsX, waterHeights } = ground
	const { x0, z0, width, height } = box
	const flow = new Float32Array(width * height * 2)
	// downhill: the surface's slope, from the wet vertices either side
	const downhill = new Float32Array(width * height * 2)
	const surface = (x: number, z: number, at: number) =>
		x >= 0 && x < width && z >= 0 && z < height && wet[z * width + x] ? waterHeights[(z + z0) * vertsX + x + x0] : at
	for (let z = 0; z < height; z++) {
		for (let x = 0; x < width; x++) {
			const i = z * width + x
			if (!wet[i]) continue
			const at = waterHeights[(z + z0) * vertsX + x + x0]
			const gx = (surface(x + 1, z, at) - surface(x - 1, z, at)) / 2
			const gz = (surface(x, z + 1, at) - surface(x, z - 1, at)) / 2
			const slope = Math.hypot(gx, gz)
			const fast = smoothstep(SLOPE_STILL, SLOPE_FLOWING, slope)
			if (fast <= 0) continue
			downhill[i * 2] = (-gx / slope) * fast
			downhill[i * 2 + 1] = (-gz / slope) * fast
		}
	}
	// narrow water: along its banks, across from the nearest bank to the other within `RIVER_WIDTH`
	const along = new Float32Array(width * height * 2)
	const narrow = new Uint8Array(width * height)
	for (let z = 0; z < height; z++) {
		for (let x = 0; x < width; x++) {
			const i = z * width + x
			const ox = toDry.dx[i]
			const oz = toDry.dz[i]
			if (!wet[i] || ox === FAR) continue
			const near = Math.hypot(ox, oz)
			if (near > RIVER_WIDTH / 2 + 0.5) continue
			const ux = ox / near
			const uz = oz / near
			// away from the nearest bank, until the other: within the width of a river
			let across = 0
			for (let k = 1; k <= RIVER_WIDTH - near + 1; k++) {
				const px = Math.round(x - ux * k)
				const pz = Math.round(z - uz * k)
				if (px < 0 || pz < 0 || px >= width || pz >= height) break
				if (!wet[pz * width + px]) {
					across = k
					break
				}
			}
			if (!across) continue
			narrow[i] = 1
			along[i * 2] = -uz
			along[i * 2 + 1] = ux
		}
	}
	// each stretch of narrow water turned one way along all of it: from a vertex to its neighbours, agreeing
	const seen = new Uint8Array(width * height)
	const queue = new Int32Array(width * height)
	for (let start = 0; start < narrow.length; start++) {
		if (!narrow[start] || seen[start]) continue
		let head = 0
		let tail = 0
		queue[tail++] = start
		seen[start] = 1
		let fall = 0
		let was = 0
		while (head < tail) {
			const i = queue[head++]
			const x = i % width
			const z = (i - x) / width
			fall += along[i * 2] * downhill[i * 2] + along[i * 2 + 1] * downhill[i * 2 + 1]
			if (before) {
				const v = (z + z0) * vertsX + x + x0
				was += along[i * 2] * before[v * 2] + along[i * 2 + 1] * before[v * 2 + 1]
			}
			for (let nz = Math.max(z - 1, 0); nz <= Math.min(z + 1, height - 1); nz++) {
				for (let nx = Math.max(x - 1, 0); nx <= Math.min(x + 1, width - 1); nx++) {
					const n = nz * width + nx
					if (!narrow[n] || seen[n]) continue
					seen[n] = 1
					if (along[n * 2] * along[i * 2] + along[n * 2 + 1] * along[i * 2 + 1] < 0) {
						along[n * 2] = -along[n * 2]
						along[n * 2 + 1] = -along[n * 2 + 1]
					}
					queue[tail++] = n
				}
			}
		}
		// the way its surface falls; else the way it went before; else east, else south
		const first = queue[0]
		const turn =
			Math.abs(fall) > 1e-3 ? fall : Math.abs(was) > 1e-3 ? was : Math.abs(along[first * 2]) > 1e-3 ? along[first * 2] : along[first * 2 + 1]
		if (turn < 0)
			for (let k = 0; k < tail; k++) {
				const i = queue[k]
				along[i * 2] = -along[i * 2]
				along[i * 2 + 1] = -along[i * 2 + 1]
			}
	}
	for (let i = 0; i < narrow.length; i++) {
		const hx = downhill[i * 2]
		const hz = downhill[i * 2 + 1]
		const fast = Math.hypot(hx, hz)
		if (narrow[i]) {
			// a river: along its banks, as fast as it gets, leaning downhill where its surface falls
			const fx = along[i * 2] + hx
			const fz = along[i * 2 + 1] + hz
			const length = Math.hypot(fx, fz) || 1
			flow[i * 2] = fx / length
			flow[i * 2 + 1] = fz / length
		} else if (fast > 0) {
			flow[i * 2] = hx
			flow[i * 2 + 1] = hz
		}
	}
	// smoothed over the wet vertices round each, twice: the banks' directions are a vertex's steps (an eighth of a turn
	// apart), and a river's ripples turn with it rather than at once. A river stays as fast as it gets
	let from = flow
	for (let pass = 0; pass < SMOOTHING; pass++) {
		const to = new Float32Array(from.length)
		for (let z = 0; z < box.height; z++) {
			for (let x = 0; x < width; x++) {
				const i = z * width + x
				if (!wet[i]) continue
				let sx = 0
				let sz = 0
				let count = 0
				for (let nz = Math.max(z - 1, 0); nz <= Math.min(z + 1, box.height - 1); nz++)
					for (let nx = Math.max(x - 1, 0); nx <= Math.min(x + 1, width - 1); nx++) {
						const n = nz * width + nx
						if (!wet[n]) continue
						sx += from[n * 2]
						sz += from[n * 2 + 1]
						count++
					}
				to[i * 2] = sx / count
				to[i * 2 + 1] = sz / count
			}
		}
		from = to
	}
	for (let i = 0; i < narrow.length; i++) {
		if (!narrow[i]) continue
		const length = Math.hypot(from[i * 2], from[i * 2 + 1])
		if (length < 0.2) continue
		from[i * 2] /= length
		from[i * 2 + 1] /= length
	}
	return from
}

/** How many times the flow is smoothed over the vertices round each */
const SMOOTHING = 2
