/**
 * The Grass and bushes fold's colours with how much of them is seen (RGBA pickers) and its Preview group: an alpha typed
 * beside a colour's hex writes `[r, g, b, a]` to this map's look or the game's file, back to `[r, g, b]` once whole,
 * slider-like steps of one field one step of the history, given back by its reset; the glow of fire has none. The
 * previews' buttons ask the editor's view (`editor.screen.foliage`) and nothing else: the map, its history and the
 * game's files stay as they were, and all is put back as the fold goes and as another style is picked
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createSignal, Show } from 'solid-js'
import { type CellLayerDef, createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { type CellLayerFileEntry, foliage, type FoliageLook, type MapBushes } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { EditorFoliageStyles } from '#editor/editor/foliageStyles'
import { MapEditor } from '#editor/editor/MapEditor'
import type { PanelClient } from '#editor/editor/panels'
import { CellLayerLookSection } from '#editor/ui/CellLayerLook.tsx'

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
const CODE: FoliageLook = { height: 1.2, density: 3 }

const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
async function until<T>(found: () => T | null | undefined | false, ms = 2000): Promise<T> {
	const end = Date.now() + ms
	for (;;) {
		const value = found()
		if (value) return value
		if (Date.now() > end) throw new Error('not found in time')
		await settle(10)
	}
}
const click = (element: Element | null) => {
	if (!element) throw new Error('nothing to click')
	element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

/** The previews the view would play: what each button asked, and what it says runs now */
function fakePreviews() {
	const asked: string[] = []
	let now: { kind: string; layer: string } | undefined
	const listeners = new Set<() => void>()
	const set = (kind: string | undefined) => {
		now = kind ? { kind, layer: 'grass' } : undefined
		for (const each of listeners) each()
	}
	const area = { layer: 'grass', cells: [9], middle: { x: 1.5, z: 1.5 }, reach: 1 }
	return {
		asked,
		foliage: {
			get now() {
				return now
			},
			onChange: (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)),
			area: (layer: string, style?: number) => (asked.push(`area ${layer} ${style ?? '-'}`), area),
			walk: () => (asked.push('walk'), set('walk')),
			pointer: () => (asked.push('pointer'), set('pointer')),
			fire: () => (asked.push('fire'), set('fire'), true),
			ruin: (_: unknown, how: string) => (asked.push(how), set(how)),
			gust: () => asked.push('gust'),
			away: (_: string, level: string) => (asked.push(level), set(level)),
			stop: () => (asked.push('stop'), set(undefined))
		}
	}
}

function panel(options: { target?: 'map' | 'game' } = {}) {
	const map = createMap({ width: 8, depth: 8, game: game.id })
	const doc = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const styles = new EditorFoliageStyles({ doc, cellLayers: game.cellLayers!, codeLook: () => CODE, changed: () => changes.mark('map') })
	const files: Record<string, string> = {}
	const previews = fakePreviews()
	let file: Record<string, CellLayerFileEntry | false> = {}
	const fileWrites: { entry: unknown; name: string; merge?: string }[] = []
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
		screen: { windShown: undefined, showWind: () => undefined, foliage: previews.foliage },
		files: {
			read: async (path: string) => files[path],
			watch: () => () => undefined,
			write: async (path: string, text: string) => void (files[path] = text)
		},
		history: { step: (step: { name: string; do: () => void }) => doc.step({ ...step, undo: () => undefined }) },
		edit: (action: (doc: MapEditor) => void, name?: string) => {
			if (name) doc.run(name, () => action(doc))
			else action(doc)
			changes.mark('map')
		}
	} as unknown as PanelClient
	const cells = {
		file: () => file,
		error: () => undefined,
		write: (layer: string, entry: CellLayerFileEntry | false | undefined, name: string, merge?: string) => {
			fileWrites.push({ entry, name, merge })
			file = { ...file, [layer]: entry as CellLayerFileEntry }
		}
	}
	const host = document.createElement('div')
	document.body.append(host)
	const [style, setStyle] = createSignal<number | undefined>(undefined)
	const [shown, setShown] = createSignal(true)
	undo.push(
		render(
			host,
			() => (
				<Show when={shown()}>
					<CellLayerLookSection client={client} layer='grass' name='Grass' cells={cells as never} style={style()} target={options.target} />
				</Show>
			),
			{}
		)
	)
	const bushes = () => doc.map.environment?.bushes?.grass as MapBushes | undefined
	const field = (key: string) => host.querySelector<HTMLElement>(`[data-look-field="${key}"]`)
	const openFold = async (title: string) => {
		const fold = await until(() => host.querySelector(`[data-look-fold="${title}"]`))
		if (fold.getAttribute('data-state') !== 'open') click(fold.querySelector('button'))
		await settle()
	}
	const openMore = async (title: string) => {
		await openFold(title)
		const more = await until(() => host.querySelector(`[data-look-more="${title}"]`))
		if (more.getAttribute('data-state') !== 'open') click(more.querySelector('button'))
		await settle()
	}
	/** A colour's alpha typed and committed */
	const typeAlpha = async (key: string, alpha: string) => {
		const input = await until(() => field(key)?.querySelector<HTMLInputElement>('[data-color-alpha-input]'))
		input.value = alpha
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await settle(20)
	}
	return { doc, host, bushes, field, openFold, openMore, typeAlpha, previews, files, fileWrites, file: () => file, setStyle, setShown }
}

describe('colours with how much of them is seen (RGBA)', () => {
	it('writes the tips’ alpha to this map’s look, back to [r, g, b] once whole, one step of the history for steps of one field', async () => {
		const { doc, bushes, typeAlpha, field } = panel()
		await typeAlpha('colors.tip', '0.4')
		expect(bushes()?.colors?.tip).toEqual([0.55, 0.72, 0.28, 0.4])
		const steps = doc.history.names.undo.length
		await typeAlpha('colors.tip', '0.3')
		expect(bushes()?.colors?.tip).toEqual([0.55, 0.72, 0.28, 0.3])
		// a second change of the same field merges into the step before
		expect(doc.history.names.undo.length).toBe(steps)
		// whole again: said as a colour always was
		await typeAlpha('colors.tip', '1')
		expect(bushes()?.colors?.tip).toEqual([0.55, 0.72, 0.28])
		// the reset gives the field back to the game's
		await typeAlpha('colors.foot', '0.5')
		expect(bushes()?.colors?.foot?.[3]).toBe(0.5)
		click(field('colors.foot')!.querySelector('[data-look-reset="colors.foot"]'))
		await settle()
		expect(bushes()?.colors?.foot).toBeUndefined()
	})

	it('writes the alpha to the game’s cellLayers.json where every map is set; tint, crushed and burnt take one, the fire’s glow none', async () => {
		const { typeAlpha, file, openFold, openMore, field } = panel({ target: 'game' })
		await typeAlpha('colors.tint', '0.6')
		expect((file().grass as MapBushes).colors?.tint).toEqual([1, 1, 1, 0.6])
		await openFold('Ruined')
		await typeAlpha('ruined.burnt', '0.25')
		expect((file().grass as MapBushes).ruined?.burnt?.[3]).toBe(0.25)
		expect(field('ruined.crushed')!.querySelector('[data-color-alpha-input]')).not.toBeNull()
		await openMore('Colour')
		expect(field('colors.patches.to') ?? field('colors.patches')).not.toBeNull()
		await openFold('Fire')
		const glow = await until(() => field('fire.color'))
		expect(glow.querySelector('[data-color-alpha-input]')).toBeNull()
		expect(glow.querySelector('[data-colour-alpha]')).toBeNull()
	})
})

describe('the Preview group', () => {
	it('asks the editor’s view for each preview, and Restore puts it back; nothing of the map, its history or the files changes', async () => {
		const { doc, host, openFold, previews, files, fileWrites, bushes } = panel()
		const before = {
			map: JSON.stringify(doc.map.environment ?? null),
			cells: JSON.stringify(doc.map.cells ?? null),
			steps: doc.history.names.undo.length
		}
		await openFold('Preview')
		const press = async (kind: string) => {
			click(await until(() => host.querySelector(`[data-look-preview="${kind}"]`)))
			await settle()
		}
		await press('walk')
		await press('fire')
		await press('cut')
		await press('grow')
		await press('gust')
		await press('far')
		expect(previews.asked.filter((each) => !each.startsWith('area'))).toEqual(['walk', 'fire', 'cut', 'grow', 'gust', 'far'])
		// over the layer's patch (no style picked)
		expect(previews.asked).toContain('area grass -')
		// the one running shown pressed; Restore puts it back
		expect(host.querySelector('[data-look-preview="far"]')!.getAttribute('aria-pressed')).toBe('true')
		click(await until(() => host.querySelector('[data-look-preview-stop]')))
		await settle()
		expect(previews.asked.at(-1)).toBe('stop')
		expect(host.querySelector('[data-look-preview-stop]')).toBeNull()
		// a second press of the one running stops it
		await press('walk')
		await press('walk')
		expect(previews.asked.slice(-2)).toEqual(['walk', 'stop'])
		// nothing written anywhere
		expect({
			map: JSON.stringify(doc.map.environment ?? null),
			cells: JSON.stringify(doc.map.cells ?? null),
			steps: doc.history.names.undo.length
		}).toEqual(before)
		expect(files).toEqual({})
		expect(fileWrites).toEqual([])
		expect(bushes()).toBeUndefined()
	})

	it('puts back what plays as another style is picked and as the fold goes', async () => {
		const { host, openFold, previews, setStyle, setShown } = panel()
		await openFold('Preview')
		click(await until(() => host.querySelector('[data-look-preview="fire"]')))
		await settle()
		setStyle(2)
		await settle()
		expect(previews.asked.at(-1)).toBe('stop')
		await openFold('Preview')
		click(await until(() => host.querySelector('[data-look-preview="cut"]')))
		await settle()
		// the style's own patch asked for
		expect(previews.asked).toContain('area grass 2')
		setShown(false)
		await until(() => previews.asked.at(-1) === 'stop')
	})
})
