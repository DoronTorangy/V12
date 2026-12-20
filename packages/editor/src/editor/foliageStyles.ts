import {
	type AreaShape,
	type CellLayerDef,
	type CellLayerValue,
	cellLayerValues,
	cellsIn,
	clamp,
	type DataCellLayer,
	type DataCellLayerValue,
	type FoliageStyleDef,
	foliageStyle,
	type GameData,
	type GamePack,
	layCellLayerData,
	patchCells
} from '@v12-engine/engine'
import type { CellLayerFileEntry, FoliageLook, FoliageLookParts, MapBushes, MapBushStyle, Rgb } from '@v12-engine/client'
import { layFoliageLook } from '@v12-engine/client/common'
import type { MapEditor } from './MapEditor'
import { lookEntryOf, regrouped } from './foliageLook'
import { done, type EditorResult, refused } from './result'

/*
 * Grass and bushes in patches (the Terrain panel's Patch tool and Styles): a selection of cells of a layer, never saved,
 * and the layer's styles, the values its cells are painted with. A style is a value of the layer: its name, chip colour
 * and rules are the value's (`CellLayerValue`), kept in the map's definitions for this map or the game's `data.json`
 * for every map; its look is the layer's look's `styles[n]`, kept in the map's `environment.bushes` or the game's
 * `cellLayers.json`. Every change is one step of the map's history.
 */

/**
 * The most styles a layer has: the values of its cells, 1 to 255 (0 is none)
 *
 * @beta
 */
export const STYLE_LIMIT = 255

/**
 * How a selection is changed: in the place of what was selected, added to it, or taken out of it
 *
 * @beta
 */
export type SelectHow = 'replace' | 'add' | 'subtract'

/**
 * Where a style's settings are kept: this map (its definitions and `environment.bushes`), or every map (the game's
 * `data.json` and `cellLayers.json`)
 *
 * @beta
 */
export type StyleTarget = 'map' | 'game'

/**
 * Cells of a layer picked to be changed together (the Patch tool): by index (`z * width + x`), never saved and no part
 * of the map. A byte a cell of the map, so a selection of the whole map is as quick to add to as one of a few
 *
 * @beta
 */
export class CellSelection {
	/** The layer the cells were picked on: none while nothing is */
	layer: string | undefined
	/** How many cells are picked */
	size = 0
	/** Moves with every change, for what is drawn of it */
	version = 0
	/** The rectangle the cells are in, in cells: none while nothing is picked */
	bounds: { x: number; z: number; width: number; depth: number } | undefined
	private mask = new Uint8Array(0)
	private width = 0
	private depth = 0

	/** Whether a cell is picked */
	has(cell: number): boolean {
		return this.mask[cell] === 1
	}

	/** The cells picked, in order */
	cells(): number[] {
		const out: number[] = []
		this.each((cell) => out.push(cell))
		return out
	}

	/** Goes through the cells picked, in order, within their rectangle alone */
	each(visit: (cell: number) => void): void {
		const { bounds, mask, width } = this
		if (!bounds) return
		for (let z = bounds.z; z < bounds.z + bounds.depth; z++) {
			const row = z * width
			for (let x = bounds.x; x < bounds.x + bounds.width; x++) if (mask[row + x]) visit(row + x)
		}
	}

	/**
	 * Picks cells of a layer of a map of a size: in the place of those picked (`replace`), with them (`add`) or out of
	 * them (`subtract`). Cells of another layer, or of a map of another size, are let go of first
	 */
	select(layer: string, width: number, depth: number, cells: Iterable<number>, how: SelectHow = 'replace'): void {
		if (how === 'replace' || layer !== this.layer || width !== this.width || depth !== this.depth) this.reset(width, depth)
		this.layer = layer
		const value = how === 'subtract' ? 0 : 1
		const { mask } = this
		for (const cell of cells) if (cell >= 0 && cell < mask.length) mask[cell] = value
		this.measure()
	}

	/** Lets go of every cell */
	clear(): void {
		if (!this.size && this.layer === undefined) return
		this.mask.fill(0)
		this.layer = undefined
		this.measure()
	}

	private reset(width: number, depth: number): void {
		if (this.width !== width || this.depth !== depth) this.mask = new Uint8Array(width * depth)
		else this.mask.fill(0)
		this.width = width
		this.depth = depth
	}

	/** How many are picked, and the rectangle they are in, worked out again */
	private measure(): void {
		const { mask, width } = this
		let size = 0
		let x0 = Infinity
		let z0 = Infinity
		let x1 = -1
		let z1 = -1
		for (let cell = 0; cell < mask.length; cell++) {
			if (!mask[cell]) continue
			size++
			const x = cell % width
			const z = (cell - x) / width
			if (x < x0) x0 = x
			if (x > x1) x1 = x
			if (z < z0) z0 = z
			z1 = z
		}
		this.size = size
		this.bounds = size ? { x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 } : undefined
		if (!size) this.layer = undefined
		this.version++
	}
}

/**
 * A style of a layer as the Styles list shows it: its value, name and colour, its rules, whose it is and how many
 * cells of the map have it
 *
 * @beta
 */
export interface StyleRow extends CellLayerValue {
	/** The game has it: its code, or its `data.json` (every map) */
	game: boolean
	/** This map's definitions say something of it: a style of the map's own where the game has none */
	map: boolean
	/** How many cells of the map are painted with it */
	cells: number
}

/**
 * The game's files a style is kept in for every map, as the editor writes them: what its `data.json` says of a layer's
 * values (`GameData.cellLayers`) and its `cellLayers.json`'s entry of the layer. Each written at once; the editor makes
 * every write a step of the map's history
 *
 * @beta
 */
export interface GameStyleFiles {
	/** What `data.json` says of the layer (`DataCellLayer`), as it is now */
	data(layer: string): DataCellLayer | undefined
	/** What `data.json` says of the layer, whole: nothing takes it out */
	setData(layer: string, entry: DataCellLayer | undefined): void
	/** The layer's entry in `cellLayers.json`, as it is now */
	look(layer: string): CellLayerFileEntry | false | undefined
	/** The layer's entry in `cellLayers.json`, whole: nothing takes it out */
	setLook(layer: string, entry: CellLayerFileEntry | false | undefined): void
}

/**
 * What the styles reach of the editor
 *
 * @beta
 */
export interface FoliageStylesHost {
	/** The map's editor: the cells, the definitions and the look are changed through it */
	readonly doc: MapEditor
	/** The game's layers of cells, as its rules have them (its code, with its `data.json` over it as loaded) */
	readonly cellLayers: readonly CellLayerDef[]
	/** The look the game's code gives a layer, under its `cellLayers.json`: none where its view draws no grass there */
	codeLook(layer: string): FoliageLook | undefined
	/** The game's files: none where there is no project to write them in, and every map is refused */
	readonly gameFiles?: GameStyleFiles
	/** The game's packs: the foliage pack's base style of a layer (`FoliageLayerOptions.style`) is under every style's rules */
	readonly packs?: readonly GamePack[]
	/** After the map changed: drawn as it is now, its file unsaved */
	changed(): void
	/** After the selection changed: drawn as it is now */
	selected?(): void
}

/** A colour turned round the wheel by some degrees, its lightness and greyness kept */
function turnHue([r, g, b]: Readonly<Rgb>, degrees: number): Rgb {
	const angle = (degrees * Math.PI) / 180
	const cos = Math.cos(angle)
	const sin = Math.sin(angle)
	// about the grey axis (r = g = b)
	const k = (1 - cos) / 3
	const s = sin / Math.sqrt(3)
	const unit = (v: number) => Math.round(clamp(v, 0, 1) * 1000) / 1000
	return [
		unit(r * (cos + k) + g * (k - s) + b * (k + s)),
		unit(r * (k + s) + g * (cos + k) + b * (k - s)),
		unit(r * (k - s) + g * (k + s) + b * (cos + k))
	]
}

/**
 * The colour a style is shown in (its chip, the Grass styles overlay): its own, else the layer's for the first and a
 * colour of its own for the others, round the wheel from the layer's by its value
 *
 * @beta
 */
export function styleColor(layer: Pick<CellLayerDef, 'color'>, style: Pick<CellLayerValue, 'value' | 'color'>): Rgb {
	if (style.color) return [...style.color] as Rgb
	const base: Rgb = layer.color ? ([...layer.color] as Rgb) : [0.35, 0.7, 0.3]
	return style.value === 1 ? base : turnHue(base, (style.value * 137.508) % 360)
}

/**
 * How many cells of a layer have each value, 0 to 255: of all of it, or of the cells picked
 *
 * @beta
 */
export function countValues(cells: Uint8Array | undefined, selection?: CellSelection): Uint32Array {
	const counts = new Uint32Array(256)
	if (!cells) return counts
	if (selection) selection.each((cell) => counts[cells[cell]]++)
	else for (let c = 0; c < cells.length; c++) counts[cells[c]]++
	return counts
}

/**
 * A look of grass or bushes (by its groups, `FoliageLookParts`) as the map's file and `cellLayers.json` say it: by its
 * groups too, every field the maps' reader takes (`lookEntryOf`): what a style copied from another (Its own settings,
 * Duplicate) is written with
 *
 * @beta
 */
export function bushEntryOf(look: Omit<FoliageLookParts, 'styles'>): MapBushStyle {
	return lookEntryOf(look)
}

/**
 * A map's or a file's look of a layer with a style's look set (`undefined` takes it out): a layer drawn as nothing
 * (`false`) stays so. The rest of it said by its groups (`regrouped`): an old flat field moved to its group, nothing lost
 *
 * @beta
 */
export function withStyleLook(
	entry: CellLayerFileEntry | false | undefined,
	value: number,
	look: MapBushStyle | false | undefined
): CellLayerFileEntry | false | undefined {
	// a layer drawn as nothing stays so: a style of it draws nothing either
	if (entry === false) return false
	const base: MapBushes = entry ? { ...regrouped(entry) } : {}
	const styles = { ...base.styles }
	if (look === undefined) delete styles[value]
	else styles[value] = regrouped(look)
	if (Object.keys(styles).length) base.styles = styles
	else delete base.styles
	return Object.keys(base).length ? base : undefined
}

/** What a data file says of a layer with one value set (`undefined` takes the number out of it) */
function withValue(entry: DataCellLayer | undefined, value: number, said: DataCellLayerValue | false | undefined): DataCellLayer | undefined {
	const values = { ...entry?.values }
	if (said === undefined) delete values[value]
	else values[value] = said
	return Object.keys(values).length ? { ...entry, values } : undefined
}

/**
 * The styles of the layers of grass and bushes in the editor (`editor.styles`): the selection of cells the Patch tool
 * makes, the layer's styles (the game's values with the map's own), and every change to them, each one step of the
 * map's history: painting the selection, a style of its own for it, renaming, duplicating, merging and deleting.
 * Where a style is kept is said each time (`StyleTarget`)
 *
 * @beta
 */
export class EditorFoliageStyles {
	/** The cells picked with the Patch tool: never saved, no part of the map */
	readonly selection = new CellSelection()

	/** How many changes were made here: with the selection's, what tells what is drawn of them to be drawn again */
	private edits = 0

	constructor(private readonly host: FoliageStylesHost) {}

	/** Moves with every change of the styles or the selection made here */
	get version(): number {
		return this.edits + this.selection.version
	}

	/** After a change: told to the editor */
	private done(): void {
		this.edits++
		this.host.changed()
	}

	/**
	 * Whether a layer is of grass or bushes: its look draws them (the game's code, its `cellLayers.json` or the map's), or
	 * one of its values says what it is to the rules (`foliage`)
	 */
	isFoliage(layer: string): boolean {
		if (this.host.codeLook(layer) || this.host.gameFiles?.look(layer) || this.map.environment?.bushes?.[layer]) return true
		return !!this.layer(layer)?.values?.some((value) => value.foliage)
	}

	private get map() {
		return this.host.doc.map
	}

	/** The game's layer of that id as its rules have it, with what was written to its `data.json` here over it (or `data`) */
	private gameLayer(layer: string, data: DataCellLayer | undefined = this.host.gameFiles?.data(layer)): CellLayerDef | undefined {
		const def = this.host.cellLayers.find((each) => each.id === layer)
		if (!def) return undefined
		return data ? layCellLayerData([def], { [layer]: data })[0] : def
	}

	/** What the map's definitions say of a layer (`GameMap.definitions.cellLayers`) */
	mapData(layer: string): DataCellLayer | undefined {
		return this.map.definitions?.cellLayers?.[layer]
	}

	/**
	 * A layer as it is on this map: the game's values (its code and `data.json`), the map's definitions over them
	 * (`layCellLayerData`). None for a layer the game has not
	 */
	layer(layer: string): CellLayerDef | undefined {
		const game = this.gameLayer(layer)
		if (!game) return undefined
		const own = this.mapData(layer)
		return own ? layCellLayerData([game], { [layer]: own })[0] : game
	}

	/** Every layer of the game's as it is on this map (`layer`) */
	layers(): CellLayerDef[] {
		return this.host.cellLayers.map((def) => this.layer(def.id) ?? def)
	}

	/** The styles of a layer: the game's values and the map's own, in order, with how many cells of the map have each */
	rows(layer: string): StyleRow[] {
		const def = this.layer(layer)
		if (!def) return []
		const game = this.gameLayer(layer)!
		const gameValues = new Set(cellLayerValues(game).map((each) => each.value))
		const own = this.mapData(layer)?.values ?? {}
		const counts = countValues(this.map.cells?.[layer])
		return cellLayerValues(def).map((value) => ({ ...value, game: gameValues.has(value.value), map: value.value in own, cells: counts[value.value] }))
	}

	/**
	 * The lowest value of a layer no style has, the game's or the map's, and no cell of the map is painted with: none
	 * where all 255 are taken
	 */
	nextValue(layer: string): number | undefined {
		const taken = new Set(this.rows(layer).map((row) => row.value))
		// a value the map's own definitions take out (`false`) is still the game's: not given to another
		for (const key of Object.keys(this.mapData(layer)?.values ?? {})) taken.add(Number(key))
		for (const key of Object.keys(this.host.gameFiles?.data(layer)?.values ?? {})) taken.add(Number(key))
		const counts = countValues(this.map.cells?.[layer])
		for (let value = 1; value <= STYLE_LIMIT; value++) if (!taken.has(value) && !counts[value]) return value
		return undefined
	}

	// ---- the selection

	/** Picks cells of a layer: in the place of what is picked, added to it, or taken out of it. No step of the history */
	select(layer: string, cells: Iterable<number>, how: SelectHow = 'replace'): void {
		const { width, depth } = this.map
		this.selection.select(layer, width, depth, cells, how)
		this.host.selected?.()
	}

	/** Picks the cells of a layer in a shape (the cells whose middle is in it) */
	selectShape(layer: string, shape: AreaShape, how: SelectHow = 'replace'): void {
		this.select(layer, cellsIn(this.map, shape), how)
	}

	/**
	 * Picks the patch of a layer one cell is in (the wand): the cells of the layer that touch it, through sides and
	 * corners, of its style alone (`sameValue`) or of any. Nothing where the cell has none of the layer
	 */
	selectPatch(layer: string, cell: number, how: SelectHow = 'replace', options: { sameValue?: boolean } = {}): number {
		const cells = this.map.cells?.[layer]
		const patch = cells ? patchCells({ width: this.map.width, depth: this.map.depth, cells: { [layer]: cells } }, layer, cell, options) : []
		if (patch.length || how === 'replace') this.select(layer, patch, how)
		return patch.length
	}

	/** Picks every cell of a layer painted with a style */
	selectStyle(layer: string, value: number, how: SelectHow = 'replace'): number {
		const cells = this.map.cells?.[layer]
		const found: number[] = []
		if (cells) for (let c = 0; c < cells.length; c++) if (cells[c] === value) found.push(c)
		this.select(layer, found, how)
		return found.length
	}

	/** Lets go of the cells picked */
	clearSelection(): void {
		this.selection.clear()
		this.host.selected?.()
	}

	/** The style most of the cells picked have, of those that have any: none where none of them does */
	mostStyle(): number | undefined {
		const { layer } = this.selection
		if (!layer) return undefined
		const counts = countValues(this.map.cells?.[layer], this.selection)
		let best: number | undefined
		for (let value = 1; value < 256; value++) if (counts[value] && (best === undefined || counts[value] > counts[best])) best = value
		return best
	}

	// ---- painting the selection

	/**
	 * Paints the cells picked: with a style (0 takes the grass away), only those with none (`empty`: Fill), or only those
	 * with grass (`grass`: a style put on what grows there, Use style; all of them where none has any). One step of the
	 * history, which keeps the rectangle of the layer they are in, not the layer. How many cells it changed
	 */
	paintSelection(value: number, options: { empty?: boolean; grass?: boolean; name?: string } = {}): number {
		const { layer, size } = this.selection
		if (!layer || !size) return 0
		let changed = 0
		const which = options.empty ? 'empty' : options.grass ? 'grass' : 'all'
		this.host.doc.run(options.name ?? (value ? 'Paint the selection' : 'Clear the selection'), () => (changed = this.paintCells(layer, value, which)))
		this.done()
		return changed
	}

	/**
	 * Paints the cells picked, inside a step being made: all, those with no grass, or those with grass (all where none
	 * has any). The ground worked out again over their rectangle alone
	 */
	private paintCells(layer: string, value: number, which: 'all' | 'empty' | 'grass' = 'all'): number {
		const { doc } = this.host
		doc.history.layer(`cells:${layer}`)
		const map = this.map
		map.cells ??= {}
		const cells = (map.cells[layer] ??= new Uint8Array(map.width * map.depth))
		if (which === 'grass' && countValues(cells, this.selection)[0] === this.selection.size) which = 'all'
		let changed = 0
		this.selection.each((cell) => {
			const held = cells[cell]
			if (held === value || (which === 'empty' && held !== 0) || (which === 'grass' && held === 0)) return
			cells[cell] = value
			changed++
		})
		if (changed) doc.groundChanged(this.selection.bounds)
		return changed
	}

	/** Paints every cell of a layer of one style with another, inside a step being made */
	private repaint(layer: string, from: number, to: number): void {
		const cells = this.map.cells?.[layer]
		if (!cells) return
		let x0 = Infinity
		let z0 = Infinity
		let x1 = -1
		let z1 = -1
		const { width } = this.map
		for (let c = 0; c < cells.length; c++) {
			if (cells[c] !== from) continue
			const x = c % width
			const z = (c - x) / width
			x0 = Math.min(x0, x)
			x1 = Math.max(x1, x)
			z0 = Math.min(z0, z)
			z1 = Math.max(z1, z)
		}
		if (x1 < 0) return
		this.host.doc.history.layer(`cells:${layer}`)
		for (let c = 0; c < cells.length; c++) if (cells[c] === from) cells[c] = to
		this.host.doc.groundChanged({ x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 })
	}

	// ---- the styles

	/** A style's look of its own (over the layer's), as the code, the game's file and the map lay it: none where it has none */
	styleLook(layer: string, value: number): MapBushStyle | false | undefined {
		const laid = layFoliageLook(this.host.codeLook(layer), this.host.gameFiles?.look(layer), this.map.environment?.bushes?.[layer])
		const style = laid ? laid.styles?.[value] : undefined
		if (style === false) return false
		return style ? bushEntryOf(style) : undefined
	}

	/** Refused where every map is asked for and the editor has nowhere to write the game's files */
	private canWrite(target: StyleTarget): EditorResult {
		return target === 'game' && !this.host.gameFiles
			? refused('There is no project to keep the game’s styles in: this map’s alone can be set')
			: done()
	}

	/** Sets what is said of a style's value (its name, colour, rules), or takes it out (`undefined`), inside a step being made */
	private define(layer: string, value: number, said: DataCellLayerValue | false | undefined, target: StyleTarget): void {
		const { doc } = this.host
		if (target === 'map') {
			doc.history.field('definitions')
			const definitions: GameData = { ...this.map.definitions }
			const layers = { ...definitions.cellLayers }
			const entry = withValue(layers[layer], value, said)
			if (entry) layers[layer] = entry
			else delete layers[layer]
			if (Object.keys(layers).length) definitions.cellLayers = layers
			else delete definitions.cellLayers
			if (Object.keys(definitions).length) this.map.definitions = definitions
			else delete this.map.definitions
			doc.changed()
			return
		}
		const files = this.host.gameFiles!
		const before = files.data(layer)
		const after = withValue(before, value, said)
		doc.history.step({ name: 'Write data.json', do: () => files.setData(layer, after), undo: () => files.setData(layer, before) })
	}

	/** Sets a style's look of its own, or takes it out (`undefined`), inside a step being made */
	private setLookOf(layer: string, value: number, look: MapBushStyle | false | undefined, target: StyleTarget): void {
		const { doc } = this.host
		if (target === 'map') {
			const bushes = { ...this.map.environment?.bushes }
			const entry = withStyleLook(bushes[layer], value, look)
			if (entry !== undefined) bushes[layer] = entry
			else delete bushes[layer]
			doc.look.setEnvironment({ bushes: Object.keys(bushes).length ? bushes : undefined })
			return
		}
		const files = this.host.gameFiles!
		const before = files.look(layer)
		const after = withStyleLook(before, value, look)
		doc.history.step({ name: 'Write cellLayers.json', do: () => files.setLook(layer, after), undo: () => files.setLook(layer, before) })
	}

	/** What is said of a style where it is kept (`target`): the map's definitions, or what was written to `data.json` */
	private said(layer: string, value: number, target: StyleTarget): DataCellLayerValue | false | undefined {
		return (target === 'map' ? this.mapData(layer) : this.host.gameFiles?.data(layer))?.values?.[value]
	}

	/** A name no other style of the layer has: the one given, or it with a number after it */
	private freeName(layer: string, name: string): string {
		const names = new Set(this.rows(layer).map((row) => row.name))
		if (!names.has(name)) return name
		const stem = name.replace(/ \d+$/, '')
		for (let n = 2; ; n++) if (!names.has(`${stem} ${n}`)) return `${stem} ${n}`
	}

	/**
	 * A new style made of one there is (`from`; the layer's look where it is none): its name with a number after it, its
	 * colour turned a little round the wheel so the two tell apart, its rules and its look copied, kept where `target`
	 * says, inside a step being made. The value it has, or why there is none
	 */
	private makeStyle(layer: string, from: number | undefined, target: StyleTarget, name?: string): EditorResult<number> {
		const value = this.nextValue(layer)
		if (value === undefined) return refused(`${STYLE_LIMIT} styles are the most a layer has: merge two to make room for another`)
		const def = this.layer(layer)!
		const source = from === undefined ? undefined : cellLayerValues(def).find((each) => each.value === from)
		const said: DataCellLayerValue = {
			name: this.freeName(layer, name?.trim() || (source ? source.name : `Style ${value}`)),
			color: turnHue(styleColor(def, source ?? { value: 1 }), 40)
		}
		if (source?.foliage) said.foliage = structuredClone(source.foliage)
		this.define(layer, value, said, target)
		const look = from === undefined ? undefined : this.styleLook(layer, from)
		if (look !== undefined && (look === false || Object.keys(look).length)) this.setLookOf(layer, value, look, target)
		return done(value)
	}

	/**
	 * Gives the cells picked a style of their own (Its own settings): a new one (the next free value), made of the style
	 * most of them have, painted on those with grass (on all of them where none has any). One step of the history. The
	 * new style's value, or why there is none
	 */
	ownStyle(target: StyleTarget = 'map', name?: string): EditorResult<number> {
		const { layer, size } = this.selection
		if (!layer || !size) return refused('Select some cells first')
		const can = this.canWrite(target)
		if (!can.ok) return can
		const from = this.mostStyle()
		let made: EditorResult<number> = refused('')
		this.host.doc.run('Give the selection its own style', () => {
			made = this.makeStyle(layer, from, target, name)
			if (made.ok) this.paintCells(layer, made.value, 'grass')
		})
		this.done()
		return made
	}

	/** A copy of a style, painted nowhere yet: one step of the history. Its value, or why there is none */
	duplicate(layer: string, value: number, target: StyleTarget = 'map'): EditorResult<number> {
		const can = this.canWrite(target)
		if (!can.ok) return can
		let made: EditorResult<number> = refused('')
		this.host.doc.run('Duplicate a style', () => (made = this.makeStyle(layer, value, target)))
		this.done()
		return made
	}

	/** A new style of the layer's look, painted nowhere yet: one step of the history. Its value, or why there is none */
	addStyle(layer: string, target: StyleTarget = 'map', name?: string): EditorResult<number> {
		const can = this.canWrite(target)
		if (!can.ok) return can
		let made: EditorResult<number> = refused('')
		this.host.doc.run('New style', () => (made = this.makeStyle(layer, undefined, target, name)))
		this.done()
		return made
	}

	/** Renames a style, where `target` says: one step */
	rename(layer: string, value: number, name: string, target: StyleTarget = 'map'): EditorResult {
		const named = name.trim()
		if (!named) return refused('A style needs a name')
		return this.change(layer, value, { name: named }, target, `Rename a style to ${named}`)
	}

	/** Gives a style another colour, where `target` says: one step */
	recolor(layer: string, value: number, color: Rgb, target: StyleTarget = 'map'): EditorResult {
		return this.change(layer, value, { color: [...color] as Rgb }, target, 'Change the colour of a style')
	}

	/** Sets fields of a style's value (name, colour, rules) where `target` says, over what is said there: one step */
	change(layer: string, value: number, change: DataCellLayerValue, target: StyleTarget = 'map', name = 'Change a style'): EditorResult {
		const can = this.canWrite(target)
		if (!can.ok) return can
		const was = this.said(layer, value, target)
		this.host.doc.run(name, () => this.define(layer, value, { ...(was || {}), ...change }, target))
		this.done()
		return done()
	}

	// ---- a style's rules (the Gameplay group)

	/** A style's rules as a layer laid so has them, over the foliage pack's base of the layer (`foliageStyle`) */
	private rulesIn(def: CellLayerDef | undefined, layer: string, value: number): FoliageStyleDef {
		return (def && foliageStyle({ cellLayers: [def], packs: this.host.packs }, layer, value)) || {}
	}

	/**
	 * What a style is to the rules on this map (`FoliageStyleDef`): the foliage pack's base of the layer, the game's
	 * value (its code and `data.json`), the map's definitions over them. What a game played here plays it as
	 */
	styleRules(layer: string, value: number): FoliageStyleDef {
		return this.rulesIn(this.layer(layer), layer, value)
	}

	/** What is said of a style's rules where `target` says (the map's definitions, or what was written to `data.json`): none where nothing is */
	saidRules(layer: string, value: number, target: StyleTarget): FoliageStyleDef | undefined {
		const said = this.said(layer, value, target)
		return said ? said.foliage : undefined
	}

	/**
	 * What a field of a style's rules is on this map where `target` says nothing of it: what is under it there (the
	 * code and the game's `data.json` for the map; the code for every map, the map's definitions still over it)
	 */
	ruleUnder<K extends keyof FoliageStyleDef>(layer: string, value: number, field: K, target: StyleTarget): FoliageStyleDef[K] {
		const without = (entry: DataCellLayer | undefined): DataCellLayer | undefined => {
			const said = entry?.values?.[value]
			if (!said || !said.foliage || !(field in said.foliage)) return entry
			const foliage = { ...said.foliage }
			delete foliage[field]
			return { ...entry, values: { ...entry!.values, [value]: { ...said, foliage } } }
		}
		const data = this.host.gameFiles?.data(layer)
		const game = this.gameLayer(layer, target === 'game' ? without(data) : data)
		if (!game) return undefined
		const own = target === 'map' ? without(this.mapData(layer)) : this.mapData(layer)
		const def = own ? layCellLayerData([game], { [layer]: own })[0] : game
		return this.rulesIn(def, layer, value)[field]
	}

	/**
	 * Sets a field of a style's rules (`FoliageStyleDef`: whether it hides, how it burns, what slows) where `target` says,
	 * over what is said there; `undefined` takes the field out, back to what is under it (the code, the game's data). One
	 * step of the history, named for what it set
	 */
	setRule<K extends keyof FoliageStyleDef>(
		layer: string,
		value: number,
		field: K,
		to: FoliageStyleDef[K] | undefined,
		target: StyleTarget = 'map',
		name = `Set ${String(field)} of a style`
	): EditorResult {
		const can = this.canWrite(target)
		if (!can.ok) return can
		const was = this.said(layer, value, target) || {}
		const foliage: FoliageStyleDef = { ...was.foliage }
		if (to === undefined) delete foliage[field]
		else foliage[field] = to
		const said: DataCellLayerValue = { ...was }
		if (Object.keys(foliage).length) said.foliage = foliage
		else delete said.foliage
		// nothing left said of a value what is under has: it is that one's again
		const under = target === 'map' ? this.gameLayer(layer) : this.host.cellLayers.find((each) => each.id === layer)
		const gameHas = !!under && cellLayerValues(under).some((each) => each.value === value)
		this.host.doc.run(name, () => this.define(layer, value, Object.keys(said).length || !gameHas ? said : undefined, target))
		this.done()
		return done()
	}

	/**
	 * Takes a style away: its cells painted with another (`into`, 0 for none), what is said of it and its look taken out
	 * where `target` says; a style the game has, taken out on this map alone (`false`) where it is the map's. One step
	 */
	remove(layer: string, value: number, into: number, target: StyleTarget = 'map', name?: string): EditorResult {
		if (into === value) return refused('A style cannot go into itself')
		const can = this.canWrite(target)
		if (!can.ok) return can
		const row = this.rows(layer).find((each) => each.value === value)
		if (!row) return refused('There is no such style')
		this.host.doc.run(name ?? `Delete ${row.name}`, () => {
			this.repaint(layer, value, into)
			// the game's, taken out on this map (or of the code, out of data.json): `false`; the map's own, gone
			const under =
				target === 'map'
					? row.game
					: this.host.cellLayers.some((def) => def.id === layer && cellLayerValues(def).some((each) => each.value === value))
			this.define(layer, value, under ? false : undefined, target)
			this.setLookOf(layer, value, undefined, target)
		})
		this.done()
		return done()
	}

	/** Two styles made one: the cells of `from` painted with `into`, and `from` taken away (`remove`). One step */
	merge(layer: string, from: number, into: number, target: StyleTarget = 'map'): EditorResult {
		const names = this.rows(layer)
		const a = names.find((row) => row.value === from)?.name
		const b = names.find((row) => row.value === into)?.name
		if (!b) return refused('There is no such style to merge into')
		return this.remove(layer, from, into, target, `Merge ${a ?? from} into ${b}`)
	}

	/** Sets a style's look of its own where `target` says (`undefined` takes it out): one step, joined to the last by `merge` */
	setStyleLook(
		layer: string,
		value: number,
		look: MapBushStyle | false | undefined,
		target: StyleTarget = 'map',
		name = 'Change the look of a style'
	): EditorResult {
		const can = this.canWrite(target)
		if (!can.ok) return can
		this.host.doc.run(name, () => this.setLookOf(layer, value, look, target))
		this.done()
		return done()
	}
}
