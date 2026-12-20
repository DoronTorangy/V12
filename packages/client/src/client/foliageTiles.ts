/**
 * Grass grown from the ground's paint (`FoliageLook.on`): the cells a layer of grass is drawn from, its own painted
 * cells with every cell of the tiles it grows on that nothing is painted on given the style it grows as. Kept in step a
 * cell at a time as the layer or the ground is told to have changed there (`FoliageLayer.lay`). The screen's alone: the
 * rules read the layer's own cells, never these. No Babylon here.
 */
import type { CellLayerContext } from './cellLayerViews'
import { FOLIAGE_TILE_STYLE, type FoliageOnTiles } from './foliageLook'

/**
 * A layer's cells as its grass is drawn from them where it grows from the ground's paint (`FoliageOnTiles`): what was
 * painted on the layer, else the style it grows as where the cell's tile is one it grows on, else nothing
 *
 * @beta
 */
export class FoliageTileCells {
	/** The value of each cell as the grass is drawn from it, row by row */
	cells: Uint8Array
	/** The value the cells it grows on are given: the look's `style`, else `FOLIAGE_TILE_STYLE` */
	readonly value: number
	/** The context its part is given: the layer's own, its cells these */
	readonly context: CellLayerContext
	/** A byte a tile of the terrain's paint, by its index (1 the first): 1 for those it grows on */
	private readonly mask = new Uint8Array(256)
	/** The tileset the mask was worked out from, to work it out again when the game's changes (the editor's) */
	private tileset?: readonly string[]
	private said = false

	constructor(
		/** The context the layer's part was given */
		readonly given: CellLayerContext,
		/** Where it grows */
		readonly on: FoliageOnTiles
	) {
		const { width, depth } = given.terrain
		this.cells = new Uint8Array(width * depth)
		const style = on.style
		this.value = style !== undefined && Number.isInteger(style) && style >= 1 && style <= 255 ? style : FOLIAGE_TILE_STYLE
		// the layer's context, its cells these: every read of the part's goes through it
		this.context = Object.create(given, { cells: { value: () => this.cells } }) as CellLayerContext
		this.whole()
	}

	/** Whether the style it grows as is its own (`FOLIAGE_TILE_STYLE`, no `style` said) */
	get ownStyle(): boolean {
		return this.on.style === undefined || this.value !== this.on.style
	}

	/** The tiles it grows on, by their index in the terrain's paint, as the game names them now */
	private readMask(): void {
		const tileset = this.given.tileset?.()
		if (tileset === this.tileset && tileset) return
		this.tileset = tileset
		this.mask.fill(0)
		if (!tileset) {
			if (!this.said) {
				this.said = true
				this.given.log?.(
					`foliage ${this.given.layer}: grass on tiles (on.tiles) wants the game's tiles by name, and there are none here: it grows nowhere`
				)
			}
			return
		}
		for (let i = 0; i < tileset.length && i < 255; i++) if (this.on.tiles.includes(tileset[i])) this.mask[i + 1] = 1
	}

	/** Every cell worked out again: the layer, the ground or the map's size changed all over */
	whole(): void {
		const { terrain } = this.given
		const count = terrain.width * terrain.depth
		if (this.cells.length !== count) this.cells = new Uint8Array(count)
		this.readMask()
		const painted = this.given.cells()
		const { tiles } = terrain
		const { mask, cells, value } = this
		for (let c = 0; c < count; c++) {
			const own = painted && painted.length === count ? painted[c] : 0
			cells[c] = own || (mask[tiles[c]] ? value : 0)
		}
	}

	/** These cells worked out again: the layer or the ground changed there */
	at(changed: readonly number[]): void {
		const { terrain } = this.given
		if (this.cells.length !== terrain.width * terrain.depth) return this.whole()
		this.readMask()
		const painted = this.given.cells()
		const { tiles } = terrain
		const { mask, cells, value } = this
		const count = cells.length
		const all = painted && painted.length === count
		for (let i = 0; i < changed.length; i++) {
			const c = changed[i]
			if (!(c >= 0 && c < count)) continue
			const own = all ? painted[c] : 0
			cells[c] = own || (mask[tiles[c]] ? value : 0)
		}
	}
}
