/**
 * Grass and bushes in patches (the Terrain panel's Patch tool and Styles): cells picked by a shape, the wand or a
 * style, Shift adding and Alt taking away; a selection given a style of its own, painted with another, cleared and
 * filled; the layer's styles renamed, duplicated, deleted and merged; where each piece of a style is written for this
 * map and for every map; each one step of the history
 */
import { afterEach, describe, expect, it } from 'vitest'
import { type CellLayerDef, createMap, createRegistry, type DataCellLayer, type GameMap, mapText, parseMap, type Rules } from '@v12-engine/engine'
import { type CellLayerFileEntry, foliage, type FoliageLook } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { EditorFoliageStyles, type GameStyleFiles, STYLE_LIMIT } from '#editor/editor/foliageStyles'
import { MapEditor } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { PatchTool } from '#editor/editor/tools/patch'
import type { EditorTool, ToolHost, ToolPointer } from '#editor/editor/tools/types'
import { FoliageStyles } from '#editor/ui/FoliageStyles.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const GRASS: CellLayerDef = {
	id: 'grass',
	name: 'Grass',
	color: [0.3, 0.7, 0.2],
	values: [
		{ value: 1, name: 'Meadow' },
		{ value: 2, name: 'Tall', color: [0.8, 0.7, 0.3], foliage: { conceals: true, flammable: 1 } }
	]
}
const game: Rules = { id: 'grassy', name: 'Grassy', units: [], abilities: [], cellLayers: [GRASS] }
/** The game's code's look of the grass: the tall style taller */
const CODE: FoliageLook = { height: 1.2, density: 3, styles: { 2: { height: 2.2, tip: [0.9, 0.8, 0.4] } } }

/** The game's files as the editor writes them, kept here: what was written to each */
function gameFiles() {
	const data: Record<string, DataCellLayer> = {}
	const looks: Record<string, CellLayerFileEntry | false> = {}
	const files: GameStyleFiles = {
		data: (layer) => data[layer],
		setData: (layer, entry) => (entry ? (data[layer] = structuredClone(entry)) : delete data[layer]),
		look: (layer) => looks[layer],
		setLook: (layer, entry) => (entry === undefined ? delete looks[layer] : (looks[layer] = structuredClone(entry)))
	}
	return { files, data, looks }
}

/** A map of grass: `rows` a character a cell, `.` none, a digit its style; at the map's top left corner */
function grassMap(rows: string[], size = 16): GameMap {
	const map = createMap({ width: size, depth: size, game: game.id })
	const cells = new Uint8Array(size * size)
	rows.forEach((row, z) => [...row].forEach((char, x) => (cells[z * size + x] = char === '.' ? 0 : Number(char))))
	map.cells = { grass: cells }
	return map
}

/** An editor of a map, its styles, and the game's files they write */
function editorOf(map: GameMap, withFiles = true) {
	const doc = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const written = gameFiles()
	const styles = new EditorFoliageStyles({
		doc,
		cellLayers: game.cellLayers!,
		codeLook: () => CODE,
		gameFiles: withFiles ? written.files : undefined,
		changed: () => changes.mark('map'),
		selected: () => changes.mark('tool')
	})
	return { doc, styles, changes, ...written }
}

/** The Patch tool, picked on the grass with a shape */
function patchTool(editor: ReturnType<typeof editorOf>, picked: Extract<EditorTool, { kind: 'patch' }>) {
	const said: string[] = []
	const host = {
		doc: editor.doc,
		styles: editor.styles,
		tool: { picked },
		screen: { showRegionDraft: () => undefined },
		say: (text: string) => said.push(text)
	} as unknown as ToolHost
	const tool = new PatchTool(host)
	const at = (x: number, z: number, keys: Partial<ToolPointer> = {}): ToolPointer => ({ x: 0, y: 0, ground: { x, z }, shift: false, ...keys })
	return { tool, at, said, host }
}

describe('the Patch tool', () => {
	const rows = [
		'1112....', //
		'1122....',
		'........',
		'.....111',
		'.....111'
	]

	it('picks the patch under the pointer with the wand, of its style or of any', () => {
		const editor = editorOf(grassMap(rows))
		const { tool, at } = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'wand' })
		tool.pointerDown(at(0.5, 0.5))
		expect(editor.styles.selection.cells()).toEqual([0, 1, 2, 16, 17])
		expect(editor.styles.selection.layer).toBe('grass')
		const any = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'wand', any: true })
		any.tool.pointerDown(any.at(0.5, 0.5))
		expect(editor.styles.selection.cells()).toEqual([0, 1, 2, 3, 16, 17, 18, 19])
		// nothing of the layer under it: nothing picked
		any.tool.pointerDown(any.at(10.5, 0.5))
		expect(editor.styles.selection.size).toBe(0)
		// none of it is a step of the history
		expect(editor.doc.steps.undo).toEqual([])
	})

	it('adds with Shift and takes away with Alt', () => {
		const editor = editorOf(grassMap(rows))
		const { tool, at } = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'wand' })
		tool.pointerDown(at(0.5, 0.5))
		tool.pointerDown(at(6.5, 3.5, { shift: true }))
		expect(editor.styles.selection.size).toBe(5 + 6)
		tool.pointerDown(at(3.5, 0.5, { shift: true }))
		expect(editor.styles.selection.size).toBe(5 + 6 + 3)
		tool.pointerDown(at(0.5, 0.5, { alt: true }))
		expect(editor.styles.selection.cells()).toEqual([3, 18, 19, 3 * 16 + 5, 3 * 16 + 6, 3 * 16 + 7, 4 * 16 + 5, 4 * 16 + 6, 4 * 16 + 7])
		// a plain click again: in the place of all of it
		tool.pointerDown(at(6.5, 4.5))
		expect(editor.styles.selection.size).toBe(6)
	})

	it('drags out a rectangle and a circle, clicks out a polygon, and lets go on a click', () => {
		const editor = editorOf(grassMap(rows))
		const rect = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'rect' })
		rect.tool.pointerDown(rect.at(0, 0))
		rect.tool.pointerMove(rect.at(2, 2))
		expect(rect.tool.busy).toBe(true)
		rect.tool.pointerUp(rect.at(2, 2))
		expect(editor.styles.selection.cells()).toEqual([0, 1, 16, 17])
		// a rectangle on the empty ground picks its cells all the same: Fill puts grass there
		rect.tool.pointerDown(rect.at(10, 10, { shift: true }))
		rect.tool.pointerUp(rect.at(12, 11, { shift: true }))
		expect(editor.styles.selection.size).toBe(4 + 2)
		const circle = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'circle' })
		circle.tool.pointerDown(circle.at(8, 8))
		circle.tool.pointerUp(circle.at(10, 8))
		expect(editor.styles.selection.size).toBeGreaterThan(9)
		expect(editor.styles.selection.has(8 * 16 + 8)).toBe(true)
		const polygon = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'polygon' })
		polygon.tool.pointerDown(polygon.at(0, 0))
		polygon.tool.pointerDown(polygon.at(4, 0))
		polygon.tool.pointerDown(polygon.at(4, 2))
		polygon.tool.pointerDown(polygon.at(0, 2))
		expect(polygon.tool.busy).toBe(true)
		polygon.tool.pointerDown(polygon.at(0.1, 0.1))
		expect(polygon.tool.busy).toBe(false)
		expect(editor.styles.selection.cells()).toEqual([0, 1, 2, 3, 16, 17, 18, 19])
		// a click with nothing dragged lets go, and Escape too
		rect.tool.pointerDown(rect.at(5, 5))
		rect.tool.pointerUp(rect.at(5.1, 5))
		expect(editor.styles.selection.size).toBe(0)
		editor.styles.select('grass', [1, 2])
		expect(rect.tool.escape()).toBe(true)
		expect(editor.styles.selection.size).toBe(0)
	})

	it('picks every cell of the style under it', () => {
		const editor = editorOf(grassMap(rows))
		const { tool, at } = patchTool(editor, { kind: 'patch', layer: 'grass', shape: 'style' })
		tool.pointerDown(at(0.5, 0.5))
		expect(editor.styles.selection.size).toBe(5 + 6)
		tool.pointerDown(at(3.5, 0.5, { shift: true }))
		expect(editor.styles.selection.size).toBe(5 + 6 + 3)
	})
})

describe('a selection of grass', () => {
	it('is painted, cleared and filled as one step each, keeping its rectangle of the layer and not the layer', () => {
		const editor = editorOf(grassMap(['11', '11'], 256))
		const { styles, doc } = editor
		styles.selectShape('grass', { kind: 'rect', x: 10, z: 10, width: 10, depth: 10 })
		expect(styles.selection.size).toBe(100)
		const before = doc.history.bytes
		expect(styles.paintSelection(2)).toBe(100)
		// the step keeps 10 by 10 cells as they were and as they became, not the 65,536 of the layer
		expect(doc.history.bytes - before).toBeLessThan(1000)
		expect(doc.steps.undo).toEqual(['Paint the selection'])
		expect(doc.map.cells!.grass[5 * 256 + 5]).toBe(2)
		expect(doc.map.cells!.grass[4 * 256 + 4]).toBe(0)
		// the ground the editor draws has it too
		expect(doc.terrain.cellAt('grass', 5.5, 5.5)).toBe(2)
		// a selection of the whole map: one step all the same
		styles.selectShape('grass', { kind: 'rect', x: 128, z: 128, width: 256, depth: 256 })
		expect(styles.paintSelection(1)).toBe(256 * 256 - 4)
		expect(doc.steps.undo).toHaveLength(2)
		doc.undo()
		expect(doc.map.cells!.grass.filter((value) => value === 2).length).toBe(100)
		styles.selectShape('grass', { kind: 'rect', x: 1, z: 1, width: 2, depth: 2 })
		styles.paintSelection(0, { name: 'Clear the selection' })
		expect([...doc.map.cells!.grass.slice(0, 2)]).toEqual([0, 0])
		// filled: grass on the empty cells only (a quarter of them have the tall grass painted first)
		styles.selectShape('grass', { kind: 'rect', x: 15, z: 15, width: 10, depth: 10 })
		expect(styles.paintSelection(1, { empty: true, name: 'Fill the selection' })).toBe(100 - 25)
		expect(doc.map.cells!.grass[5 * 256 + 5]).toBe(2)
		expect(doc.steps.undo.slice(0, 2)).toEqual(['Fill the selection', 'Clear the selection'])
	})
})

describe('a style of its own', () => {
	const rows = ['2221....', '2221....', '........']

	it('for this map: a new value in the map’s definitions, its look in the map’s, painted on the selection, one step', () => {
		const editor = editorOf(grassMap(rows))
		const { styles, doc } = editor
		styles.selectShape('grass', { kind: 'rect', x: 3, z: 1, width: 4, depth: 2 })
		// most of the selection is tall grass: the new style is made of it, and put on the grass picked, not the bare ground
		expect(styles.mostStyle()).toBe(2)
		const made = styles.ownStyle('map')
		expect(made).toEqual({ ok: true, value: 3 })
		expect(doc.map.definitions?.cellLayers?.grass.values?.[3]).toEqual({
			name: 'Tall 2',
			color: expect.any(Array),
			foliage: { conceals: true, flammable: 1 }
		})
		// its colour turned a little from tall grass's, to tell them apart
		expect(doc.map.definitions?.cellLayers?.grass.values?.[3]).not.toMatchObject({ color: [0.8, 0.7, 0.3] })
		// the look of tall grass of the code, as the map's file says it
		expect(doc.map.environment?.bushes?.grass).toEqual({ styles: { 3: { height: 2.2, colors: { tip: [0.9, 0.8, 0.4] } } } })
		expect([...doc.map.cells!.grass.slice(0, 5)]).toEqual([2, 3, 3, 3, 0])
		expect(doc.map.cells!.grass[16 + 2]).toBe(3)
		// nothing of the game's files
		expect(editor.data).toEqual({})
		expect(editor.looks).toEqual({})
		expect(styles.rows('grass').map((row) => [row.value, row.name, row.cells, row.game, row.map])).toEqual([
			[1, 'Meadow', 0, true, false],
			[2, 'Tall', 2, true, false],
			[3, 'Tall 2', 6, false, true]
		])
		expect(doc.steps.undo).toEqual(['Give the selection its own style'])
		// through the map's file
		const read = parseMap(JSON.parse(mapText(doc.map)))
		expect(read.definitions?.cellLayers).toEqual(doc.map.definitions?.cellLayers)
		expect(read.environment?.bushes).toEqual(doc.map.environment?.bushes)
		expect(read.cells?.grass[2]).toBe(3)
		// on bare ground alone: all of it painted
		styles.selectShape('grass', { kind: 'rect', x: 12, z: 12, width: 2, depth: 2 })
		styles.ownStyle('map')
		expect(styles.rows('grass').at(-1)).toMatchObject({ value: 4, name: 'Style 4', cells: 4 })
		doc.undo()
		// undone as one: the cells, the definitions, the look
		doc.undo()
		expect(doc.map.definitions).toBeUndefined()
		expect(doc.map.environment).toBeUndefined()
		expect([...doc.map.cells!.grass.slice(0, 4)]).toEqual([2, 2, 2, 1])
		doc.redo()
		expect(styles.rows('grass').map((row) => row.name)).toEqual(['Meadow', 'Tall', 'Tall 2'])
	})

	it('for every map: into the game’s data.json and cellLayers.json, the map’s cells painted, one step', () => {
		const editor = editorOf(grassMap(rows))
		const { styles, doc } = editor
		styles.selectShape('grass', { kind: 'rect', x: 1, z: 1, width: 2, depth: 2 })
		const made = styles.ownStyle('game', 'Dry')
		expect(made).toEqual({ ok: true, value: 3 })
		expect(editor.data.grass.values?.[3]).toMatchObject({ name: 'Dry', foliage: { conceals: true, flammable: 1 } })
		expect(editor.looks.grass).toEqual({ styles: { 3: { height: 2.2, colors: { tip: [0.9, 0.8, 0.4] } } } })
		expect(doc.map.definitions).toBeUndefined()
		expect(doc.map.environment).toBeUndefined()
		expect(styles.rows('grass').find((row) => row.value === 3)).toMatchObject({ name: 'Dry', game: true, map: false, cells: 4 })
		doc.undo()
		expect(editor.data).toEqual({})
		expect(editor.looks).toEqual({})
		expect(doc.map.cells!.grass[0]).toBe(2)
		doc.redo()
		expect(editor.data.grass.values?.[3]).toMatchObject({ name: 'Dry' })
	})

	it('is refused for every map with no project, and with nothing picked', () => {
		const editor = editorOf(grassMap(rows), false)
		expect(editor.styles.ownStyle('map')).toMatchObject({ ok: false })
		editor.styles.select('grass', [0])
		expect(editor.styles.ownStyle('game')).toMatchObject({ ok: false, why: expect.stringMatching(/project/) })
		expect(editor.doc.steps.undo).toEqual([])
	})

	it('takes the lowest value no style has, the game’s or the map’s, nor any cell; and none past 255', () => {
		const map = grassMap(['7.......'])
		map.definitions = { cellLayers: { grass: { values: { 3: { name: 'Mine' }, 5: false } } } }
		const editor = editorOf(map)
		editor.data.grass = { values: { 4: { name: 'Data' } } }
		// 1, 2 the game's; 3 the map's; 4 data.json's; 5 taken out on this map but the game's still; 7 on a cell
		expect(editor.styles.nextValue('grass')).toBe(6)
		editor.styles.select('grass', [1])
		expect(editor.styles.ownStyle('map')).toEqual({ ok: true, value: 6 })
		expect(editor.styles.nextValue('grass')).toBe(8)
		const values: Record<number, { name: string }> = {}
		for (let value = 3; value <= STYLE_LIMIT; value++) values[value] = { name: `Style ${value}` }
		const full = editorOf(createMap({ width: 8, depth: 8 }))
		full.doc.map.definitions = { cellLayers: { grass: { values } } }
		expect(full.styles.nextValue('grass')).toBeUndefined()
		full.styles.select('grass', [0])
		expect(full.styles.ownStyle('map')).toMatchObject({ ok: false, why: expect.stringMatching(/255.*merge/) })
		expect(full.styles.duplicate('grass', 1)).toMatchObject({ ok: false })
	})
})

/** The fake editor the Terrain panel's styles are drawn for */
function panelOf(editor: ReturnType<typeof editorOf>) {
	const said: string[] = []
	const tool: { picked: EditorTool; brush: { cellLayer?: string; cellValue?: number } } = { picked: { kind: 'select' }, brush: {} }
	const client = {
		changes: editor.changes,
		styles: editor.styles,
		tool,
		get map() {
			return editor.doc.map
		},
		view: { ground: { cellLayers: { grass: foliage(CODE) } } },
		assetIndex: { all: [], watch: () => () => undefined, refresh: async () => undefined },
		setTool: (next: EditorTool) => {
			tool.picked = next
			editor.changes.mark('tool')
		},
		said: <T,>(result: T) => {
			const why = (result as { why?: string }).why
			if (why) said.push(why)
			return result
		},
		say: (text: string) => said.push(text),
		screen: { windShown: undefined, showWind: () => undefined },
		files: { read: async () => undefined, watch: () => () => undefined, write: async () => undefined },
		history: { step: (step: { do: () => void }) => step.do() },
		edit: (action: (doc: MapEditor) => void, name?: string) => {
			if (name) editor.doc.run(name, () => action(editor.doc))
			else action(editor.doc)
			editor.changes.mark('map')
		}
	} as unknown as PanelClient
	const cells = { file: () => editor.looks as never, error: () => undefined, write: () => undefined }
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <FoliageStyles client={client} layer={GRASS} cells={cells} />, {}))
	return { host, client, tool, said }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const click = (element: Element | null, keys: MouseEventInit = {}) => {
	if (!element) throw new Error('nothing to click')
	element.dispatchEvent(new MouseEvent('click', { bubbles: true, ...keys }))
}

describe('the Styles list', () => {
	it('lists the game’s styles and the map’s own with their cells, and a click picks a style’s cells', async () => {
		const map = grassMap(['1122', '1122'])
		map.definitions = { cellLayers: { grass: { values: { 3: { name: 'Mine', color: [0.1, 0.2, 0.9] } } } } }
		map.cells!.grass[15] = 3
		const editor = editorOf(map)
		const { host, tool } = panelOf(editor)
		const names = () => [...host.querySelectorAll('[data-style-row]')].map((row) => row.querySelector('[data-style-name]')!.textContent)
		expect(names()).toEqual(['Meadow', 'Tall', 'Mine'])
		expect([...host.querySelectorAll('[data-style-count]')].map((each) => each.textContent)).toEqual(['4', '4', '1'])
		expect(host.querySelector('[data-style-row="grass:3"]')!.textContent).toContain("the map's")
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		expect(editor.styles.selection.cells()).toEqual([2, 3, 18, 19])
		// the Patch tool, to show what is picked; and the style's settings
		expect(tool.picked).toMatchObject({ kind: 'patch', layer: 'grass' })
		expect(host.querySelector('[data-style-settings="grass:2"]')).not.toBeNull()
		// its settings fold away: by their own button, and by another click on the style; its cells stay picked
		click(host.querySelector('[data-style-fold]'))
		await settle()
		expect(host.querySelector('[data-style-settings]')).toBeNull()
		expect(editor.styles.selection.cells()).toEqual([2, 3, 18, 19])
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		expect(host.querySelector('[data-style-settings="grass:2"]')).not.toBeNull()
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		expect(host.querySelector('[data-style-settings]')).toBeNull()
		expect(editor.styles.selection.cells()).toEqual([2, 3, 18, 19])
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		expect(host.querySelector('[data-style-settings="grass:2"]')).not.toBeNull()
		click(host.querySelector('[data-style-row="grass:3"]'), { shiftKey: true })
		await settle()
		expect(editor.styles.selection.size).toBe(5)
		click(host.querySelector('[data-style-row="grass:2"]'), { altKey: true })
		await settle()
		expect(editor.styles.selection.cells()).toEqual([15])
		// with the brush of the layer picked, it paints the style clicked
		tool.picked = { kind: 'brush', brush: 'cells' }
		tool.brush.cellLayer = 'grass'
		click(host.querySelector('[data-style-row="grass:1"]'))
		expect(tool.brush.cellValue).toBe(1)
	})

	it('gives the selection its own settings from the panel, and opens them', async () => {
		const editor = editorOf(grassMap(['2222', '2222']))
		const { host } = panelOf(editor)
		editor.styles.select('grass', [0, 1, 4 * 4])
		await settle()
		expect(host.querySelector('[data-patch-count]')!.textContent).toContain('3 cells')
		click(host.querySelector('[data-patch-own]'))
		await settle()
		expect(editor.doc.map.definitions?.cellLayers?.grass.values?.[3]).toMatchObject({ name: 'Tall 2' })
		const settings = host.querySelector('[data-style-settings="grass:3"]')
		expect(settings).not.toBeNull()
		// its look, as the look section shows it for the layer, of this style
		expect(settings!.querySelector('[data-style-look="3"]')).not.toBeNull()
		expect(host.querySelector('[data-style-row="grass:3"] [data-style-count]')!.textContent).toBe('3')
	})

	it('renames, duplicates, merges and deletes a style, each one step', async () => {
		const map = grassMap(['1122', '1122'])
		const editor = editorOf(map)
		const { styles, doc } = editor
		const { host } = panelOf(editor)
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		// renamed on this map: the game's style, called otherwise here
		const name = host.querySelector<HTMLInputElement>('[data-style-settings="grass:2"] input')!
		name.value = 'Reeds'
		name.dispatchEvent(new Event('change', { bubbles: true }))
		name.dispatchEvent(new FocusEvent('blur'))
		await settle()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ name: 'Reeds' })
		expect(styles.rows('grass')[1].name).toBe('Reeds')
		// a copy, painted nowhere
		click(host.querySelector('[data-style-duplicate]'))
		await settle()
		expect(styles.rows('grass').map((row) => [row.value, row.name, row.cells])).toEqual([
			[1, 'Meadow', 4],
			[2, 'Reeds', 4],
			[3, 'Reeds 2', 0]
		])
		expect(host.querySelector('[data-style-settings="grass:3"]')).not.toBeNull()
		// tall grass merged into the meadow: its cells the meadow's, and it taken out on this map
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		click(host.querySelector('[data-style-into="1"]'))
		await settle()
		click(host.querySelector('[data-style-merge]'))
		await settle()
		expect(doc.steps.undo[0]).toBe('Merge Reeds into Meadow')
		expect([...doc.map.cells!.grass.slice(0, 4)]).toEqual([1, 1, 1, 1])
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toBe(false)
		expect(styles.rows('grass').map((row) => row.value)).toEqual([1, 3])
		// the copy deleted, its cells (none) to no grass: the map's own, gone from its definitions
		click(host.querySelector('[data-style-row="grass:3"]'))
		await settle()
		click(host.querySelector('[data-style-into="0"]'))
		click(host.querySelector('[data-style-delete]'))
		await settle()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[3]).toBeUndefined()
		expect(styles.rows('grass').map((row) => row.value)).toEqual([1])
		// each one step: undone back to the start
		expect(doc.steps.undo).toEqual(['Delete Reeds 2', 'Merge Reeds into Meadow', 'Duplicate a style', 'Rename a style to Reeds'])
		for (let i = 0; i < 4; i++) doc.undo()
		expect(doc.map.definitions).toBeUndefined()
		expect([...doc.map.cells!.grass.slice(0, 4)]).toEqual([1, 1, 2, 2])
	})

	it('says when every value is taken, and offers no new style', async () => {
		const values: Record<number, { name: string }> = {}
		for (let value = 3; value <= STYLE_LIMIT; value++) values[value] = { name: `Style ${value}` }
		const map = grassMap(['1'])
		map.definitions = { cellLayers: { grass: { values } } }
		const { host } = panelOf(editorOf(map))
		expect(host.querySelector('[data-style-full]')!.textContent).toMatch(/255.*Merge two/)
		expect(host.querySelector<HTMLButtonElement>('[data-style-new]')!.disabled).toBe(true)
	})

	it('writes a style’s look for the map or for every map, as its settings say', () => {
		const editor = editorOf(grassMap(['12']))
		const { styles, doc } = editor
		styles.setStyleLook('grass', 2, { height: 3 }, 'map')
		expect(doc.map.environment?.bushes?.grass).toEqual({ styles: { 2: { height: 3 } } })
		styles.setStyleLook('grass', 2, { density: 6 }, 'game')
		expect(editor.looks.grass).toEqual({ styles: { 2: { density: 6 } } })
		styles.recolor('grass', 2, [0, 0, 1], 'game')
		expect(editor.data.grass.values?.[2]).toEqual({ color: [0, 0, 1] })
		styles.recolor('grass', 2, [1, 0, 0], 'map')
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ color: [1, 0, 0] })
		// the map's over the game's
		expect(styles.layer('grass')!.values![1]).toMatchObject({ name: 'Tall', color: [1, 0, 0] })
		doc.undo()
		expect(styles.layer('grass')!.values![1]).toMatchObject({ color: [0, 0, 1] })
	})
})
