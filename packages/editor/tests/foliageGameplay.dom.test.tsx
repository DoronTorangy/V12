/**
 * Grass and bushes as the rules have them, in the editor: a style's Gameplay group (whether it hides, how tall, how
 * much it slows, how it burns, when it grows back, whether it is trampled), each field written to the map's definitions
 * or the game's data.json as the style's settings say, reset, one step of the history each; a changed style pushed
 * into the game played here at once; the Play here brushes and the wind as debug commands; the overlays of the grass's
 * state and the patches that hide; Metrics' rows
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	type CellLayerDef,
	createMap,
	createRegistry,
	createWorldFromMap,
	type DataCellLayer,
	FOLIAGE_STATE,
	foliageAt,
	foliagePack,
	foliageStateLayer,
	type GameMap,
	LocalSession,
	type PlayerCommand,
	type Rules,
	setFoliage
} from '@v12-engine/engine'
import { fixtureGame, order, run } from '@v12-engine/engine/testing'
import { type CellLayerFileEntry, foliage, type GameClient } from '@v12-engine/client'
import { FoliageView } from '@v12-engine/client/lite-views'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { EditorFoliageStyles, type GameStyleFiles } from '#editor/editor/foliageStyles'
import {
	foliageMetrics,
	foliageOverlayPixels,
	GRASS_STATE_COLORS,
	hidingPatches,
	mapFoliageSource,
	worldFoliageSource
} from '#editor/editor/foliageOverlays'
import { MapEditor } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { EditorPlaying, type PlayingHost } from '#editor/editor/parts/playing'
import { GrassBrush, grassBrushOptions, playedWind, setPlayedWind } from '#editor/editor/playGrass'
import type { EditorTool } from '#editor/editor/tools/types'
import { FoliageStyles } from '#editor/ui/FoliageStyles.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const PLAYER = 1
const ENEMY = 2

const GRASS: CellLayerDef = {
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow', foliage: { flammable: 0.5, regrows: 30 } },
		{ value: 2, name: 'Tall', foliage: { conceals: true, flammable: 1 } }
	]
}
const fixture = fixtureGame()
const game: Rules = { ...fixture, cellLayers: [GRASS], packs: [...fixture.packs!, foliagePack({ layer: 'grass', style: { burns: 5 } })] }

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

function grassMap(size = 32): GameMap {
	const map = createMap({ width: size, depth: size, players: 2, game: game.id })
	const cells = new Uint8Array(size * size)
	// tall grass at 8..13 x 8..13, meadow along the top
	for (let z = 8; z < 14; z++) for (let x = 8; x < 14; x++) cells[z * size + x] = 2
	for (let x = 0; x < size; x++) cells[x] = 1
	map.cells = { grass: cells }
	return map
}

function editorOf(map: GameMap, changed: () => void = () => {}) {
	const doc = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const written = gameFiles()
	const styles = new EditorFoliageStyles({
		doc,
		cellLayers: game.cellLayers!,
		packs: game.packs,
		codeLook: () => ({ height: 1 }),
		gameFiles: written.files,
		changed: () => (changes.mark('map'), changed()),
		selected: () => changes.mark('tool')
	})
	return { doc, styles, changes, ...written }
}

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
		view: { ground: { cellLayers: { grass: foliage({ height: 1 }) } } },
		assetIndex: { all: [], watch: () => () => undefined, refresh: async () => undefined },
		// the look's presets read the game's files (GR9): none here
		files: { read: async () => undefined, watch: () => () => undefined, write: async () => undefined },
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
	return { host, client, said }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const click = (element: Element | null, keys: MouseEventInit = {}) => {
	if (!element) throw new Error('nothing to click')
	element.dispatchEvent(new MouseEvent('click', { bubbles: true, ...keys }))
}
/** Types a number into a field of the group, as a person does: the value, then away from it */
const type = (field: Element | null, value: string) => {
	const input = field?.querySelector('input')
	if (!input) throw new Error('no field')
	input.focus()
	input.value = value
	input.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }))
	input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
	input.blur()
}

describe('a style’s Gameplay group', () => {
	it('shows what the style is to the rules, and writes each field to the map’s definitions, a step each, reset by its dot', async () => {
		const editor = editorOf(grassMap())
		const { doc, styles } = editor
		const { host } = panelOf(editor)
		click(host.querySelector('[data-style-row="grass:2"]'))
		await settle()
		// a fold of its own, folded at first: its bar says whether it hides and burns
		const fold = host.querySelector('[data-look-fold="Gameplay"]')!
		expect(fold.getAttribute('data-state')).toBe('closed')
		expect(fold.querySelector('[data-look-summary]')!.textContent).toBe('hides · burns 5 s · this map')
		click(fold.querySelector('button'))
		await settle()
		const group = host.querySelector('[data-foliage-gameplay="grass:2"]')!
		expect(group).not.toBeNull()
		const field = (name: string) => group.querySelector(`[data-gameplay-field="${name}"]`)!
		const box = (name: string) => field(name).querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"], button')!
		// what it is: hides, as the code says; burns as the pack's base says (5 s), greyed
		expect(field('conceals').querySelector('[data-state="checked"], [aria-checked="true"], :checked')).not.toBeNull()
		expect(field('burns').querySelector('input')!.value).toBe('5')
		// how long it grows back over (GR12's `grows`): 10 s where nothing says
		expect(field('grows').querySelector('input')!.value).toBe('10')
		expect(field('conceals').hasAttribute('data-gameplay-own')).toBe(false)
		// Hides units inside, off: for this map
		click(box('conceals'))
		await settle()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ foliage: { conceals: false } })
		expect(styles.styleRules('grass', 2).conceals).toBe(false)
		expect(doc.steps.undo[0]).toBe('Set hides units inside of Tall')
		expect(host.querySelector('[data-gameplay-field="conceals"]')!.hasAttribute('data-gameplay-own')).toBe(true)
		// slows by half, burns 9 s
		type(host.querySelector('[data-gameplay-field="speed"]'), '50')
		await settle()
		type(host.querySelector('[data-gameplay-field="burns"]'), '9')
		await settle()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ foliage: { conceals: false, speed: 0.5, burns: 9 } })
		expect(doc.steps.undo.slice(0, 2)).toEqual(['Set burns for of Tall', 'Set slows by of Tall'])
		// its dot takes it back: to what the code says
		click(host.querySelector('[data-gameplay-field="conceals"] [data-reset-field]'))
		await settle()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ foliage: { speed: 0.5, burns: 9 } })
		expect(styles.styleRules('grass', 2)).toMatchObject({ conceals: true, speed: 0.5, burns: 9, flammable: 1 })
		expect(doc.steps.undo[0]).toBe('Reset hides units inside of Tall')
		// each a step: undone back to nothing said
		for (let i = 0; i < 4; i++) doc.undo()
		expect(doc.map.definitions).toBeUndefined()
		doc.redo()
		expect(doc.map.definitions?.cellLayers?.grass.values?.[2]).toEqual({ foliage: { conceals: false } })
	})

	it('writes to the game’s data.json for every map, and says never for one that grows back under it', () => {
		const editor = editorOf(grassMap())
		const { styles, data, doc } = editor
		expect(styles.setRule('grass', 1, 'trample', 'crush', 'game').ok).toBe(true)
		expect(data.grass).toEqual({ values: { 1: { foliage: { trample: 'crush' } } } })
		expect(doc.map.definitions).toBeUndefined()
		// the meadow grows back after 30 s in the code: what is under is a number
		expect(styles.ruleUnder('grass', 1, 'regrows', 'map')).toBe(30)
		styles.setRule('grass', 1, 'regrows', false, 'map')
		expect(styles.styleRules('grass', 1).regrows).toBe(false)
		expect(styles.styleRules('grass', 1).trample).toBe('crush')
		// reset where it is written: data.json says nothing of the meadow again
		styles.setRule('grass', 1, 'trample', undefined, 'game')
		expect(data.grass).toBeUndefined()
		doc.undo()
		expect(data.grass).toEqual({ values: { 1: { foliage: { trample: 'crush' } } } })
	})
})

/** A game played here, as much of one as the editor asks of it: its session, debug tools and world */
function playedOf(session: LocalSession): GameClient {
	return {
		session,
		debugTools: { allowed: true },
		state: { debug: true },
		debug: { world: session.world },
		wind: { x: 1, z: 0, strength: 0.5, blowing: true },
		foliage: () => ({ stats: { chunks: 4, chunksDrawn: 2, instances: 400, instancesDrawn: 180, layMs: 0.4, frameMs: 0.02 } })
	} as unknown as GameClient
}

describe('a style changed while the map plays here', () => {
	it('reaches the game at once: a unit in grass that no longer hides is seen by the enemy', async () => {
		const map = grassMap()
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		const session = new LocalSession(world, PLAYER, { debug: true })
		const hidden = world.spawn('soldier', ENEMY, { x: 11, z: 11 })
		const watcher = world.spawn('soldier', PLAYER, { x: 17, z: 11 })
		order(world, [hidden, watcher], { type: 'hold' })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		const sent: PlayerCommand[] = []
		const send = session.send.bind(session)
		session.send = (command: PlayerCommand) => (sent.push(command), send(command))
		let plays: EditorPlaying | undefined
		const editor = editorOf(map, () => plays?.pushEdits())
		const played = playedOf(session)
		plays = new EditorPlaying({
			map,
			played,
			registry: world.registry,
			options: { rules: game },
			doc: editor.doc,
			styles: editor.styles,
			say: () => {},
			changes: { mark: () => {} }
		} as unknown as PlayingHost)
		plays.followEdits()
		// nothing changed since the game was made: nothing sent
		expect(sent).toEqual([])
		editor.styles.setRule('grass', 2, 'conceals', false, 'map')
		expect(sent.map((command) => command.type)).toEqual(['debug.cellStyles'])
		run(world, 0.1)
		expect(foliageAt(world, 'grass', 11, 11)?.style.conceals).toBe(false)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(true)
		// a step of the history undone is pushed too
		editor.doc.undo()
		plays.pushEdits()
		run(world, 0.1)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		// pushed whether map edits are or not, and not again when nothing changed
		plays.pushingEdits = false
		editor.styles.setRule('grass', 2, 'flammable', 0, 'map')
		expect(sent).toHaveLength(3)
		expect(plays.pushStyles()).toBe(0)
		world.dispose()
	})
})

describe('the grass brushes and the wind of Play here', () => {
	it('send the debug commands, a drag a step every half a radius; regrow offered only where it is built', async () => {
		const world = await createWorldFromMap({ map: grassMap(), rules: game, seed: 1 })
		const session = new LocalSession(world, PLAYER, { debug: true })
		const send = vi.spyOn(session, 'send')
		const played = playedOf(session)
		const marks: string[] = []
		const brush = new GrassBrush({
			played,
			plays: { mapShown: false },
			canvas: document.createElement('canvas'),
			say: () => {},
			changes: { mark: (part) => marks.push(part) }
		})
		expect(brush.at({ x: 3, z: 0.5 })).toBe(false)
		brush.arm({ act: 'ignite', layer: 'grass', radius: 2 })
		expect(brush.at({ x: 3, z: 0.5 })).toBe(true)
		expect(send.mock.calls[0][0]).toMatchObject({ type: 'debug.foliage', act: 'ignite', layer: 'grass', point: { x: 3, z: 0.5 }, radius: 2 })
		run(world, 0.1)
		expect(foliageAt(world, 'grass', 3, 0.5)?.burning).toBe(true)
		brush.arm(undefined)
		expect(brush.at({ x: 3, z: 0.5 })).toBe(false)
		expect(marks).toContain('play')
		// the map shown in the game's place: the brush does nothing on it
		const shown = new GrassBrush({
			played,
			plays: { mapShown: true },
			canvas: document.createElement('canvas'),
			say: () => {},
			changes: { mark: () => {} }
		})
		shown.arm({ act: 'cut', layer: 'grass', radius: 1 })
		expect(shown.at({ x: 3, z: 0.5 })).toBe(false)
		shown.arm(undefined)
		// every brush offered, regrow among them (GR12)
		expect(grassBrushOptions(played, 'grass').map((each) => each.act)).toEqual(['ignite', 'extinguish', 'cut', 'regrow'])
		// the wind
		expect(playedWind(played)).toEqual({ strength: 0.5, around: 90 })
		expect(setPlayedWind({ played }, { strength: 0.8, around: 180 })).toBe(true)
		expect(send.mock.calls.at(-1)![0]).toMatchObject({ type: 'debug.wind', strength: 0.8, around: 180 })
		expect(setPlayedWind({ played: undefined }, { strength: 1 })).toBe(false)
		world.dispose()
	})
})

describe('the overlays of the grass', () => {
	it('colour each cell by its state and outline each patch that hides, with what they found', () => {
		const width = 8
		const cells = new Uint8Array(64)
		const states = new Uint8Array(64)
		// two patches of tall grass apart, a meadow cell burning, one cut, one burnt
		for (const c of [0, 1, 8, 9, 6, 7]) cells[c] = 2
		for (const c of [32, 33, 34]) cells[c] = 1
		states[32] = FOLIAGE_STATE.burning
		states[33] = FOLIAGE_STATE.cut
		states[34] = FOLIAGE_STATE.burnt
		// a tall cell burnt hides nobody
		states[7] = FOLIAGE_STATE.burnt
		const conceals = new Uint8Array(256)
		conceals[2] = 1
		const layer = { id: 'grass', cells, states, conceals }
		const patches = hidingPatches(width, 8, layer)
		expect(patches.next).toBe(2)
		expect(patches.of[0]).toBe(patches.of[9])
		expect(patches.of[6]).not.toBe(patches.of[0])
		expect(patches.of[7]).toBe(0)
		const { pixels, counts } = foliageOverlayPixels(new Set(['grassState', 'hiding']), { width, depth: 8, layers: [layer] })
		expect(counts).toEqual({ burning: 1, burnt: 2, cut: 1, flattened: 0, growing: 0, patches: 2, hiding: 5 })
		expect([...pixels.slice(32 * 4, 32 * 4 + 3)]).toEqual([...GRASS_STATE_COLORS.burning])
		expect([...pixels.slice(34 * 4, 34 * 4 + 3)]).toEqual([...GRASS_STATE_COLORS.burnt])
		// a patch's cells are its edge here (two by two): strong
		expect(pixels[0 * 4 + 3]).toBe(230)
		// nothing where nothing is
		expect(pixels[20 * 4 + 3]).toBe(0)
		// the state alone: no patches
		expect(foliageOverlayPixels(new Set(['grassState']), { width, depth: 8, layers: [layer] }).counts.patches).toBe(0)
	})

	it('read the map as edited, and the world of the game played here as it plays', async () => {
		const map = grassMap()
		const editor = editorOf(map)
		const source = mapFoliageSource(editor.doc, editor.styles)
		expect(source.layers.map((layer) => layer.id)).toEqual(['grass'])
		expect(foliageOverlayPixels(new Set(['hiding']), source).counts).toMatchObject({ patches: 1, hiding: 36 })
		// the map's own say: tall grass hides nobody on it
		editor.styles.setRule('grass', 2, 'conceals', false, 'map')
		expect(foliageOverlayPixels(new Set(['hiding']), mapFoliageSource(editor.doc, editor.styles)).counts.patches).toBe(0)
		const world = await createWorldFromMap({ map: grassMap(), rules: game, seed: 1 })
		setFoliage(world, 'grass', [0], 1)
		world.setCells(foliageStateLayer('grass'), [1, 2], FOLIAGE_STATE.burning)
		expect(foliageOverlayPixels(new Set(['grassState', 'hiding']), worldFoliageSource(world)).counts).toMatchObject({ burning: 2, patches: 1 })
		world.dispose()
	})
})

describe('Metrics of the grass', () => {
	it('gives a row a layer drawn as grass: of the game played here, else of the editor’s view, and the cells burning', async () => {
		const map = grassMap()
		const editor = editorOf(map)
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		world.setCells(foliageStateLayer('grass'), [0, 1, 2], FOLIAGE_STATE.burning)
		const played = playedOf(new LocalSession(world, PLAYER, { debug: true }))
		const rows = foliageMetrics({
			played,
			plays: { mapShown: false },
			doc: editor.doc,
			styles: editor.styles,
			drawing: { cellLayers: { of: () => [] } }
		})
		expect(rows).toEqual([{ layer: 'grass', chunks: 4, chunksDrawn: 2, instances: 400, instancesDrawn: 180, layMs: 0.4, frameMs: 0.02, burning: 3 }])
		// the map shown: the editor's view, which draws nothing of grass here
		expect(
			foliageMetrics({ played, plays: { mapShown: true }, doc: editor.doc, styles: editor.styles, drawing: { cellLayers: { of: () => [] } } })
		).toEqual([])
		const part = Object.create(FoliageView.prototype) as FoliageView
		Object.defineProperty(part, 'stats', { value: { chunks: 1, chunksDrawn: 1, instances: 10, instancesDrawn: 10, layMs: 1, frameMs: 0.1 } })
		const own = foliageMetrics({ plays: { mapShown: false }, doc: editor.doc, styles: editor.styles, drawing: { cellLayers: { of: () => [part] } } })
		expect(own).toEqual([{ layer: 'grass', chunks: 1, chunksDrawn: 1, instances: 10, instancesDrawn: 10, layMs: 1, frameMs: 0.1, burning: 0 }])
		world.dispose()
	})
})
