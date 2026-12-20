/**
 * Keys a player can rebind (S9), in a game: the keys of the command card and of a hero are actions' keys, by where
 * they are on the keyboard, shown as the player's keyboard has them; the sets the games come with have no two actions
 * in each other's way
 */
import { heroesViewPack } from '#client/client/hands/heroesHud'
import { pageRuntime } from '#client/client/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { grantXp, LocalSession, type PlayerCommand } from '@v12-engine/engine'
import { Actions, setLayoutMap } from '#client/client/actions'
import { actionsOf } from '#client/client/gameActions'
import type { GameClientApi } from '#client/client/clientApi'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { shortcutsOf } from '#client/client/shortcuts'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { PLAYER, run } from './helpers'

/** A view that draws nothing of its own, with a hero arena game's keys for heroes */
const plainView: GameView = {
	units: { looks: {} },
	packs: [heroesViewPack()],
	input: {
		keys: { abilities: ['Q', 'W', 'E', 'R'], spells: ['D', 'F'], shop: 'P' }
	}
}

afterEach(() => setLayoutMap())

/** The fixture game with a key for each unit type, the first letter of its name, as a card shows them */
function game() {
	const fixture = fixtureGame()
	for (const def of fixture.units) def.hotkey = def.name[0]
	return fixture
}

async function setup(view: GameView = plainView) {
	const world = await testWorld(game())
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const worker = world.spawn('worker', PLAYER, { x: 21, z: 22 })
	const hero = world.spawn('hero', PLAYER, { x: 24, z: 24 })
	grantXp(world, hero, world.settings.heroes.xpForLevel(world.settings.heroes.maxHeroLevel))
	world.issue({ type: 'learn', player: PLAYER, entity: hero.id, ability: 'guard' })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	session.send = (command) => sent.push(command)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const actions = new Actions(actionsOf(view))
	// the hands are made of the client, and the client has them: filled in once both are there
	const client = { state, runtime: pageRuntime } as GameClientApi
	const controller = new Hands(session, state, ui, view, actions, client)
	Object.assign(client, { controller })
	actions.context = client
	const button = (id: string) => controller.card().find((each) => each.id === id)
	return { controller, actions, sent, ui, soldier, worker, hero, button }
}

describe('the keys of the command card', () => {
	it('are those of each command’s action: where the player puts it, the button goes', async () => {
		const { controller, actions, soldier, button, sent } = await setup()
		controller.select([soldier.id])
		expect(button('move')).toMatchObject({ hotkey: 'M', action: 'card.move', keys: [{ code: 'KeyM' }] })
		// the key as it is written, or as it was pressed: by its place
		expect(controller.hotkey('s')).toBe(true)
		expect(sent.at(-1)).toMatchObject({ type: 'stop' })
		expect(controller.hotkey({ code: 'KeyH' })).toBe(true)
		expect(sent.at(-1)).toMatchObject({ type: 'order', order: { type: 'hold' }, queue: false })
		// Shift with it is not part of the key: it is told as what it means
		expect(controller.hotkey({ code: 'KeyH', shift: true }, true)).toBe(true)
		expect(sent.at(-1)).toMatchObject({ order: { type: 'hold' }, queue: true })
		// with anything else held it is another key
		expect(controller.hotkey({ code: 'KeyS', ctrl: true })).toBe(false)

		actions.bind('card.stop', ['KeyX', 'Alt+KeyS'])
		expect(button('stop')).toMatchObject({ hotkey: 'X', keys: [{ code: 'KeyX' }, { alt: true, code: 'KeyS' }] })
		const before = sent.length
		expect(controller.hotkey('S')).toBe(false)
		expect(controller.hotkey('X')).toBe(true)
		expect(controller.hotkey({ code: 'KeyS', alt: true })).toBe(true)
		expect(sent).toHaveLength(before + 2)
		// no key at all: the button is there to click
		actions.bind('card.stop', [])
		expect(button('stop')).toMatchObject({ hotkey: '', keys: [] })
	})

	it('are shown as the player’s keyboard has them, and pressed where they are', async () => {
		const { controller, soldier, button } = await setup()
		// a French keyboard: Q where A is, and the other way round
		setLayoutMap([
			['KeyA', 'q'],
			['KeyQ', 'a']
		])
		controller.select([soldier.id])
		expect(button('attack')).toMatchObject({ hotkey: 'Q', keys: [{ code: 'KeyA' }] })
		expect(controller.hotkey({ code: 'KeyA' })).toBe(true)
		expect(controller.mode).toMatchObject({ kind: 'target', command: 'attack' })
	})

	it('are, for what a definition names a key for, the place of that key, or the player’s own for that button', async () => {
		const { controller, actions, worker, button } = await setup()
		controller.select([worker.id])
		controller.press('build-menu')
		const [first] = controller.card().filter((each) => each.id.startsWith('build:'))
		expect(first.action).toBeUndefined()
		expect(first.keys).toEqual([{ code: `Key${first.hotkey}` }])
		actions.bind(`card:${first.id}`, ['KeyZ'])
		expect(button(first.id)).toMatchObject({ hotkey: 'Z', keys: [{ code: 'KeyZ' }] })
		expect(controller.hotkey('z')).toBe(true)
		expect(controller.mode).toMatchObject({ kind: 'place' })
	})

	it('are a hero’s own while one is selected: its abilities, its spells, a point into one', async () => {
		const { controller, actions, hero, button, ui } = await setup()
		controller.select([hero.id])
		expect(button('ability:guard')).toMatchObject({ hotkey: 'W', action: 'hero.ability.2', keys: [{ code: 'KeyW' }] })
		controller.sync()
		const slot = () => ui.slot('hero')!.abilities.find((ability) => ability.id === 'guard')!
		expect([slot().key, slot().learnKey]).toEqual(['W', 'Ctrl + W'])
		expect(ui.slot('heroes')![0].key).toBe('F1')
		actions.bind('hero.ability.2', ['KeyC'])
		actions.bind('hero.select.1', ['F5'])
		controller.sync()
		expect(button('ability:guard')).toMatchObject({ hotkey: 'C' })
		expect([slot().key, ui.slot('heroes')![0].key]).toEqual(['C', 'F5'])
		// the shop's key is the shop's with a hero: patrolling, which the client has on the same key, has none then
		expect(button('patrol')).toMatchObject({ hotkey: '', keys: [] })
		actions.bind('hero.shop', ['KeyO'])
		expect(button('patrol')).toMatchObject({ hotkey: 'P' })
	})

	it('are the game’s to change as it edits the card: a key it writes is the place of that key', async () => {
		const { controller, soldier, button } = await setup({
			...plainView,
			hud: {
				...plainView?.hud,
				editCard: (buttons) => {
					// the game sees each key as it is shown
					expect(buttons.find((each) => each.id === 'move')?.hotkey).toBe('M')
					return [
						...buttons.map((each) => (each.id === 'stop' ? { ...each, hotkey: 'K' } : each)),
						{ id: 'game:cheer', label: 'Cheer', hotkey: 'J', slot: 11 }
					]
				}
			}
		})
		controller.select([soldier.id])
		expect(button('stop')).toMatchObject({ hotkey: 'K', keys: [{ code: 'KeyK' }], action: undefined })
		expect(button('move')).toMatchObject({ hotkey: 'M', action: 'card.move' })
		expect(button('game:cheer')).toMatchObject({ keys: [{ code: 'KeyJ' }] })
		expect(controller.hotkey('k')).toBe(true)
	})
})

describe('the actions a game comes with', () => {
	const games: [string, GameView][] = [
		['one with keys for heroes', plainView],
		[
			'a game that says nothing',
			{
				units: { looks: {} }
			}
		]
	]
	it.each(games)('have one name each, and no two in each other’s way: %s', (_name, view) => {
		const defs = actionsOf(view)
		expect(new Set(defs.map((def) => def.id)).size).toBe(defs.length)
		const actions = new Actions(defs)
		const clashes = defs.flatMap((def) =>
			actions
				.sharing(def.id)
				.filter((shared) => shared.clash)
				.map((shared) => `${def.id} and ${shared.action.id}`)
		)
		expect(clashes).toEqual([])
	})

	it('put the quests on F9 and the menu on F10, as classic RTS games do, and the developer’s tools on chords (RV89)', () => {
		const actions = new Actions(actionsOf(plainView))
		expect(actions.key('objectives')).toBe('F9')
		expect(actions.key('menu')).toBe('F10')
		expect(actions.key('log')).toBe('Alt + L')
		expect(actions.key('debug.panel')).toBe('Alt + Shift + D')
		expect(actions.key('layout.edit')).toBe('Alt + Shift + L')
	})

	it('are what the list of the keys is made of, with the game’s own keys for a hero', () => {
		const lines = shortcutsOf(new Actions(actionsOf(plainView))).flatMap((group) => group.shortcuts)
		const keys = (does: string) => (lines.find((line) => line.does === does) ?? lines.find((line) => line.does.startsWith(does)))?.keys
		expect(keys('Abilities')).toBe('Q  W  E  R')
		expect(keys('Put a point')).toBe('Ctrl + Q  Ctrl + W  Ctrl + E  Ctrl + R')
		expect(keys('Open the shop')).toBe('P')
		expect(keys('Select the group')).toBe('1 to 0, Alt + 1 to 0')
		expect(keys('Save what is selected')).toBe('Ctrl + 1 to 0, Alt + Shift + 1 to 0')
		expect(keys('Select a hero')).toBe('F1 to F4')
		expect(keys('Move')).toBe('M')
		expect(keys('Order: after what is already ordered')).toBe('Shift + Right click')
	})

	it('are changed by the game: its own added, the client’s on other keys or left out', () => {
		const sold: string[] = []
		const actions = new Actions(
			actionsOf({
				units: {
					looks: {}
				},
				input: {
					keys: {
						actions: {
							add: [{ id: 'td.sell', label: 'Sell the tower', group: 'Towers', default: ['Delete'], run: () => void sold.push('sold') }],
							hide: ['group.*', 'chat.all'],
							change: { 'worker.idle': { default: ['F9'] } }
						}
					}
				}
			})
		)
		expect(actions.list()[0].id).toBe('td.sell')
		expect(actions.def('group.select.1')).toBeUndefined()
		expect(actions.def('chat.all')).toBeUndefined()
		expect(actions.key('worker.idle')).toBe('F9')
		expect(actions.press('td.sell')).toBe(true)
		expect(sold).toEqual(['sold'])
		expect(shortcutsOf(actions).at(-1)).toEqual({ title: 'Towers', shortcuts: [{ keys: 'Del', does: 'Sell the tower' }] })
	})
})
