/**
 * The poses of every unit drawn with a skeleton of its own, in one texture of floats: a row a unit, a joint's
 * matrix four texels of the row (the matrix by columns: texel `joint * 4 + column`), so a vertex's four joints are
 * sixteen `textureLoad`s whatever the unit. The rows are written on the CPU (`data`) as the skeletons are posed, and
 * the rows in use are sent to the card once a frame, in one write (`flush`).
 *
 * A unit holds its row by a handle (`slots.ts`): the rows in use are the first `count`, so the one write covers
 * them and no more; a row let go of is taken by the last, whose unit reads its row's place again (`version` says a
 * row moved). As wide as the rigs it is for may be (`joints`: 32, the KayKit rig has 23), as many rows as units may
 * have skeletons at once (`rows`: 512; a unit with no row to take stays a baked copy).
 *
 * **Rigs of more joints.** A model's rows are sized from its own rig (`for`): one of more joints than these rows
 * hold takes the rows of the first size that holds it, twice and twice again as wide (64, 128, 256 joints...), a
 * texture of its own made the first time a rig needs it, with as many rows as hold the same floats (16 at least): a
 * dragon of 232 joints and a hero of 70 each a row as wide as it needs, the 23-joint units' rows as narrow as ever.
 * Each texture still one write a frame (`flush` writes them all). A row is two poses across, eight texels a joint, so
 * a texture's width is at most what every card takes (WebGPU's `maxTextureDimension2D`, 8192 at the least): 1024
 * joints, a rig of more refused by name.
 *
 * **The frame before.** A row is twice a pose across: its pose now, then its pose as the frame before had it (the
 * texel `width + joint * 4 + column`), which the velocity's layer skins a vertex's place of then with. Still one
 * write a frame: after it the rows written this frame are copied into their second halves on the CPU, and the
 * frame after sends them once more (a unit whose pose stopped changing was, from then on, where it is). A row just
 * taken has its first pose in both halves.
 */
import type { DataTexture, Renderer } from '@v12-engine/render'
import { Slots } from './slots'

/** Where a row's floats start in the texture's data: `width` texels a row (`PoseRows.across`), four floats a texel */
export const rowOffset = (row: number, width: number): number => row * width * 4
/** Where a joint's matrix starts in its row's floats */
export const jointOffset = (joint: number): number => joint * 16
/** The widest a texture is on every card (WebGPU's least `maxTextureDimension2D`), in texels */
export const MOST_TEXELS = 8192
/** The most joints a rig may have: a row is two poses of four texels a joint */
export const MOST_JOINTS = MOST_TEXELS / 8

const WROTE = 1
const FRESH = 2
/** Just taken and written since */
const FIRST = 3

/**
 * The poses of the units drawn with a skeleton of their own: a row a unit of a texture of floats, sent once a frame
 *
 * @beta
 */
export class PoseRows {
	/** Texels a pose: four a joint */
	readonly width: number
	/** Texels a row: a pose now and the pose of the frame before */
	readonly across: number
	/** The rows on the CPU, as the skeletons are posed into them: `across` texels a row, four floats a texel */
	readonly data: Float32Array
	/** The units' handles of their rows: those in use the first `count` */
	readonly slots: Slots
	/** Goes up whenever a row moved into another's place */
	version = 0
	private dirty = false
	/** What each row is owed: `WROTE` (written this frame: its second half takes it after the write), `FRESH` (just taken: both halves its first pose, once it is written) */
	private readonly owed: Uint8Array
	/** Rows were copied into their second halves after the last write: sent once more */
	private settling = false
	/** How many times the rows were sent to the card */
	writes = 0
	private texture?: DataTexture
	/** The texture on the card, once made */
	readonly ready: Promise<DataTexture>

	/** The rows of the wider sizes, by their joints, made as a rig first needs them (`for`) */
	private readonly wider = new Map<number, PoseRows>()

	constructor(
		private readonly renderer: Renderer,
		/** The most joints a row holds */
		readonly joints = 32,
		/** How many rows: units with a skeleton at once */
		readonly rows = 512
	) {
		if (joints > MOST_JOINTS) throw new Error(`a pose of ${joints} joints is wider than a texture may be on every card (${MOST_JOINTS} joints)`)
		this.width = joints * 4
		this.across = this.width * 2
		this.data = new Float32Array(rows * this.across * 4)
		this.slots = new Slots(rows)
		this.owed = new Uint8Array(rows)
		this.ready = renderer.texture({ label: 'unit poses', width: this.across, height: rows, format: 'rgba32float' }).then((texture) => (this.texture = texture))
	}

	/**
	 * The rows a rig of so many joints is posed in: these where they hold it, else those of the first size twice and
	 * twice again as wide that does (made the first time, as many rows as hold these rows' floats, 16 at least)
	 */
	for(joints: number): PoseRows {
		if (joints <= this.joints) return this
		if (joints > MOST_JOINTS) throw new Error(`a rig of ${joints} joints: a pose's row holds ${MOST_JOINTS} at most (a texture ${MOST_TEXELS} texels wide)`)
		let size = this.joints
		while (size < joints) size *= 2
		size = Math.min(size, MOST_JOINTS)
		let rows = this.wider.get(size)
		if (!rows) this.wider.set(size, (rows = new PoseRows(this.renderer, size, Math.max(16, Math.floor((this.rows * this.joints) / size)))))
		return rows
	}

	/** Every size of rows made so far: these, then the wider (`for`) */
	get sizes(): PoseRows[] {
		return [this, ...this.wider.values()]
	}

	/** A row for a unit: its handle, or -1 where every row is taken */
	add(): number {
		const handle = this.slots.add()
		if (handle >= 0) this.owed[this.slots.at[handle]] = FRESH
		return handle
	}

	/** A row let go of: the last row in use takes its place */
	remove(handle: number): void {
		const freed = this.slots.at[handle]
		const from = this.slots.remove(handle)
		if (freed < 0 || from < 0) return
		const floats = this.across * 4
		this.data.copyWithin(freed * floats, from * floats, (from + 1) * floats)
		this.owed[freed] = this.owed[from]
		this.version++
		this.dirty = true
	}

	/** The row a handle holds now */
	rowOf(handle: number): number {
		return this.slots.at[handle]
	}

	/** Where a handle's row starts in `data`: a pose's matrices are written from there, sixteen floats a joint */
	offsetOf(handle: number): number {
		return rowOffset(this.slots.at[handle], this.across)
	}

	/** Where a handle's pose of the frame before starts in `data` */
	beforeOf(handle: number): number {
		return rowOffset(this.slots.at[handle], this.across) + this.width * 4
	}

	/** A handle's row was written */
	wrote(handle: number): void {
		this.dirty = true
		const row = this.slots.at[handle]
		this.owed[row] = this.owed[row] >= FRESH ? FIRST : WROTE
	}

	/** Once a frame: the rows in use sent to the card, where any was written (each size's texture once); then this frame's poses kept as the next one's past */
	flush(): void {
		for (const wider of this.wider.values()) wider.flush()
		const rows = this.slots.count
		if (!rows || !(this.dirty || this.settling)) return
		const { data, owed, across } = this
		const half = this.width * 4
		// (a row just taken was never elsewhere)
		for (let row = 0; row < rows; row++)
			if (owed[row] === FIRST) {
				const at = rowOffset(row, across)
				data.copyWithin(at + half, at, at + half)
				owed[row] = 0
			}
		// (the texture not made yet: what is owed is kept for the frame it is)
		if (!this.texture) return
		this.texture.write(data.subarray(0, rows * across * 4), { width: across, height: rows })
		this.writes++
		this.dirty = false
		this.settling = false
		for (let row = 0; row < rows; row++)
			if (owed[row] === WROTE) {
				const at = rowOffset(row, across)
				data.copyWithin(at + half, at, at + half)
				owed[row] = 0
				this.settling = true
			}
	}

	/** Takes away its texture and those of the wider rows */
	dispose(): void {
		for (const wider of this.wider.values()) wider.dispose()
		void this.ready.then((texture) => texture.dispose())
	}
}
