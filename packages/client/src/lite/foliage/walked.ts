/**
 * Grass walked through on the screen (`FoliageLook.walked`), however many walk in it (the client's `foliageWalked.ts`
 * on a renderer's data texture): a texture of two texels a cell that the grass's vertex shader reads at each copy's
 * foot, written around each walker the player sees and sent to the card by the bands of rows that changed. Each push
 * and each laying carries the time it was written, so that the grass standing up again and settling is worked out by
 * the shader from the time: nothing is written as it recovers. The springs of `BushShake` stay for the few nearest
 * the camera, for the lively wobble of a step in.
 *
 * A cell's two texels, a byte a channel:
 *
 * - the push: where the one who pushed it stood, from the cell's corner (x, z: 32 steps a cell, from 4 cells before
 *   it), how far it bends and how far around (a byte: the bend in eighths above, the reach in fifths of a cell below),
 *   and when (sixteenths of a second, wrapping at 16 seconds)
 * - the laying: how far it lies down (0 standing, 255 flat), how long it takes to stand again (`recoverCode`, 0 for
 *   never) and when it was laid (two bytes of sixteenths of a second, wrapping at 4096 seconds)
 *
 * A cell's push is let go of once it has settled, and its laying once it stands again (`retire`, a slice of the cells
 * written a frame), long before either time wraps.
 */
import type { CellWalker } from '#client/client/cellLayerViews'
import type { FoliageWalked } from '#client/client/foliageLook'
import type { TextureSink } from './textures'

/** Steps of the time stamps a second */
const STEPS = 16
/** Seconds a push holds the grass bent after it was last written: more than a refresh, so a walker standing still holds it */
const HOLD = 0.3
/** How often, in steps, a push or a laying held by one still there is written again */
const REFRESH = 2
const LAY_REFRESH = 4
/** How far a walker moves before its push is written again, in 32nds of a cell: an eighth of a cell */
const MOVED = 4
/** Bands of rows apart that are sent in one go with those between, as one is cheaper than a few */
const GAP = 2
/** The farthest a push reaches, in cells: what its byte holds (a fifth of a cell a step, 16 steps) */
const MOST_REACH = 3.2
/** Cells written a frame let go of at most where they have settled and stand again (`retire`) */
const RETIRE_SLICE = 512
/** Rows of the texture sent up together where any of them changed */
const BAND = 8

/**
 * A time to stand again in seconds as its byte (`FoliageWalk`'s laying): 0 for never, else the seconds as (byte / 16)²,
 * from a 250th of a second to 254 seconds
 */
export function recoverCode(seconds: number): number {
	if (!(seconds > 0)) return 0
	return Math.min(255, Math.max(1, Math.round(Math.sqrt(seconds * 256))))
}

/** The seconds a `recoverCode` stands for: Infinity for never */
const recoverSeconds = (code: number): number => (code ? (code * code) / 256 : Infinity)

/** What a style says of being walked through, as the walkers write it: by its value, worked out once a look */
interface WalkedStyle {
	/** How far it bends, in eighths, 0 to 15: 0 for not at all */
	bend: number
	/** How far it lies down under feet, 0 to 255 */
	flatten: number
	/** How long it takes to stand again, as its byte: `recover` where it leaves a trail, else `settle` */
	recover: number
	/** How long laid by code (`flatten`) takes to stand again, as its byte: `recover` */
	laid: number
}

/** A walker's reach as the push's byte: a fifth of a cell a step from a fifth */
const reachCode = (reach: number): number => Math.min(15, Math.max(0, Math.round(reach / 0.2) - 1))

/**
 * Grass walked through by every walker the player sees, with no cap (`FoliageLook.walked`): the texture its shader
 * reads (`texture`, two texels a cell), the time it reads it by (`uniform`), and how each style is walked through
 * (`setLook`). Written a walker at a time (`walk`), by code (`flatten`, `push`), let go of as it settles and stands
 * again (`retire`), sent up by the bands of rows that changed (`upload`). Nothing made a frame
 */
export class FoliageWalk {
	/** The texture the grass's shader reads, once the renderer has made it (`attach`): two texels a cell, the push and the laying */
	private sink?: TextureSink
	/** Its bytes, eight a cell, row by row as the cells are */
	readonly data: Uint8Array
	/** For the shader: now in sixteenths of a second (wrapping as the laying's time does), the hold, the settling, the wobble */
	readonly uniform = new Float32Array([0, HOLD, 1.2, 1])
	/** Seconds since it was made */
	private time = 0
	/** Now, in steps of the time stamps: a whole number */
	private now = 0
	private readonly bands: Uint8Array
	/** The cells across each band that changed, the first and the last (the first past the last where none did) */
	private readonly bandFrom: Int32Array
	private readonly bandTo: Int32Array
	/** What a part of the bands is copied into to be sent: its rows one after another */
	private readonly sent: Uint8Array
	private anyDirty = false
	/** The cells written that have yet to settle or stand again, and whether each is among them */
	private readonly active: Int32Array
	private readonly listed: Uint8Array
	private count = 0
	private cursor = 0
	/** How each style is walked through, by value: undefined until asked, null for one not walked through */
	private readonly styles: (WalkedStyle | null | undefined)[] = new Array(256)
	private styleOf: (value: number) => FoliageWalked | false | undefined = () => undefined
	/** A push's life: its hold and settling, past which it is let go of */
	private pushLife = HOLD + 1.8
	/** How far around a walker it bends, in cells, or by each walker's size */
	private reach: number | 'size' = 1.6
	/** The reach where it is a number, within what a push's byte holds */
	private fixedReach = 1.6

	constructor(
		/** The map's cells across */
		readonly width: number,
		/** The map's cells down */
		readonly depth: number
	) {
		this.data = new Uint8Array(width * depth * 8)
		this.bands = new Uint8Array(Math.ceil(depth / BAND))
		this.bandFrom = new Int32Array(this.bands.length).fill(width)
		this.bandTo = new Int32Array(this.bands.length).fill(-1)
		this.sent = new Uint8Array(this.data.length)
		this.active = new Int32Array(width * depth)
		this.listed = new Uint8Array(width * depth)
	}

	/**
	 * How it is walked through: the layer's (`walked`, by its groups: the hold, the settling and the wobble are the
	 * layer's), and each style's by its value (its own over the layer's; `false` for one not walked through). From the
	 * next write; what was written stands up as it was written to
	 */
	setLook(layer: FoliageWalked | false | undefined, styleOf: (value: number) => FoliageWalked | false | undefined): void {
		const walked = layer || {}
		const settle = Math.min(Math.max(walked.settle ?? 1.2, 0.05), 3)
		this.uniform[2] = settle
		this.uniform[3] = Math.min(Math.max(walked.wobble ?? 1, 0), 2)
		this.pushLife = HOLD + settle * 1.5
		this.reach = walked.radius ?? 1.6
		this.fixedReach = Math.min(Math.max(typeof this.reach === 'number' ? this.reach : 1.6, 0.2), MOST_REACH)
		this.styleOf = styleOf
		this.styles.fill(undefined)
	}

	/** How a value is walked through, worked out the first time it is asked: null for one that is not */
	private style(value: number): WalkedStyle | null {
		const known = this.styles[value]
		if (known !== undefined) return known
		const walked = this.styleOf(value)
		let style: WalkedStyle | null = null
		if (walked !== false) {
			const own = walked ?? {}
			const recover = own.recover ?? 8
			style = {
				bend: Math.min(15, Math.max(0, Math.round((own.bend ?? 1) * 8))),
				flatten: Math.min(255, Math.max(0, Math.round((own.flatten ?? 0) * 255))),
				recover: own.trail === false ? recoverCode(Math.min(Math.max(own.settle ?? 1.2, 0.05), 3)) : recoverCode(recover),
				laid: recoverCode(recover)
			}
			if (!style.bend && !style.flatten) style = null
		}
		this.styles[value] = style
		return style
	}

	/** Seconds on: what the shader reads the time stamps against */
	advance(dt: number): void {
		this.time += dt
		this.now = Math.floor(this.time * STEPS) | 0
		this.uniform[0] = (this.time * STEPS) % 65536
		// a long pause (a tab hidden): everything that settled meanwhile let go of at once, before a stamp wraps
		if (dt > 2) this.retire(this.count)
	}

	/** How far a cell lies down now, 0 to 255: its laying as it has stood up since */
	laidAt(cell: number): number {
		const p = cell * 8
		const lay = this.data[p + 4]
		const code = this.data[p + 5]
		if (!lay || !code) return lay
		// (in steps: the seconds a code stands for are code² / 256, a step a sixteenth of a second)
		const since = (this.now - (this.data[p + 6] | (this.data[p + 7] << 8))) & 0xffff
		return since * 16 >= code * code ? 0 : lay - (lay * since * 16) / (code * code)
	}

	/** How far a cell is bent now by its push, 0 for not at all: of the bend it was given, before it settles (`HOLD`) */
	pushedAt(cell: number): number {
		const p = cell * 8
		const bits = this.data[p + 2]
		if (!bits) return 0
		const since = ((this.now - this.data[p + 3]) & 0xff) / STEPS
		return since <= HOLD ? (bits >> 4) / 8 : 0
	}

	/**
	 * Every frame: the walkers in the grass push it about them and lay it under their feet, as each one's style there
	 * says: `count` of `walkers`, those `by` counts (`FoliageWalked.who`). Those the springs hold (`BushShake.holds`, the
	 * nearest) are bent by them, and only laid here
	 */
	walk(walkers: readonly CellWalker[], count: number, cells: Uint8Array, by: { counts(walker: CellWalker): boolean; holds(id: number): boolean }): void {
		for (let i = 0; i < count; i++) {
			const walker = walkers[i]
			if (by.counts(walker)) this.walker(walker, cells, by.holds(walker.id) ? 0 : 1)
		}
	}

	/** Whether the laying at a cell's bytes was written not long ago (`LAY_REFRESH`), and has not stood up by more than a step or two since */
	private freshlyLaid(p: number, now: number): boolean {
		const { data } = this
		const since = (now - (data[p + 6] | (data[p + 7] << 8))) & 0xffff
		const code = data[p + 5]
		return since < LAY_REFRESH && (!code || data[p + 4] * since * 16 < 3 * code * code)
	}

	/** One walker: the cells about it pushed (`strength` 0 for none), and those under its feet laid */
	private walker(walker: CellWalker, cells: Uint8Array, strength: number): void {
		const { width, depth } = this
		// how far around it bends, in cells: the look's, or by its size
		const reach = this.reach === 'size' ? Math.min(Math.max((walker.radius ?? 0.5) * 2 + 0.6, 0.2), MOST_REACH) : this.fixedReach
		const feet = Math.max(walker.radius ?? 0.5, 0.5)
		const x = walker.x
		const z = walker.z
		const x0 = Math.max(0, Math.floor(x - reach))
		const x1 = Math.min(width - 1, Math.floor(x + reach))
		const z0 = Math.max(0, Math.floor(z - reach))
		const z1 = Math.min(depth - 1, Math.floor(z + reach))
		const reachBits = reachCode(reach)
		// the cell it stands in, laid whatever its size
		const ix = Math.floor(x)
		const iz = Math.floor(z)
		// a cell's middle within its reach and half a cell's diagonal, so that a cell it reaches into at all is pushed
		const far = (reach + 0.71) * (reach + 0.71)
		const now = this.now
		const data = this.data
		// nothing to write where the cell it stands in was written for where it is now, and not long ago: the cells about
		// it were written with it
		if (ix >= 0 && iz >= 0 && ix < width && iz < depth && cells[iz * width + ix]) {
			const own = this.style(cells[iz * width + ix])
			const p = (iz * width + ix) * 8
			if (
				own &&
				(!strength ||
					!own.bend ||
					(data[p + 2] === (((Math.min(15, own.bend) << 4) | reachBits) & 0xff) &&
						Math.abs(data[p] - Math.round((x - ix + 4) * 32)) <= MOVED &&
						Math.abs(data[p + 1] - Math.round((z - iz + 4) * 32)) <= MOVED &&
						((now - data[p + 3]) & 0xff) < REFRESH)) &&
				(!own.flatten || (data[p + 5] === own.recover && data[p + 4] >= own.flatten && this.freshlyLaid(p, now)))
			)
				return
		}
		for (let cz = z0; cz <= z1; cz++)
			for (let cx = x0; cx <= x1; cx++) {
				const c = cz * width + cx
				const value = cells[c]
				if (!value) continue
				const style = this.style(value)
				if (!style) continue
				const dx = x - cx - 0.5
				const dz = z - cz - 0.5
				const d = dx * dx + dz * dz
				if (d > far) continue
				const p = c * 8
				let wrote = false
				if (strength && style.bend) {
					const ox = Math.min(255, Math.max(0, Math.round((x - cx + 4) * 32)))
					const oz = Math.min(255, Math.max(0, Math.round((z - cz + 4) * 32)))
					const bits = ((Math.min(15, style.bend) << 4) | reachBits) & 0xff
					const stamp = now & 0xff
					// written again where it moved an eighth of a cell, or as it is held there
					if (
						data[p + 2] !== bits ||
						Math.abs(data[p] - ox) > MOVED ||
						Math.abs(data[p + 1] - oz) > MOVED ||
						((stamp - data[p + 3]) & 0xff) >= REFRESH
					) {
						data[p] = ox
						data[p + 1] = oz
						data[p + 2] = bits
						data[p + 3] = stamp
						wrote = true
					}
				}
				// laid under its feet: as far as its style lies down, written again as it is held there
				if (style.flatten && (d <= feet * feet || (cx === ix && cz === iz))) {
					const lay = style.flatten
					const stamp = now & 0xffff
					const was = data[p + 4]
					const since = (stamp - (data[p + 6] | (data[p + 7] << 8))) & 0xffff
					const code = data[p + 5]
					// how far it lies now, as it stood up since it was laid: in whole steps of the byte
					const left = !was || !code ? was : since * 16 >= code * code ? 0 : was - (((was * since * 16) / (code * code)) | 0)
					if (lay > left + 3 || code !== style.recover || (lay >= was && since >= LAY_REFRESH)) {
						if (!strength || !style.bend) {
							// the way it lies: from the cell's middle, where nothing pushed it
							if (!data[p + 2]) data[p] = data[p + 1] = 144
						}
						data[p + 4] = lay > left ? lay : left
						data[p + 5] = style.recover
						data[p + 6] = stamp & 0xff
						data[p + 7] = stamp >> 8
						wrote = true
					}
				}
				if (wrote) this.touched(c, cz)
			}
	}

	/**
	 * A push at a place, not of a walker: what the rules tell of one hidden there (`rustle`), or a game's code (an
	 * explosion, a deer), `strength` 1 as one moving through, reaching as far as the layer's walkers do
	 */
	push(x: number, z: number, strength: number, cells: Uint8Array): void {
		const { width, depth } = this
		const reach = this.fixedReach
		const code = reachCode(reach)
		const now = this.now & 0xff
		for (let cz = Math.max(0, Math.floor(z - reach)); cz <= Math.min(depth - 1, Math.floor(z + reach)); cz++)
			for (let cx = Math.max(0, Math.floor(x - reach)); cx <= Math.min(width - 1, Math.floor(x + reach)); cx++) {
				const c = cz * width + cx
				const style = cells[c] ? this.style(cells[c]) : null
				if (!style?.bend) continue
				const p = c * 8
				this.data[p] = Math.min(255, Math.max(0, Math.round((x - cx + 4) * 32)))
				this.data[p + 1] = Math.min(255, Math.max(0, Math.round((z - cz + 4) * 32)))
				this.data[p + 2] = (Math.min(15, Math.round(style.bend * Math.min(Math.max(strength, 0), 2))) << 4) | code
				this.data[p + 3] = now
				this.touched(c, cz)
			}
	}

	/**
	 * Lays grass down at these cells, 1 flat, 0 standing at once: standing up again as its style's `recover` says (never
	 * for 0), from now. What code lays (`FoliageHandle.flatten`)
	 */
	flatten(where: readonly number[], amount: number, cells: Uint8Array | undefined): void {
		const lay = Math.round(Math.min(1, Math.max(0, amount)) * 255)
		const stamp = this.now & 0xffff
		const all = this.width * this.depth
		for (let i = 0; i < where.length; i++) {
			const c = where[i]
			if (!(c >= 0 && c < all)) continue
			const value = cells?.[c] ?? 0
			const style = value ? this.style(value) : null
			const p = c * 8
			if (!this.data[p + 2]) this.data[p] = this.data[p + 1] = 144
			this.data[p + 4] = lay
			this.data[p + 5] = style ? style.laid : recoverCode(8)
			this.data[p + 6] = stamp & 0xff
			this.data[p + 7] = stamp >> 8
			this.touched(c, (c / this.width) | 0)
		}
	}

	/** A cell written: its band to be sent, and it among those to let go of once settled */
	private touched(cell: number, row: number): void {
		this.mark(cell - row * this.width, row)
		if (!this.listed[cell]) {
			this.listed[cell] = 1
			this.active[this.count++] = cell
		}
	}

	/** How many cells are written and yet to settle or stand again */
	get written(): number {
		return this.count
	}

	/**
	 * Lets go of the pushes that have settled and the layings that stand again, `most` cells of those written at a time,
	 * round and round: what wraps of their time stamps never comes back as a push or a laying
	 */
	retire(most = RETIRE_SLICE): void {
		const { active, listed, data } = this
		const now = this.now
		const life = this.pushLife * STEPS
		let seen = 0
		while (seen < most && this.count) {
			if (this.cursor >= this.count) this.cursor = 0
			const c = active[this.cursor]
			const p = c * 8
			let changed = false
			if (data[p + 2] && ((now - data[p + 3]) & 0xff) > life) {
				data[p + 2] = 0
				changed = true
			}
			const code = data[p + 5]
			if (data[p + 4] && code && ((now - (data[p + 6] | (data[p + 7] << 8))) & 0xffff) >= recoverSeconds(code) * STEPS) {
				data[p + 4] = 0
				changed = true
			}
			if (changed) {
				const row = (c / this.width) | 0
				this.mark(c - row * this.width, row)
			}
			if (!data[p + 2] && (!data[p + 4] || !code)) {
				listed[c] = 0
				active[this.cursor] = active[--this.count]
			} else this.cursor++
			seen++
		}
	}

	/** A cell of a band changed: the band to be sent, as far across as it changed */
	private mark(x: number, row: number): void {
		const band = (row / BAND) | 0
		this.bands[band] = 1
		if (x < this.bandFrom[band]) this.bandFrom[band] = x
		if (x > this.bandTo[band]) this.bandTo[band] = x
		this.anyDirty = true
	}

	/** Its texture on the card (two texels a cell across), from now on: all of it sent as it is */
	attach(sink: TextureSink): void {
		this.sink = sink
		this.bands.fill(0)
		this.bandFrom.fill(this.width)
		this.bandTo.fill(-1)
		this.anyDirty = false
		sink.write(this.data)
	}

	/**
	 * What changed sent to the card: the bands of rows that changed, those that follow each other in one go, as far
	 * across as they changed (copied out, row by row, into `sent`)
	 */
	upload(): void {
		const { sink } = this
		if (!this.anyDirty || !sink) return
		this.anyDirty = false
		const { bands, bandFrom, bandTo, depth, width } = this
		for (let band = 0; band < bands.length; band++) {
			if (!bands[band]) continue
			// with those that follow, and those a gap of a band or two on
			let last = band
			for (let next = band + 1; next < bands.length && next <= last + GAP + 1; next++) if (bands[next]) last = next
			let x0 = width
			let x1 = -1
			for (let b = band; b <= last; b++) {
				if (!bands[b]) continue
				if (bandFrom[b] < x0) x0 = bandFrom[b]
				if (bandTo[b] > x1) x1 = bandTo[b]
				bands[b] = 0
				bandFrom[b] = width
				bandTo[b] = -1
			}
			this.send(sink, x0, x1 + 1, band * BAND, Math.min(depth, (last + 1) * BAND))
			band = last
		}
	}

	/** Cells `x0` to `x1` (not taken in) of rows `z0` to `z1` copied out together and sent to the card */
	private send(sink: TextureSink, x0: number, x1: number, z0: number, z1: number): void {
		const { data, sent } = this
		const row = this.width * 8
		const across = (x1 - x0) * 8
		for (let z = z0; z < z1; z++) sent.set(data.subarray(z * row + x0 * 8, z * row + x1 * 8), (z - z0) * across)
		sink.write(sent.subarray(0, (z1 - z0) * across), { x: x0 * 2, y: z0, width: (x1 - x0) * 2, height: z1 - z0 })
	}

	/** Its texture let go of */
	dispose(): void {
		this.sink?.dispose?.()
		this.sink = undefined
	}
}

/** The walked grass's uniform where nothing is walked through (a model's): now, the hold, the settling, no wobble */
export const WALKED_NONE: readonly [number, number, number, number] = [0, HOLD, 1.2, 0]
