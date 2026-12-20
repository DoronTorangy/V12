/**
 * The places of a batch's copies: a copy is given the next free place, and when one leaves the last copy moves into
 * its place, so the copies in use are always the first `count` and a batch draws no holes. Who holds a copy keeps a
 * **handle** to it, a number that stays its own wherever the copy is moved: `at[handle]` is its place now.
 *
 * Nothing is made while a game plays: the arrays are as long as the batch from the start, a handle let go of is the
 * next one given. A batch nothing stands in is parked at a count of 0 and costs a pass nothing.
 */
export class Slots {
	/** How many places are taken: the first `count` */
	count = 0
	/** The place of each handle (-1: not given) */
	readonly at: Int32Array
	/** The handle at each place */
	readonly handle: Int32Array
	/** The handles let go of, to give again: the last let go the first given */
	private readonly free: Int32Array
	private freed = 0
	/** Handles ever given */
	private made = 0

	constructor(readonly capacity: number) {
		this.at = new Int32Array(capacity).fill(-1)
		this.handle = new Int32Array(capacity).fill(-1)
		this.free = new Int32Array(capacity)
	}

	get full(): boolean {
		return this.count >= this.capacity
	}

	/** A copy more: its handle, or -1 where every place is taken */
	add(): number {
		if (this.count >= this.capacity) return -1
		const handle = this.freed > 0 ? this.free[--this.freed] : this.made++
		const place = this.count++
		this.at[handle] = place
		this.handle[place] = handle
		return handle
	}

	/**
	 * A copy let go of. The last copy takes its place: the place it was moved from is returned for its data to be
	 * moved with it (`from` into `at[...]`, the place freed), or -1 where the copy let go of was the last itself
	 */
	remove(handle: number): number {
		const place = this.at[handle]
		if (place < 0) return -1
		const last = --this.count
		this.at[handle] = -1
		this.free[this.freed++] = handle
		if (place === last) {
			this.handle[last] = -1
			return -1
		}
		const moved = this.handle[last]
		this.handle[place] = moved
		this.handle[last] = -1
		this.at[moved] = place
		return last
	}

	/** The places as they are, into slots of more: what a batch made again larger starts from */
	growTo(capacity: number): Slots {
		const grown = new Slots(capacity)
		grown.count = this.count
		grown.at.set(this.at)
		grown.handle.set(this.handle)
		grown.free.set(this.free.subarray(0, this.freed))
		grown.freed = this.freed
		grown.made = this.made
		return grown
	}
}
