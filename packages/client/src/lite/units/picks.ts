/**
 * The units in the pick index (`picking/PickIndex`, the kind `unit`): each by the box it is drawn in now, in its own
 * space, with the matrix that stands it in the world, so the box a ray is tried against is turned and sized as the
 * unit is (the client's `drawnBox` is a box along the world's axes round the same joints).
 *
 * Kept up cheaply. They are written when a pick is made, not every frame (`owe`).
 *
 * A unit that moved has its matrix taken again (the index works out the way back into its space:
 * a few dozen multiplications). Its box is written again only when its pose's box changed by more than a little:
 * the box in the index is kept a little larger than the pose's (`PICK_SLACK` a side), and stays while the pose's is
 * within it and not smaller than it by more than twice that. A unit standing in its idle loop, a baked copy between
 * two rows of one frame's box, a unit out of view (its clips held) write nothing.
 */

/** How much larger than a pose's box the box in the index is kept, a side, in the unit's own units */
export const PICK_SLACK = 0.06

/** The pick index as the units write into it: `PickIndex` is one */
export interface PickedUnits {
	set(kind: 'unit', id: number, shape: { matrix: ArrayLike<number>; box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } }): void
	move(kind: 'unit', id: number, matrix: ArrayLike<number>, offset?: number): void
	hide(kind: 'unit', id: number, hidden?: boolean): void
	remove(kind: 'unit', id: number): void
	/** Where there is one: what moved is written by `write` once the index is asked of the units, not every frame */
	owe?(write: () => void): void
}

/** A unit as it was last written: its matrix (16), its box as kept in the index (6) */
interface Kept {
	numbers: Float32Array
	hidden: boolean
}

const SHAPE = { matrix: new Float32Array(16) as ArrayLike<number>, box: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } } }

/** Whether a pose's box (its lowest corner, then its highest) is no longer what a kept one stands for: out of it, or much smaller */
export function boxChanged(kept: ArrayLike<number>, at: number, box: ArrayLike<number>, slack = PICK_SLACK): boolean {
	for (let axis = 0; axis < 3; axis++) {
		const low = box[axis] - kept[at + axis]
		const high = kept[at + 3 + axis] - box[3 + axis]
		if (low < 0 || high < 0 || low > slack * 2 || high > slack * 2) return true
	}
	return false
}

export class UnitPicks {
	private readonly kept = new Map<number, Kept>()
	/** How many boxes and how many matrices were written since the view was made: what keeping up costs */
	readonly stats = { boxes: 0, moves: 0 }

	constructor(private readonly index: PickedUnits) {}

	/** The units were moved: `write` is called when the index is next asked of them, or at once by one that cannot wait */
	owe(write: () => void): void {
		if (this.index.owe) this.index.owe(write)
		else write()
	}

	/** Whether a unit's matrix is another than the one last written (true for one never written) */
	movedOf(id: number, matrix: Float32Array): boolean {
		const kept = this.kept.get(id)
		if (!kept) return true
		const { numbers } = kept
		for (let k = 0; k < 16; k++) if (numbers[k] !== matrix[k]) return true
		return false
	}

	/**
	 * A unit as it is drawn now: its matrix, and the box round it in its own space. Written to the index where it
	 * is new, was hidden, moved, or its box changed by more than a little
	 */
	write(id: number, matrix: Float32Array, box: Float32Array, moved: boolean): void {
		let kept = this.kept.get(id)
		const fresh = !kept
		if (!kept) this.kept.set(id, (kept = { numbers: new Float32Array(22), hidden: false }))
		const { numbers } = kept
		if (fresh || boxChanged(numbers, 16, box)) {
			numbers.set(matrix)
			for (let axis = 0; axis < 3; axis++) {
				numbers[16 + axis] = box[axis] - PICK_SLACK
				numbers[19 + axis] = box[3 + axis] + PICK_SLACK
			}
			SHAPE.matrix = matrix
			const { min, max } = SHAPE.box
			min.x = numbers[16]
			min.y = numbers[17]
			min.z = numbers[18]
			max.x = numbers[19]
			max.y = numbers[20]
			max.z = numbers[21]
			this.index.set('unit', id, SHAPE)
			this.stats.boxes++
		} else if (moved) {
			numbers.set(matrix)
			this.index.move('unit', id, matrix)
			this.stats.moves++
		}
		if (kept.hidden) {
			kept.hidden = false
			this.index.hide('unit', id, false)
		}
	}

	/** A unit not drawn for now: passed over by a pick, what it is kept */
	hide(id: number): void {
		const kept = this.kept.get(id)
		if (!kept || kept.hidden) return
		kept.hidden = true
		this.index.hide('unit', id, true)
	}

	remove(id: number): void {
		if (this.kept.delete(id)) this.index.remove('unit', id)
	}
}
