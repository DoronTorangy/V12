/**
 * Where the copies of batches are kept on the card: many batches' in one buffer, a shelf, each on a stretch of its own.
 * A draw begins at its stretch by the number of its first copy, so no buffer is bound at a place of its own, and what
 * changed in a frame is sent by a few writes, however many batches it changed in: a buffer each was a write each, some
 * two hundred a frame in a big fight, and each costs the page and the browser far more than its bytes.
 *
 * The bytes are written into the shelf's own on the page (`Stretch.data` is a part of them), `touch` says which, and
 * `flush` sends them, neighbours together with the little that lies between them
 */
import { createStorageBuffer, type EngineContext, type RenderDraw, type StorageBuffer } from '@babylonjs/lite'
import { freeVertices } from './copies'

/** Copies on a shelf; a batch with more has a shelf of its own */
const SHELF = 4096
/** Floats between two changes that are sent along with them, not left out by another write: 16 KB */
const BETWEEN = 4096

/**
 * A batch's place on a shelf
 *
 * @internal
 */
export interface Stretch {
	/** Its floats on the page, a part of the shelf's: written here, then `touch`ed */
	readonly data: Float32Array
	/** The shelf's buffer on the card */
	readonly buffer: StorageBuffer
	/** The number of its first copy on the shelf: where its draws begin */
	readonly first: number
	/** Says that floats of its data, from one to before another, are to be sent */
	touch(from: number, to: number): void
	/**
	 * Its copies' matrices on the shelf's other buffer, at the same numbers, for a draw that reads two of each copy (the
	 * velocity: where it was). Nothing is known of them at first: every float is NaN, which is no matrix's
	 */
	beside(): Beside
	/** Gives the place back */
	free(): void
}

/**
 * What a draw reads beside a batch's own copies (`Stretch.beside`)
 *
 * @internal
 */
export type Beside = Pick<Stretch, 'data' | 'buffer' | 'touch'>

/**
 * The shelves of a renderer
 *
 * @internal
 */
export interface Shelves {
	/**
	 * A place for so many copies of so many floats each, nothing in it. `group`: what is alike in how often it changes is
	 * kept together, or what stands still would be sent with what moves beside it
	 */
	take(copies: number, stride: number, group: string): Stretch
	/** Sends what was touched since the last time */
	flush(): void
	/** How many shelves there are */
	readonly count: number
}

/** Floats on the page and on the card, and what of them is to be sent: from a float to before another, a pair each */
interface Floats {
	data: Float32Array
	buffer: StorageBuffer
	touched: [number, number][]
}

interface Shelf extends Floats {
	key: string
	copies: number
	/** The stretches nobody has: from a copy to before another, a pair each, in their order */
	free: [number, number][]
	beside?: Floats
}

/** Has a draw begin at a copy (Lite keeps the number, with no call to set it) */
export const drawFrom = (draw: RenderDraw, first: number): void => {
	;(draw as unknown as { _firstInstance: number })._firstInstance = first
}

/** @internal Runs put in order, those with no more than `between` from one to the next made one */
export function joined(runs: [number, number][], between: number): [number, number][] {
	runs.sort((a, b) => a[0] - b[0])
	let last = 0
	for (let at = 1; at < runs.length; at++) {
		if (runs[at][0] - runs[last][1] <= between) runs[last][1] = Math.max(runs[last][1], runs[at][1])
		else runs[++last] = runs[at]
	}
	runs.length = Math.min(runs.length, last + 1)
	return runs
}

/** @internal The shelves of a renderer */
export function createShelves(engine: EngineContext, queue: GPUQueue): Shelves {
	const shelves = new Map<string, Set<Shelf>>()
	const touched = new Set<Floats>()
	const floats = (count: number): Floats => ({
		data: new Float32Array(count),
		buffer: createStorageBuffer(engine, count * 4, { vertex: true }),
		touched: []
	})
	const drop = (each: Floats): void => {
		touched.delete(each)
		freeVertices(engine, each.buffer)
	}
	/** A part of some floats, from one on */
	const partOf = (own: Floats, start: number, count: number): Beside => ({
		data: own.data.subarray(start, start + count),
		buffer: own.buffer,
		touch(from, to) {
			if (to <= from) return
			own.touched.push([start + from, start + to])
			touched.add(own)
		}
	})

	const put = (key: string, copies: number, stride: number): Shelf => {
		const shelf: Shelf = { key, copies, ...floats(copies * stride), free: [[0, copies]] }
		let alike = shelves.get(key)
		if (!alike) shelves.set(key, (alike = new Set()))
		alike.add(shelf)
		return shelf
	}

	const giveBack = (shelf: Shelf, first: number, copies: number): void => {
		shelf.free.push([first, first + copies])
		joined(shelf.free, 0)
		if (shelf.free[0][0] > 0 || shelf.free[0][1] < shelf.copies) return
		shelves.get(shelf.key)!.delete(shelf)
		drop(shelf)
		if (shelf.beside) drop(shelf.beside)
	}

	return {
		take(copies, stride, group) {
			const room = Math.max(1, copies)
			const key = `${group} ${stride}`
			let shelf: Shelf | undefined
			for (const each of shelves.get(key) ?? [])
				if (each.free.some(([from, to]) => to - from >= room)) {
					shelf = each
					break
				}
			shelf ??= put(key, Math.max(SHELF, room), stride)
			const at = shelf.free.findIndex(([from, to]) => to - from >= room)
			const run = shelf.free[at]
			const first = run[0]
			run[0] += room
			if (run[0] === run[1]) shelf.free.splice(at, 1)
			const own = shelf
			const place = partOf(own, first * stride, room * stride)
			place.data.fill(0)
			let gone = false
			return {
				...place,
				first,
				beside() {
					own.beside ??= floats(own.copies * 16)
					const other = partOf(own.beside, first * 16, room * 16)
					other.data.fill(Number.NaN)
					return other
				},
				free() {
					if (gone) return
					gone = true
					giveBack(own, first, room)
				}
			}
		},
		flush() {
			for (const each of touched) {
				const card = (each.buffer as unknown as { _buffer: GPUBuffer })._buffer
				for (const [from, to] of joined(each.touched, BETWEEN)) queue.writeBuffer(card, from * 4, each.data, from, to - from)
				each.touched.length = 0
			}
			touched.clear()
		},
		get count() {
			let all = 0
			for (const alike of shelves.values()) all += alike.size
			return all
		}
	}
}
