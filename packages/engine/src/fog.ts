import { packBytes, unpackBytes } from './bytes'
import { clamp } from './math'
import type { SightArea, SightMask, SightStops } from './sightStops'

/**
 * The state of a cell the team has not seen yet
 *
 * @internal
 */
export const FOG_UNEXPLORED = 0
/**
 * The state of a cell the team has seen but does not see now
 *
 * @internal
 */
export const FOG_EXPLORED = 1
/**
 * The state of a cell the team sees now
 *
 * @internal
 */
export const FOG_VISIBLE = 2

/**
 * Bit positions are 0..31: JavaScript bitwise operators work on 32 bit integers
 *
 * @internal
 */
export const MAX_FOG_TEAMS = 32

/**
 * Per team visibility of the map, one cell per world unit.
 *
 * Each team has two grids. `visible` is what the team sees right now and is cleared and drawn again
 * on every update. `explored` only ever gets set: ground the team has looked at at least once, which
 * is drawn as the dimmed "explored" fog and lets players build there.
 */
/** The fog in a save, see `FogOfWar.save` */
export interface FogSave {
	version: number
	revealed: number[]
	/** Cells of each team, packed */
	teams: Record<number, { visible: string; explored: string }>
	/**
	 * Each team's bit in the masks entities keep (`Entity.seenBy`): in the order teams first had fog, which a world loaded
	 * from the save would not know otherwise once a player has moved to another team. Saves from before it numbered them
	 * from the teams the world was made with
	 */
	bits?: Record<number, number>
	/** Whether the map is explored from the start, for the teams to come too (`FogOfWar.exploredFromStart`) */
	exploredFromStart?: true
}

/** Whether the middle of a cell of a row is in a circle: `across` is the square of how far the row's middle is from the circle's */
const inside = (cx: number, x: number, across: number, r2: number): boolean => (cx + 0.5 - x) * (cx + 0.5 - x) + across <= r2

/**
 * What each team sees and has seen of the map, by cell, and the bit each team has in `Entity.seenBy`
 *
 * @beta
 */
export class FogOfWar {
	// (the maps below hold a team's cells for every team of `teams`, made together in the constructor: a `get(team)!` on
	// one of those teams cannot miss)
	private readonly visible = new Map<number, Uint8Array>()
	private readonly explored = new Map<number, Uint8Array>()
	private readonly revealed = new Set<number>()
	/**
	 * One bit per team, for per-entity bitmasks like `Entity.seenBy`. Team ids come from the map and can be
	 * any number (the creeps are team 1000), so they are numbered 0, 1, 2... here instead of being used as
	 * bit positions directly: `1 << 1000` is `1 << 8` in JavaScript and would mix up two teams.
	 */
	private readonly bits = new Map<number, number>()
	private readonly levels: Uint8Array
	/**
	 * What is being lit during an update (`beginUpdate`), a bit a cell, a row of the map `words` of 32 bits: a row of a
	 * circle is a word or two, not hundreds of cells. Written into the grids as the update ends
	 */
	private readonly lit = new Map<number, Uint32Array>()
	private readonly words: number
	private updating = false
	/**
	 * Whether `lit` holds what each team sees now, as the grids do: from the end of an update until the grids are written
	 * otherwise (a reveal outside an update, a save taken back)
	 */
	private litIsSight = false
	/** The cells at or under each level, as bits: what a viewer on that level sees of what it lights. Made as they are first asked for */
	private readonly levelMasks = new Map<number, Uint32Array>()
	/** The highest level of the ground: a viewer on it or above sees everything it lights. -1 until worked out */
	private top = -1
	/** What stops a look besides cliffs (`FogSettings.sightStops`): nothing when left out
	 *
	 * @internal
	 */
	stops?: SightStops
	/** Bumped every time visibility is recomputed */
	version = 0

	constructor(
		/** The map's width in cells */
		readonly width: number,
		/** The map's depth in cells */
		readonly depth: number,
		teams: number[],
		/** Level of every cell: nobody sees up a cliff. All on the ground floor when left out */
		levels?: Uint8Array
	) {
		this.levels = levels ?? new Uint8Array(width * depth)
		this.words = Math.ceil(width / 32)
		if (teams.length > MAX_FOG_TEAMS) throw new Error(`Fog of war supports at most ${MAX_FOG_TEAMS} teams, got ${teams.length}`)
		for (const team of teams) this.makeTeam(team)
	}

	/** Gives a team that has none yet fog of its own: a player moved to a new team mid-game. Nothing for one there is */
	addTeam(team: number): void {
		if (this.visible.has(team)) return
		this.makeTeam(team)
		this.version++
	}

	/**
	 * Whether the whole map is explored from the start (`FogSettings.startExplored`, `MapDef.explored`): every team's, and
	 * the teams' made from now on. What stands on it and is no player's is then known to every team from the first moment
	 * (the sessions' `TeamMemory.startKnown`). Set with `exploreFromStart`
	 */
	exploredFromStart = false

	/** Grids for a team, and the first bit no other team has */
	private makeTeam(team: number, bit = this.freeBit()): void {
		this.visible.set(team, new Uint8Array(this.width * this.depth))
		this.explored.set(team, new Uint8Array(this.width * this.depth).fill(this.exploredFromStart ? 1 : 0))
		this.bits.set(team, bit)
		this.lit.set(team, new Uint32Array(this.words * this.depth))
	}

	private freeBit(): number {
		const taken = new Set(this.bits.values())
		for (let place = 0; place < MAX_FOG_TEAMS; place++) if (!taken.has(1 << place)) return 1 << place
		throw new Error(`Fog of war supports at most ${MAX_FOG_TEAMS} teams`)
	}

	/** The team's bit in per-entity team masks. 0 for a team without fog (neutral), which then never shows up in one */
	/** What each team sees and has explored, for a save, with each team's bit */
	save(): FogSave {
		const save: FogSave = {
			version: this.version,
			revealed: [...this.revealed],
			teams: {},
			bits: Object.fromEntries(this.bits),
			...(this.exploredFromStart && { exploredFromStart: true })
		}
		for (const team of this.teams) save.teams[team] = { visible: packBytes(this.visible.get(team)!), explored: packBytes(this.explored.get(team)!) }
		return save
	}

	/** Takes the fog back from a save, teams and revealed ones too; throws when a team's cells are missing or of another size */
	restore(save: FogSave): void {
		const cells = this.width * this.depth
		if (save.bits) {
			// the teams as the saved world had them, each with its bit: those of players who moved since, too
			for (const team of this.teams) {
				this.visible.delete(team)
				this.explored.delete(team)
				this.lit.delete(team)
			}
			this.bits.clear()
			for (const [team, bit] of Object.entries(save.bits)) this.makeTeam(Number(team), bit)
		}
		for (const team of this.teams) {
			const saved = save.teams[team]
			const visible = saved && unpackBytes(saved.visible, cells)
			const explored = saved && unpackBytes(saved.explored, cells)
			if (!visible || !explored) throw new Error(`Save: the fog of team ${team} is missing or not the size of the map`)
			this.visible.get(team)!.set(visible)
			this.explored.get(team)!.set(explored)
		}
		// the grids from the save, the bits still of the update before (or none)
		this.litIsSight = false
		this.revealed.clear()
		for (const team of save.revealed) this.revealed.add(team)
		this.exploredFromStart = !!save.exploredFromStart
		this.version = save.version
	}

	/** The bit a team has in per-entity bitmasks such as `Entity.seenBy`; 0 for a team that is not known */
	teamBit(team: number): number {
		return this.bits.get(team) ?? 0
	}

	/** The teams the fog holds cells for */
	get teams(): number[] {
		return [...this.visible.keys()]
	}

	/** Debug switch: the team sees everything */
	setRevealed(team: number, revealed: boolean): void {
		if (revealed) this.revealed.add(team)
		else this.revealed.delete(team)
		this.version++
	}

	/** Whether the team is shown everything (`setRevealed`) */
	isRevealed(team: number): boolean {
		return this.revealed.has(team)
	}

	/**
	 * Starts working out what is seen: what is lit from here to `endUpdate` is collected as bits, and the grids
	 * are written when it ends, so `visible` and `explored` say what they did before until then
	 */
	beginUpdate(): void {
		this.updating = true
		this.litIsSight = false
		this.stops?.begin()
		for (const bits of this.lit.values()) bits.fill(0)
	}

	/** Ends the update begun by `beginUpdate`: writes what was lit into the grids, so that visibility changes at once */
	endUpdate(): void {
		this.updating = false
		const { width, depth, words } = this
		for (const [team, bits] of this.lit) {
			const visible = this.visible.get(team)!
			const explored = this.explored.get(team)!
			visible.fill(0)
			for (let cz = 0; cz < depth; cz++) {
				for (let w = 0; w < words; w++) {
					let word = bits[cz * words + w]
					if (word === 0) continue
					const row = cz * width + w * 32
					if (word === 0xffffffff) {
						for (let i = row; i < row + 32; i++) {
							visible[i] = 1
							explored[i] = 1
						}
						continue
					}
					while (word !== 0) {
						const low = word & -word
						const i = row + 31 - Math.clz32(low)
						visible[i] = 1
						explored[i] = 1
						word ^= low
					}
				}
			}
		}
		this.litIsSight = true
		this.version++
	}

	/**
	 * What a team sees now as bits, a bit a cell, the lowest first: a row of the map `ceil(width / 32)` words, each row
	 * starting a word. As the last update (`endUpdate`) worked it out: undefined where the grids were written otherwise
	 * since (a reveal outside an update, a save taken back), or the team has no fog. Read, never written to
	 *
	 * @internal
	 */
	sightBits(team: number): Uint32Array | undefined {
		return this.litIsSight ? this.lit.get(team) : undefined
	}

	/**
	 * Says the ground's levels changed (`Terrain.levels` written to while the world runs): what a viewer on a level sees
	 * is worked out from them once, and again after this. `area`: the part of the map that changed, all of it when left out
	 *
	 * @beta
	 */
	levelsChanged(area?: SightArea): void {
		this.levelMasks.clear()
		this.top = -1
		this.stops?.changed(area)
	}

	private highest(): number {
		if (this.top < 0) {
			let top = 0
			for (const level of this.levels) if (level > top) top = level
			this.top = top
		}
		return this.top
	}

	private maskOf(level: number): Uint32Array {
		let mask = this.levelMasks.get(level)
		if (!mask) {
			const { width, depth, words, levels } = this
			mask = new Uint32Array(words * depth)
			for (let cz = 0; cz < depth; cz++) {
				for (let cx = 0; cx < width; cx++) if (levels[cz * width + cx] <= level) mask[cz * words + (cx >> 5)] |= 1 << (cx & 31)
			}
			this.levelMasks.set(level, mask)
		}
		return mask
	}

	/**
	 * Lights up what a viewer at the point sees. Ground above the viewer's `level` stays dark, and what lies behind a wood where the
	 * rules say so (`FogSettings.sightStops`): a flyer passes Infinity, and sees over all of it
	 */
	reveal(team: number, x: number, z: number, radius: number, level = Infinity): void {
		const visible = this.visible.get(team)
		const explored = this.explored.get(team)
		if (!visible || !explored) return
		const { width, depth, words } = this
		const minZ = clamp(Math.floor(z - radius), 0, depth - 1)
		const maxZ = clamp(Math.ceil(z + radius), 0, depth - 1)
		const r2 = radius * radius
		const bits = this.updating ? this.lit.get(team)! : null
		const mask = bits && level < this.highest() ? this.maskOf(level) : null
		const open = bits && level !== Infinity ? this.openFrom(x, z, radius, level) : undefined
		for (let cz = minZ; cz <= maxZ; cz++) {
			const dz = cz + 0.5 - z
			const across = dz * dz
			if (across > r2) continue
			// the cells of the row whose middle is in the circle: from the root, then made exact (the same test as ever)
			const half = Math.sqrt(r2 - across)
			let from = Math.max(Math.ceil(x - half - 0.5), 0)
			let to = Math.min(Math.floor(x + half - 0.5), width - 1)
			while (from <= to && !inside(from, x, across, r2)) from++
			while (to >= from && !inside(to, x, across, r2)) to--
			while (from > 0 && inside(from - 1, x, across, r2)) from--
			while (to < width - 1 && inside(to + 1, x, across, r2)) to++
			if (to < from) continue
			if (!bits) {
				// outside an update: the grids at once
				const { levels } = this
				for (let cx = from; cx <= to; cx++) {
					const i = cz * width + cx
					if (levels[i] > level) continue
					visible[i] = 1
					explored[i] = 1
				}
				continue
			}
			const first = from >> 5
			const last = to >> 5
			const row = cz * words
			const head = -1 << (from & 31)
			const tail = -1 >>> (31 - (to & 31))
			if (open) {
				const own = (cz - open.firstRow) * open.words - open.firstWord
				for (let w = first; w <= last; w++) {
					let word = open.bits[own + w]
					if (w === first) word &= head
					if (w === last) word &= tail
					bits[row + w] |= mask ? word & mask[row + w] : word
				}
				continue
			}
			if (first === last) bits[row + first] |= mask ? head & tail & mask[row + first] : head & tail
			else {
				bits[row + first] |= mask ? head & mask[row + first] : head
				for (let w = first + 1; w < last; w++) bits[row + w] |= mask ? mask[row + w] : -1
				bits[row + last] |= mask ? tail & mask[row + last] : tail
			}
		}
	}

	/**
	 * Works out ahead of an update what one looking out from a point will see (`FogSettings.sightStops`), so that the update finds it done:
	 * what a team sees, and when, is the same without
	 *
	 * @internal
	 */
	lookAhead(x: number, z: number, radius: number, level: number): void {
		if (!this.stops || level === Infinity || x < 0 || z < 0 || x >= this.width || z >= this.depth) return
		this.stops.ahead(Math.floor(x), Math.floor(z), Math.ceil(radius) + 1, level)
	}

	/** The cells a look from a point reaches, where something about it stops one */
	private openFrom(x: number, z: number, radius: number, level: number): SightMask | undefined {
		if (!this.stops) return undefined
		const cx = clamp(Math.floor(x), 0, this.width - 1)
		const cz = clamp(Math.floor(z), 0, this.depth - 1)
		// (one more than the circle's: it is not in the middle of its cell)
		return this.stops.from(cx, cz, Math.ceil(radius) + 1, level)
	}

	/** The state of the cell at (x, z) for the team: `FOG_VISIBLE` when it is revealed, else visible, explored or unexplored */
	stateAt(team: number, x: number, z: number): number {
		if (this.revealed.has(team)) return FOG_VISIBLE
		const visible = this.visible.get(team)
		if (!visible) return FOG_UNEXPLORED
		const cx = clamp(Math.floor(x), 0, this.width - 1)
		const cz = clamp(Math.floor(z), 0, this.depth - 1)
		const i = cz * this.width + cx
		if (visible[i]) return FOG_VISIBLE
		return this.explored.get(team)![i] ? FOG_EXPLORED : FOG_UNEXPLORED
	}

	/** Whether the team sees the cell at (x, z) now */
	isVisible(team: number, x: number, z: number): boolean {
		return this.stateAt(team, x, z) === FOG_VISIBLE
	}

	/** Whether the team has seen the cell at (x, z) at some time */
	isExplored(team: number, x: number, z: number): boolean {
		return this.stateAt(team, x, z) !== FOG_UNEXPLORED
	}

	/** A team has seen every cell once: the map starts explored for it */
	exploreAll(team: number): void {
		this.explored.get(team)?.fill(1)
		this.version++
	}

	/**
	 * The whole map explored from the start, for every team and the teams to come (`exploredFromStart`), or no longer:
	 * then each team has explored what it sees now, and no more (a debug switch, mid-game)
	 *
	 * @beta
	 */
	exploreFromStart(on: boolean): void {
		this.exploredFromStart = on
		for (const team of this.teams) {
			const explored = this.explored.get(team)!
			if (on) explored.fill(1)
			else explored.set(this.visible.get(team)!)
		}
		this.version++
	}

	/** Raw per cell state for rendering */
	cells(team: number): { visible: Uint8Array; explored: Uint8Array } | null {
		const visible = this.visible.get(team)
		const explored = this.explored.get(team)
		return visible && explored ? { visible, explored } : null
	}
}
