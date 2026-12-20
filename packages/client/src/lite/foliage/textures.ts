/**
 * The two small textures grass is drawn with besides its copies (the client's `foliageTextures.ts`, on the renderer's
 * data textures), read by the vertex shader a copy at a time (`textureLoad`), never filtered:
 *
 * - the state of each cell (`FoliageStateTexture`): what happened to it (`FOLIAGE_STATE`), a texel a cell of the map,
 *   written as the rules change the layer's state and by the screen's own, sent to the card by the squares that
 *   changed. A fire front, a trail, a cut is a few texels, never a copy laid again
 * - the styles (`FoliageStyleTable`): what a style of the layer says that is the same for every copy of it and is read
 *   as it draws, a column a style (its value, 0 to 255), a row a group
 *
 * Each keeps its bytes and is given its texture once the renderer has made it (`attach`): what was written before is
 * sent then, whole.
 */
import type { DataRegion } from '@v12-engine/render'

/** Where a texture's bytes are sent: a renderer's data texture, or what a test counts the rectangles with */
export interface TextureSink {
	write(data: Uint8Array, region?: DataRegion): void
	dispose?(): void
}

/** Cells across a square of the state sent to the card apart */
const TILE = 16

/**
 * What each channel of a cell's texel of the state is: `state` the cell's state as the rules say it (`FOLIAGE_STATE`:
 * whole, flattened, cut, burning, burnt, growing); `time` when it began; `flat` how far its grass is laid down on this
 * screen, 0 standing to 255 flat, held as it is set; `spare` how long what burns or grows takes (`growStep`)
 */
export const FOLIAGE_STATE_CHANNEL = { state: 0, time: 1, flat: 2, spare: 3 } as const
export type FoliageStateChannel = (typeof FOLIAGE_STATE_CHANNEL)[keyof typeof FOLIAGE_STATE_CHANNEL]

/**
 * What happened to each cell of a layer of grass, as its vertex shader reads it: a texel a cell of the map, four bytes
 * (`FOLIAGE_STATE_CHANNEL`). Written a cell at a time (`set`), sent at most once a frame by the squares of 16 cells
 * that changed (`upload`), the whole where more than half did
 */
export class FoliageStateTexture {
	/** Its texels, four bytes a cell, row by row as the cells are */
	readonly data: Uint8Array
	private sink?: TextureSink
	private readonly tilesX: number
	private readonly tilesZ: number
	private readonly dirty: Uint8Array
	private anyDirty = false
	/** A square's texels, copied out to be sent */
	private readonly square = new Uint8Array(TILE * TILE * 4)

	constructor(
		/** The map's cells across */
		readonly width: number,
		/** The map's cells down */
		readonly depth: number
	) {
		this.data = new Uint8Array(width * depth * 4)
		this.tilesX = Math.ceil(width / TILE)
		this.tilesZ = Math.ceil(depth / TILE)
		this.dirty = new Uint8Array(this.tilesX * this.tilesZ)
	}

	/** Its texture on the card, from now on: all of it sent as it is */
	attach(sink: TextureSink): void {
		this.sink = sink
		this.dirty.fill(0)
		this.anyDirty = false
		sink.write(this.data)
	}

	/** A channel of a cell, 0 to 255 */
	get(cell: number, channel: FoliageStateChannel): number {
		return this.data[cell * 4 + channel]
	}

	/** A channel of a cell written, 0 to 255: sent with the next `upload`. Whether it changed */
	set(cell: number, channel: FoliageStateChannel, value: number): boolean {
		const at = cell * 4 + channel
		const byte = Math.max(0, Math.min(255, Math.round(value)))
		if (this.data[at] === byte) return false
		this.data[at] = byte
		const x = cell % this.width
		const z = (cell - x) / this.width
		this.dirty[Math.floor(z / TILE) * this.tilesX + Math.floor(x / TILE)] = 1
		this.anyDirty = true
		return true
	}

	/** Whether anything waits to be sent */
	get pending(): boolean {
		return this.anyDirty
	}

	/** What changed sent to the card: the squares that changed, or the whole where more than half did */
	upload(): void {
		const { sink } = this
		if (!this.anyDirty || !sink) return
		this.anyDirty = false
		const { width, depth, tilesX, tilesZ, dirty, data, square } = this
		let count = 0
		for (let tile = 0; tile < dirty.length; tile++) count += dirty[tile]
		if (count * 2 > dirty.length) {
			dirty.fill(0)
			sink.write(data)
			return
		}
		for (let tz = 0; tz < tilesZ; tz++) {
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!dirty[tile]) continue
				dirty[tile] = 0
				const x0 = tx * TILE
				const z0 = tz * TILE
				const w = Math.min(width, x0 + TILE) - x0
				const h = Math.min(depth, z0 + TILE) - z0
				for (let row = 0; row < h; row++) square.set(data.subarray(((z0 + row) * width + x0) * 4, ((z0 + row) * width + x0 + w) * 4), row * w * 4)
				sink.write(square.subarray(0, w * h * 4), { x: x0, y: z0, width: w, height: h })
			}
		}
	}

	dispose(): void {
		this.sink?.dispose?.()
		this.sink = undefined
	}
}

/** Rows of the style table, a group of what a style says a row */
export const FOLIAGE_STYLE_ROWS = 9

/**
 * What each row of the style table holds: `wind` how it sways; `colors` the colour at the foot of its blades as a part
 * of the tip's (a byte of 127.5 a whole), alpha 255 where its look has colours up its blades; `stops` and the row
 * after, a colour up the blade each and how far up (alpha); `light` how much light comes through its tips, how much it
 * shines and how far up it fades into the ground; `ruin` and the row after how it looks ruined (the crushed colour
 * with the stubble's share in alpha, then the burnt colour); `opacity` and the row after how much of it is not seen
 * (0 all of it seen): the foot's, the tip's, the whole style's and the burnt's, then the two colours up the blade's
 * and the crushed's
 */
export const FOLIAGE_STYLE_ROW = { wind: 0, colors: 1, stops: 2, light: 4, ruin: 5, opacity: 7 } as const

/** How much of a style's sway a step of the style table's byte is: up to 8 the most */
export const SWAY_STEP = 32

/**
 * What each style of a layer says that is the same for every copy of it and is read as it draws: a column a style
 * (the value of its cells, 0 to 255), `FOLIAGE_STYLE_ROWS` rows of four bytes. Changed a style at a time and sent
 * whole, a few kilobytes, when it is drawn next
 */
export class FoliageStyleTable {
	/** Its bytes, a row of 256 texels after another */
	readonly data = new Uint8Array(256 * FOLIAGE_STYLE_ROWS * 4)
	private sink?: TextureSink
	private changed = false

	attach(sink: TextureSink): void {
		this.sink = sink
		this.changed = false
		sink.write(this.data)
	}

	/** A byte of a style's row written, 0 to 255: sent with the next `upload` */
	set(style: number, row: number, channel: number, value: number): void {
		const at = (row * 256 + style) * 4 + channel
		const byte = Math.max(0, Math.min(255, Math.round(value)))
		if (this.data[at] === byte) return
		this.data[at] = byte
		this.changed = true
	}

	/** A byte of a style's row, 0 to 255 */
	get(style: number, row: number, channel: number): number {
		return this.data[(row * 256 + style) * 4 + channel]
	}

	/** Sent to the card where it changed */
	upload(): void {
		if (!this.changed || !this.sink) return
		this.changed = false
		this.sink.write(this.data)
	}

	dispose(): void {
		this.sink?.dispose?.()
		this.sink = undefined
	}
}
