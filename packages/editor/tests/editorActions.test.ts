/**
 * The editor's keys are one table of actions (S33c), as far as it is data: every action has a name of its own and
 * says when it counts in words the list of keys has; no two that count at the same time come on one key; a game adds
 * its own before the editor's, leaves some out and changes others; a tool of a game's has a key that picks it and keys
 * of its own that count while it is picked
 */
import { describe, expect, it } from 'vitest'
import { Actions, bindingText } from '@v12-engine/client'
import { ACTION_HEADINGS, EDITOR_ACTIONS, EDITOR_WHEN, editorActionsOf, toolWhen, whenWords } from '#editor/editor/actions'
import type { EditorClient, EditorTool } from '#editor/editor/EditorClient'
import type { GameToolDef } from '#editor/editor/tools/index'

const key = (code: string, held: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) =>
	({ code, key: '', ctrlKey: !!held.ctrl, altKey: !!held.alt, shiftKey: !!held.shift, metaKey: !!held.meta, repeat: false }) as KeyboardEvent

/** As much of an editor as the actions asked here act on: a tool picked, and what was done to it */
function editor(tool: EditorTool = { kind: 'select' }) {
	const did: string[] = []
	const made = {
		did,
		tool: { picked: tool, gizmo: { mode: 'move' }, brush: { radius: 3 }, facing: 0 },
		// (the map's size is what a brush grows to)
		doc: { map: { width: 64, depth: 64 } },
		active: { busy: false },
		changes: { mark: () => undefined },
		setTool: (next: EditorTool) => {
			made.tool.picked = next
			did.push(`tool ${next.kind}`)
		},
		selection: { deleteSelection: () => did.push('delete'), ids: () => new Set<number>() },
		undo: () => did.push('undo')
	}
	return made
}

/** The actions of an editor with these tools and what a game says, done on a stand-in for it */
function keysOf(options: Parameters<typeof editorActionsOf>[0], on = editor()) {
	const keys = new Actions<EditorClient>(editorActionsOf(options))
	keys.context = on as unknown as EditorClient
	return { keys, on }
}

describe('the editor’s own actions', () => {
	it('each have a name of their own, a heading, and words for when they count', () => {
		const ids = EDITOR_ACTIONS.map((action) => action.id)
		expect(new Set(ids).size).toBe(ids.length)
		const headings = new Set<string>(Object.values(ACTION_HEADINGS))
		for (const action of EDITOR_ACTIONS) {
			expect(headings.has(action.group), `${action.id} is under ${action.group}`).toBe(true)
			if (action.when) expect(EDITOR_WHEN[action.when], `${action.id} counts ${action.when}`).toBeTruthy()
		}
	})

	it('are never two on one key that count at the same time', () => {
		const { keys } = keysOf({})
		const clashes = EDITOR_ACTIONS.flatMap((action) =>
			keys
				.sharing(action.id)
				.filter((shared) => shared.clash)
				.map((shared) => `${action.id} and ${shared.action.id} on ${bindingText(shared.binding)}`)
		)
		expect(clashes).toEqual([])
	})

	it('are on the keys they always were', () => {
		const { keys } = keysOf({})
		const on = (id: string) => keys.bindings(id).map(bindingText)
		expect(on('undo')).toEqual(expect.arrayContaining(['Ctrl+KeyZ', 'Meta+KeyZ']))
		expect(on('redo')).toEqual(expect.arrayContaining(['Ctrl+Shift+KeyZ', 'Ctrl+KeyY']))
		expect(on('delete')).toEqual(['Delete', 'Backspace'])
		expect(on('frame')).toEqual(['KeyF'])
		expect(on('overlay-grid')).toEqual(['Shift+KeyG'])
		expect(on('tool.family.height')).toEqual(['KeyH'])
		expect(on('tool.move')).toEqual(['KeyW'])
		// the view turns with Alt held: Q and E are the handles'
		expect(on('camera.turnLeft')).toEqual(['Alt+KeyQ'])
		expect(on('view.look')).toEqual(['MouseRight'])
	})

	it('are asked in order: a tool’s own key with that tool, then what the key does with any', () => {
		// [ with a brush picked makes the brush smaller; with nothing selected and the select tool, it turns what is put down
		const brush = keysOf({}, editor({ kind: 'brush', brush: 'raise' }))
		expect(brush.keys.keyDown(key('BracketLeft'))).toBe(true)
		expect(brush.on.tool.brush.radius).toBe(2)
		expect(brush.on.tool.facing).toBe(0)
		const select = keysOf({})
		select.keys.keyDown(key('BracketLeft'))
		expect(select.on.tool.brush.radius).toBe(3)
		expect(select.on.tool.facing).not.toBe(0)
		// a handle's key from another tool goes back to selecting, with those handles
		brush.keys.keyDown(key('KeyE'))
		expect(brush.on.did).toEqual(['tool select'])
		expect(brush.on.tool.gizmo.mode).toBe('turn')
	})
})

describe('turning a prefab about to be put down', () => {
	it('R turns it a quarter with the prefab tool picked, and is the resize handles’ with any other', () => {
		const prefab = keysOf({}, editor({ kind: 'prefab', name: 'hill' }))
		expect(prefab.keys.keyDown(key('KeyR'))).toBe(true)
		expect(prefab.on.tool.facing).toBeCloseTo(Math.PI / 2)
		prefab.keys.keyDown(key('KeyR'))
		expect(prefab.on.tool.facing).toBeCloseTo(Math.PI)
		// the tool stays, the handles are not changed
		expect(prefab.on.tool.picked.kind).toBe('prefab')
		expect(prefab.on.tool.gizmo.mode).toBe('move')
		const brush = keysOf({}, editor({ kind: 'brush', brush: 'raise' }))
		brush.keys.keyDown(key('KeyR'))
		expect(brush.on.tool.facing).toBe(0)
		expect(brush.on.tool.gizmo.mode).toBe('size')
	})

	it('[ and ] turn it a step, as for anything put down', () => {
		const prefab = keysOf({}, editor({ kind: 'prefab', name: 'hill' }))
		prefab.keys.keyDown(key('BracketRight'))
		expect(prefab.on.tool.facing).toBeCloseTo(Math.PI / 12)
	})
})

describe('a game', () => {
	const road: GameToolDef = {
		id: 'td.road',
		name: 'Road',
		key: 'KeyO',
		actions: [{ id: 'td.road.back', label: 'Take the last point away', group: 'The tower defense', default: ['Backspace'], run: () => undefined }],
		make: () => ({ cursor: 'target' })
	}

	it('adds actions of its own before the editor’s, leaves some out, and puts others on other keys', () => {
		const { keys, on } = keysOf({
			actions: {
				add: [{ id: 'td.look', label: 'Look at the road', group: 'The tower defense', default: ['Ctrl+KeyZ'], run: () => void on.did.push('look') }],
				hide: ['sandbox', 'overlay-*'],
				change: { frame: { default: ['KeyJ'] } }
			}
		})
		expect(keys.list()[0].id).toBe('td.look')
		expect(keys.def('sandbox')).toBeUndefined()
		expect(keys.list().some((action) => action.id.startsWith('overlay-'))).toBe(false)
		expect(keys.bindings('frame').map(bindingText)).toEqual(['KeyJ'])
		// asked first, it has the key the editor's undo is on
		keys.keyDown(key('KeyZ', { ctrl: true }))
		expect(on.did).toEqual(['look'])
	})

	it('gives a tool a key that picks it, and keys of its own that count while it is picked', () => {
		const { keys, on } = keysOf({ tools: [road] })
		expect(keys.def('tool.custom.td.road')).toMatchObject({ label: 'Road', group: ACTION_HEADINGS.tools })
		// with another tool, Backspace is the editor's
		keys.keyDown(key('Backspace'))
		expect(on.did).toEqual(['delete'])
		// its key picks it; then Backspace is its own, and deletes nothing
		keys.keyDown(key('KeyO'))
		expect(on.tool.picked).toEqual({ kind: 'custom', id: 'td.road' })
		keys.keyDown(key('Backspace'))
		expect(on.did).toEqual(['delete', 'tool custom'])
		// said to count with that tool, in the list of every key
		expect(keys.def('td.road.back')?.when).toBe(toolWhen('td.road'))
		expect(whenWords([road])[toolWhen('td.road')]).toBe('with Road')
	})

	it('adds one as the editor goes, and takes it away', () => {
		const { keys, on } = keysOf({})
		keys.define({ id: 'mine', label: 'Mine', group: 'Mine', default: ['F6'], run: () => void on.did.push('mine') }, { before: 'undo' })
		expect(keys.keyDown(key('F6'))).toBe(true)
		keys.forget('mine')
		expect(keys.keyDown(key('F6'))).toBe(false)
		expect(on.did).toEqual(['mine'])
	})
})

describe('the cheats of Play here', () => {
	/** A game played here whose debug tools say what they were asked, and an editor with it (or none) */
	function played(debug = true) {
		const asked: unknown[][] = []
		const tool =
			(name: string) =>
			(...args: unknown[]) =>
				void asked.push([name, ...args])
		const game = {
			speed: 1,
			state: { debug: debug ? {} : undefined, hour: 6, playerId: 2 },
			debugTools: {
				allowed: debug,
				revealed: false,
				reveal: tool('reveal'),
				cheating: (which: string) => which === 'invulnerable',
				cheat: tool('cheat'),
				giveResources: tool('giveResources'),
				setHour: tool('setHour'),
				win: tool('win'),
				setSpawnTool: tool('setSpawnTool'),
				itemOptions: () => [{ id: 'sword', name: 'Sword' }],
				giveItem: (...args: unknown[]) => (asked.push(['giveItem', ...args]), 0)
			}
		}
		const said: string[] = []
		const values = new Map<string, unknown>()
		const made = {
			...editor(),
			played: game,
			say: (text: string) => void said.push(text),
			shared: (key: string, initial: unknown) => {
				if (!values.has(key)) values.set(key, initial)
				return Object.assign(() => values.get(key), { get: () => values.get(key), set: (value: unknown) => values.set(key, value) })
			}
		}
		const keys = new Actions<EditorClient>(editorActionsOf({}))
		keys.context = made as unknown as EditorClient
		return { keys, game, asked, said, editor: made }
	}

	it('are on Alt+Shift and a key, each done on the game played here through its debug tools', () => {
		const { keys, game, asked } = played()
		const cheats = EDITOR_ACTIONS.filter((action) => action.id.startsWith('play.cheat.'))
		for (const action of cheats) {
			expect(action.when, action.id).toBe('play')
			expect(action.group).toBe(ACTION_HEADINGS.cheats)
		}
		expect(keys.keyDown(key('KeyR', { alt: true, shift: true }))).toBe(true)
		keys.keyDown(key('KeyI', { alt: true, shift: true }))
		keys.keyDown(key('KeyG', { alt: true, shift: true }))
		keys.keyDown(key('KeyT', { alt: true, shift: true }))
		keys.keyDown(key('KeyW', { alt: true, shift: true }))
		keys.keyDown(key('Equal', { alt: true, shift: true }))
		expect(asked).toEqual([['reveal', true], ['cheat', 'invulnerable', false], ['giveResources', 1000], ['setHour', 7], ['win']])
		expect(game.speed).toBe(2)
		keys.keyDown(key('Minus', { alt: true, shift: true }))
		keys.keyDown(key('Minus', { alt: true, shift: true }))
		keys.keyDown(key('Minus', { alt: true, shift: true }))
		keys.keyDown(key('Minus', { alt: true, shift: true }))
		expect(game.speed).toBe(0)
	})

	it('use what the Cheats panel picked, and say what is missing', () => {
		const { keys, asked, said, editor } = played()
		keys.keyDown(key('KeyS', { alt: true, shift: true }))
		expect(said).toEqual(['Pick what to spawn in the Cheats panel first'])
		editor.shared('play.cheats', {}).set({ resources: 50, experience: 1, count: 3, level: 2, unitType: 'footman' })
		keys.keyDown(key('KeyS', { alt: true, shift: true }))
		keys.keyDown(key('KeyG', { alt: true, shift: true }))
		keys.keyDown(key('KeyB', { alt: true, shift: true }))
		expect(asked).toEqual([
			['setSpawnTool', { player: 2, unitType: 'footman', count: 3 }],
			['giveResources', 50],
			['giveItem', 'sword']
		])
		expect(said.at(-1)).toBe('Select a unit with room for an item first')
	})

	it('are not the key’s with nothing played here, or a game made without its debug tools', () => {
		const none = played()
		;(none.editor as { played?: unknown }).played = undefined
		expect(none.keys.keyDown(key('KeyR', { alt: true, shift: true }))).toBe(false)
		const without = played(false)
		expect(without.keys.keyDown(key('KeyW', { alt: true, shift: true }))).toBe(false)
		expect(without.asked).toEqual([])
	})
})

describe('the test points of Play here (EQ2)', () => {
	it('are saved on Export’s key while a game is played here, the map exported with none', () => {
		const did: string[] = []
		const made = {
			...editor(),
			played: undefined as unknown,
			plays: { saveTestPoint: async () => void did.push('test point') },
			mapFiles: { exportFile: () => void did.push('export') }
		}
		const keys = new Actions<EditorClient>(editorActionsOf({}))
		keys.context = made as unknown as EditorClient
		const action = EDITOR_ACTIONS.find((each) => each.id === 'play.test-point')!
		expect(action.when).toBe('play')
		expect(EDITOR_ACTIONS.indexOf(action)).toBeLessThan(EDITOR_ACTIONS.findIndex((each) => each.id === 'export'))
		keys.keyDown(key('KeyS', { ctrl: true, shift: true }))
		made.played = {}
		keys.keyDown(key('KeyS', { ctrl: true, shift: true }))
		expect(did).toEqual(['export', 'test point'])
	})
})

describe('the selection’s power tools (EQ4)', () => {
	/** An editor whose selection says what it was asked */
	function selecting() {
		const on = editor()
		const kept = new Set<number>()
		Object.assign(on.selection, {
			invert: () => on.did.push('invert'),
			keepSet: ({ key }: { key: number }) => (kept.add(key), on.did.push(`keep ${key}`)),
			selectSet: (key: number) => (on.did.push(`select ${key}`), kept.has(key))
		})
		Object.assign(on, { say: (words: string) => on.did.push(words), keys: { key: () => 'Ctrl+Alt+3' } })
		return keysOf({}, on)
	}

	it('keep the selection on Ctrl+Alt and a key, select it again on Alt and the key, and invert it on Alt+I', () => {
		const { keys, on } = selecting()
		expect(keys.keyDown(key('Digit3', { alt: true, ctrl: true }))).toBe(true)
		expect(keys.keyDown(key('Digit3', { alt: true }))).toBe(true)
		// nothing kept on 4: said, with the key that keeps one
		keys.keyDown(key('Digit4', { alt: true }))
		expect(keys.keyDown(key('KeyI', { alt: true }))).toBe(true)
		expect(on.did).toEqual(['keep 3', 'select 3', 'select 4', 'No selection is kept on 4: Ctrl+Alt+3 keeps one', 'invert'])
	})

	it('draw a lasso on Alt+Shift and the left button, which the view’s orbit has with Alt alone', () => {
		const { keys } = selecting()
		const press = { button: 0, ctrlKey: false, altKey: true, shiftKey: true, metaKey: false }
		expect(keys.is('select.lasso', press)).toBe(true)
		expect(keys.is('select.lasso', { ...press, shiftKey: false })).toBe(false)
		// (the editor asks the lasso's first with the select tool: the orbit's is free of Shift)
		expect(keys.is('view.orbit', press)).toBe(true)
	})
})
