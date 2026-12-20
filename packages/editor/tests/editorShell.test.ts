/**
 * A layout a game developer knows (S22), as far as it is data: the layout as it is kept (and one kept by the editor
 * before it had rails, which is not read), the editor's settings, and the menus of the bar: everything the editor does
 * is in one of them, and a game adds its lines and its menus
 */
import { Project } from '#editor/editor/project'
import { pageRuntime } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { Actions } from '@v12-engine/client'
import { ACTION_HEADINGS, EDITOR_ACTIONS, EDITOR_PANELS, editorActionsOf } from '#editor/editor/actions'
import type { EditorClient } from '#editor/editor/EditorClient'
import { LAYOUT_PRESETS, parseLayout, parseLayouts } from '#editor/editor/layout'
import { defaultMenus, doEntry, type EditorMenuEntry, EditorMenus, entriesOf, keysOf, labelOf } from '#editor/editor/menus'
import { DEFAULT_PREFS, graphicsPreset, HISTORY_STEPS, parsePrefs, presetGraphics } from '#editor/editor/prefs'

describe('a layout that was kept', () => {
	const kept = {
		dock: { grid: {}, panels: {} },
		sides: { look: 'left' },
		modes: { content: 'docked' },
		sizes: { bottom: 320 }
	}

	it('is read back as it was kept', () => {
		expect(parseLayout(JSON.stringify(kept))).toEqual(kept)
	})

	it('is read without what is not a side, a way of opening or a size', () => {
		const odd = { ...kept, sides: { look: 'top', map: 'bottom' }, modes: { content: 'floating' }, sizes: { bottom: -4, middle: 20, left: 300 } }
		expect(parseLayout(JSON.stringify(odd))).toEqual({ ...kept, sides: { map: 'bottom' }, modes: {}, sizes: { left: 300 } })
	})

	it('is nothing when nothing was kept, or what was cannot be read', () => {
		expect(parseLayout(null)).toBeUndefined()
		expect(parseLayout('{ not json')).toBeUndefined()
		expect(parseLayout(JSON.stringify({ sides: {} }))).toBeUndefined()
	})

	it('is kept under names, those that cannot be read left out', () => {
		expect(parseLayouts(JSON.stringify({ Mine: kept, Broken: { grid: {} } }))).toEqual({ Mine: kept })
		expect(parseLayouts('nothing')).toEqual({})
	})

	it('has the scene alone as the first of the editor’s own, and names only panels there are', () => {
		expect(LAYOUT_PRESETS[0]).toMatchObject({ id: 'scene', docked: [] })
		const panels = new Set(EDITOR_PANELS.map((panel) => panel.id))
		for (const preset of LAYOUT_PRESETS) for (const id of preset.docked) expect(panels.has(id), `${preset.id} names ${id}`).toBe(true)
	})
})

describe('the editor’s settings', () => {
	it('are what was kept, within what they can be, and as at first where nothing was said', () => {
		expect(parsePrefs(null)).toEqual(DEFAULT_PREFS)
		expect(parsePrefs('{ not json')).toEqual(DEFAULT_PREFS)
		expect(parsePrefs(JSON.stringify({ inspectorOnSelect: false, historySteps: 50 }))).toEqual({
			inspectorOnSelect: false,
			historySteps: 50,
			cameraSpeed: 1,
			uiScale: 1,
			hierarchySort: 'map',
			graphics: DEFAULT_PREFS.graphics,
			maxFps: 0,
			frameBudget: 6,
			minimap: true,
			minimapCorner: 'right',
			viewCube: true,
			hoverOutline: true,
			selectionOutline: true,
			animateUnits: false,
			mergeScenery: true,
			fullDetail: false,
			theme: 'dark',
			grid: 0.5,
			angleStep: 15,
			scaleStep: 0.1,
			snapByDefault: false,
			whenIdle: 'full',
			draftEvery: 20,
			clearUnderBrush: false
		})
		// snapping: a step the settings do not offer is the usual one
		expect(parsePrefs(JSON.stringify({ grid: 0.3, angleStep: 10, scaleStep: 0.5, snapByDefault: true }))).toMatchObject({
			grid: 0.5,
			angleStep: 15,
			scaleStep: 0.1,
			snapByDefault: true
		})
		expect(parsePrefs(JSON.stringify({ grid: 1, angleStep: 45, scaleStep: 0.25 }))).toMatchObject({ grid: 1, angleStep: 45, scaleStep: 0.25 })
		expect(parsePrefs(JSON.stringify({ historySteps: 1 })).historySteps).toBe(HISTORY_STEPS.min)
		expect(parsePrefs(JSON.stringify({ historySteps: 1e9 })).historySteps).toBe(HISTORY_STEPS.max)
		expect(parsePrefs(JSON.stringify({ historySteps: 'many' })).historySteps).toBe(DEFAULT_PREFS.historySteps)
		// the camera's speed (EQ14): from half to twice as made
		expect(parsePrefs(JSON.stringify({ cameraSpeed: 1.5 })).cameraSpeed).toBe(1.5)
		expect(parsePrefs(JSON.stringify({ cameraSpeed: 9 })).cameraSpeed).toBe(2)
		expect(parsePrefs(JSON.stringify({ cameraSpeed: 'fast' })).cameraSpeed).toBe(1)
		// the interface's size and the Hierarchy's order (EQ17): within 0.8 and 1.4, one of the orders
		expect(parsePrefs(JSON.stringify({ uiScale: 1.25, hierarchySort: 'owner' }))).toMatchObject({ uiScale: 1.25, hierarchySort: 'owner' })
		expect(parsePrefs(JSON.stringify({ uiScale: 3, hierarchySort: 'size' }))).toMatchObject({ uiScale: 1.4, hierarchySort: 'map' })
		expect(parsePrefs(JSON.stringify({ uiScale: 0.1 })).uiScale).toBe(0.8)
		// the minimap: hidden, or in the left corner, as kept; any other corner is the right one
		expect(parsePrefs(JSON.stringify({ minimap: false, minimapCorner: 'left' }))).toMatchObject({ minimap: false, minimapCorner: 'left' })
		expect(parsePrefs(JSON.stringify({ minimap: 'no', minimapCorner: 'top' }))).toMatchObject({ minimap: true, minimapCorner: 'right' })
		expect(parsePrefs(JSON.stringify({ hoverOutline: false }))).toMatchObject({ hoverOutline: false })
		expect(parsePrefs(JSON.stringify({ hoverOutline: 'off' }))).toMatchObject({ hoverOutline: true })
		expect(parsePrefs(JSON.stringify({ mergeScenery: false }))).toMatchObject({ mergeScenery: false })
		expect(parsePrefs(JSON.stringify({ animateUnits: true }))).toMatchObject({ animateUnits: true })
		expect(parsePrefs(JSON.stringify({ animateUnits: 'yes' }))).toMatchObject({ animateUnits: false })
		// the theme: one of the editor's own or a game's
		expect(parsePrefs(JSON.stringify({ theme: 'classic' })).theme).toBe('classic')
		// a game's is kept by its id, for the editor that has it; what is not a name is dark
		expect(parsePrefs(JSON.stringify({ theme: 'melee' })).theme).toBe('melee')
		expect(parsePrefs(JSON.stringify({ theme: 42 })).theme).toBe('dark')
	})

	it('have graphics as a game’s presets have them, each knob within what it can be', () => {
		expect(DEFAULT_PREFS.graphics).toEqual(presetGraphics('high'))
		expect(graphicsPreset(presetGraphics('low'))).toBe('low')
		expect(graphicsPreset({ ...presetGraphics('medium'), renderScale: 0.5 })).toBe('custom')
		const kept = parsePrefs(
			JSON.stringify({
				graphics: { shadows: 'blinding', renderScale: 9, antialias: 'yes', lights: 'blazing', glow: 'bright', picture: 'yes', occlusion: 'max' }
			})
		).graphics
		expect(kept).toEqual({
			shadows: DEFAULT_PREFS.graphics.shadows,
			renderScale: 1,
			antialias: DEFAULT_PREFS.graphics.antialias,
			lights: DEFAULT_PREFS.graphics.lights,
			glow: DEFAULT_PREFS.graphics.glow,
			picture: DEFAULT_PREFS.graphics.picture,
			occlusion: DEFAULT_PREFS.graphics.occlusion
		})
		expect(
			parsePrefs(
				JSON.stringify({
					graphics: { shadows: 'off', renderScale: 0.1, antialias: 'fxaa', lights: 'low', glow: 'low', picture: 'off', occlusion: 'low' }
				})
			).graphics
		).toEqual({
			shadows: 'off',
			renderScale: 0.25,
			antialias: 'fxaa',
			lights: 'low',
			glow: 'low',
			picture: 'off',
			occlusion: 'low'
		})
	})
})

/** As much of an editor as its menus ask of it, with nothing open and a map of two players */
function editor(change: Partial<EditorClient> = {}): EditorClient {
	const ran: string[] = []
	// its actions are the editor's own, done on this one
	const keys = new Actions<EditorClient>(editorActionsOf({}))
	const made = {
		ran,
		keys,
		mayDiscard: async () => true,
		doc: { steps: { undo: ['Raise the land'], redo: [] }, canUndo: true, canRedo: false },
		problems: [],
		overlays: new Set(['names']),
		map: {
			players: [
				{ id: 1, name: 'Red' },
				{ id: 2, name: 'Blue' }
			]
		},
		symmetry: 'none',
		panelsHidden: false,
		playRevealed: false,
		playState: 'stopped',
		// two test points of the map, nothing played to save one of (EQ2)
		plays: {
			testPoints: () => ['1m05s', 'boss'],
			playFrom: (name: string) => void ran.push(`play from ${name}`),
			mapShown: false,
			pushingEdits: true,
			replays: () => ['2026-10-29-0715'],
			watchReplay: (name: string) => void ran.push(`watch ${name}`)
		},
		shell: { playHere: () => ran.push('play here'), leave: { label: 'Scenes', run: () => ran.push('leave') } },
		canPlay: true,
		canSandbox: true,
		// a dock with no panel in it: Window has its own lines all the same
		dock: {
			all: () => [],
			sideOf: () => 'right',
			stateOf: () => 'closed',
			layouts: { list: () => [{ id: 'scene', name: 'Scene first', own: false }] }
		},
		undo: () => ran.push('undo'),
		changes: { mark: () => undefined },
		tabs: { keepsOpen: false, pin: () => ran.push('pin') },
		framing: { keptViews: () => [2] },
		// a selection kept on 3 (EQ4)
		selection: { keptSets: () => [{ name: 'Front', key: 3, ids: [] }] },
		recent: { list: () => [{ name: 'North', file: 'north', at: 1 }], previous: () => undefined, isOpen: () => false },
		// a template of the game's, beside the sizes of a new map (EQ12)
		templates: { names: () => ['four-players'], open: (name: string) => void ran.push(`template ${name}`) },
		// the page's: a page being developed, as Vitest says (Babylon's Inspector among the lines)
		runtime: pageRuntime,
		project: new Project(),
		...change
	} as unknown as EditorClient
	keys.context = made
	return made
}

/** Every line of the menus, those under other lines too */
function everyLine(menus: EditorMenus, client: EditorClient): EditorMenuEntry[] {
	const under = (line: EditorMenuEntry): EditorMenuEntry[] => [line, ...entriesOf(line, client).flatMap(under)]
	return menus.list().flatMap((menu) => menus.items(menu.id, client).flatMap(under))
}

describe('the menus of the bar', () => {
	it('are File, Edit, View, Map, Play, Window and Help', () => {
		expect(new EditorMenus().list().map((menu) => menu.label)).toEqual(['File', 'Edit', 'View', 'Map', 'Play', 'Window', 'Help'])
	})

	it('have everything the editor does in them, with the key it is on now beside it', () => {
		// (an editor given a guide: Help's line for it is left out of one without; a game with a generator, on a map it
		// made: New map from a generator and Regenerate are left out without)
		const client = editor({ guide: 'https://example.com/guide', generator: { params: [], passes: [] } } as unknown as Partial<EditorClient>)
		;(client.map as { generated?: unknown }).generated = { seed: 4, options: { seed: 4, width: 64, depth: 64, players: 2 } }
		const lines = everyLine(new EditorMenus(), client)
		const ids = new Set(lines.map((line) => line.id))
		// what is done once, by name: not what is held (the view's keys and drags), one of a row of keys (a view kept on
		// 1 to 9), a tool's own keys, or Esc, which are in the list of every key
		const named = EDITOR_ACTIONS.filter((action) => !action.held && !action.family && action.group !== ACTION_HEADINGS.tools && action.id !== 'back')
		// (the panels are lines of Window once there is a dock, each by its own name: `panel-…`)
		const missing = named.filter((action) => !ids.has(action.id) && !/^(open|toggle)-/.test(action.id)).map((action) => action.id)
		expect(missing).toEqual([])
		expect(lines.find((line) => line.id === 'new-template-four-players')?.label).toBe('From the template four-players')
		for (const action of named) {
			const line = lines.find((each) => each.id === action.id)
			if (line) expect(keysOf(line, client), action.id).toBe(client.keys.key(action.id) || undefined)
		}
		// (⌘ on a keyboard that has it, Ctrl on the others: both do it)
		expect(
			keysOf(
				lines.find((line) => line.id === 'undo')!,
				client
			)
		).toMatch(/^(Ctrl|⌘) \+ Z$/)
		// moved to another key, the line says that one; and does what the action does
		client.keys.bind('undo', ['F9'])
		expect(
			keysOf(
				lines.find((line) => line.id === 'undo')!,
				client
			)
		).toBe('F9')
		void doEntry(
			lines.find((line) => line.id === 'undo')!,
			client
		)
		expect((client as unknown as { ran: string[] }).ran).toEqual(['undo'])
	})

	it('say what is so as they are shown: what is undone, what cannot be done, what is left out', async () => {
		const client = editor({ canSandbox: false } as Partial<EditorClient>)
		const menus = new EditorMenus()
		const edit = menus.items('edit', client)
		expect(
			labelOf(
				edit.find((line) => line.id === 'undo')!,
				client
			)
		).toBe('Undo: Raise the land')
		expect(edit.find((line) => line.id === 'redo')!.disabled?.(client)).toBe(true)
		// no sandbox for this editor: no line for it
		expect(menus.items('play', client).map((line) => line.id)).toEqual([
			'play-here',
			'pause-play',
			'step-play',
			'play.show-map',
			'play-push',
			'play-as',
			'play-revealed',
			'play-cheats',
			'play.test-point',
			'play-from',
			'play.to',
			'play-replays',
			'play'
		])
		// nothing played here: nothing to pause or step, no cheats, no test point to save, no moment to play to
		const play = menus.items('play', client)
		expect(play.find((line) => line.id === 'pause-play')!.disabled?.(client)).toBe(true)
		expect(play.find((line) => line.id === 'step-play')!.disabled?.(client)).toBe(true)
		expect(play.find((line) => line.id === 'play-cheats')!.disabled?.(client)).toBe(true)
		expect(play.find((line) => line.id === 'play.test-point')!.disabled?.(client)).toBe(true)
		expect(play.find((line) => line.id === 'play.to')!.disabled?.(client)).toBe(true)
		// nor a map to edit while it plays; what is edited then goes into the game unless turned off (EQ10)
		expect(play.find((line) => line.id === 'play.show-map')!.disabled?.(client)).toBe(true)
		expect(play.find((line) => line.id === 'play-push')!.checked?.(client)).toBe(true)
		// the map's test points, each played from
		const from = entriesOf(
			play.find((line) => line.id === 'play-from')!,
			client
		)
		expect(from.map((line) => labelOf(line, client))).toEqual(['1m05s', 'boss'])
		await from[1].run?.(client)
		expect((client as unknown as { ran: string[] }).ran.at(-1)).toBe('play from boss')
		// the map's replays of Play here, each watched (EQ11)
		const replays = entriesOf(
			play.find((line) => line.id === 'play-replays')!,
			client
		)
		expect(replays.map((line) => labelOf(line, client))).toEqual(['2026-10-29-0715'])
		await replays[0].run?.(client)
		expect((client as unknown as { ran: string[] }).ran.at(-1)).toBe('watch 2026-10-29-0715')
		// as whom: the game's say, or a player of the map
		const as = entriesOf(
			menus.items('play', client).find((line) => line.id === 'play-as')!,
			client
		)
		expect(as.map((line) => labelOf(line, client))).toEqual(['As the game says', 'Red', 'Blue'])
		expect(as[0].checked?.(client)).toBe(true)
		// the way out the page gave, last in File
		expect(labelOf(menus.items('file', client).at(-1)!, client)).toBe('Scenes')
	})

	it('take a game’s lines and menus, declared or in code, and give them back', () => {
		let changes = 0
		const menus = new EditorMenus(defaultMenus(), () => changes++)
		const client = editor()
		// declared: a menu of its own goes before Window, lines for a menu there is go at its end
		menus.declare({ id: 'waves', label: 'Waves', items: [{ id: 'waves.next', label: 'Next wave' }] })
		menus.declare({ id: 'map', label: 'Map', items: () => [{ id: 'td.road', label: 'Look at the road' }] })
		expect(menus.list().map((menu) => menu.id)).toEqual(['file', 'edit', 'view', 'map', 'play', 'waves', 'window', 'help'])
		expect(menus.items('map', client).at(-1)).toMatchObject({ id: 'td.road', separator: true })
		// in code: a line before another, taken out again by what adding it gave
		const takeOut = menus.add('edit', { id: 'mine', label: 'Mine' }, { before: 'redo' })
		const ids = () => menus.items('edit', client).map((line) => line.id)
		expect(ids().indexOf('mine')).toBe(ids().indexOf('redo') - 1)
		takeOut()
		expect(ids()).not.toContain('mine')
		// a menu in the place of one of the editor's, and one taken off the bar
		menus.addMenu({ id: 'help', label: 'Help', items: [{ id: 'docs', label: 'The guide' }] })
		expect(menus.items('help', client).map((line) => line.id)).toEqual(['docs'])
		menus.remove('waves')
		expect(menus.list().some((menu) => menu.id === 'waves')).toBe(false)
		expect(changes).toBeGreaterThan(4)
	})
})
