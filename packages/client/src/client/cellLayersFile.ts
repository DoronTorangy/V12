import { isObject } from '@v12-engine/engine'
import type { CellLayerViewFactories, CellLayerViewFactory } from './cellLayerViews'
import { foliage, foliageSourceOf } from './foliageSource'
import { layFoliageLook } from './foliageLook'
import { defineViewFile, laidFile } from './files/viewFile'
import { readMapBushes, type MapBushes } from '#client/client/maps/mapBushes'

/*
 * A game's `cellLayers.json`: how the bushes of its layers of cells look, as the editor's Terrain panel writes it (a
 * layer's Look), laid over what the view's code says (`layCellLayers`) as `fx.json` is laid over the effects. A
 * layer's entry is a `FoliageLook` as data, laid over the look of the code's `foliage` part of that layer field by field
 * (a part made where the code has none), or `false` for no bushes drawn over it. What the file says wins over the code,
 * and what a map says (`MapEnvironment.bushes`, `layMapBushes`) wins over both: map, then game file, then code.
 */

/**
 * A layer's bushes as `cellLayers.json` (or a map, `MapEnvironment.bushes`) says them: a `FoliageLook` with nothing in
 * it that is code (`shake.who` is `all`, `friends` or `none`). The engine's `MapBushes`
 *
 * @beta
 */
export type CellLayerFileEntry = MapBushes

/**
 * A game's `cellLayers.json`: by layer, its bushes' look, or `false` for none
 *
 * @beta
 */
export type CellLayersFile = Record<string, CellLayerFileEntry | false>

/** One layer's entry, checked. Throws on what is wrong (`readMapBushes`) */
export const readCellLayerEntry = (data: unknown, what: string): CellLayerFileEntry | false => readMapBushes(data, what)

/**
 * A game's `cellLayers.json`, checked. Throws on what is wrong: a field that is not of a look, a colour out of range,
 * a model that is no GLB
 *
 * @beta
 */
export function readCellLayersFile(data: unknown): CellLayersFile {
	if (!isObject(data)) throw new Error('cellLayers.json is the looks of bushes by layer')
	return Object.fromEntries(Object.entries(data).map(([layer, entry]) => [layer, readCellLayerEntry(entry, layer)]))
}

/**
 * The file as it is written: tidy, a line a field
 *
 * @internal
 */
export const cellLayersText = (file: CellLayersFile): string => `${JSON.stringify(file, null, '\t')}\n`

const asList = (look: CellLayerViewFactories | undefined): readonly CellLayerViewFactory[] =>
	!look ? [] : typeof look === 'function' ? [look] : look

/**
 * A layer's look as the code's, with the file's entry laid over it: the code's `foliage` part's look under the file's
 * (`layFoliageLook`: by its groups, field by field, style by style), in its place among the layer's parts; a `foliage`
 * part put first where the code has none; taken out for `false`. A look the code gives as a function of the part's
 * context is asked as the part is made, the entry laid over what it gives
 *
 * @internal
 */
export function layerWithEntry(code: CellLayerViewFactories | undefined, entry: CellLayerFileEntry | false | undefined): CellLayerViewFactories {
	const parts = [...asList(code)]
	if (entry === undefined) return parts
	const at = parts.findIndex((part) => foliageSourceOf(part) !== undefined)
	if (entry === false) return parts.filter((_, i) => i !== at)
	const under = at < 0 ? undefined : foliageSourceOf(parts[at])
	const made = foliage(typeof under === 'function' ? (context) => layFoliageLook(under(context), entry) || {} : layFoliageLook(under, entry) || {})
	if (at < 0) parts.unshift(made)
	else parts[at] = made
	return parts
}

/**
 * The looks of a game's layers of cells (`GameView.ground.cellLayers`) with its `cellLayers.json` laid over them, layer by
 * layer (`layerWithEntry`): what the editor's Terrain panel writes is played in the game.
 * `cellLayers: layCellLayers({ bush: foliage(...) }, readCellLayersFile(file))`
 *
 * @beta
 */
export function layCellLayers(code: Record<string, CellLayerViewFactories> = {}, file: CellLayersFile = {}): Record<string, CellLayerViewFactories> {
	const out: Record<string, CellLayerViewFactories> = { ...code }
	for (const [layer, entry] of Object.entries(file)) out[layer] = layerWithEntry(code[layer], entry)
	return out
}

/**
 * The looks of a game's layers of cells with what a map says of its bushes (`MapEnvironment.bushes`) laid over them,
 * layer by layer (`layerWithEntry`): over the game's code and its `cellLayers.json` (laid by `layCellLayers`), the
 * map's wins. A layer the map does not name is the game's look as it is
 *
 * @beta
 */
export function layMapBushes(
	looks: Record<string, CellLayerViewFactories> | undefined,
	bushes: Readonly<Record<string, MapBushes | false>> | undefined
): Record<string, CellLayerViewFactories> {
	const out: Record<string, CellLayerViewFactories> = { ...looks }
	for (const [layer, entry] of Object.entries(bushes ?? {})) out[layer] = layerWithEntry(looks?.[layer], entry)
	return out
}

/**
 * A game's `cellLayers.json`, laid over the view's `cellLayers` (`layCellLayers`): each layer whose look changed
 * drawn again at once, with the map's bushes over it as ever
 *
 * @beta
 */
export const CELL_LAYERS_FILE = defineViewFile<CellLayersFile>({
	name: 'cellLayers.json',
	read: readCellLayersFile,
	text: cellLayersText,
	fields: ['ground'],
	lay: (code, file) => ({ ground: { ...code.ground, cellLayers: layCellLayers(code.ground?.cellLayers, file) } }),
	world(world, view, before, environment) {
		const now = view.ground?.cellLayers ?? {}
		const was = before?.ground?.cellLayers
		const looks = layMapBushes(now, environment.bushes)
		// as a game starts: the layers the file says; else each whose look is not what it was
		const layers = was ? new Set([...Object.keys(was), ...Object.keys(now)]) : Object.keys(laidFile(view, CELL_LAYERS_FILE)?.file ?? {})
		for (const layer of layers) if (!was || was[layer] !== now[layer]) world.cellLayers.set(layer, looks[layer])
	}
})
