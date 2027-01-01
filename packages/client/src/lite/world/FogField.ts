/**
 * The fog of war as a field of brightness a cell: the CPU half of the client's `FogRenderer` (`client/FogRenderer.ts`),
 * sum for sum, written into a texture a rectangle at a time (the renderer's `fogOfWar`, a byte a cell, which every
 * kind of material reads through the frame's `worldOver`).
 *
 * What the player's team sees of the map (`FogState`) gives each cell a level (seen, seen once, never; beyond the
 * bounds of play as seen once whatever is seen); each cell's target is the mean of its level and its neighbours', so
 * the edges are soft; what is shown eases towards the target, so sight fades in and out instead of popping. The map
 * is cut in squares of `TILE` cells: a change of sight softens, eases and writes the squares it touched only. A view
 * asks for softer edges (`softness`: the mean over more cells, taken twice), and for another pace as it opens and closes.
 *
 * What the fog hides is hidden by each view (`entity.hidden`); what lies beyond the bounds is the renderer's
 * (`world.beyond`, from `beyondShapeOf`).
 */
import { clamp, type FogSettings, type FogState, type MapEnvironment } from '@v12-engine/engine'
import type { WorldState } from '@v12-engine/render'
import type { FogBeyond, FogBrightness } from '#client/client/FogRenderer'

/** Brightness of the three fog states */
const UNEXPLORED = 0.0
const EXPLORED = 0.42
const VISIBLE = 1
/** A version no fog has: worked out again at the next `update`, only the squares that changed written */
const STALE = -2
/** How many of its squares are worked out in a frame at most under a shroud, but for a map just opened: an army on the move changes nearly all of them at once */
const AT_ONCE = 8
/** How ragged the edges are where a shroud does not say (`FogShroud.ragged`) */
const RAGGED = 0.5

/**
 * Sums of `count` places in a line, each with those up to `far` before and after it, weighed `far + 1` in the middle and less by one a step: two
 * runs of sums, so that it costs the same however far. `from` begins `far` places before the first, `step` apart
 */
function spread(
	from: Float64Array,
	start: number,
	step: number,
	count: number,
	far: number,
	sums: Float64Array,
	to: Float64Array,
	first: number,
	stride: number
): void {
	let sum = 0
	for (let k = 0; k < far; k++) sum += from[start + k * step]
	for (let k = 0; k < count + far; k++) {
		sum += from[start + (k + far) * step]
		sums[k] = sum
		sum -= from[start + k * step]
	}
	sum = 0
	for (let k = 0; k < far; k++) sum += sums[k]
	for (let k = 0; k < count; k++) {
		sum += sums[k + far]
		to[first + k * stride] = sum
		sum -= sums[k]
	}
}

/** A share of the light, 0..1, and more or less of it in the middle of its way than at its ends */
function frayed(share: number, by: number): number {
	if (share <= 0) return 0
	if (share >= 1) return 1
	return clamp(share + by * share * (1 - share), 0, 1)
}

/** How far the light falls about each cell of a map, -1..1: in tongues of a few cells, and each cell a little by itself */
function fraysOf(width: number, depth: number): Float32Array {
	const out = new Float32Array(width * depth)
	const hash = (x: number, z: number) => {
		let n = Math.imul(x, 374761393) + Math.imul(z, 668265263)
		n = Math.imul(n ^ (n >>> 13), 1274126177)
		return ((n ^ (n >>> 16)) >>> 0) / 4294967295
	}
	const across = 3
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			const [ix, iz] = [Math.floor(x / across), Math.floor(z / across)]
			const [fx, fz] = [x / across - ix, z / across - iz]
			const near = hash(ix, iz) * (1 - fx) + hash(ix + 1, iz) * fx
			const next = hash(ix, iz + 1) * (1 - fx) + hash(ix + 1, iz + 1) * fx
			out[z * width + x] = clamp(((near * (1 - fz) + next * fz) * 0.7 + hash(x + 977, z + 131) * 0.3) * 2 - 1, -0.7, 0.7) / 0.7
		}
	return out
}

/** The side of the squares the fog is worked out and written by: only those that changed, or are still easing */
const TILE = 32

/** Seconds the fog takes to ease most of its way, opening and closing, where the view does not say */
const EASES = 1 / 7
/** The softest an edge is, in cells */
const SOFTEST = 6

/** Where the field is written: the renderer's `fogOfWar` (`DataTexture.write`) */
export interface FogTarget {
	write(data: Uint8Array, region?: { x?: number; y?: number; width?: number; height?: number }): void
}

/**
 * The fog's brightness as the rules have it (`FogSettings`): explored ground as black as never seen where nothing is
 * kept (`explored: 'nothing'`), never seen as dim as explored (`mask: 'dim'`); the client's own else
 */
export function fogBrightnessOf(rules: Pick<FogSettings, 'explored' | 'mask'> | undefined): Required<Pick<FogBrightness, 'explored' | 'unexplored'>> {
	const explored = rules?.explored === 'nothing' ? UNEXPLORED : EXPLORED
	return { explored, unexplored: rules?.mask === 'dim' ? EXPLORED : UNEXPLORED }
}

/**
 * What the fog draws beyond the bounds of play (`FogBeyond`) of a map's size, bounds and look (`MapEnvironment.beyond`):
 * nothing where it has no bounds. It fades into the colour the map says, else the mist's where it has mist (its ground
 * mist's, its fog's, its sky's: as the mist is coloured), else black
 */
export function beyondOf(
	terrain: { width: number; depth: number; bounds?: FogBeyond['bounds'] },
	environment: MapEnvironment | undefined
): FogBeyond | undefined {
	const { bounds, width, depth } = terrain
	if (!bounds) return undefined
	const look = environment?.beyond
	const mist = environment?.mist && (environment.mist.ground?.color ?? environment.fog?.color ?? environment.sky)
	return {
		bounds,
		width,
		depth,
		...(look?.color !== false && { color: look?.color ?? mist ?? [0, 0, 0] }),
		...(look?.brightness !== undefined && { brightness: look.brightness }),
		...(look?.fade !== undefined && { fade: look.fade })
	}
}

/** What is beyond the bounds as the renderer's world takes it (`WorldState.beyond`): the client's `beyondShape` */
export function beyondShapeOf(beyond: FogBeyond | undefined): WorldState['beyond'] {
	if (!beyond?.color) return undefined
	const { bounds, width, depth, color } = beyond
	const [x1, z1] = [bounds.x + bounds.width, bounds.z + bounds.depth]
	return {
		bounds: [bounds.x, bounds.z, x1, z1],
		colour: [color[0], color[1], color[2]],
		margins: [bounds.x, bounds.z, Math.max(width - x1, 0), Math.max(depth - z1, 0)],
		fade: beyond.fade ?? 0
	}
}

/**
 * The fog of war as a field of brightness a cell, softened at its edges and eased in time, written into the
 * renderer's `fogOfWar` a square at a time: the CPU half of the client's `FogRenderer`
 *
 * @beta
 */
export class FogField {
	/** The map's width and depth in cells; the fog's texture is this size */
	readonly width: number
	/** The map's depth in cells */
	readonly depth: number

	private readonly target: Float32Array
	private readonly current: Float32Array
	/** Each cell's brightness before the edges are softened, as last worked out */
	private readonly levels: Float32Array
	private readonly pixels: Uint8Array
	private readonly tilesX: number
	private readonly tilesZ: number
	/** Squares whose levels changed since they were last softened */
	private readonly changed: Uint8Array
	/** Squares still easing towards their target */
	private readonly moving: Uint8Array
	/** A square's pixels laid out on their own, for its write */
	private readonly square = new Uint8Array(TILE * TILE)
	private version = -1
	private settled = false
	private explored = EXPLORED
	private unexplored = UNEXPLORED
	/** What lies beyond the bounds of play (`setBeyond`): none where the whole map is played */
	private beyond?: FogBeyond
	/** Whether what lies beyond the bounds is as well known as the ground of play nearest it (where a shroud hides what was never seen) */
	private beyondFollows = false
	/**
	 * How ragged its edges are under a shroud (`FogShroud.ragged`): what is seen is then in full light up to its edge, for the first trees of
	 * a wood to be seen and not half remembered, and the light falls off outside it. Nothing without a shroud: edges softened evenly, half of
	 * it inside
	 */
	private ragged?: number
	/** How much farther or less far the light falls at each cell, -1..1: the same for a map every time */
	private frays?: Float32Array
	/** How many cells round one its edges are softened over, and how fast it opens and closes, in shares a second */
	private reach = 1
	private opens = 1 / EASES
	private closes = 1 / EASES
	private lifting = false
	/** Rows of the squares being softened, summed across, for the sums down */
	private rows = new Float32Array(0)
	/** How many squares the last `update` wrote, and whether it wrote the whole map in one */
	written = 0
	/** Whether the last `update` wrote the whole map in one write */
	wroteWhole = false
	/** How many times it was written so far: another number, and it looks another way */
	moved = 0

	constructor(
		private source: () => FogState,
		private readonly texture: FogTarget
	) {
		const fog = source()
		this.width = fog.width
		this.depth = fog.depth
		const size = this.width * this.depth
		this.target = new Float32Array(size)
		this.current = new Float32Array(size)
		this.levels = new Float32Array(size)
		this.pixels = new Uint8Array(size)
		this.tilesX = Math.ceil(this.width / TILE)
		this.tilesZ = Math.ceil(this.depth / TILE)
		this.changed = new Uint8Array(this.tilesX * this.tilesZ)
		this.moving = new Uint8Array(this.tilesX * this.tilesZ)
	}

	/** The texture's bytes, a cell each, row by row from z 0: how bright each is drawn */
	get bytes(): Uint8Array {
		return this.pixels
	}

	/** Whether a point is seen now, or was seen once, as the fog of war says: all is, where there is no war */
	at(x: number, z: number, what: 'visible' | 'explored'): boolean {
		const fog = this.source()
		if (fog.revealed || this.lifting) return true
		if (x < 0 || z < 0 || x >= fog.width || z >= fog.depth) return false
		return fog[what][Math.floor(z) * fog.width + Math.floor(x)] > 0
	}

	/** How bright what was seen once (`explored`) and what never was (`unexplored`) are drawn, 0..1, how soft its edges are, how fast it moves */
	setBrightness(brightness: FogBrightness): void {
		this.explored = brightness.explored ?? EXPLORED
		this.unexplored = brightness.unexplored ?? UNEXPLORED
		this.reach = Math.min(Math.max(Math.round(brightness.softness ?? 1), 1), SOFTEST)
		this.opens = 1 / Math.max(brightness.open ?? EASES, 1e-3)
		this.closes = 1 / Math.max(brightness.close ?? EASES, 1e-3)
		const { shroud } = brightness
		this.beyondFollows = !!shroud
		this.ragged = shroud ? ((typeof shroud === 'object' ? shroud.ragged : undefined) ?? RAGGED) : undefined
		if (shroud) this.frays ??= fraysOf(this.width, this.depth)
		this.refresh()
	}

	/** How bright ground seen once and ground never seen are drawn now, 0..1 */
	get brightness(): { explored: number; unexplored: number } {
		return { explored: this.explored, unexplored: this.unexplored }
	}

	/**
	 * The whole map shown as if it were seen, at once and without easing, and back as it was the same way: a film's
	 * land. What the player knows is not touched, nor what the views hide (`entity.hidden`)
	 */
	get lifted(): boolean {
		return this.lifting
	}
	set lifted(on: boolean) {
		if (on === this.lifting) return
		this.lifting = on
		this.version = -1
		this.jump = true
	}
	/** Whether what changed of the fog is left for a later `update`: the client's, while the tick that changed it is not shown yet */
	waits = false
	/** Whether the next `update` shows its target at once */
	private jump = false

	/**
	 * What lies beyond the part of the map play happens in (`FogBeyond`): as dim as explored ground whatever is seen.
	 * None, `undefined`, for a map that is played all over. Its fade into a colour is the renderer's (`beyondShapeOf`)
	 */
	setBeyond(beyond: FogBeyond | undefined): void {
		this.beyond = beyond
		this.refresh()
	}

	/**
	 * Things seen whole or not at all: rounds of the map (a house, a great rock) as well seen all over as the best seen cell of them. A look
	 * stops at the first of a house's cells (`FogSettings.sightStops`), and half a house is not drawn in the dark
	 */
	setWhole(rounds: readonly { x: number; z: number; radius: number }[]): void {
		const { width, depth, whole } = this
		const had = new Map(whole)
		whole.clear()
		for (const round of rounds) {
			const { x, z, radius } = round
			// (those there were keep their cells: a town has hundreds, and one of them fell)
			const key = `${x} ${z} ${radius}`
			const known = had.get(key)
			if (known) {
				whole.set(key, known)
				continue
			}
			const cells: number[] = []
			for (let cz = Math.max(Math.floor(z - radius), 0); cz < Math.min(Math.ceil(z + radius), depth); cz++)
				for (let cx = Math.max(Math.floor(x - radius), 0); cx < Math.min(Math.ceil(x + radius), width); cx++)
					if (Math.hypot(cx + 0.5 - x, cz + 0.5 - z) <= radius) cells.push(cz * width + cx)
			whole.set(key, cells)
		}
		if (whole.size === had.size && [...whole.keys()].every((key) => had.has(key))) return
		this.known = whole.size ? (this.known ?? new Uint8Array(width * depth)) : undefined
		// (the squares it changes, and no more, at the next `update`: all of them where all are due already)
		if (this.version !== -1) this.version = STALE
	}
	/** The cells of each (`setWhole`), and how well each cell of the map is known by them: 1 seen once, 2 now */
	private readonly whole = new Map<string, number[]>()
	private known?: Uint8Array

	/** Marks the squares a changed cell's softening reaches (the cell's and its neighbours') */
	private touch(x: number, z: number): void {
		const { width, depth, tilesX, changed } = this
		const far = this.reach > 1 || this.ragged !== undefined ? this.reach * 2 : 1
		const x0 = (Math.max(x - far, 0) / TILE) | 0
		const x1 = (Math.min(x + far, width - 1) / TILE) | 0
		const z0 = (Math.max(z - far, 0) / TILE) | 0
		const z1 = (Math.min(z + far, depth - 1) / TILE) | 0
		changed[z0 * tilesX + x0] = 1
		changed[z0 * tilesX + x1] = 1
		changed[z1 * tilesX + x0] = 1
		changed[z1 * tilesX + x1] = 1
	}

	private readLevels(all: boolean): void {
		const { width, depth, levels, explored, unexplored, changed } = this
		const cells = this.source()
		const { visible } = cells
		const revealed = cells.revealed || this.lifting
		if (all) changed.fill(1)
		const { known: together } = this
		together?.fill(0)
		if (together && !revealed)
			for (const round of this.whole.values()) {
				let best = 0
				for (const cell of round) best = Math.max(best, visible[cell] ? 2 : cells.explored[cell] ? 1 : 0)
				if (best) for (const cell of round) together[cell] = Math.max(together[cell], best)
			}
		const play = this.beyond?.bounds
		const bounds = this.beyondFollows ? play : undefined
		const once = cells.explored
		for (let z = 0, i = 0; z < depth; z++) {
			// (where play begins and ends in this row: this is run for every cell of the map each time the fog changes)
			const played = !play || (z >= play.z && z < play.z + play.depth)
			const from = played ? (play?.x ?? 0) : width
			const to = played && play ? play.x + play.width : width
			for (let x = 0; x < width; x++, i++) {
				const outside = x < from || x >= to
				// (the cell of play it goes by: itself, or the nearest one within the bounds)
				const by = outside && bounds ? clamp(z, bounds.z, bounds.z + bounds.depth - 1) * width + clamp(x, bounds.x, bounds.x + bounds.width - 1) : i
				const as = together ? together[by] : 0
				const known = revealed || visible[by] || as > 1 ? VISIBLE : once[by] || as ? explored : unexplored
				// beyond the bounds of play, as explored ground whatever is seen: scenery, never played in
				const level = outside ? (bounds ? Math.min(known, this.beyond!.brightness ?? 1) : (this.beyond!.brightness ?? EXPLORED)) : known
				if (levels[i] === level) continue
				levels[i] = level
				if (!all) this.touch(x, z)
			}
		}
	}

	/** Softens the cells' edges in the squares that changed, `most` of them, going on where it stopped the last time; whether any are left */
	private rebuildTarget(most: number): boolean {
		const { tilesX, changed, moving } = this
		const squares = changed.length
		const from = this.nextSquare
		let left = most
		for (let k = 0; k < squares; k++) {
			const tile = (from + k) % squares
			if (!changed[tile]) continue
			if (left-- <= 0) {
				this.nextSquare = tile
				return true
			}
			changed[tile] = 0
			moving[tile] = 1
			this.softenSquare(tile % tilesX, (tile / tilesX) | 0)
		}
		return false
	}

	/** Works out a square: how bright its cells go to */
	private softenSquare(tx: number, tz: number): void {
		const { width, depth, levels, target } = this
		const zEnd = Math.min(tz * TILE + TILE, depth)
		const xEnd = Math.min(tx * TILE + TILE, width)
		if (this.ragged !== undefined) {
			this.fray(tx * TILE, tz * TILE, xEnd, zEnd, this.ragged)
			return
		}
		if (this.reach > 1) {
			this.soften(tx * TILE, tz * TILE, xEnd, zEnd)
			return
		}
		for (let z = tz * TILE; z < zEnd; z++) {
			for (let x = tx * TILE; x < xEnd; x++) {
				let sum = 0
				let count = 0
				for (let dz = -1; dz <= 1; dz++) {
					const nz = z + dz
					if (nz < 0 || nz >= depth) continue
					for (let dx = -1; dx <= 1; dx++) {
						const nx = x + dx
						if (nx < 0 || nx >= width) continue
						sum += levels[nz * width + nx]
						count++
					}
				}
				target[z * width + x] = sum / count
			}
		}
	}

	/**
	 * A square's cells softened over more than their neighbours: across, then down, each cell weighed less the farther it
	 * is (a mean of means, so that no edge of a square nor of a circle of sight shows)
	 */
	private soften(x0: number, z0: number, x1: number, z1: number): void {
		const { width, depth, levels, target } = this
		const far = this.reach * 2
		const wide = x1 - x0
		const from = Math.max(z0 - far, 0)
		const to = Math.min(z1 + far, depth)
		if (this.rows.length < (to - from) * wide) this.rows = new Float32Array((TILE + SOFTEST * 4) * TILE)
		const { rows } = this
		const whole = (far + 1) * (far + 1)
		for (let z = from; z < to; z++)
			for (let x = x0; x < x1; x++) {
				let sum = 0
				for (let d = -far; d <= far; d++) sum += levels[z * width + clamp(x + d, 0, width - 1)] * (far + 1 - Math.abs(d))
				rows[(z - from) * wide + x - x0] = sum / whole
			}
		for (let z = z0; z < z1; z++)
			for (let x = 0; x < wide; x++) {
				let sum = 0
				for (let d = -far; d <= far; d++) sum += rows[(clamp(z + d, from, to - 1) - from) * wide + x] * (far + 1 - Math.abs(d))
				target[z * width + x0 + x] = sum / whole
			}
	}

	/**
	 * A square's cells under a shroud: what is known keeps its light up to its edge, and it falls off over `reach` times two cells outside it,
	 * farther here and less far there. What is seen now and what was once fall off each on its own
	 */
	private fray(x0: number, z0: number, x1: number, z1: number, ragged: number): void {
		const { width, depth, levels, target, explored, unexplored } = this
		const far = this.reach * 2
		const [xa, xb] = [Math.max(x0 - far, 0), Math.min(x1 + far, width)]
		const [za, zb] = [Math.max(z0 - far, 0), Math.min(z1 + far, depth)]
		// (a square all alike with what is about it, as most of a map is, has no edge; nor is one worked out that is not there)
		let [lowest, highest] = [Infinity, -Infinity]
		for (let z = za; z < zb; z++)
			for (let i = z * width + xa, end = z * width + xb; i < end; i++) {
				if (levels[i] < lowest) lowest = levels[i]
				if (levels[i] > highest) highest = levels[i]
			}
		if (lowest === highest) {
			for (let z = z0; z < z1; z++) target.fill(lowest, z * width + x0, z * width + x1)
			return
		}
		const edges = [lowest < explored, highest > explored]
		const frays = this.frays!
		const [wide, high] = [x1 - x0, z1 - z0]
		const rows = high + far * 2
		const { line, sums, across, down } = this.fraying
		const [once, now] = [Math.max(explored - unexplored, 1e-3), Math.max(1 - explored, 1e-3)]
		// across, then down: what is known (0) and what is seen now (1), each cell about one counting less the farther it is
		for (let row = 0; row < rows; row++) {
			const from = clamp(z0 - far + row, 0, depth - 1) * width
			for (let what = 0; what < 2; what++) {
				if (!edges[what]) continue
				for (let k = 0; k < wide + far * 2; k++) {
					const level = levels[from + clamp(x0 - far + k, 0, width - 1)]
					line[k] = what
						? level > explored
							? (level - explored) / now
							: 0
						: level >= explored
							? 1
							: level > unexplored
								? (level - unexplored) / once
								: 0
				}
				spread(line, 0, 1, wide, far, sums, across[what], row * TILE, 1)
			}
		}
		for (let what = 0; what < 2; what++)
			if (edges[what]) for (let x = 0; x < wide; x++) spread(across[what], x, TILE, high, far, sums, down[what], x, TILE)
		// (twice the mean: at the edge itself half of what is about a cell is known, and it is in full light)
		const share = 2 / (far + 1) ** 4
		const by = ragged * 4
		for (let z = 0; z < high; z++)
			for (let x = 0; x < wide; x++) {
				const cell = (z0 + z) * width + x0 + x
				const own = levels[cell]
				const at = z * TILE + x
				target[cell] =
					own >= VISIBLE
						? own
						: Math.max(
								own,
								unexplored +
									(edges[0] ? frayed(down[0][at] * share, frays[cell] * by) : 1) * once +
									(edges[1] ? frayed(down[1][at] * share, frays[cell] * by) : 0) * now
							)
			}
	}
	/** Whether squares that changed are still to be worked out, and the one to go on with */
	private due = false
	private nextSquare = 0
	/** Room for a square and what is about it, for `fray` */
	private readonly fraying = {
		line: new Float64Array(TILE + SOFTEST * 4),
		sums: new Float64Array(TILE + SOFTEST * 4),
		across: [new Float64Array(TILE * (TILE + SOFTEST * 4)), new Float64Array(TILE * (TILE + SOFTEST * 4))],
		down: [new Float64Array(TILE * TILE), new Float64Array(TILE * TILE)]
	}

	/** Brightness at a point, as currently shown */
	brightnessAt(x: number, z: number): number {
		const cx = Math.min(Math.max(Math.floor(x), 0), this.width - 1)
		const cz = Math.min(Math.max(Math.floor(z), 0), this.depth - 1)
		return this.current[cz * this.width + cx]
	}

	/** Makes the next `update` work out the whole map again, after the visibility source changed */
	refresh(): void {
		this.version = -1
	}

	/** Eases the fog's brightness towards the simulation's by `dt` seconds, and works out and writes the squares that changed */
	update(dt: number): void {
		this.written = 0
		this.wroteWhole = false
		const { version } = this.source()
		if (this.version !== version && !(this.waits && this.version >= 0)) {
			const all = this.version === -1
			const first = all && !this.settled
			this.version = version
			this.readLevels(all)
			this.settled = false
			// (ground that opens a frame or two later is not seen to; a frame that takes longer is)
			this.due = this.rebuildTarget(all || this.jump || this.ragged === undefined ? Infinity : AT_ONCE)
			if (first || this.jump) this.current.set(this.target)
			this.jump = false
		} else if (this.due) this.due = this.rebuildTarget(AT_ONCE)
		if (this.settled) return
		this.moved++

		const { width, depth, current, target, pixels, tilesX, tilesZ, moving } = this
		const opens = 1 - Math.exp(-dt * this.opens)
		const closes = 1 - Math.exp(-dt * this.closes)
		let squares = 0
		for (let tile = 0; tile < moving.length; tile++) squares += moving[tile]
		// every square moving: the whole picture in one write (a rectangle of the texture has no row alignment to mind
		// on the renderer: `queue.writeTexture`, where the client's engine wanted rows of whole words)
		const whole = squares === moving.length
		let still = true
		for (let tz = 0; tz < tilesZ; tz++) {
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!moving[tile]) continue
				const x0 = tx * TILE
				const z0 = tz * TILE
				const xEnd = Math.min(x0 + TILE, width)
				const zEnd = Math.min(z0 + TILE, depth)
				let easing = false
				for (let z = z0; z < zEnd; z++) {
					for (let i = z * width + x0, end = z * width + xEnd; i < end; i++) {
						const difference = target[i] - current[i]
						if (difference !== 0) {
							if (Math.abs(difference) < 0.004) current[i] = target[i]
							else {
								current[i] += difference * (difference > 0 ? opens : closes)
								easing = true
							}
						}
						pixels[i] = current[i] * 255
					}
				}
				if (easing) still = false
				else moving[tile] = 0
				if (!whole) this.upload(x0, z0, xEnd - x0, zEnd - z0)
			}
		}
		this.settled = still && !this.due
		if (whole) {
			this.texture.write(pixels)
			this.wroteWhole = true
		}
	}

	/** Hands a square of the pixels to the texture */
	private upload(x: number, z: number, w: number, h: number): void {
		const { square, pixels, width } = this
		for (let row = 0; row < h; row++) square.set(pixels.subarray((z + row) * width + x, (z + row) * width + x + w), row * w)
		// (the texture takes the bytes as it is told: the square is laid out again for the next)
		this.texture.write(square.subarray(0, w * h), { x, y: z, width: w, height: h })
		this.written++
	}

	/** Lets go of what it read the fog from (the game that ended, whole) */
	dispose(): void {
		this.source = () => NO_FOG
	}
}

/** What a field let go of says of the fog: nothing, of no cell */
const NO_FOG: FogState = { width: 0, depth: 0, version: 0, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }

export type { FogBeyond, FogBrightness }
