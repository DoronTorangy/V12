/*
 * Where the waterfalls are (WT2), and the shape of each: found where a map's water spills from one level to a lower one
 * (over a cliff, down a ramp) or its surface steps down between two cells of water, or placed by hand
 * (`MapWaterfall`). The sheet of each follows the water down: over the ground and the water while they are above where
 * it would fall, through the air past an edge, until it lands. No Babylon here, so it is tested without a screen
 */
import type { MapWaterfall, WaterFalls } from '#client/client/maps/looks'

/** The ground and the water a fall is found on and falls over: a `Terrain`'s */
export interface FallGround {
	readonly width: number
	readonly depth: number
	readonly vertsX: number
	/** The ground's height and the water's surface, a vertex each, row by row */
	readonly heights: ArrayLike<number>
	readonly waterHeights: ArrayLike<number>
	/** A cell's water (`WATER_*`, 0 for none) and its level, row by row */
	readonly water: ArrayLike<number>
	readonly levels: ArrayLike<number>
}

/**
 * A waterfall as it is drawn: found from the ground and the water, or placed by hand (`MapWaterfall`)
 *
 * @beta
 */
export interface Waterfall {
	/** The middle of its lip, where the water goes over */
	x: number
	/** The ground axis along which `x` is not measured, of the middle of its lip, in cells */
	z: number
	/** The way it falls, turned around the up axis in radians as facings turn (0 toward +z) */
	facing: number
	/** How wide it is across, in cells */
	width: number
	/** How high the water it spills from is, and where it lands */
	top: number
	/** The height the water lands at, in cells */
	bottom: number
	/** How far ahead of its lip it lands, in cells */
	length: number
	/** The map's waterfall it is (`MapWaterfall.id`), where it was placed by hand; found when left out */
	placed?: number
}

/** The widest a found fall is, in cells: a longer edge is more than one */
export const WIDEST_FALL = 8
/** How far back from its lip a fall's sheet begins, at most, in cells: down a ramp, where the water starts to slope */
const FURTHEST_BACK = 6
/** How far ahead of its lip a fall can land, at most, in cells */
const FURTHEST_AHEAD = 8
/** How much the water's surface falls a cell, at least, for a ramp's slope to be a part of the fall */
const SLOPING = 0.15
/** How high over the water and the ground the sheet runs */
const OVER = 0.05
/** How much the sheet curves down as it goes past an edge: its fall in height over the distance squared */
const ARC = 2.4
/** A step along a fall as its shape is worked out, in cells */
const STEP = 0.05

/** The height of the water's surface at a point, over the triangles the ground has (`Terrain.heightAt`) */
function sampled(values: ArrayLike<number>, ground: FallGround, x: number, z: number): number {
	const cx = Math.min(Math.max(x, 0), ground.width)
	const cz = Math.min(Math.max(z, 0), ground.depth)
	const ix = Math.min(Math.floor(cx), ground.width - 1)
	const iz = Math.min(Math.floor(cz), ground.depth - 1)
	const fx = cx - ix
	const fz = cz - iz
	const i = iz * ground.vertsX + ix
	const a = values[i]
	const b = values[i + 1]
	const c = values[i + ground.vertsX]
	const d = values[i + ground.vertsX + 1]
	if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz
	return d + (c - d) * (1 - fx) + (b - d) * (1 - fz)
}

/** Whether the cell a point is in has water */
function wetAt(ground: FallGround, x: number, z: number): boolean {
	const cx = Math.floor(x)
	const cz = Math.floor(z)
	return cx >= 0 && cz >= 0 && cx < ground.width && cz < ground.depth && ground.water[cz * ground.width + cx] !== 0
}

/** What the water runs over at a point: the water's surface where it is over the ground in a cell of water, else the ground */
export function surfaceAt(ground: FallGround, x: number, z: number): number {
	const land = sampled(ground.heights, ground, x, z)
	if (!wetAt(ground, x, z)) return land
	return Math.max(land, sampled(ground.waterHeights, ground, x, z))
}

/** The way a facing points: (sin, cos), as facings turn */
const way = (facing: number) => ({ x: Math.sin(facing), z: Math.cos(facing) })

/** The four ways water can spill from a cell to the next: the step, and the facing */
const WAYS = [
	{ dx: 1, dz: 0, facing: Math.PI / 2 },
	{ dx: -1, dz: 0, facing: -Math.PI / 2 },
	{ dx: 0, dz: 1, facing: 0 },
	{ dx: 0, dz: -1, facing: Math.PI }
] as const

/**
 * The falls found on the ground and its water: wherever water spills from a cell to the next of a lower level (a cliff,
 * the middle of a ramp) or its surface falls `least` or more between them, each run of such edges one way along the
 * same line a fall (`WIDEST_FALL` across at most), as wide as `width` of it. Their lips stand at the edge; their tops
 * are the water they spill from, their feet where they land (`fallShape` works out how far)
 */
export function findWaterfalls(ground: FallGround, look: Pick<WaterFalls, 'least' | 'width'> = {}): Waterfall[] {
	const { width, depth, vertsX, waterHeights, water, levels } = ground
	const least = look.least ?? 1
	const share = Math.min(Math.max(look.width ?? 0.9, 0.2), 1)
	// each cell of water's surface: the highest of its corners (a corner at the foot of a cliff is the level below's)
	const surface = new Float32Array(width * depth).fill(Number.NaN)
	for (let cz = 0; cz < depth; cz++)
		for (let cx = 0; cx < width; cx++) {
			const c = cz * width + cx
			if (!water[c]) continue
			const v = cz * vertsX + cx
			surface[c] = Math.max(waterHeights[v], waterHeights[v + 1], waterHeights[v + vertsX], waterHeights[v + vertsX + 1])
		}
	const falls: Waterfall[] = []
	for (const step of WAYS) {
		// along the line of the edge: x for a fall toward z, z for one toward x
		const alongX = step.dx === 0
		const lines = alongX ? depth : width
		const span = alongX ? width : depth
		for (let line = 0; line < lines; line++) {
			let run: { from: number; top: number; bottom: number } | undefined
			const close = (to: number) => {
				if (!run) return
				for (let from = run.from; from < to; from += WIDEST_FALL) falls.push(fallAt(step, line, from, Math.min(from + WIDEST_FALL, to), run, share))
				run = undefined
			}
			for (let k = 0; k < span; k++) {
				const cx = alongX ? k : line
				const cz = alongX ? line : k
				const nx = cx + step.dx
				const nz = cz + step.dz
				const a = cz * width + cx
				const b = nz * width + nx
				const spills =
					nx >= 0 &&
					nz >= 0 &&
					nx < width &&
					nz < depth &&
					water[a] !== 0 &&
					water[b] !== 0 &&
					(levels[a] > levels[b] ? surface[a] - surface[b] > SLOPING : surface[a] - surface[b] >= least)
				if (!spills) {
					close(k)
					continue
				}
				// a run goes on where the drop is about the same: another height is another fall
				if (run && Math.abs(surface[a] - surface[b] - (run.top - run.bottom)) > 1) close(k)
				if (!run) run = { from: k, top: surface[a], bottom: surface[b] }
				else {
					run.top = Math.max(run.top, surface[a])
					run.bottom = Math.min(run.bottom, surface[b])
				}
			}
			close(span)
		}
	}
	return falls
}

/** A found fall of a run of edges, `from` up to `to` along its line */
function fallAt(step: (typeof WAYS)[number], line: number, from: number, to: number, run: { top: number; bottom: number }, share: number): Waterfall {
	const middle = (from + to) / 2
	// the lip: on the edge between the cells, past the cell the water spills from
	const across = step.dx === 0 ? line + (step.dz > 0 ? 1 : 0) : line + (step.dx > 0 ? 1 : 0)
	const x = step.dx === 0 ? middle : across
	const z = step.dx === 0 ? across : middle
	return { x, z, facing: step.facing, width: (to - from) * share, top: run.top, bottom: run.bottom, length: 1 }
}

/**
 * A fall placed by hand (`MapWaterfall`), as it is drawn: its top the water or the ground at its lip, its foot where
 * what is ahead of it stops falling (or as far below as it says)
 */
export function placedWaterfall(ground: FallGround, placed: MapWaterfall): Waterfall {
	const ahead = way(placed.facing)
	const at = (s: number) => surfaceAt(ground, placed.x + ahead.x * s, placed.z + ahead.z * s)
	const top = at(-0.05)
	let length = 1
	let bottom = top - (placed.drop ?? 0)
	if (placed.drop === undefined) {
		// ahead, until it stops falling: the foot of the cliff, the water below
		bottom = at(0.25)
		for (let s = 0.25; s <= FURTHEST_AHEAD; s += 0.25) {
			const next = at(s + 0.25)
			if (s >= 0.5 && next > bottom - 0.05) break
			bottom = Math.min(bottom, next)
			length = s + 0.25
		}
	} else length = Math.max(1, Math.sqrt(Math.max(placed.drop, 0) / ARC) + 0.5)
	return { x: placed.x, z: placed.z, facing: placed.facing, width: Math.max(placed.width ?? 2, 0.25), top, bottom, length, placed: placed.id }
}

/**
 * The line a fall's water takes, down the middle or at a place across it (`side`, in cells from the middle): points
 * along the way it faces (`s`, from its lip) with their heights, from where the water begins to slope toward the lip to
 * where it lands. The water runs over the ground and the water while they are above where it would fall, and through
 * the air past an edge, leaving it the way it was going and curving down; it ends where it comes down to its foot
 */
export function fallShape(ground: FallGround, fall: Waterfall, side = 0): { s: number; y: number }[] {
	const ahead = way(fall.facing)
	const across = { x: ahead.z, z: -ahead.x }
	const ox = fall.x + across.x * side
	const oz = fall.z + across.z * side
	const under = (s: number) => surfaceAt(ground, ox + ahead.x * s, oz + ahead.z * s) + OVER
	// back from the lip, as far as the water slopes down to it (a ramp's), at least a little way
	let start = -0.5
	if (fall.placed === undefined) {
		start = -1
		while (start > -FURTHEST_BACK && under(start - 0.5) - under(start) > SLOPING * 0.5) start -= 0.5
	}
	const bottom = fall.bottom + OVER
	const points = [{ s: start, y: under(start) }]
	let y = points[0].y
	let slope = 0
	let s = start
	let flying = false
	const end = fall.length + FURTHEST_AHEAD / 2
	while (s < end) {
		s += STEP
		// through the air, curving down; on what is under it where that is higher
		const free = y + slope * STEP - ARC * STEP * STEP
		const next = Math.max(free, under(s))
		if (next > free + 1e-6) {
			// on the ground or the water: as it goes, never up a slope faster than it comes, nor down one in a leap
			slope = Math.max((next - y) / STEP, -0.6)
			flying = false
		} else {
			slope -= 2 * ARC * STEP
			flying = true
		}
		y = next
		points.push({ s, y })
		// landed: at its foot, or past where it lands and no longer falling
		if (y <= bottom + 1e-3 && s > 0) break
		if (!flying && s > fall.length + 0.5 && y < fall.top - (fall.top - fall.bottom) * 0.8) break
	}
	return points
}
