/**
 * Paint laid into the ground over a layer's cells (the client's `groundPaint.ts`, on the renderer's ground): the
 * mask worked out here as there, kept as bytes the ground reads where it is told they changed
 * (`GroundPaintSurface.add`, `wrote`), no texture of its own.
 */
import type { Rgb } from '#client/client/render/kit'
import type { GroundPaintHandle, GroundPaintMask } from '../ground'
import type { CellLayerContext, CellLayerFrame, CellLayerView } from './context'

/**
 * Paint laid into the ground over a layer's cells (`groundPaint`): a picture tiled over them, its edge soft and ragged,
 * each cell coming in and going over a moment, so that what spreads creeps rather than jumps
 */
export interface GroundPaintLook {
	/**
	 * What is painted, tiled: a picture (by its path under the page's assets, or a whole address), or the pixels of one
	 * made in code (RGBA, `size` by `size`). The colour alone when left out
	 */
	texture?: string | ((size: number) => Uint8Array)
	/** How big a picture made in code is, a side: 256 when left out */
	size?: number
	/** How many world units one repeat of the picture covers: 6 when left out */
	scale?: number
	/** What the picture is tinted with, or what is painted with no picture, 0 to 1 each: white when left out */
	color?: Readonly<Rgb>
	/** How much of it shows over the ground, 0 to 1: 1 when left out */
	opacity?: number
	/** How ragged its edge is, 0 (round) to 1: 0.6 when left out */
	rough?: number
	/** How many cells its edge fades over, 0.5 to 3: 1 when left out */
	soft?: number
	/** Seconds a cell takes to come in, or to go: 1.2 when left out, 0 for at once */
	fade?: number
	/** How much each value of a cell shows, 0 to 1: all of it for any value but 0 when left out */
	strength?: (value: number) => number
	/**
	 * Seconds between two workings out of its edge where it changed, sent to the card: the client's
	 * (`Limits.groundPaintEvery`, a 30th) when left out. Longer for paint that changes in many places at once, as a
	 * fire's ash does: each working out is of the squares that changed since the last
	 */
	every?: number
	/** How many pixels a cell its edge is worked out in, at most: 4 when left out, fewer on a big map. Fewer is cheaper and softer */
	detail?: number
}

/**
 * Paints a layer of cells into the ground, as a part of its look (`GameView.ground.cellLayers`): drawn with the ground, lit and
 * fogged as it is, under everything that stands on it. The undead's blight, a burnt
 * patch, a magic circle. A ready-made part, which a game takes or leaves: `{ blight: groundPaint({ texture, color }) }`
 *
 * @beta
 */
export function groundPaint(look: GroundPaintLook): (context: CellLayerContext) => CellLayerView {
	return (context) => new GroundPaintLayer(context, look)
}

/** Pixels of the mask to a cell, a side: more for small maps, for the edge to be fine */
const resolutionOf = (width: number, depth: number) => Math.max(1, Math.min(4, Math.floor(1024 / Math.max(width, depth))))
/** The side, in cells, of the squares the mask is worked out and uploaded by: only those that changed */
const TILE = 16

class GroundPaintLayer implements CellLayerView {
	/** How much shows where, a byte a pixel: the ground reads it where `wrote` says it changed */
	private readonly mask: GroundPaintMask
	private readonly picture?: string | { pixels: Uint8Array; size: number }
	/** In the ground while any of its cells shows: a layer with nothing painted costs the ground nothing */
	private laidIn: GroundPaintHandle | undefined
	/** How many cells show at all, now or on their way */
	private showing = 0
	private readonly pixels: Uint8Array
	private readonly width: number
	private readonly depth: number
	private readonly resolution: number
	/** How much each cell shows now, and how much it is to */
	private readonly shown: Float32Array
	private readonly target: Float32Array
	/** Cells on their way in or out */
	private readonly moving = new Set<number>()
	private sinceUpload = 0
	private readonly tilesX: number
	private readonly tilesZ: number
	/** The squares of the mask to be worked out again */
	private readonly dirty: Uint8Array
	private anyDirty = false
	/** Each pixel's height the edge is cut at, wandering with a noise: worked out once, a square the first time it is painted */
	private readonly thresholds: Float32Array
	/** The squares whose `thresholds` are worked out */
	private readonly cut: Uint8Array
	private laid = false
	/** Whether any square of the mask was worked out yet: none, and it is nothing all over */
	private painted = false

	constructor(
		private readonly context: CellLayerContext,
		private readonly look: GroundPaintLook
	) {
		const { terrain } = context
		this.width = terrain.width
		this.depth = terrain.depth
		this.resolution = Math.max(1, Math.min(resolutionOf(this.width, this.depth), Math.round(look.detail ?? 4)))
		this.shown = new Float32Array(this.width * this.depth)
		this.target = new Float32Array(this.width * this.depth)
		const res = this.resolution
		const w = this.width * res
		const d = this.depth * res
		this.tilesX = Math.ceil(this.width / TILE)
		this.tilesZ = Math.ceil(this.depth / TILE)
		this.dirty = new Uint8Array(this.tilesX * this.tilesZ)
		// one channel: how much shows
		this.pixels = new Uint8Array(w * d)
		this.mask = { pixels: this.pixels, width: w, height: d }
		// (worked out as a square is first painted: the whole map's at once is milliseconds, in the frame the first cell of
		// it came in, where a fire's first cell is a few squares)
		this.thresholds = new Float32Array(w * d)
		this.cut = new Uint8Array(this.tilesX * this.tilesZ)
		if (look.texture) {
			const size = look.size ?? 256
			this.picture =
				typeof look.texture === 'function'
					? { pixels: look.texture(size), size }
					: /^(\w+:|\/)/.test(look.texture) || !context.asset
						? look.texture
						: context.asset(look.texture)
		}
	}

	/** Laid into the ground while something of it shows, taken out of it when nothing does */
	private inGround(): void {
		const wanted = this.showing > 0
		if (wanted && !this.laidIn) {
			// drawn with the ground, lit and fogged as it is, under everything that stands on it
			this.laidIn = this.context.ground?.add({
				mask: this.mask,
				picture: this.picture,
				scale: this.look.scale ?? 6,
				color: this.look.color ?? [1, 1, 1],
				opacity: this.look.opacity ?? 1
			})
		} else if (!wanted && this.laidIn) {
			this.laidIn.remove()
			this.laidIn = undefined
		}
	}

	/** How many cells show, or are on their way in or out */
	private count(): void {
		let showing = 0
		for (let c = 0; c < this.target.length; c++) if (this.target[c] > 0 || this.shown[c] > 0) showing++
		this.showing = showing
		this.inGround()
	}

	lay(changed?: readonly number[]): void {
		const cells = this.context.cells()
		const strength = this.look.strength ?? ((value: number) => (value > 0 ? 1 : 0))
		const fade = this.look.fade ?? 1.2
		const at = (c: number) => Math.max(0, Math.min(1, cells ? strength(cells[c]) : 0))
		if (!changed) {
			// all of it: the first time, or the ground under it changed. What was there is there at once
			for (let c = 0; c < this.target.length; c++) {
				this.target[c] = at(c)
				if (!this.laid || fade <= 0) this.shown[c] = this.target[c]
				else if (this.shown[c] !== this.target[c]) this.moving.add(c)
			}
			// the squares to work out: every one, but the first time, where the mask is nothing yet and a square with no
			// cell showing round it stays nothing (what is laid with a few cells showing is worked out for those)
			if (this.laid || this.painted) this.dirty.fill(1)
			else for (let c = 0; c < this.target.length; c++) if (this.target[c] > 0 || this.shown[c] > 0) this.mark(c)
			this.laid = true
			this.anyDirty = true
			this.upload()
			this.count()
			return
		}
		for (const c of changed) {
			this.target[c] = at(c)
			if (fade <= 0) {
				this.shown[c] = this.target[c]
				this.mark(c)
			} else if (this.shown[c] !== this.target[c]) this.moving.add(c)
		}
		if (fade <= 0) this.upload()
		this.count()
	}

	frame(frame: CellLayerFrame): void {
		const every = this.look.every ?? this.context.groundPaintEvery ?? 1 / 30
		this.sinceUpload += frame.dt
		// worked out this frame: what is on its way marked now (else only as it gets where it goes)
		const working = this.sinceUpload >= every
		if (this.moving.size) {
			const step = frame.dt / Math.max(this.look.fade ?? 1.2, 1e-3)
			for (const c of this.moving) {
				const to = this.target[c]
				const now = this.shown[c]
				const next = now < to ? Math.min(now + step, to) : Math.max(now - step, to)
				this.shown[c] = next
				if (working || next === to) this.mark(c)
				if (next === to) this.moving.delete(c)
			}
			// all gone that was going: out of the ground
			if (!this.moving.size) this.count()
		}
		if (this.anyDirty && working) this.upload()
	}

	/** A cell's part of the mask, and the cells round it (the edge is worked out from them), to be worked out again */
	private mark(c: number): void {
		const x = c % this.width
		const z = (c - x) / this.width
		const r = Math.ceil(this.look.soft ?? 1) + 1
		const tx0 = (Math.max(0, x - r) / TILE) | 0
		const tx1 = (Math.min(this.width - 1, x + r) / TILE) | 0
		const tz0 = (Math.max(0, z - r) / TILE) | 0
		const tz1 = (Math.min(this.depth - 1, z + r) / TILE) | 0
		for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) this.dirty[tz * this.tilesX + tx] = 1
		this.anyDirty = true
	}

	/** The mask worked out again where it changed, and sent to the graphics card: the squares that changed, or all of it */
	private upload(): void {
		this.sinceUpload = 0
		if (!this.anyDirty) return
		this.anyDirty = false
		const { width, depth, resolution: res, tilesX, tilesZ, dirty } = this
		let count = 0
		for (let tile = 0; tile < dirty.length; tile++) count += dirty[tile]
		// the squares are told apart unless so many changed that the whole is cheaper
		const whole = count * 2 > dirty.length
		for (let tz = 0; tz < tilesZ; tz++) {
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!dirty[tile]) continue
				dirty[tile] = 0
				const x0 = tx * TILE * res
				const z0 = tz * TILE * res
				const x1 = Math.min(width, tx * TILE + TILE) * res
				const z1 = Math.min(depth, tz * TILE + TILE) * res
				this.painted = true
				if (!this.cut[tile]) {
					this.cut[tile] = 1
					this.thresholdsOf(x0, z0, x1, z1)
				}
				this.paint(x0, z0, x1, z1)
				if (!whole) this.laidIn?.wrote({ x: x0, y: z0, width: x1 - x0, height: z1 - z0 })
			}
		}
		if (whole) this.laidIn?.wrote()
	}

	/** The heights the edge is cut at, from `x0`, `z0` up to `x1`, `z1` */
	private thresholdsOf(x0: number, z0: number, x1: number, z1: number): void {
		const { resolution: res, thresholds } = this
		const w = this.width * res
		const rough = this.look.rough ?? 0.6
		for (let pz = z0; pz < z1; pz++) for (let px = x0; px < x1; px++) thresholds[pz * w + px] = 0.5 + (noise(px / (res * 1.6), pz / (res * 1.6)) - 0.5) * rough * 0.9
	}

	/** The mask's pixels from `x0`, `z0` up to `x1`, `z1` worked out again */
	private paint(x0: number, z0: number, x1: number, z1: number): void {
		const { width, depth, resolution: res, shown, pixels, thresholds } = this
		const soft = Math.max(0.5, Math.min(this.look.soft ?? 1, 3))
		const w = width * res
		const value = (x: number, z: number) => (x < 0 || z < 0 || x >= width || z >= depth ? 0 : shown[z * width + x])
		// the edge: how much of a cell shows, smoothed between the middles of cells over `soft` of them, then cut at a
		// height that wanders with a noise of its own, so that it is ragged and not round
		const reach = Math.ceil(soft)
		for (let pz = z0; pz < z1; pz++) {
			for (let px = x0; px < x1; px++) {
				const fx = (px + 0.5) / res - 0.5
				const fz = (pz + 0.5) / res - 0.5
				let sum = 0
				let weights = 0
				const cx = Math.floor(fx)
				const cz = Math.floor(fz)
				for (let j = -reach + 1; j <= reach; j++) {
					for (let i = -reach + 1; i <= reach; i++) {
						const dx = Math.abs(fx - (cx + i))
						const dz = Math.abs(fz - (cz + j))
						const weight = Math.max(0, 1 - dx / soft) * Math.max(0, 1 - dz / soft)
						if (weight <= 0) continue
						sum += value(cx + i, cz + j) * weight
						weights += weight
					}
				}
				const v = weights > 0 ? sum / weights : 0
				const p = pz * w + px
				const alpha = Math.max(0, Math.min(1, (v - thresholds[p]) / 0.18 + 0.5)) * Math.min(1, v * 4)
				pixels[p] = Math.round(alpha * 255)
			}
		}
	}

	dispose(): void {
		this.laidIn?.remove()
		this.laidIn = undefined
	}
}

/** A number of 0 to 1 for each point of a lattice, the same every time */
function lattice(x: number, z: number): number {
	const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
	return s - Math.floor(s)
}

/** Smooth noise of 0 to 1: the lattice's numbers, blended between its points */
function noise(x: number, z: number): number {
	const x0 = Math.floor(x)
	const z0 = Math.floor(z)
	const tx = x - x0
	const tz = z - z0
	const sx = tx * tx * (3 - 2 * tx)
	const sz = tz * tz * (3 - 2 * tz)
	const a = lattice(x0, z0)
	const b = lattice(x0 + 1, z0)
	const c = lattice(x0, z0 + 1)
	const e = lattice(x0 + 1, z0 + 1)
	return (a + (b - a) * sx) * (1 - sz) + (c + (e - c) * sx) * sz
}
