import { type CellLayerDef, cellLayerValues, layCellLayerData } from '../../cellLayers'
import { FOLIAGE, type FoliageOptions, foliageLayers, foliageStyle } from '../../foliage'
import type { GameMap } from '../../map'
import type { Registry } from '../../registry'
import type { MapRule } from '../rule'

/** The game's layers of cells as this map has them: the game's values with the map's definitions over them */
function layersOf(map: GameMap, registry: Registry): CellLayerDef[] {
	const own = map.definitions?.cellLayers
	return own ? layCellLayerData(registry.cellLayers, own) : [...registry.cellLayers]
}

/** How tall a unit type stands to the rules' grass, as the foliage pack measures it when a game says nothing: twice its radius */
const heightOf = (radius: number) => radius * 2

/**
 * The styles of grass and bushes a map paints (`CellLayerValue.foliage`): cells painted with a value their layer names
 * nothing of (a style the game and the map do not have, drawn as the layer and nothing to the rules); a style that
 * hides but stands shorter than every unit on the ground the game has, and so hides none of them
 * (`concealsTaller: false`); a style that burns in a game whose grass has no fire (no foliage pack, or its `fire` off).
 * Warnings, each once a style, about the first cell painted with it
 */
export const foliageRules: MapRule = {
	id: 'foliage',
	check(map, registry, say, _context) {
		const cells = map.cells
		if (!cells || !registry.cellLayers.length) return
		const layers = layersOf(map, registry)
		const packs = registry.assembly?.rules.packs
		const pack = packs?.find((each) => each.id === FOLIAGE)
		const options = pack?.options as FoliageOptions | undefined
		const ofPack = new Set(options ? foliageLayers(options).map((each) => each.layer) : [])
		const burns = !!options && options.fire !== false
		const game = { cellLayers: layers, packs }
		// the units hiding is for: on the ground, not built; the shortest of them
		let shortest = Infinity
		for (const def of registry.units.all()) if (def.kind === 'unit' && !def.flying && !def.footprint) shortest = Math.min(shortest, heightOf(def.radius))
		const { width } = map
		for (const def of layers) {
			const painted = cells[def.id]
			if (!painted) continue
			// how many cells each value has, and the first of each
			const counts = new Uint32Array(256)
			const first = new Int32Array(256).fill(-1)
			for (let c = 0; c < painted.length; c++) {
				const value = painted[c]
				if (!value) continue
				if (!counts[value]) first[value] = c
				counts[value]++
			}
			const named = new Map(cellLayerValues(def).map((each) => [each.value, each]))
			const at = (value: number) => ({ x: (first[value] % width) + 0.5, z: Math.floor(first[value] / width) + 0.5 })
			for (let value = 1; value < 256; value++) {
				if (!counts[value]) continue
				const cellsSaid = `${counts[value].toLocaleString('en')} ${counts[value] === 1 ? 'cell' : 'cells'}`
				const known = named.get(value)
				if (!known) {
					say({
						message: `${cellsSaid} of ${def.name} are painted with ${value}, a style neither the game nor the map has: drawn as the layer, nothing to the rules`,
						at: at(value),
						rule: 'unknown-foliage-style'
					})
					continue
				}
				const style = foliageStyle(game, def.id, value)
				if (!style) continue
				const height = style.height ?? 1
				// hiding is the foliage pack's, on its layers
				if (ofPack.has(def.id) &&
					style.conceals && style.concealsTaller === false && Number.isFinite(shortest) && shortest > height)
					say({
						message: `${known.name} (${def.name}) hides units inside, but stands ${height} tall and the shortest unit on the ground of the game ${shortest} (twice its radius): it hides none of them`,
						at: at(value),
						rule: 'foliage-hides-nobody'
					})
				if ((style.flammable ?? 0) > 0 && !burns)
					say({
						message: `${known.name} (${def.name}) is flammable, but the game's grass has no fire (${options ? 'foliagePack has fire: false' : 'no foliagePack'}): it never burns`,
						at: at(value),
						rule: 'foliage-no-fire'
					})
			}
		}
	}
}
