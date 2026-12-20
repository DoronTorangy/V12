/**
 * A list that is filled anew every frame and makes nothing doing it: its slots stay, and `count` says how many of
 * them are in use. An array emptied with `length = 0` gives its room back, and filling it again the next frame
 * makes that room again, which is garbage every frame. Read it from 0 to `count`, not with `for of`
 *
 * @beta
 */
export class FrameList<T> {
	/** The slots of the list; only the first `count` are in use, and slots past it hold items of earlier frames */
	readonly items: T[] = []
	/** How many slots of `items` are in use this frame */
	count = 0

	/** Empties the list for the next frame by setting `count` to 0, keeping the slots */
	clear(): void {
		this.count = 0
	}

	/** Puts an item in the next slot and counts it */
	add(item: T): void {
		this.items[this.count++] = item
	}
}
