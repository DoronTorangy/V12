/**
 * The Grass and bushes section made calm (GR23): every group a fold remembered, Drawn as, Size and Colour open at first;
 * each fold's bar says what is set in it, and a dot where a style says some of it of its own; the rows wanted less often
 * under each group's More; a box that shows only the rows the words typed are in; Collapse all and Expand all; Presets,
 * a style's Styles list and its Gameplay folds of their own
 */
import { afterEach, describe, expect, it } from 'vitest'
import { type CellLayerDef, createMap, createRegistry, type GameMap, type Rules } from '@v12-engine/engine'
import { type CellLayerFileEntry, foliage, type FoliageLook, type KeptStorage, type MapBushes } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { foldMemory } from '#editor/editor/foldMemory'
import { EditorFoliageStyles } from '#editor/editor/foliageStyles'
import { MapEditor } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { CellLayerLookSection } from '#editor/ui/CellLayerLook.tsx'
import { FoliageStyles } from '#editor/ui/FoliageStyles.tsx'
import { FoldMemoryContext } from '#editor/ui/rows.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const GRASS: CellLayerDef = {
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow' },
		{ value: 2, name: 'Tall' }
	]
}
const game: Rules = { id: 'grassy', name: 'Grassy', units: [], abilities: [], cellLayers: [GRASS] }
/** The game's code's look: the tall style taller, its wind its own */
const CODE: FoliageLook = { height: 1.2, density: 3, wind: { sway: 0.8 }, styles: { 2: { height: 2.2 } } }

const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
/** A few frames: the search runs again a frame after what it holds is drawn anew (a fold opened, then its More) */
const frames = async (count = 4) => {
	for (let i = 0; i < count; i++) {
		await new Promise((resolve) => requestAnimationFrame(resolve))
		await settle()
	}
}
const click = (element: Element | null) => {
	if (!element) throw new Error('nothing to click')
	element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

/** A storage over a table of its own: a later drawing over the same table is a later session */
const storageOver = (table: Map<string, string>): KeptStorage =>
	({
		read: (name: string) => table.get(name) ?? null,
		keep: (name: string, text: string | null) => void (text === null ? table.delete(name) : table.set(name, text))
	}) as unknown as KeptStorage

/** The section of the layer (or a style of it), in a fake of the editor's panels, its folds remembered in `table` */
function section(options: { map?: GameMap; style?: number; table?: Map<string, string> } = {}) {
	const map = options.map ?? createMap({ width: 8, depth: 8, game: game.id })
	const doc = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const styles = new EditorFoliageStyles({ doc, cellLayers: game.cellLayers!, codeLook: () => CODE, changed: () => changes.mark('map') })
	const client = {
		changes,
		styles,
		tool: { picked: { kind: 'select' }, brush: {} },
		get map() {
			return doc.map
		},
		view: { ground: { cellLayers: { grass: foliage(CODE) } } },
		assetIndex: { all: [], watch: () => () => undefined, refresh: async () => undefined },
		say: () => undefined,
		said: <T,>(result: T) => result,
		screen: { windShown: undefined, showWind: () => undefined },
		files: { read: async () => undefined, watch: () => () => undefined, write: async () => undefined },
		history: { step: (step: { name: string; do: () => void }) => doc.step({ ...step, undo: () => undefined }) },
		edit: (action: (doc: MapEditor) => void, name?: string) => {
			if (name) doc.run(name, () => action(doc))
			else action(doc)
			changes.mark('map')
		}
	} as unknown as PanelClient
	const cells = { file: () => ({}), error: () => undefined, write: () => undefined }
	const memory = foldMemory({ game: 'grassy', runtime: { storage: storageOver(options.table ?? new Map()) } } as Parameters<typeof foldMemory>[0])
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => (
				<FoldMemoryContext.Provider value={memory}>
					<CellLayerLookSection client={client} layer='grass' name='Grass' cells={cells as never} style={options.style} />
				</FoldMemoryContext.Provider>
			),
			{}
		)
	)
	const fold = (title: string) => host.querySelector<HTMLElement>(`[data-look-fold="${title}"]`)
	const isOpen = (title: string) => fold(title)?.getAttribute('data-state') === 'open'
	const more = (title: string) => host.querySelector<HTMLElement>(`[data-look-more="${title}"]`)
	const summary = (title: string) => fold(title)?.querySelector('[data-look-summary]')?.textContent ?? ''
	const field = (key: string) => host.querySelector<HTMLElement>(`[data-look-field="${key}"]`)
	/** Whether a row shows: drawn, and not left out by the search */
	const shows = (key: string) => {
		const row = field(key)
		return !!row && !row.closest('[data-filtered-out]') && !row.querySelector('.field-row[data-filtered-out]')
	}
	const toggle = async (element: Element | null) => {
		click(element?.querySelector('button') ?? null)
		await settle()
	}
	return { host, doc, memory, fold, isOpen, more, summary, field, shows, toggle }
}

describe('the Grass and bushes section, calm at first', () => {
	it('opens Drawn as, Size and Colour alone, Presets a fold of its own, and remembers what is opened or folded', async () => {
		const table = new Map<string, string>()
		const first = section({ table })
		await settle()
		const titles = [...first.host.querySelectorAll('[data-look-fold]')].map((each) => each.getAttribute('data-look-fold'))
		expect(titles[0]).toBe('Presets')
		expect(titles.filter((title) => first.isOpen(title!))).toEqual(['Drawn as', 'Size', 'Colour'])
		// what is folded is not drawn: the rows of Wind come with its fold
		expect(first.field('wind.sway')).toBeNull()
		await first.toggle(first.fold('Wind'))
		await first.toggle(first.fold('Colour'))
		// (written down a moment after)
		await settle(400)
		expect(first.isOpen('Wind')).toBe(true)
		expect(first.field('wind.sway')).not.toBeNull()
		expect(first.memory.get('Grass and bushes › Wind')).toBe(true)
		expect(first.memory.get('Grass and bushes › Colour')).toBe(false)
		// drawn again over the same memory: as it was left
		undo.pop()!()
		document.body.replaceChildren()
		const again = section({ table })
		await settle()
		expect(again.isOpen('Wind')).toBe(true)
		expect(again.isOpen('Colour')).toBe(false)
		expect(again.isOpen('Size')).toBe(true)
	})

	it('says in each fold’s bar what is set in it', async () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		map.environment = {
			bushes: {
				grass: {
					shape: { kind: 'blade', blades: 7, width: 0.12 },
					density: 5,
					placing: { clump: { amount: 0.4 } },
					walked: false,
					levels: { mid: 30, far: 60 },
					fire: false,
					colors: { foot: [0, 1, 0], tip: [1, 0, 0] }
				} as MapBushes
			}
		}
		const { summary, fold } = section({ map })
		await settle()
		expect(summary('Drawn as')).toBe('Tall grass')
		expect(summary('Shape')).toBe('Blades · 7 · 0.12 wide')
		expect(summary('Size')).toBe('1.2 tall · 80–125%')
		expect(summary('Placing')).toBe('5 a cell · clumps 40%')
		expect(summary('Wind')).toBe('sway 80% · stiff 40%')
		expect(summary('Walked on')).toBe('off')
		expect(summary('Distance')).toBe('fewer from 30 · fewest from 60')
		expect(summary('Fire')).toBe('off')
		expect(summary('Sound and leaves')).toBe('rustle')
		// the colours, a swatch each
		const swatches = [...fold('Colour')!.querySelectorAll<HTMLElement>('[data-look-swatch]')]
		expect(swatches.map((each) => each.getAttribute('data-look-swatch'))).toEqual(['Foot', 'Tips', 'Tint'])
		expect(swatches[0].style.background).toContain('0, 255, 0')
	})

	it('puts a dot on the folds whose fields a style says of its own, none on the layer’s', async () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		map.environment = { bushes: { grass: { wind: { stiffness: 0.9 }, styles: { 2: { colors: { tint: [1, 0.5, 0.5] } } } } } }
		const style = section({ map, style: 2 })
		await settle()
		const dotted = [...style.host.querySelectorAll('[data-look-fold]')]
			.filter((each) => each.querySelector('[data-look-overrides]'))
			.map((each) => each.getAttribute('data-look-fold'))
		// its own colours (the map's), its own size (the code's height)
		expect(dotted).toEqual(['Size', 'Colour'])
		document.body.replaceChildren()
		const layer = section({ map })
		await settle()
		expect(layer.host.querySelector('[data-look-overrides]')).toBeNull()
	})

	it('keeps the rows wanted less often under each group’s More, every field still reachable', async () => {
		const { more, field, toggle, memory, isOpen, fold } = section()
		await settle()
		expect(isOpen('Colour')).toBe(true)
		// the common colours shown; the rest folded under More
		expect(field('colors.foot')).not.toBeNull()
		expect(field('colors.tint')).not.toBeNull()
		expect(field('colors.vary')).toBeNull()
		expect(more('Colour')!.getAttribute('data-state')).toBe('closed')
		await toggle(more('Colour'))
		for (const key of ['colors.vary', 'colors.hue', 'colors.saturation', 'colors.patches', 'colors.ground', 'colors.dry', 'colors.stops'])
			expect(field(key), key).not.toBeNull()
		expect(memory.get('Grass and bushes › Colour › More')).toBe(true)
		// every group has its More (of tall grass)
		for (const title of ['Shape', 'Rotation', 'Placing', 'Wind', 'Walked on', 'Light', 'Distance', 'Ruined', 'Fire', 'Sound and leaves']) {
			await toggle(fold(title))
			expect(more(title), title).not.toBeNull()
		}
	})

	it('shows only the rows the words typed are in, their folds opened, and all again once emptied', async () => {
		const { host, shows, isOpen } = section()
		await settle()
		const box = host.querySelector<HTMLInputElement>('[data-look-filter]')!
		box.value = 'flutter'
		box.dispatchEvent(new InputEvent('input', { bubbles: true }))
		await frames()
		// Wind and its More opened while searched; the rest left out
		expect(isOpen('Wind')).toBe(true)
		expect(shows('wind.flutter')).toBe(true)
		expect(shows('wind.sway')).toBe(false)
		expect(shows('colors.foot')).toBe(false)
		expect(host.querySelector('[data-look-fold="Colour"]')!.hasAttribute('data-filtered-out')).toBe(true)
		// the fold's bar stays with the row it shows
		expect(host.querySelector('[data-look-fold="Wind"] [data-part="trigger"]')!.hasAttribute('data-filtered-out')).toBe(false)
		box.value = ''
		box.dispatchEvent(new InputEvent('input', { bubbles: true }))
		await frames()
		expect(isOpen('Wind')).toBe(false)
		expect(shows('colors.foot')).toBe(true)
		expect(host.querySelector('[data-filtered-out]')).toBeNull()
	})

	it('folds every group with Collapse all, and opens every one and its More with Expand all, remembered', async () => {
		const { host, isOpen, more, memory } = section()
		await settle()
		click(host.querySelector('[data-look-expand-all]'))
		await settle()
		await settle()
		const titles = [...host.querySelectorAll('[data-look-fold]')].map((each) => each.getAttribute('data-look-fold')!)
		for (const title of titles) expect(isOpen(title), title).toBe(true)
		expect(more('Wind')!.getAttribute('data-state')).toBe('open')
		expect(memory.get('Grass and bushes › Wind › More')).toBe(true)
		click(host.querySelector('[data-look-collapse-all]'))
		await settle()
		for (const title of titles) expect(isOpen(title), title).toBe(false)
		expect(memory.get('Grass and bushes › Colour')).toBe(false)
		expect(memory.get('Grass and bushes › Colour › More')).toBe(false)
	})
})

describe('the Styles list and a style’s Gameplay', () => {
	it('are folds of their own: the list open with how many styles, the rules folded', async () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		const doc = new MapEditor(map, createRegistry(game))
		const changes = new EditorChanges()
		const styles = new EditorFoliageStyles({ doc, cellLayers: game.cellLayers!, codeLook: () => CODE, changed: () => changes.mark('map') })
		const client = {
			changes,
			styles,
			tool: { picked: { kind: 'select' }, brush: {} },
			get map() {
				return doc.map
			},
			view: { ground: { cellLayers: { grass: foliage(CODE) } } },
			assetIndex: { all: [], watch: () => () => undefined, refresh: async () => undefined },
			files: { read: async () => undefined, watch: () => () => undefined, write: async () => undefined },
			setTool: () => undefined,
			said: <T,>(result: T) => result,
			say: () => undefined,
			edit: () => undefined
		} as unknown as PanelClient
		const host = document.createElement('div')
		document.body.append(host)
		const cells = { file: () => ({}) as Record<string, CellLayerFileEntry>, error: () => undefined, write: () => undefined }
		undo.push(render(host, () => <FoliageStyles client={client} layer={GRASS} cells={cells as never} />, {}))
		await settle()
		const list = host.querySelector('[data-look-fold="Styles"]')!
		expect(list.getAttribute('data-state')).toBe('open')
		expect(list.querySelector('[data-look-summary]')!.textContent).toBe('2 styles')
		click(host.querySelector('[data-style-row="grass:1"]'))
		await settle()
		const gameplay = host.querySelector('[data-look-fold="Gameplay"]')!
		expect(gameplay.getAttribute('data-state')).toBe('closed')
		expect(host.querySelector('[data-foliage-gameplay]')).toBeNull()
		click(gameplay.querySelector('button'))
		await settle()
		expect(host.querySelector('[data-foliage-gameplay="grass:1"]')).not.toBeNull()
		// the list folded away: its rows go with it
		click(list.querySelector('button'))
		await settle()
		expect(host.querySelector('[data-style-row]')).toBeNull()
	})
})
