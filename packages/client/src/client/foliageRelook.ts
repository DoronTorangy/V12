/**
 * What a layer of grass needs to take another look in place (`FoliageLayer.relook`, `client.foliage(layer)`): which
 * chunks of the map hold which styles (`FoliageChunkStyles`), whether two looks are the same, and the old forms a look
 * by its groups is read back into where a part still reads them (`shakeOf`, `modelsLook`).
 */
import type { FoliageShake } from './bushShake'
import type { FoliageLook, FoliageLookParts, FoliageWalked } from './foliageLook'

/**
 * How it is shaken, as `BushShake` reads it, from how it is walked through (`walked`, by its groups): nothing for
 * `false` or none
 *
 * @internal
 */
export function shakeOf(walked: FoliageWalked | false | undefined): FoliageShake {
	if (!walked) return {}
	const { bend, radius, settle, entry, who } = walked
	const out: FoliageShake = {}
	if (bend !== undefined) out.strength = bend
	if (typeof radius === 'number') out.radius = radius
	if (settle !== undefined) out.settle = settle
	if (entry !== undefined) out.entry = entry
	if (who !== undefined) out.who = who
	return out
}

/**
 * A look by its groups as the bushes' models read it: their size and lean said the old way (`size`, `tilt`) from
 * `sizes.each` and `rotation.lean` (its greatest, where it is a range)
 *
 * @internal
 */
export function modelsLook(parts: FoliageLookParts): FoliageLook {
	const lean = parts.rotation?.lean
	return {
		...parts,
		...(parts.sizes?.each && { size: parts.sizes.each }),
		...(lean !== undefined && { tilt: typeof lean === 'number' ? lean : Math.max(lean[0], lean[1]) })
	}
}

/**
 * The values a game names for a layer, a byte a value (`CellLayerContext.values`): none where it says nothing (every
 * value then drawn by its style). Read again as a part takes a look in place (`relook`), so that a style made or taken
 * away (the editor's) is drawn as it now is without the part made anew
 *
 * @internal
 */
export function knownValues(values: readonly number[] | undefined): Uint8Array | undefined {
	if (!values) return undefined
	const known = new Uint8Array(256)
	for (const value of values) if (value >= 0 && value < 256) known[value] = 1
	return known
}

/** Whether two sets of the values a game names are the same (`knownValues`) @internal */
export function sameKnown(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
	if (!a || !b) return a === b
	for (let value = 0; value < 256; value++) if (a[value] !== b[value]) return false
	return true
}

/**
 * Whether two values are the same, field by field and item by item: code (a `who`) the same only where it is the same
 * function
 *
 * @internal
 */
export function sameLook(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
	if (Array.isArray(a) !== Array.isArray(b)) return false
	const left = a as Record<string, unknown>
	const right = b as Record<string, unknown>
	const keys = Object.keys(left).filter((key) => left[key] !== undefined)
	if (keys.length !== Object.keys(right).filter((key) => right[key] !== undefined).length) return false
	for (const key of keys) if (!sameLook(left[key], right[key])) return false
	return true
}

/** Words of 32 bits a chunk's set of styles takes: one bit a value, 0 to 255 */
const WORDS = 8

/**
 * Which styles each chunk of a layer holds: a set of the values of its cells a chunk (256 bits), worked out again from
 * the cells only for a chunk whose cells changed since (`touch`), and only when asked (`holding`). What a change of a
 * style's look reads to lay again only the chunks that have it
 *
 * @internal
 */
export class FoliageChunkStyles {
	/** Each chunk's styles: `WORDS` words a chunk, a bit a value */
	private readonly sets: Uint32Array
	/** Whether a chunk's set is to be worked out again */
	private readonly stale: Uint8Array

	constructor(
		private readonly chunks: {
			readonly count: number
			readonly width: number
			readonly depth: number
			keyOf(cell: number): number
			x0(key: number): number
			x1(key: number): number
			z0(key: number): number
			z1(key: number): number
		}
	) {
		this.sets = new Uint32Array(chunks.count * WORDS)
		this.stale = new Uint8Array(chunks.count).fill(1)
	}

	/** Cells changed: their chunks' sets to be worked out again. Every chunk's when left out */
	touch(cells?: readonly number[]): void {
		if (!cells) {
			this.stale.fill(1)
			return
		}
		const all = this.chunks.width * this.chunks.depth
		for (let i = 0; i < cells.length; i++) {
			const cell = cells[i]
			if (cell >= 0 && cell < all) this.stale[this.chunks.keyOf(cell)] = 1
		}
	}

	/** Whether a chunk holds a cell of any of the values flagged (`values[value]` not 0), its set worked out first where stale */
	holds(key: number, values: Uint8Array, cells: Uint8Array | undefined): boolean {
		if (this.stale[key]) this.work(key, cells)
		const at = key * WORDS
		for (let word = 0; word < WORDS; word++) {
			const bits = this.sets[at + word]
			if (!bits) continue
			for (let bit = 0; bit < 32; bit++) if (bits & (1 << bit) && values[word * 32 + bit]) return true
		}
		return false
	}

	/** The chunks that hold a cell of any of the values flagged */
	holding(values: Uint8Array, cells: Uint8Array | undefined): number[] {
		const out: number[] = []
		for (let key = 0; key < this.chunks.count; key++) if (this.holds(key, values, cells)) out.push(key)
		return out
	}

	/** The values a chunk's cells have, 0 left out */
	valuesOf(key: number, cells: Uint8Array | undefined): number[] {
		if (this.stale[key]) this.work(key, cells)
		const out: number[] = []
		for (let value = 1; value < 256; value++) if (this.sets[key * WORDS + (value >>> 5)] & (1 << (value & 31))) out.push(value)
		return out
	}

	private work(key: number, cells: Uint8Array | undefined): void {
		const { chunks, sets } = this
		const at = key * WORDS
		sets.fill(0, at, at + WORDS)
		this.stale[key] = 0
		if (!cells) return
		const { width } = chunks
		const x0 = chunks.x0(key)
		const x1 = chunks.x1(key)
		for (let z = chunks.z0(key), z1 = chunks.z1(key); z < z1; z++)
			for (let c = z * width + x0, end = z * width + x1; c < end; c++) {
				const value = cells[c]
				if (value) sets[at + (value >>> 5)] |= 1 << (value & 31)
			}
	}
}
