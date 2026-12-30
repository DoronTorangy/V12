/**
 * What stops a look (`FogSettings.sightStops`): woods, and what else the game says. A viewer sees along the open ground, and the first of
 * what stands in the way, not past it, so that a path through a wood is lit as a path, its edges with it.
 *
 * Two things are worked out here, cell by cell:
 *
 * - **where a look stops**: the trees (what is `fellable`) and what the rule names besides, but only where they stand close together. A wood
 *   is what lies between trees no farther apart than `gap`; a tree or a post on its own stops nothing, so it throws no thin shadow that
 *   turns as one walks by. A cell is worked out from what stands a few cells about it and nothing else: a tree felled opens its own spot;
 * - **what one viewer sees**: the cells about it that a look reaches, by symmetric shadow casting (each row outwards, between the slopes the
 *   rows before left open; a cell of open ground is seen where its middle is). Who sees is seen: from A's cell to B's is as from B's to A's,
 *   on the same level. Kept by cell, reach and level, so an army that stands still asks nothing, and one that walks a cell now and then.
 *
 * Every number is a sum, a product, a quotient or a comparison of doubles: the same on every machine.
 */
import { BLOCKS_WALK } from './map/types'
import type { FogSettings } from './rules'

/** What of the ground is read (`Terrain`) */
export interface SightGround {
	readonly width: number
	readonly depth: number
	readonly levels: Uint8Array
	readonly blocked: Uint8Array
	readonly cells: Readonly<Record<string, Uint8Array>>
}

/** A part of the map, in cells */
export interface SightArea {
	x: number
	z: number
	width: number
	depth: number
}

/** What a viewer sees of the cells about it: a bit a cell, in rows of `words` words of 32 from the word `firstWord` of the map's row `firstRow` */
export interface SightMask {
	firstRow: number
	rows: number
	firstWord: number
	words: number
	bits: Uint32Array
	/** The update it was last asked for in */
	used: number
}

/** How far apart trees of one wood stand, in cells, where the rules do not say (`FogSettings.sightGap`) */
export const SIGHT_GAP = 3
/** So many cells about a viewer are seen whatever stands there: one is not blind in a thicket */
const NEAR = 3
/** So many trees, or cells of what else stops looks, within a gap of one another count: less is a tree on its own */
const TOGETHER = 3
/** A side of the blocks the map is looked through by for whether anything about a viewer stops looks */
const BLOCK = 8
/** Masks kept before those nobody asked for lately are let go of, and how many updates "lately" is */
const MOST_MASKS = 1500
const LATELY = 40
/** Blocks of the map with a change in them, from one update to the next, past which this share of the whole map is worked out in less all at once */
const MOST = 0.25
/** Room for a cell's middle that is on a slope but for the last bit of it */
const EPSILON = 1e-9

/** The cells about one, as offsets, no farther off than `reach` */
function disc(reach: number): [x: number, z: number][] {
	const out: [number, number][] = []
	const far = Math.floor(reach)
	for (let z = -far; z <= far; z++) for (let x = -far; x <= far; x++) if (x * x + z * z <= reach * reach + 0.3) out.push([x, z])
	return out
}

export class SightStops {
	/** Trees on each cell, and those whose middle is on it: a tree of four cells is one tree */
	private readonly trees: Uint8Array
	private readonly trunks: Uint8Array
	/** 1 where a look stops, as far as the ground's levels leave it to be */
	private readonly stops: Uint8Array
	/** Between: what lies no farther than half a gap from a thing that counts */
	private readonly near: Uint8Array
	/** By a viewer's level, the cells that stop it (`shut`), and how many do of each block */
	private readonly levels = new Map<number, { shut: Uint8Array; counts: Uint16Array }>()
	private readonly masks = new Map<number, SightMask>()
	private readonly about: [number, number][]
	private readonly far: number
	private readonly across: number
	/** How far about a thing others are looked for, in cells */
	private readonly beside: number
	private update = 0
	/** Everything is to be worked out again: made new, or taken back from a save */
	private stale = true
	/** The parts that changed since the last update, one a block: a house's hundred cells, a wood's fire, are a few */
	private readonly changedParts = new Map<number, { x0: number; z0: number; x1: number; z1: number; ground: boolean }>()
	private readonly stack: number[] = []

	constructor(
		private readonly ground: SightGround,
		private readonly what: NonNullable<FogSettings['sightStops']>,
		gap: number = SIGHT_GAP
	) {
		const size = ground.width * ground.depth
		this.trees = new Uint8Array(size)
		this.trunks = new Uint8Array(size)
		this.stops = new Uint8Array(size)
		this.near = new Uint8Array(size)
		this.about = disc(gap / 2)
		this.far = Math.floor(gap / 2)
		this.across = Math.ceil(ground.width / BLOCK)
		this.beside = Math.max(Math.ceil(gap / 2), 2)
	}

	/** A tree came to stand on these cells, or went (`SpatialIndex.insertStatic`, `removeStatic`) */
	tree(area: SightArea, stands: boolean): void {
		const { width, depth } = this.ground
		for (let z = Math.max(area.z, 0); z < Math.min(area.z + area.depth, depth); z++)
			for (let x = Math.max(area.x, 0); x < Math.min(area.x + area.width, width); x++) this.trees[z * width + x] += stands ? 1 : -1
		const x = Math.min(Math.max(area.x + (area.width >> 1), 0), width - 1)
		const z = Math.min(Math.max(area.z + (area.depth >> 1), 0), depth - 1)
		this.trunks[z * width + x] += stands ? 1 : -1
		this.part(area, false)
	}

	/** Notes a change, with what else changed in the block it begins in */
	private part({ x, z, width, depth }: SightArea, ground: boolean): void {
		if (this.stale) return
		const block = (z >> 3) * this.across + (x >> 3)
		const had = this.changedParts.get(block)
		if (!had) {
			this.changedParts.set(block, { x0: x, z0: z, x1: x + width, z1: z + depth, ground })
			return
		}
		had.x0 = Math.min(had.x0, x)
		had.z0 = Math.min(had.z0, z)
		had.x1 = Math.max(had.x1, x + width)
		had.z1 = Math.max(had.z1, z + depth)
		had.ground ||= ground
	}

	/** The ground changed there (its levels, what is kept off it), or anywhere */
	changed(area?: SightArea): void {
		if (!area) this.stale = true
		else this.part(area, true)
	}

	/** Cells of a layer were set (`World.setCells`) */
	layerChanged(layer: string, cells: readonly number[]): void {
		const { what, stale, ground } = this
		if (stale || typeof what === 'string' || what.layer !== layer) return
		for (const cell of cells) this.part({ x: cell % ground.width, z: Math.floor(cell / ground.width), width: 1, depth: 1 }, false)
	}

	/** Whether a look stops at a cell, for a viewer on a level: what is dense there, unless the viewer stands above it, and ground above the viewer */
	stopsAt(cell: number, level: number): boolean {
		const at = this.ground.levels[cell]
		return at > level || (at === level && this.stops[cell] === 1)
	}

	/** Brings it up to date, once an update, before anybody looks */
	begin(): void {
		this.update++
		const { width, depth } = this.ground
		if (this.stale) {
			this.stale = false
			this.changedParts.clear()
			this.work({ x: 0, z: 0, width, depth })
			this.levels.clear()
			this.masks.clear()
		} else if (this.changedParts.size) {
			// (many at once, a wood on fire: the whole map is worked out in less)
			if (this.changedParts.size > MOST * this.across * Math.ceil(depth / BLOCK)) {
				this.stale = true
				return this.begin()
			}
			const other: SightArea[] = []
			for (const { x0, z0, x1, z1, ground } of this.changedParts.values()) {
				const area = this.workAbout({ x: x0, z: z0, width: x1 - x0, depth: z1 - z0 }, ground)
				if (area) other.push(area)
			}
			this.changedParts.clear()
			if (other.length) this.forget(other)
		}
		if (this.masks.size > MOST_MASKS) for (const [key, mask] of this.masks) if (this.update - mask.used > LATELY) this.masks.delete(key)
	}

	private standsAt(cell: number): boolean {
		if (this.trees[cell]) return true
		const { what, ground } = this
		if (what === 'trees') return false
		return what === 'blocked' ? ground.blocked[cell] === BLOCKS_WALK : !!ground.cells[what.layer]?.[cell]
	}

	/** Works a part of the map out again, with what lies about it: the area that is otherwise now, nothing where all is as it was */
	private workAbout(part: SightArea, levels: boolean): SightArea | undefined {
		const { width, depth } = this.ground
		const reach = this.beside + 2 * this.far
		const x = Math.max(part.x - reach, 0)
		const z = Math.max(part.z - reach, 0)
		const area = { x, z, width: Math.min(part.x + part.width + reach, width) - x, depth: Math.min(part.z + part.depth + reach, depth) - z }
		if (area.width <= 0 || area.depth <= 0) return undefined
		if (!this.work(area) && !levels) return undefined
		for (const level of this.levels.keys()) this.count(level, area)
		return area
	}

	/** Forgets what was seen across parts of the map that are otherwise now */
	private forget(areas: readonly SightArea[]): void {
		for (const [key, mask] of this.masks)
			for (const { x, z, width, depth } of areas) {
				if (mask.firstRow >= z + depth || mask.firstRow + mask.rows <= z) continue
				if (mask.firstWord * 32 >= x + width || (mask.firstWord + mask.words) * 32 <= x) continue
				this.masks.delete(key)
				break
			}
	}

	/**
	 * Works out ahead what a viewer will see from a cell, for the update to find it done: what is seen is the same without. Nothing where all
	 * is to be worked out again anyhow
	 */
	ahead(cx: number, cz: number, reach: number, level: number): void {
		if (!this.stale && this.levels.has(level)) this.from(cx, cz, reach, level)
	}

	/** Where looks stop in a part of the map, from what stands in it and about it. Whether any of it is otherwise than it was */
	private work(area: SightArea): boolean {
		const { ground, near, stops, about, far } = this
		const { width, depth } = ground
		// what counts, spread half a gap about it…
		const x0 = Math.max(area.x - far, 0)
		const x1 = Math.min(area.x + area.width + far, width)
		const z0 = Math.max(area.z - far, 0)
		const z1 = Math.min(area.z + area.depth + far, depth)
		for (let z = z0; z < z1; z++) near.fill(0, z * width + x0, z * width + x1)
		for (let z = Math.max(z0 - far, 0); z < Math.min(z1 + far, depth); z++)
			for (let x = Math.max(x0 - far, 0); x < Math.min(x1 + far, width); x++) {
				if (!this.standsAt(z * width + x) || !this.together(x, z)) continue
				for (const [dx, dz] of about) {
					const cx = x + dx
					const cz = z + dz
					if (cx >= x0 && cx < x1 && cz >= z0 && cz < z1) near[cz * width + cx] = 1
				}
			}
		// …and drawn in again as far: what lies between stays
		let other = false
		for (let z = area.z; z < area.z + area.depth; z++)
			for (let x = area.x; x < area.x + area.width; x++) {
				const cell = z * width + x
				let inside = near[cell]
				if (inside)
					for (const [dx, dz] of about) {
						const cx = x + dx
						const cz = z + dz
						if (cx < 0 || cz < 0 || cx >= width || cz >= depth || near[cz * width + cx]) continue
						inside = 0
						break
					}
				if (stops[cell] === inside) continue
				stops[cell] = inside
				other = true
			}
		return other
	}

	/** Whether enough stands about a thing for it not to be on its own */
	private together(x: number, z: number): boolean {
		const { width, depth } = this.ground
		const { beside, trees, trunks } = this
		let count = 0
		for (let cz = Math.max(z - beside, 0); cz <= Math.min(z + beside, depth - 1); cz++)
			for (let cx = Math.max(x - beside, 0); cx <= Math.min(x + beside, width - 1); cx++) {
				const cell = cz * width + cx
				if (trees[cell]) count += trunks[cell]
				else if (this.standsAt(cell)) count++
				if (count >= TOGETHER) return true
			}
		return false
	}

	private count(level: number, area: SightArea): Uint16Array {
		const { width, depth } = this.ground
		let made = this.levels.get(level)
		if (!made)
			this.levels.set(level, (made = { shut: new Uint8Array(width * depth), counts: new Uint16Array(this.across * Math.ceil(depth / BLOCK)) }))
		const { shut, counts } = made
		for (let bz = Math.floor(area.z / BLOCK); bz * BLOCK < area.z + area.depth; bz++)
			for (let bx = Math.floor(area.x / BLOCK); bx * BLOCK < area.x + area.width; bx++) {
				let count = 0
				for (let z = bz * BLOCK; z < Math.min((bz + 1) * BLOCK, depth); z++)
					for (let x = bx * BLOCK; x < Math.min((bx + 1) * BLOCK, width); x++)
						count += shut[z * width + x] = this.stopsAt(z * width + x, level) ? 1 : 0
				counts[bz * this.across + bx] = count
			}
		return counts
	}

	/** What a viewer in a cell sees of the cells no farther off than `reach`: nothing where nothing about it stops a look, so all of them */
	from(cx: number, cz: number, reach: number, level: number): SightMask | undefined {
		const { width, depth } = this.ground
		const counts = this.levels.get(level)?.counts ?? this.count(level, { x: 0, z: 0, width, depth })
		const x0 = Math.max(cx - reach, 0)
		const x1 = Math.min(cx + reach, width - 1)
		const z0 = Math.max(cz - reach, 0)
		const z1 = Math.min(cz + reach, depth - 1)
		let any = false
		for (let bz = z0 >> 3; bz <= z1 >> 3 && !any; bz++) for (let bx = x0 >> 3; bx <= x1 >> 3; bx++) if (counts[bz * this.across + bx]) any = true
		if (!any) return undefined
		const key = ((cz * width + cx) * 1024 + Math.min(reach, 1023)) * 256 + level
		let mask = this.masks.get(key)
		if (!mask) this.masks.set(key, (mask = this.cast(cx, cz, reach, level, x0, x1, z0, z1)))
		mask.used = this.update
		return mask
	}

	private cast(cx: number, cz: number, reach: number, level: number, x0: number, x1: number, z0: number, z1: number): SightMask {
		const { stack } = this
		const { width } = this.ground
		const shut = this.levels.get(level)!.shut
		const firstWord = x0 >> 5
		const words = (x1 >> 5) - firstWord + 1
		const bits = new Uint32Array(words * (z1 - z0 + 1))
		for (let z = Math.max(cz - NEAR, z0); z <= Math.min(cz + NEAR, z1); z++)
			for (let x = Math.max(cx - NEAR, x0); x <= Math.min(cx + NEAR, x1); x++)
				if ((x - cx) * (x - cx) + (z - cz) * (z - cz) <= NEAR * NEAR) bits[(z - z0) * words + (x >> 5) - firstWord] |= 1 << (x & 31)
		// the four quarters about it, each row by row outwards: a row's depth and the slopes it is seen between, three numbers a row
		for (let quarter = 0; quarter < 4; quarter++) {
			const across = quarter < 2
			const sign = quarter & 1 ? -1 : 1
			const most = across ? (sign > 0 ? x1 - cx : cx - x0) : sign > 0 ? z1 - cz : cz - z0
			const least = across ? z0 - cz : x0 - cx
			const last = across ? z1 - cz : x1 - cx
			const step = across ? width : 1
			let at = 0
			stack[at++] = 1
			stack[at++] = -1
			stack[at++] = 1
			while (at) {
				const end = stack[--at]
				let start = stack[--at]
				const out = stack[--at]
				if (out > most) continue
				// no farther to the sides than the circle goes at that row, and the map: what is left out is left out of every row after it too
				const side = Math.floor(Math.sqrt(reach * reach - out * out)) + 1
				const from = Math.max(Math.floor(out * start + 0.5 + EPSILON), -side, least)
				const to = Math.min(Math.ceil(out * end - 0.5 - EPSILON), side, last)
				const lowest = out * start - EPSILON
				const highest = out * end + EPSILON
				let cell = across ? (cz + from) * width + cx + sign * out : (cz + sign * out) * width + cx + from
				/** Whether the cell before stopped the look: -1 for none before */
				let before = -1
				for (let s = from; s <= to; s++, cell += step) {
					const stopped = shut[cell]
					if (stopped || (s >= lowest && s <= highest)) {
						const x = across ? cx + sign * out : cx + s
						const z = across ? cz + s : cz + sign * out
						bits[(z - z0) * words + (x >> 5) - firstWord] |= 1 << (x & 31)
					}
					if (before === 1 && !stopped) start = (2 * s - 1) / (2 * out)
					else if (before === 0 && stopped) {
						stack[at++] = out + 1
						stack[at++] = start
						stack[at++] = (2 * s - 1) / (2 * out)
					}
					before = stopped
				}
				if (before === 0) {
					stack[at++] = out + 1
					stack[at++] = start
					stack[at++] = end
				}
			}
		}
		return { firstRow: z0, rows: z1 - z0 + 1, firstWord, words, bits, used: this.update }
	}
}
