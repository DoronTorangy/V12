import { editorDataOf, writeEditorData } from './editorData'
import type { MapDocument } from './document'

/**
 * One band of a terrain rule (MF6): the tile that paints the cells whose height and slope fall in it. A cell is in a
 * band where its height is from `heightFrom` to `heightTo` and its slope from `slopeFrom` to `slopeTo`; a limit left
 * out is no limit. The bands are tried in order and the first that holds paints the cell: grass low, rock steep, snow high
 *
 * @beta
 */
export interface TerrainBand {
	/** The tile painted, by its id (the game's, or the map's own); `null` paints Natural (what the slope and the height make of the ground) */
	tile: string | null
	/** The lowest height of the cell, in the map's units: the terrain at its middle as it is drawn, as the paint brush's "higher than" reads it (included) */
	heightFrom?: number
	/** The highest height (included) */
	heightTo?: number
	/** The least slope, in degrees, of the terrain at the middle of the cell (included) */
	slopeFrom?: number
	/** The steepest slope in degrees (included) */
	slopeTo?: number
}

/**
 * The terrain rule of a map (MF6): its bands, and whether it is kept live. Saved with the map in the editor's table
 * (`GameMap.editor`), no step of the history
 *
 * @beta
 */
export interface TerrainRules {
	/** The bands of the terrain rule, tried in order for each cell */
	bands: TerrainBand[]
	/** Repaints by the bands after every change to the ground, its levels or its ramps */
	live?: boolean
}

/**
 * Whether a band holds of a cell of this height (map units) and slope (degrees)
 *
 * @beta
 */
export function inBand(band: TerrainBand, height: number, slope: number): boolean {
	return (
		(band.heightFrom === undefined || height >= band.heightFrom) &&
		(band.heightTo === undefined || height <= band.heightTo) &&
		(band.slopeFrom === undefined || slope >= band.slopeFrom) &&
		(band.slopeTo === undefined || slope <= band.slopeTo)
	)
}

const clean = (band: TerrainBand): TerrainBand => {
	const out: TerrainBand = { tile: band.tile }
	for (const key of ['heightFrom', 'heightTo', 'slopeFrom', 'slopeTo'] as const) {
		const value = band[key]
		if (value !== undefined && Number.isFinite(value)) out[key] = value
	}
	return out
}

/**
 * Painting the tiles by height and slope (MF6): bands told once (`apply`), or kept live as the ground is shaped
 * (`TerrainRules.live`). The brush's paint is untouched: the rule paints the cells the bands hold of, and leaves the
 * others as they are
 *
 * @beta
 */
export class TerrainRulesArea {
	private applying = false

	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument) {
		doc.onOperation((operation, how) => {
			if (how !== 'done' || this.applying) return
			const rules = this.rules()
			if (!rules.live || !rules.bands.length) return
			// only what shapes the ground: the paint the rule makes itself leaves it alone
			const shapes =
				operation.whole !== undefined ||
				operation.layers.some((change) => change.layer === 'ground' || change.layer === 'levels' || change.layer === 'ramps') ||
				operation.values.some((change) => change.key === 'map:cliffHeight')
			if (shapes) this.apply('Repaint by the rules')
		})
	}

	/** The rule the map has now: no bands, and not live, where it has none */
	rules(): TerrainRules {
		const own = editorDataOf(this.doc.map).terrainRules
		return { bands: (own?.bands ?? []).map((band) => ({ ...band })), ...(own?.live && { live: true }) }
	}

	/** Sets the rule of the map: kept with it, no step of the history. A rule kept live paints at once */
	set(rules: TerrainRules): void {
		const next: TerrainRules = { bands: rules.bands.map(clean), ...(rules.live && { live: true }) }
		writeEditorData(this.doc.map, 'terrainRules', next.bands.length || next.live ? next : undefined)
		this.doc.changed()
		if (next.live && next.bands.length) this.apply('Repaint by the rules')
	}

	/**
	 * The tile each cell would have by the bands (`undefined` where none holds, or the tile is not on the map): the
	 * heights and slopes read off the ground as it is. A cell is `z * width + x`
	 */
	preview(bands: readonly TerrainBand[] = this.rules().bands): (number | undefined)[] {
		const { map, terrain } = this.doc
		const { width, depth } = map
		const indices = bands.map((band) => (band.tile === null ? 0 : map.tileset.indexOf(band.tile) + 1 || undefined))
		const out: (number | undefined)[] = new Array<number | undefined>(width * depth).fill(undefined)
		if (!bands.length) return out
		for (let cz = 0; cz < depth; cz++) {
			for (let cx = 0; cx < width; cx++) {
				// as the paint brush's `where` reads a cell: at its middle, off the terrain as it is drawn
				const height = terrain.heightAt(cx + 0.5, cz + 0.5)
				const slope = (terrain.slopeAt(cx + 0.5, cz + 0.5) * 180) / Math.PI
				const at = bands.findIndex((band, i) => indices[i] !== undefined && inBand(band, height, slope))
				if (at >= 0) out[cz * width + cx] = indices[at]
			}
		}
		return out
	}

	/**
	 * Paints the cells by the bands once: one step of the history, named `name`. Returns how many cells changed. The
	 * cells no band holds of keep their paint
	 */
	apply(name = 'Paint by height and slope', bands?: readonly TerrainBand[]): number {
		const { map } = this.doc
		const wanted = this.preview(bands)
		let count = 0
		this.applying = true
		try {
			this.doc.run(name, () => {
				this.doc.history.layer('tiles')
				for (let cell = 0; cell < wanted.length; cell++) {
					const tile = wanted[cell]
					if (tile === undefined || map.tiles[cell] === tile) continue
					map.tiles[cell] = tile
					count++
				}
				if (count) this.doc.groundChanged()
			})
		} finally {
			this.applying = false
		}
		return count
	}
}
