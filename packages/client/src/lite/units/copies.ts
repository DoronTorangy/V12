/**
 * A batch of the renderer with its copies in slots (`slots.ts`): one geometry and one material at as many places as
 * there are copies now, each held by a handle. Who holds a copy writes its matrix and what it carries in place
 * (`matrices`, `extra`, at `place(handle)`), and the batch is told once a frame (`flush`) what changed: the copies
 * themselves, or only what they carry.
 *
 * What the renderer's layers keep by a copy's place goes with the copy when it changes place: its matrix of the frame
 * before (`Batch.previous`, the velocity's) and its outline's mark (`Batch.outline`), held here by its handle.
 *
 * Its arrays are made once, as long as `capacity`. A batch that fills is made again twice as long (`grown` counts
 * them: a game sizes its batches so that none is in play).
 */
import type { Batch, BatchOptions, Geometry, Material, Outline, Renderer } from '@v12-engine/render'
import { Slots } from './slots'

export class Copies {
	matrices: Float32Array
	extra: Float32Array
	slots: Slots
	/** Floats a copy carries beside its matrix */
	readonly floats: number
	private batch: Batch
	private moved = false
	private carried = false
	private posed = false
	/** The copies added since the last flush, by handle: each was where it is, unless told where it was (`past`) */
	private readonly fresh: number[] = []
	/** The copies outlined: each handle's style and thing, marked again by its place whenever a place changes hands */
	private readonly outlined = new Map<number, { style: Outline; thing: number }>()
	/** How many times it was made again larger */
	grown = 0

	constructor(
		private readonly renderer: Renderer,
		readonly geometry: Geometry,
		readonly material: Material,
		capacity: number,
		private readonly options: Omit<BatchOptions, 'extra'> = {}
	) {
		this.floats = material.kind.copyFloats(material.flags)
		this.slots = new Slots(capacity)
		this.matrices = new Float32Array(capacity * 16)
		this.extra = new Float32Array(capacity * this.floats)
		this.batch = renderer.batch(geometry, material, this.matrices, 0, { ...options, extra: this.extra })
	}

	get count(): number {
		return this.slots.count
	}

	/** A copy more: its handle. Its matrix and what it carries are what was last written at its place: to be written now */
	add(): number {
		if (this.slots.full) this.grow()
		this.moved = true
		const handle = this.slots.add()
		this.fresh.push(handle)
		return handle
	}

	/**
	 * Where a copy just added was a frame ago (a unit's copy moved here from another batch): its matrix of then,
	 * for the velocity's layer. Left unsaid, it was where it is first written
	 */
	past(handle: number, matrix: Float32Array, from = 0): void {
		const previous = this.batch.previous
		const at = this.fresh.indexOf(handle)
		if (!previous || at < 0) return
		this.fresh.splice(at, 1)
		const to = this.slots.at[handle] * 16
		for (let k = 0; k < 16; k++) previous[to + k] = matrix[from + k]
	}

	/** A copy let go of: the last copy's numbers move into its place */
	remove(handle: number): void {
		const freed = this.slots.at[handle]
		const from = this.slots.remove(handle)
		if (freed < 0) return
		this.moved = true
		const fresh = this.fresh.indexOf(handle)
		if (fresh >= 0) this.fresh.splice(fresh, 1)
		const { outlined, batch } = this
		if (outlined.size) {
			// the mark of the copy that left, and the mark of the one that takes its place, which it carries by its handle
			if (outlined.delete(handle)) batch.outline(freed, undefined)
			if (from >= 0) {
				const moved = outlined.get(this.slots.handle[freed])
				if (moved) {
					batch.outline(from, undefined)
					batch.outline(freed, moved.style, moved.thing)
				}
			}
		}
		if (from < 0) return
		this.matrices.copyWithin(freed * 16, from * 16, from * 16 + 16)
		this.extra.copyWithin(freed * this.floats, from * this.floats, (from + 1) * this.floats)
		// (its matrix of the frame before goes with it)
		batch.previous?.copyWithin(freed * 16, from * 16, from * 16 + 16)
	}

	/** A copy outlined in a style as part of a thing (`Batch.outline`), or no longer: kept by its handle wherever it is moved */
	outline(handle: number, style: Outline | undefined, thing = 0): void {
		const place = this.slots.at[handle]
		if (place < 0) return
		if (!style) {
			if (this.outlined.delete(handle)) this.batch.outline(place, undefined)
			return
		}
		const marked = this.outlined.get(handle)
		if (marked?.style === style && marked.thing === thing) return
		this.outlined.set(handle, { style, thing })
		this.batch.outline(place, style, thing)
	}

	/** How many of its copies are outlined */
	get outlines(): number {
		return this.outlined.size
	}

	/** What the batch glows with (`Batch.glow`): kept for the batch made again larger */
	glow(colour: readonly number[] | undefined): void {
		this.glowing = colour
		this.batch.glow(colour)
	}
	private glowing?: readonly number[]

	/** Where a copy's numbers are now: its matrix at `place * 16`, what it carries at `place * floats` */
	place(handle: number): number {
		return this.slots.at[handle]
	}

	/** Copies were added, removed or moved: every pass keeps its own again */
	touched(): void {
		this.moved = true
	}

	/** Only what copies carry changed: sent as it is, none culled again */
	carriedChanged(): void {
		this.carried = true
	}

	/** A copy's pose changed though it stands where it did: its shadows are drawn again and the velocity's layer has the batch this frame */
	posedChanged(): void {
		this.posed = true
	}

	/** Tells the renderer what changed since the last flush: once a frame, after every copy is written */
	flush(): void {
		const { fresh } = this
		if (fresh.length) {
			const previous = this.batch.previous
			if (previous)
				for (const handle of fresh) {
					const place = this.slots.at[handle]
					if (place >= 0) previous.set(this.matrices.subarray(place * 16, place * 16 + 16), place * 16)
				}
			fresh.length = 0
		}
		if (this.moved) this.batch.touch(this.slots.count)
		else if (this.carried) this.batch.touchExtra(0, this.slots.count)
		if (this.posed && !this.moved) this.batch.animated()
		this.moved = false
		this.carried = false
		this.posed = false
	}

	private grow(): void {
		const capacity = this.slots.capacity * 2
		const matrices = new Float32Array(capacity * 16)
		const extra = new Float32Array(capacity * this.floats)
		matrices.set(this.matrices)
		extra.set(this.extra)
		const before = this.batch.previous
		this.batch.dispose()
		this.matrices = matrices
		this.extra = extra
		this.slots = this.slots.growTo(capacity)
		this.batch = this.renderer.batch(this.geometry, this.material, matrices, this.slots.count, { ...this.options, extra })
		// what the batch kept for the layers, into the one made in its place
		if (before) this.batch.previous?.set(before)
		for (const [handle, { style, thing }] of this.outlined) this.batch.outline(this.slots.at[handle], style, thing)
		if (this.glowing) this.batch.glow(this.glowing)
		this.grown++
	}

	dispose(): void {
		this.batch.dispose()
	}
}
