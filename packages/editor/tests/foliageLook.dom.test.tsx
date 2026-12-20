/**
 * The Terrain panel's Grass and bushes fold: every field of a look of grass in folding groups, for the layer and for a
 * style, this map and every map. A style's field it does not set shows the layer's greyed, Its own sets it and As the
 * layer gives it back; a layer's field set here goes back to the game's; what is written is said by its groups, an
 * entry of old flat names said again by them as it is next changed, nothing lost; a slider's steps one step of the
 * history; presets picked and saved, a look copied and pasted, the seed's dice and Randomize
 */
import { afterEach, describe, expect, it } from 'vitest'
import { type CellLayerDef, createMap, createRegistry, type GameMap, type Rules } from '@v12-engine/engine'
import { type CellLayerFileEntry, foliage, type FoliageLook, layFoliageLook, type MapBushes, readMapBushes } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { EditorFoliageStyles } from '#editor/editor/foliageStyles'
import {
	FOLIAGE_PRESETS,
	FOLIAGE_PRESETS_FILE,
	LOOK_TAKES,
	lookEntryOf,
	randomLook,
	readFoliagePresets,
	regrouped,
	setMapBushes,
	withLook,
	withLookField,
	withLookOver
} from '#editor/editor/foliageLook'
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
/** The game's code's look of the grass: the tall style taller */
const CODE: FoliageLook = { height: 1.2, density: 3, wind: { sway: 0.8 }, styles: { 2: { height: 2.2 } } }

/** An entry as one written before the groups says it: every old flat field, a style the same */
const OLD: MapBushes = {
	color: [0.1, 0.3, 0.1],
	tip: [0.5, 0.7, 0.2],
	size: [0.7, 1.4],
	sway: 1.5,
	tilt: 9,
	far: { from: 30, to: 60, keep: 0.4 },
	shake: { strength: 0.5, radius: 2, who: 'friends' },
	height: 1.6,
	seeThrough: false,
	styles: { 2: { color: [0.6, 0.5, 0.2], sway: 0.4 } }
}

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

/** A map of the grass, its editor, a fake of the editor's panels around it, and the game's files written */
function panel(options: { map?: GameMap; style?: number; target?: 'map' | 'game'; file?: Record<string, CellLayerFileEntry | false> } = {}) {
	const map = options.map ?? createMap({ width: 8, depth: 8, game: game.id })
	const doc = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const styles = new EditorFoliageStyles({ doc, cellLayers: game.cellLayers!, codeLook: () => CODE, changed: () => changes.mark('map') })
	const files: Record<string, string> = {}
	const said: string[] = []
	const winds: unknown[] = []
	let file = options.file ?? {}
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
		say: (text: string) => said.push(text),
		said: <T,>(result: T) => result,
		screen: {
			windShown: undefined as unknown,
			showWind(wind: unknown) {
				this.windShown = wind
				winds.push(wind)
			}
		},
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
			changes.mark('files')
		}
	}
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			() => <CellLayerLookSection client={client} layer='grass' name='Grass' cells={cells as never} style={options.style} target={options.target} />,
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
	/** A group opened, and what it holds under More */
	const openMore = async (title: string) => {
		await openFold(title)
		const more = await until(() => host.querySelector(`[data-look-more="${title}"]`))
		if (more.getAttribute('data-state') !== 'open') click(more.querySelector('button'))
		await settle()
	}
	const press = async (key: string, times = 1) => {
		const thumb = field(key)!.querySelector<HTMLElement>('[data-part=thumb]')!
		thumb.focus()
		for (let i = 0; i < times; i++) {
			thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
			await settle(20)
		}
	}
	return { doc, host, bushes, field, openFold, openMore, press, said, files, winds, fileWrites, file: () => file }
}

describe('a look written by its groups', () => {
	it('says an entry of old flat fields again by its groups, every field kept, as one field is changed', () => {
		const next = withLookField(OLD, ['wind', 'stiffness'], 0.6)
		expect(next).toEqual({
			colors: { foot: [0.1, 0.3, 0.1], tip: [0.5, 0.7, 0.2] },
			sizes: { each: [0.7, 1.4] },
			wind: { sway: 1.5, stiffness: 0.6 },
			rotation: { lean: 9 },
			levels: { mid: 30, far: 60, farKeeps: 0.4 },
			// the maps' reader takes no `walked` yet: said as `shake`
			...(LOOK_TAKES.walked ? { walked: { bend: 0.5, radius: 2, who: 'friends' } } : { shake: { strength: 0.5, radius: 2, who: 'friends' } }),
			height: 1.6,
			seeThrough: false,
			styles: { 2: { colors: { foot: [0.6, 0.5, 0.2] }, wind: { sway: 0.4 } } }
		})
		// read by the maps' reader, and drawn as the old one was but for the field changed
		expect(readMapBushes(next, 'next')).toEqual(next)
		const drawn = layFoliageLook(CODE, next) as Record<string, unknown>
		const was = layFoliageLook(CODE, OLD) as Record<string, unknown>
		expect({ ...drawn, wind: { ...(drawn.wind as object), stiffness: undefined } }).toEqual({
			...was,
			wind: { ...(was.wind as object), stiffness: undefined }
		})
		expect(regrouped(OLD)).toEqual(withLookField(OLD, ['wind', 'stiffness'], undefined))
	})

	it('says what is drawn and whether models cast shadows, now that the maps\u2019 reader takes them: a style of models among grass kept', () => {
		expect(LOOK_TAKES.shadow).toBe(true)
		expect(LOOK_TAKES.draw).toBe(true)
		const entry = withLookField(withLookField({}, ['shadow'], 'near'), ['draw'], 'models')
		expect(entry).toEqual({ shadow: 'near', draw: 'models' })
		expect(readMapBushes(entry, 'entry')).toEqual(entry)
	})

	it('takes a field out, and its group with its last; turns a group turned off on with the field set', () => {
		const entry = withLookField({ wind: { sway: 1 }, sizes: { each: [1, 2], width: [1, 1.2] } }, ['wind', 'sway'], undefined)
		expect(entry).toEqual({ sizes: { each: [1, 2], width: [1, 1.2] } })
		expect(withLookField(entry, ['sizes', 'width'], undefined)).toEqual({ sizes: { each: [1, 2] } })
		expect(withLookField({ shake: false }, ['walked', 'radius'], 3)).toEqual(LOOK_TAKES.walked ? { walked: { radius: 3 } } : { shake: { radius: 3 } })
	})

	it('puts a preset or a pasted look in the place of the entry’s own, its models and styles kept; lays Randomize over it', () => {
		const entry: MapBushes = { models: [{ src: 'forest/bush.glb' }], density: 1, colors: { tint: [1, 0, 0] }, styles: { 2: { tip: [1, 1, 1] } } }
		const put = withLook(entry, FOLIAGE_PRESETS['Dry grass']!)
		expect(put).toMatchObject({
			...FOLIAGE_PRESETS['Dry grass'],
			models: [{ src: 'forest/bush.glb' }],
			styles: { 2: { colors: { tip: [1, 1, 1] } } }
		})
		expect(put.colors?.tint).toBeUndefined()
		// every preset is a look the maps' reader takes
		for (const [name, look] of Object.entries(FOLIAGE_PRESETS)) expect(() => readMapBushes(look, name)).not.toThrow()
		// made up at random: within its ranges, the same for the same rolls, and laid over what is there
		let n = 0
		const rolls = () => ((n = (n * 9301 + 49297) % 233280), n / 233280)
		const random = randomLook(rolls)
		expect(() => readMapBushes(random, 'random')).not.toThrow()
		expect(random.height).toBeGreaterThanOrEqual(0.6)
		expect(random.height).toBeLessThanOrEqual(2.2)
		const over = withLookOver({ seeThrough: false, colors: { tint: [1, 0, 0] } }, random)
		expect(over).toMatchObject({ seeThrough: false, colors: { tint: [1, 0, 0], foot: random.colors!.foot } })
	})

	it('copies every field of a style’s groups into a new one (Duplicate, Its own settings)', () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		const grouped: MapBushes = {
			shape: { kind: 'blade', blades: 7, segments: [4, 2, 1] },
			sizes: { each: [0.5, 1.5], noise: { amount: 0.4, scale: 12 } },
			rotation: { yaw: [0, 90], leanTo: 'wind' },
			colors: { foot: [0.2, 0.2, 0.1], patches: { amount: 0.3, to: [0.7, 0.6, 0.3] }, hue: 0.05 },
			placing: { clump: { amount: 0.5 }, keepOff: { roads: false } },
			seed: 42,
			light: { translucency: 0.4 },
			levels: { mid: 20, far: 50, cull: 90 },
			wind: { stiffness: 0.7, waves: 0.2 }
		}
		map.environment = { bushes: { grass: { styles: { 2: grouped } } } }
		const doc = new MapEditor(map, createRegistry(game))
		const styles = new EditorFoliageStyles({ doc, cellLayers: game.cellLayers!, codeLook: () => CODE, changed: () => undefined })
		const made = styles.duplicate('grass', 2, 'map')
		expect(made).toEqual({ ok: true, value: 3 })
		// the code's height of the style with it, every group field the map's
		expect(doc.map.environment?.bushes?.grass && doc.map.environment.bushes.grass.styles?.[3]).toEqual({ height: 2.2, ...grouped })
		expect(() => readMapBushes(doc.map.environment!.bushes!.grass, 'grass')).not.toThrow()
	})

	it('reads the game’s presets file, and refuses one that is not looks', () => {
		expect(readFoliagePresets({ Reeds: { height: 2, colors: { tip: [0.5, 0.5, 0.2] } } })).toEqual({
			Reeds: { height: 2, colors: { tip: [0.5, 0.5, 0.2] } }
		})
		expect(() => readFoliagePresets({ Reeds: { taller: 2 } })).toThrow(/taller/)
		expect(() => readFoliagePresets([])).toThrow()
	})

	it('sets a map’s bushes as one step of the history for a slider’s steps, apart for another field', () => {
		const doc = new MapEditor(createMap({ width: 8, depth: 8, game: game.id }), createRegistry(game))
		setMapBushes(doc, { grass: { height: 1 } }, 'Height', 'height')
		setMapBushes(doc, { grass: { height: 1.5 } }, 'Height', 'height')
		setMapBushes(doc, { grass: { height: 1.5, density: 4 } }, 'Density', 'density')
		expect(doc.steps.undo).toEqual(['Density', 'Height'])
		doc.undo()
		expect(doc.map.environment?.bushes).toEqual({ grass: { height: 1.5 } })
		doc.undo()
		expect(doc.map.environment).toBeUndefined()
		doc.redo()
		expect(doc.map.environment?.bushes).toEqual({ grass: { height: 1.5 } })
	})
})

describe('the Grass and bushes fold', () => {
	it('folds its groups, the drawing of the layer open, each found by its title', async () => {
		const { host } = panel()
		await settle()
		const titles = [...host.querySelectorAll('[data-look-fold]')].map((fold) => fold.getAttribute('data-look-fold'))
		expect(titles).toEqual(
			[
				'Presets',
				'Drawn as',
				'Shape',
				'Size',
				'Rotation',
				'Colour',
				'Placing',
				'Wind',
				'Walked on',
				'Light',
				'Distance',
				LOOK_TAKES.ruined && 'Ruined',
				LOOK_TAKES.fire && 'Fire',
				'Sound and leaves'
			].filter(Boolean)
		)
		// open at first: what a first look wants (what is drawn, its colours, its size); the rest folded
		const open = titles.filter((title) => host.querySelector(`[data-look-fold="${title}"]`)!.getAttribute('data-state') === 'open')
		expect(open).toEqual(['Drawn as', 'Size', 'Colour'])
		// a row's hint on every row of a group
		const fold = panel()
		await fold.openMore('Wind')
		const rows = [...fold.host.querySelectorAll('[data-look-fold="Wind"] [data-look-field] [data-tip]')]
		expect(rows.length).toBe(7)
		for (const row of rows) expect(row.getAttribute('data-tip')!.length).toBeGreaterThan(10)
	})

	it('writes the layer’s field by its group, a slider’s steps one step, and gives it back to the game’s', async () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		// written the old way: said again by its groups as it is changed, nothing of it lost
		map.environment = { bushes: { grass: { color: [0.1, 0.3, 0.1], sway: 1.5 } } }
		const { doc, bushes, openFold, press, field } = panel({ map })
		await openFold('Wind')
		await press('wind.stiffness', 3)
		expect(bushes()).toEqual({ colors: { foot: [0.1, 0.3, 0.1] }, wind: { sway: 1.5, stiffness: 0.55 } })
		// three steps of the key: one step of the history
		expect(doc.steps.undo).toEqual(['Change stiffness of grass'])
		// set here: the button that gives it back
		expect(field('wind.stiffness')!.hasAttribute('data-look-own')).toBe(true)
		click(field('wind.stiffness')!.querySelector('[data-look-reset]'))
		await settle()
		expect(bushes()).toEqual({ colors: { foot: [0.1, 0.3, 0.1] }, wind: { sway: 1.5 } })
		expect(field('wind.stiffness')!.querySelector('[data-look-reset]')).toBeNull()
		doc.undo()
		expect(bushes()).toMatchObject({ wind: { stiffness: 0.55 } })
		doc.undo()
		expect(bushes()).toEqual({ color: [0.1, 0.3, 0.1], sway: 1.5 })
	})

	it('shows a style’s field it does not set as the layer’s, greyed: Its own sets it here, As the layer gives it back', async () => {
		const { bushes, openFold, field, doc } = panel({ style: 2 })
		await openFold('Wind')
		await openFold('Size')
		// sway: the layer's (the code's 0.8), greyed
		const sway = field('wind.sway')!
		expect(sway.hasAttribute('data-look-greyed')).toBe(true)
		expect(sway.textContent).toContain('80%')
		// height: the code's style says it, not greyed, though not set here
		expect(field('height')!.hasAttribute('data-look-greyed')).toBe(false)
		expect(field('height')!.querySelector('[data-look-its-own]')).not.toBeNull()
		click(sway.querySelector('[data-look-its-own]'))
		await settle()
		expect(bushes()).toEqual({ styles: { 2: { wind: { sway: 0.8 } } } })
		expect(field('wind.sway')!.hasAttribute('data-look-greyed')).toBe(false)
		expect(field('wind.sway')!.hasAttribute('data-look-own')).toBe(true)
		click(field('wind.sway')!.querySelector('[data-look-as-layer]'))
		await settle()
		expect(bushes()).toBeUndefined()
		expect(field('wind.sway')!.hasAttribute('data-look-greyed')).toBe(true)
		expect(doc.steps.undo.length).toBe(2)
	})

	it('sets a style for every map in the game’s file, by its groups, a slider’s steps merged by its key', async () => {
		const { openMore, press, file, fileWrites, bushes } = panel({ style: 2, target: 'game', file: { grass: { tip: [1, 1, 1] } } })
		await openMore('Wind')
		await press('wind.flutter', 2)
		expect(file().grass).toEqual({ colors: { tip: [1, 1, 1] }, styles: { 2: { wind: { flutter: 0.4 } } } })
		expect(fileWrites.map((each) => each.merge)).toEqual(['cellLayers.grass.style.2.wind.flutter', 'cellLayers.grass.style.2.wind.flutter'])
		expect(bushes()).toBeUndefined()
	})

	it('picks a preset, saves the look as one of the game’s, copies and pastes it on another', async () => {
		const one = panel()
		await one.openFold('Presets')
		const trigger = await until(() => one.host.querySelector<HTMLElement>('[data-look-presets] [role="combobox"]'))
		trigger.click()
		const options = await until(() => {
			// (the list opened: Drawn as has a Tall grass of its own)
			const all = [...document.querySelectorAll<HTMLElement>('[data-part="content"][data-state="open"] [role="option"]')]
			return all.length ? all : null
		})
		expect(options.map((option) => option.textContent?.replace('✓', '').trim())).toEqual(expect.arrayContaining(Object.keys(FOLIAGE_PRESETS)))
		options.find((option) => option.textContent?.includes('Tall grass'))!.click()
		await until(() => one.bushes())
		expect(one.bushes()).toEqual(FOLIAGE_PRESETS['Tall grass'])
		expect(one.doc.steps.undo[0]).toBe('Grass: the Tall grass look')
		// saved as the game's: in its presets file, offered with the editor's
		click(one.host.querySelector('[data-look-save-preset]'))
		await settle()
		const name = one.host.querySelector<HTMLInputElement>('[data-look-preset-name]')!
		name.value = 'Reeds'
		name.dispatchEvent(new InputEvent('input', { bubbles: true }))
		await settle()
		click(one.host.querySelector('[data-look-preset-keep]'))
		await settle()
		const kept = JSON.parse(one.files[FOLIAGE_PRESETS_FILE]!)
		expect(kept.Reeds).toMatchObject({ height: FOLIAGE_PRESETS['Tall grass']!.height, colors: FOLIAGE_PRESETS['Tall grass']!.colors })
		expect(() => readFoliagePresets(kept)).not.toThrow()
		// copied, and pasted on a style of another map
		click(one.host.querySelector('[data-look-copy]'))
		const two = panel({ style: 1 })
		await two.openFold('Presets')
		click(two.host.querySelector('[data-look-paste]'))
		await settle()
		expect(two.bushes()?.styles?.[1]).toMatchObject({ height: FOLIAGE_PRESETS['Tall grass']!.height, density: 4, wind: FOLIAGE_PRESETS['Tall grass']!.wind })
		expect(two.doc.steps.undo).toEqual(['Paste a look on grass'])
	})

	it('rolls another seed with the dice, and makes a look up at random over the one set', async () => {
		const map = createMap({ width: 8, depth: 8, game: game.id })
		map.environment = { bushes: { grass: { seeThrough: false, models: [] } } }
		const { bushes, openFold, openMore, host } = panel({ map })
		await openMore('Placing')
		await openFold('Presets')
		click(host.querySelector('[data-look-dice]'))
		await settle()
		const seed = bushes()!.seed
		expect(Number.isInteger(seed)).toBe(true)
		click(host.querySelector('[data-look-randomize]'))
		await settle()
		const random = bushes()!
		expect(random.seed).not.toBe(seed)
		expect(random).toMatchObject({ seeThrough: false, models: [] })
		expect(random.height).toBeGreaterThanOrEqual(0.6)
		expect(random.colors?.foot).toHaveLength(3)
		expect(() => readMapBushes(random, 'random')).not.toThrow()
	})

	it('blows a preview wind on the editor’s view alone, never saved, gone with its rows', async () => {
		const { openFold, winds, bushes, host } = panel()
		await openFold('Wind')
		const thumb = host.querySelector<HTMLElement>('[data-look-preview-wind] [data-part=thumb]')!
		thumb.focus()
		thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
		await settle(30)
		expect(winds.at(-1)).toMatchObject({ strength: 0.05 })
		expect(bushes()).toBeUndefined()
		click(host.querySelector('[data-look-fold="Wind"] button'))
		await settle()
		expect(winds.at(-1)).toBeUndefined()
	})
})

describe('the Fire group', () => {
	it('is shown: the reader takes how grass burns on the screen (GR14), the layer’s and a style’s', () => {
		expect(LOOK_TAKES.fire).toBe(true)
		const fire = { flames: 'burning-ground', smoky: 2, scorch: 0.5, light: false }
		expect(readMapBushes({ fire, styles: { 2: { fire: false } } }, 'grass')).toEqual({ fire, styles: { 2: { fire: false } } })
	})
})

describe('the Walked on group', () => {
	it('shows how grass lies down, stands again and trails, now that the maps’ reader takes `walked` (GR11)', async () => {
		expect(LOOK_TAKES.walked).toBe(true)
		const { openMore, field } = panel()
		await openMore('Walked on')
		for (const key of ['walked.wobble', 'walked.flatten', 'walked.recover', 'walked.trail']) expect(field(key), key).not.toBeNull()
		// and an entry says `walked` by its group, not as `shake`
		expect(lookEntryOf({ walked: { bend: 0.5, flatten: 0.6, recover: 0, trail: false } })).toEqual({
			walked: { bend: 0.5, flatten: 0.6, recover: 0, trail: false }
		})
	})
})

describe('the Ruined group', () => {
	it('is shown: the reader takes how grass looks ruined (GR12), the layer’s and a style’s', () => {
		expect(LOOK_TAKES.ruined).toBe(true)
		const ruined = { stubble: 0.25, crushed: [0.5, 0.4, 0.2] as [number, number, number], paint: { cut: 'mown' } }
		expect(readMapBushes({ ruined, styles: { 2: { ruined: { burnt: [0, 0, 0] } } } }, 'grass')).toEqual({
			ruined,
			styles: { 2: { ruined: { burnt: [0, 0, 0] } } }
		})
	})
})
