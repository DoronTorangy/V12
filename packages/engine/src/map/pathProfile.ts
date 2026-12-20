import { hypot } from '../exactMath'
import { clamp, smoothstep } from '../math'
import { WATER_DEEP, WATER_SHALLOW } from '../terrain'
import type { GameMap, MapPath, PathProfile } from './types'

/*
 * Roads and rivers carved as the terrain is worked out (EQ19): a path with a profile (`MapPath.profile`) lowers and
 * levels the ground under it from the map's own land, which stays as it is painted, so the bed follows the path's
 * points wherever they go, and an edit of a few cells works out a few cells again (`updateMapTerrain`'s area). The same
 * in every engine: square roots, sums and smoothsteps, no sines.
 */

/**
 * How deep the ground is under water, by its kind (none, shallow, deep)
 *
 * @internal
 */
export const WATER_DEPTH = [0, 0.45, 1.6]

/**
 * How far along a path its land is averaged each way, in cells: what makes a road as smooth along it as a road is
 *
 * @beta
 */
export const PROFILE_SMOOTH = 4

/**
 * How far a path's profile reaches from its line, in cells: half its bed and its banks
 *
 * @beta
 */
export function profileReach(path: Pick<MapPath, 'width' | 'profile'>): number {
	const profile = path.profile ?? {}
	return Math.max(profile.width ?? path.width, 1) / 2 + Math.max(profile.banks ?? 2, 0)
}

/** How deep the water in a profile's bed is */
const waterOf = (profile: PathProfile) => (!profile.water ? 0 : (profile.depth ?? 0) >= 1 ? WATER_DEEP : WATER_SHALLOW)

/** How far the land along a path is read, in cells: every half a cell from each point */
const STEP = 0.5

/**
 * A path's line as the carve reads it: its segments, how far along each begins, and its land along it smoothed (from
 * each point every half a cell, so a moved point changes the samples of its own two segments alone)
 */
interface Line {
	points: { x: number; z: number }[]
	starts: number[]
	along: number[]
	height: number[]
}

/** The map's own land at a point, between its corners: the heights a carve starts from */
function landAt(map: GameMap, x: number, z: number): number {
	const vx = map.width + 1
	const fx = clamp(x, 0, map.width)
	const fz = clamp(z, 0, map.depth)
	const ix = Math.min(Math.floor(fx), map.width - 1)
	const iz = Math.min(Math.floor(fz), map.depth - 1)
	const tx = fx - ix
	const tz = fz - iz
	const g = map.ground
	const a = g[iz * vx + ix] + (g[iz * vx + ix + 1] - g[iz * vx + ix]) * tx
	const b = g[(iz + 1) * vx + ix] + (g[(iz + 1) * vx + ix + 1] - g[(iz + 1) * vx + ix]) * tx
	return a + (b - a) * tz
}

function lineOf(map: GameMap, path: MapPath): Line {
	const { points } = path
	const starts = [0]
	const along: number[] = []
	const raw: number[] = []
	for (let i = 0; i < points.length - 1; i++) {
		const a = points[i]
		const b = points[i + 1]
		const length = hypot(b.x - a.x, b.z - a.z)
		starts.push(starts[i] + length)
		for (let d = 0; d < length; d += STEP) {
			const t = d / length
			along.push(starts[i] + d)
			raw.push(landAt(map, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t))
		}
	}
	const last = points[points.length - 1]
	along.push(starts[starts.length - 1])
	raw.push(landAt(map, last.x, last.z))
	// each sample the mean of those within PROFILE_SMOOTH of it along the path
	const height = new Array<number>(raw.length)
	let from = 0
	let to = 0
	let sum = 0
	for (let k = 0; k < raw.length; k++) {
		while (to < raw.length && along[to] <= along[k] + PROFILE_SMOOTH) sum += raw[to++]
		while (along[from] < along[k] - PROFILE_SMOOTH) sum -= raw[from++]
		height[k] = sum / (to - from)
	}
	return { points, starts, along, height }
}

/** The smoothed land at a distance along a line */
function heightAlong(line: Line, at: number): number {
	const { along, height } = line
	if (at <= along[0]) return height[0]
	if (at >= along[along.length - 1]) return height[height.length - 1]
	let lo = 0
	let hi = along.length - 1
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1
		if (along[mid] <= at) lo = mid
		else hi = mid
	}
	const span = along[hi] - along[lo] || 1
	return height[lo] + (height[hi] - height[lo]) * ((at - along[lo]) / span)
}

/** The nearest point of a line to a point within `reach`: how far, and how far along; nothing beyond `reach` */
function nearest(line: Line, x: number, z: number, reach: number): { distance: number; along: number } | undefined {
	let best = reach
	let along = -1
	const { points, starts } = line
	for (let i = 0; i < points.length - 1; i++) {
		const a = points[i]
		const b = points[i + 1]
		// (a segment whose box is out of reach is not looked at)
		if (x < Math.min(a.x, b.x) - best || x > Math.max(a.x, b.x) + best || z < Math.min(a.z, b.z) - best || z > Math.max(a.z, b.z) + best) continue
		const dx = b.x - a.x
		const dz = b.z - a.z
		const span = dx * dx + dz * dz
		const t = span ? clamp(((x - a.x) * dx + (z - a.z) * dz) / span, 0, 1) : 0
		const d = hypot(x - (a.x + dx * t), z - (a.z + dz * t))
		if (d <= best) {
			best = d
			along = starts[i] + t * (starts[i + 1] - starts[i])
		}
	}
	return along < 0 ? undefined : { distance: best, along }
}

/**
 * The ground the paths with a profile carve, for the corners `x0..x1` × `z0..z1` (row by row), and the water they put
 * in the cells `x0 - 1..x1` × `z0 - 1..z1` (row by row; 0 where they put none): nothing where no profile reaches
 *
 * @internal
 */
export function profiledGround(
	map: GameMap,
	x0: number,
	z0: number,
	x1: number,
	z1: number
): { ground: Float64Array; water: Uint8Array | undefined } | undefined {
	const profiled = map.paths.filter((path) => path.profile && path.points.length > 1)
	if (!profiled.length) return undefined
	const vx = map.width + 1
	const row = x1 - x0 + 1
	let ground: Float64Array | undefined
	let water: Uint8Array | undefined
	const cellRow = x1 - x0 + 2
	/** The corners as the map has them, the first time a profile reaches one */
	const corners = (): Float64Array => {
		if (ground) return ground
		ground = new Float64Array(row * (z1 - z0 + 1))
		for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) ground[(z - z0) * row + (x - x0)] = map.ground[z * vx + x]
		return ground
	}
	for (const path of profiled) {
		const profile = path.profile!
		const reach = profileReach(path)
		const xs = path.points.map((p) => p.x)
		const zs = path.points.map((p) => p.z)
		if (Math.max(...xs) + reach < x0 - 1 || Math.min(...xs) - reach > x1 || Math.max(...zs) + reach < z0 - 1 || Math.min(...zs) - reach > z1) continue
		const line = lineOf(map, path)
		const half = Math.max(profile.width ?? path.width, 1) / 2
		const banks = Math.max(profile.banks ?? 2, 0)
		const kind = waterOf(profile)
		// with water in it, the water is part of the depth: the bed is lowered by the rest
		const lowered = Math.max((profile.depth ?? 0) - WATER_DEPTH[kind], 0)
		const vx0 = Math.max(Math.floor(Math.min(...xs) - reach), x0)
		const vz0 = Math.max(Math.floor(Math.min(...zs) - reach), z0)
		const vx1 = Math.min(Math.ceil(Math.max(...xs) + reach), x1)
		const vz1 = Math.min(Math.ceil(Math.max(...zs) + reach), z1)
		for (let iz = vz0; iz <= vz1; iz++) {
			for (let ix = vx0; ix <= vx1; ix++) {
				const near = nearest(line, ix, iz, reach)
				if (!near) continue
				const carved = corners()
				// on the bed all of it; over the banks less and less, eased
				const weight = near.distance <= half ? 1 : 1 - smoothstep(0, 1, (near.distance - half) / (banks || 1))
				const at = (iz - z0) * row + (ix - x0)
				const bed = heightAlong(line, near.along) - lowered
				carved[at] += (bed - carved[at]) * weight
			}
		}
		if (!kind) continue
		for (let cz = Math.max(vz0 - 1, z0 - 1, 0); cz <= Math.min(vz1, z1, map.depth - 1); cz++) {
			for (let cx = Math.max(vx0 - 1, x0 - 1, 0); cx <= Math.min(vx1, x1, map.width - 1); cx++) {
				const near = nearest(line, cx + 0.5, cz + 0.5, half)
				if (!near) continue
				corners()
				water ??= new Uint8Array(cellRow * (z1 - z0 + 2))
				const at = (cz - z0 + 1) * cellRow + (cx - x0 + 1)
				water[at] = Math.max(water[at], kind)
			}
		}
	}
	return ground && { ground, water }
}
