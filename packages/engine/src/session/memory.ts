/**
 * What each team remembers of the map (`teamMemory`): kept in the world for a player who comes back and a game loaded
 * from a save, written by the sessions that show the map (`session/local.ts`), read by the debug tools and the
 * determinism check. Of nothing but components, so that what reads it loads nothing of a session
 */
import { defineComponent } from '#engine/components'
import type { EntityId } from '#engine/entity'
import type { EntityState } from './protocol'

/**
 * What a team remembers of the map: enemy structures out of sight as they were last seen, and camps found empty
 *
 * @beta
 */
export interface TeamMemory {
	/** Structures out of sight, the way they looked when last seen, by id */
	structures: Record<EntityId, EntityState>
	/** The camps the team has seen empty, by id */
	cleared: number[]
	/**
	 * Whether what stands on a map explored from the start and is no player's (trees, mines, neutral buildings) has been
	 * put among `structures`, as it stood when the team first looked (`FogOfWar.exploredFromStart`)
	 *
	 * @beta
	 */
	startKnown?: boolean
	/**
	 * Cells of the game's layers the rules changed out of the team's sight (`world.setCells`), as the team last knew
	 * them, by layer (`CellMemory`, read with `rememberedCells`). Told as they are now when they come into sight
	 * (`cellsSeen`), and gone from here. A save keeps each layer as the value by cell
	 *
	 * @beta
	 */
	cells?: Record<string, CellMemory>
}

const NO_BYTES = new Uint8Array(0)
const NO_WORDS = new Uint32Array(0)

/**
 * What a team remembers of one layer's cells changed out of its sight (`TeamMemory.cells`), as the engine keeps it
 * while the game runs: what the team last knew of each cell, a byte a cell of the map, and whether it remembers it, a
 * bit a cell. Made at the map's size the first time a cell of the layer is to be remembered and never grown, so that a
 * fire changing thousands of cells out of sight makes nothing as it goes. Read with `rememberedCells`; gone through in
 * order of the cells. A save keeps it as the value by cell, as it always has (`teamMemory`)
 *
 * @beta
 */
export class CellMemory {
	/** How many cells it remembers */
	count = 0
	/** What the team last knew of each cell, by cell: of those `held` says it remembers @internal */
	known: Uint8Array = NO_BYTES
	/** Whether it remembers each cell, a bit a cell, 32 to a word, the lowest bit first @internal */
	held: Uint32Array = NO_WORDS
	/** What a save said, until the map's size is known (`ready`) */
	private saved: Record<number, number> | undefined

	/** Of what a save keeps (`toRecord`): made at the map's size when first used @internal */
	static of(saved: Record<number, number>): CellMemory {
		const memory = new CellMemory()
		memory.saved = saved
		for (const _ in saved) memory.count++
		return memory
	}

	/** Made at the map's size, `size` cells, the first time (what a save said put in): itself @internal */
	ready(size: number): this {
		if (this.known.length === size) return this
		const { saved } = this
		const before = this.saved ? undefined : this.toRecord()
		this.known = new Uint8Array(size)
		this.held = new Uint32Array((size + 31) >>> 5)
		this.saved = undefined
		this.count = 0
		for (const record of [saved, before]) if (record) for (const at in record) if (Number(at) < size) this.remember(Number(at), record[at])
		return this
	}

	/** Whether it remembers a cell @internal */
	has(cell: number): boolean {
		return (this.held[cell >>> 5] & (1 << (cell & 31))) !== 0
	}

	/** Remembers a cell as the team knew it @internal */
	remember(cell: number, value: number): void {
		const word = cell >>> 5
		const bit = 1 << (cell & 31)
		if ((this.held[word] & bit) === 0) {
			this.held[word] |= bit
			this.count++
		}
		this.known[cell] = value
	}

	/** Forgets a cell: whether it remembered it @internal */
	forget(cell: number): boolean {
		const word = cell >>> 5
		const bit = 1 << (cell & 31)
		if ((this.held[word] & bit) === 0) return false
		this.held[word] &= ~bit
		this.count--
		return true
	}

	/** The cells it remembers, each with what the team knew of it, in order of the cells @internal */
	forEach(each: (cell: number, value: number) => void): void {
		if (this.saved) {
			for (const at in this.saved) each(Number(at), this.saved[at])
			return
		}
		const { held, known } = this
		for (let word = 0; word < held.length; word++) {
			let bits = held[word]
			while (bits !== 0) {
				const low = bits & -bits
				const cell = (word << 5) + 31 - Math.clz32(low)
				bits ^= low
				each(cell, known[cell])
			}
		}
	}

	/** The value by cell, in order of the cells: as a save keeps it */
	toRecord(): Record<number, number> {
		const record: Record<number, number> = {}
		this.forEach((cell, value) => (record[cell] = value))
		return record
	}
}

/** What a save keeps of what a team remembers: each layer's cells as the value by cell */
type SavedTeamMemory = Omit<TeamMemory, 'cells'> & { cells?: Record<string, Record<number, number>> }

/**
 * What each team remembers of the map, by team. Kept in the world, not in a player's connection: a player who comes
 * back to their seat, or a game loaded from a save, remembers what was seen before. Plain data but the cells
 * (`CellMemory`), which a save keeps as the value by cell, in the order of the layers as the team came to remember
 * them: the save of before this was kept so, to the byte
 *
 * @internal
 */
export const teamMemory = defineComponent<Record<number, TeamMemory>>({
	id: 'core.memory',
	default: () => ({}),
	save: (memories) => {
		const saved: Record<number, SavedTeamMemory> = {}
		for (const team in memories) {
			const { cells, ...rest } = memories[team]
			// `cells` where it is among the fields, as the plain memory had it
			saved[team] = cells
				? { ...memories[team], cells: Object.fromEntries(Object.entries(cells).map(([layer, memory]) => [layer, memory.toRecord()])) }
				: rest
		}
		return saved
	},
	load: (saved) => {
		// in place: the save's copy is the world's from here (`restoreWorld`)
		const memories = saved as Record<number, SavedTeamMemory>
		const loaded = saved as Record<number, TeamMemory>
		for (const team in memories) {
			const { cells } = memories[team]
			if (cells) loaded[team].cells = Object.fromEntries(Object.entries(cells).map(([layer, record]) => [layer, CellMemory.of(record)]))
		}
		return loaded
	}
})
