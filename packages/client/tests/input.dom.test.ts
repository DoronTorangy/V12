/**
 * The keyboard and the pointer in a game (S9): every key and button is an action's, asked by where the key is, on the
 * player's own keys once they chose some; the card's keys first, a hero's own with a hero, the game's before the client's
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { pageRuntime } from '#client/client/runtime'
import { grantXp, LocalSession, pingKinds, type PlayerCommand } from '@v12-engine/engine'
import { Actions, setLayoutMap } from '#client/client/actions'
import { createPauseMenu } from '#client/client/screens/menu'
import { Settings } from '#client/client/settings'
import { actionsOf } from '#client/client/gameActions'
import type { GameClient } from '#client/client/GameClient'
import { GameState } from '#client/client/GameState'
import { InputController } from '#client/client/InputController'
import type { PlayerController } from '#client/client/PlayerController'
import { Hands } from '#client/client/hands/hands'
import { PlayerPings } from '#client/client/game/playerPings'
import { PingWheel } from '#client/client/game/pingWheel'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { presetPings } from '#client/client/game/pingDefs'
import { PLAYER, run, testWorld } from './helpers'

/** A view that draws nothing of its own, with a hero arena game's keys for heroes */
const plainView: GameView = {
	units: { looks: {} },
	input: {
		keys: { abilities: ['Q', 'W', 'E', 'R'], spells: ['D', 'F'], shop: 'P' }
	}
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	setLayoutMap()
})

/** A game as far as the keyboard and the pointer go: the player's hands for real, the rest of the client stood in for */
async function setup(view: GameView = plainView) {
	const world = await testWorld()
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
	const keys = new Actions(actionsOf(view))
	const main = document.createElement('main')
	const canvas = document.createElement('canvas')
	main.append(canvas)
	document.body.append(main)
	Object.assign(canvas, { setPointerCapture: () => {}, hasPointerCapture: () => false, releasePointerCapture: () => {} })
	const did: string[] = []
	let editing = false
	// the hands are made of the client, and the client has them: the one filled in once both are there
	const client = testClient<
		{ inputLocked: boolean } & Pick<GameClient, 'pointer' | 'selectionBox' | 'groundAt' | 'entityAt' | 'itemAt' | 'boxCandidates' | 'cutInput'>
	>({
		runtime: pageRuntime,
		controller: null as unknown as PlayerController,
		state,
		view,
		ui,
		keys,
		session,
		inputLocked: false,
		pointer: null,
		selectionBox: null,
		peekBars: false,
		following: false,
		debugTools: { spawnTool: null, setSpawnTool: () => {} },
		// the ground under a pixel, ten pixels to a cell
		groundAt: (x: number, y: number) => ({ x: x / 10, z: y / 10 }),
		entityAt: () => undefined,
		itemAt: () => undefined,
		boxCandidates: () => [],
		settings: { get: () => 18, def: () => ({}) },
		layout: { editing: () => editing, edit: (on = !editing) => void (editing = on) },
		toLastAlert: () => (did.push('alert'), true),
		saveView: (number: number) => void did.push(`save ${number}`),
		recallView: (number: number) => (did.push(`recall ${number}`), number === 1),
		skipCinematic: () => void did.push('skip'),
		skipLine: () => void did.push('next line'),
		// a key the hands-off screen hears: the cinematic's (D2)
		cutInput: (input: { kind: string; code?: string }) => void did.push(`cinematic hears ${input.code}`)
	})
	const controller = new Hands(session, state, ui, view, keys, client)
	const pings = new PlayerPings(
		{ send: (point, kind, to) => controller.ping(point, kind, to), allowed: () => pingKinds(world.registry), warn: () => {}, now: () => 0 },
		view.pings?.kinds
	)
	Object.assign(client, { controller, menu: createPauseMenu(client), pings, pingWheel: new PingWheel(pings, view.pings?.wheel) })
	keys.context = client
	const input = new InputController(client, canvas, main)
	undo.push(() => input.dispose())
	/** A key pressed with the focus nowhere in particular. True when the game took it from the page */
	const key = (code: string, init: KeyboardEventInit = {}, type = 'keydown', target: EventTarget = document.body) => {
		const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init })
		target.dispatchEvent(event)
		return event.defaultPrevented
	}
	const click = (button: number, init: PointerEventInit = {}) => {
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button, clientX: 300, clientY: 200, ...init }))
		canvas.dispatchEvent(new PointerEvent('pointerup', { button, clientX: 300, clientY: 200, ...init }))
	}
	/** The pointer pressed at a spot, moved, and let go: what it saw of the ping wheel on the way */
	const drag = (button: number, from: [number, number], to: [number, number], init: PointerEventInit = {}) => {
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button, buttons: 1, clientX: from[0], clientY: from[1], ...init }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button, buttons: 1, clientX: to[0], clientY: to[1], ...init }))
		const open = client.pingWheel.state()
		canvas.dispatchEvent(new PointerEvent('pointerup', { button, buttons: 0, clientX: to[0], clientY: to[1], ...init }))
		return open
	}
	return { client, controller, keys, sent, did, ui, soldier, worker, hero, key, click, drag, main }
}

describe('the army and the saved views', () => {
	it('selects every unit of the player’s that fights, not the workers; as the game says what its army is', async () => {
		const { controller, key, soldier, worker, hero } = await setup()
		expect(key('Backquote', { shiftKey: true })).toBe(true)
		expect([...controller.selection].sort()).toEqual([soldier.id, hero.id].sort())
		expect(controller.selection).not.toContain(worker.id)
		const heroesAlone = await setup({ ...plainView, input: { ...plainView.input, selection: { army: (entity) => !!entity.def.hero } } })
		heroesAlone.key('Backquote', { shiftKey: true })
		expect(heroesAlone.controller.selection).toEqual([heroesAlone.hero.id])
	})

	it('saves the view under a number with Ctrl (or Alt+Shift) and F1 to F4, and goes back to it with Shift', async () => {
		const { key, did } = await setup()
		expect(key('F2', { ctrlKey: true })).toBe(true)
		expect(key('F3', { altKey: true, shiftKey: true })).toBe(true)
		expect(key('F1', { shiftKey: true })).toBe(true)
		expect(did).toEqual(['save 2', 'save 3', 'recall 1'])
	})
})

describe('an order and what is given it', () => {
	const moves = (sent: readonly { type: string }[]) => sent.filter(({ type }) => type === 'order' || type === 'smart').length

	it('is sent as the button is let go, turned as it was dragged; at once where the view does without', async () => {
		const press = (type: string, x: number, buttons: number) =>
			[...document.querySelectorAll('canvas')].at(-1)!.dispatchEvent(new PointerEvent(type, { button: 2, buttons, clientX: x, clientY: 200 }))
		const { controller, soldier, sent } = await setup()
		controller.select([soldier.id])
		press('pointerdown', 300, 2)
		expect(moves(sent)).toBe(0)
		press('pointerup', 300, 0)
		expect(moves(sent)).toBe(1)

		const plain = await setup({ ...plainView, input: { ...plainView.input, dragToFace: false } })
		plain.controller.select([plain.soldier.id])
		press('pointerdown', 300, 2)
		expect(moves(plain.sent)).toBe(1)
		press('pointermove', 420, 2)
		press('pointerup', 420, 0)
		expect(moves(plain.sent)).toBe(1)
	})

	it('has the heroes first in a group', async () => {
		const { controller, soldier, worker, hero } = await setup()
		controller.select([worker.id, soldier.id, hero.id])
		expect(controller.selection[0]).toBe(hero.id)
	})
})

describe('a key in a game', () => {
	it('is an action’s by where it is, and on the player’s own keys once they chose', async () => {
		const { controller, keys, key, worker, did } = await setup()
		expect(key('F8')).toBe(true)
		expect(controller.selection).toEqual([worker.id])
		controller.select([])
		keys.bind('worker.idle', ['Ctrl+KeyI'])
		// its old key is nothing's now, and the page's
		expect(key('F8')).toBe(false)
		expect(controller.selection).toEqual([])
		expect(key('KeyI', { ctrlKey: true })).toBe(true)
		expect(controller.selection).toEqual([worker.id])
		expect(key('Backspace')).toBe(true)
		expect(did).toEqual(['alert'])
		// what is typed is not the game's
		const field = document.createElement('input')
		document.querySelector('main')!.append(field)
		expect(key('Backspace', {}, 'keydown', field)).toBe(false)
		expect(did).toEqual(['alert'])
	})

	it('presses the card’s button on it first, whatever character the keyboard makes there', async () => {
		const { controller, keys, key, soldier } = await setup()
		// a French keyboard: the key where A is makes q, and the one where Q is makes a
		setLayoutMap([
			['KeyA', 'q'],
			['KeyQ', 'a']
		])
		controller.select([soldier.id])
		expect(key('KeyA', { key: 'q' })).toBe(true)
		expect(controller.mode).toMatchObject({ kind: 'target', command: 'attack' })
		// the key that puts things away cancels what is aimed, before it opens anything
		expect(key('Escape')).toBe(true)
		expect(controller.mode.kind).toBe('normal')
		// no button of the card on it: the key where Q is turns the view for as long as it is down
		expect(key('KeyQ', { key: 'a' })).toBe(true)
		expect(keys.held('camera.turnLeft')).toBe(true)
		key('KeyQ', { key: 'a' }, 'keyup')
		expect(keys.held('camera.turnLeft')).toBe(false)
	})

	it('is a hero’s own while one is selected', async () => {
		const { controller, keys, key, hero, soldier, sent } = await setup()
		controller.select([soldier.id])
		controller.assignGroup(1)
		controller.select([hero.id])
		// Q is the hero's first ability, learnt or not: the view does not turn with it, and does with Alt
		expect(key('KeyQ')).toBe(true)
		expect(keys.held('camera.turnLeft')).toBe(false)
		expect(key('KeyQ', { altKey: true })).toBe(true)
		expect(keys.held('camera.turnLeft')).toBe(true)
		// Ctrl with it puts a point into the ability
		expect(key('KeyQ', { ctrlKey: true })).toBe(true)
		expect(sent.at(-1)).toMatchObject({ type: 'learn', ability: 'heal' })
		// 1 is what the hero carries, and the group with Alt
		expect(key('Digit1')).toBe(true)
		expect(controller.selection).toEqual([hero.id])
		expect(key('Digit1', { altKey: true })).toBe(true)
		expect(controller.selection).toEqual([soldier.id])
		// with no hero, 1 is the group
		controller.select([])
		key('Digit1')
		expect(controller.selection).toEqual([soldier.id])
	})

	it('leaves the numbers to the groups with a hero selected, in a game with nothing to carry', async () => {
		const { client, controller, key, hero, soldier } = await setup()
		Object.defineProperty(client.state.registry.items, 'size', { value: 0 })
		controller.select([soldier.id])
		controller.assignGroup(1)
		controller.select([hero.id])
		expect(key('Digit1')).toBe(true)
		expect(controller.selection).toEqual([soldier.id])
	})

	it('holds what is held for as long as it is down, until the window loses the keyboard', async () => {
		const { client, key } = await setup()
		expect(key('Space')).toBe(true)
		expect(client.following).toBe(true)
		// the key let go of is the game's too: a button with the focus would take the space for a click
		expect(key('Space', {}, 'keyup')).toBe(true)
		expect(client.following).toBe(false)
		key('AltLeft', { altKey: true })
		expect(client.peekBars).toBe(true)
		window.dispatchEvent(new Event('blur'))
		expect(client.peekBars).toBe(false)
	})

	it('waits while the menu is open or the hands are off, but for what puts things away', async () => {
		const { client, controller, key, did, worker } = await setup()
		// nothing to cancel: the menu
		expect(key('Escape')).toBe(true)
		expect(client.menu.open()).toBe(true)
		key('F8')
		expect(controller.selection).toEqual([])
		client.menu.go('keys')
		key('Escape')
		expect([client.menu.open(), client.menu.page()]).toEqual([true, 'main'])
		key('Escape')
		expect(client.menu.open()).toBe(false)
		// Esc a dialog took already (the menu's own closing it) does not open it again
		const taken = (event: Event) => event.preventDefault()
		document.addEventListener('keydown', taken, true)
		key('Escape')
		document.removeEventListener('keydown', taken, true)
		expect(client.menu.open()).toBe(false)
		// a cinematic: the same key skips it, and it stays the player's own
		client.inputLocked = true
		key('F8')
		key('Escape')
		expect(did).toEqual(['cinematic hears F8', 'skip'])
		client.keys.bind('back', ['KeyX'])
		key('Escape')
		key('KeyX')
		expect(did).toEqual(['cinematic hears F8', 'skip', 'cinematic hears Escape', 'skip'])
		client.inputLocked = false
		key('F8')
		expect(controller.selection).toEqual([worker.id])
	})

	it('is the game’s first: its own hook, then its own actions, then the client’s', async () => {
		const did: string[] = []
		const { key, keys } = await setup({
			...plainView,
			input: {
				...plainView?.input,
				keys: {
					...plainView.input?.keys,
					actions: {
						add: [
							{
								id: 'my.cheer',
								label: 'Cheer',
								group: 'My game',
								default: ['Backspace'],
								run: (_client, press) => void did.push(`cheer ${press.shift}`)
							},
							{ id: 'my.sometimes', label: 'Sometimes', group: 'My game', default: ['Tab'], run: () => false }
						]
					}
				},
				onKey: (event) => event.code === 'F8' && (did.push('onKey'), true)
			}
		})
		key('F8')
		key('Backspace')
		// one that says it is not its to do leaves the key to the next
		expect(key('Tab')).toBe(true)
		keys.on('my.cheer', () => (did.push('heard'), true))
		key('Backspace')
		expect(did).toEqual(['onKey', 'cheer false', 'heard'])
	})
})

describe('a button of the pointer in a game', () => {
	it('held with Ctrl opens the ping wheel there, sends what it is dragged toward as it is let go, nothing let go in the middle', async () => {
		// six of the client's ready-made pings on a ring of six, a look first
		const ring = ['look', 'danger', 'assist', 'onMyWay', 'missing', 'retreat'] as const
		const { drag, sent, key, client } = await setup({
			...plainView,
			pings: {
				...plainView?.pings,
				kinds: presetPings([...ring]),
				wheel: { slots: 6 }
			}
		})
		// straight up from where it opened: the first slot, a plain look
		const open = drag(0, [300, 200], [300, 100], { ctrlKey: true })
		expect(open).toMatchObject({ at: { x: 300, y: 200 }, ground: { x: 30, z: 20 }, hovered: 'look' })
		expect(sent.at(-1)).toMatchObject({ type: 'ping', kind: 'look', point: { x: 30, z: 20 }, to: 'allies' })
		expect(client.pingWheel.state()).toBeNull()
		// straight down: the slot across
		const down = drag(0, [300, 200], [300, 300], { ctrlKey: true })
		expect(sent.at(-1)).toMatchObject({ type: 'ping', kind: down!.hovered })
		expect(down!.hovered).not.toBe('look')
		// let go in the middle: nothing
		const before = sent.length
		drag(0, [300, 200], [305, 203], { ctrlKey: true })
		expect(sent).toHaveLength(before)
		// Esc puts it away while it is held
		const canvas = document.querySelector('canvas')!
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 300, clientY: 200, ctrlKey: true }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 300, clientY: 100, ctrlKey: true }))
		expect(key('Escape')).toBe(true)
		expect(client.pingWheel.state()).toBeNull()
		canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, clientX: 300, clientY: 100, ctrlKey: true }))
		expect(sent).toHaveLength(before)
	})

	it('is an action’s: what selects, what orders, what pings, each where the player put it', async () => {
		const { controller, keys, click, soldier, sent } = await setup()
		controller.select([soldier.id])
		click(2)
		expect(sent.at(-1)).toMatchObject({ type: 'smart', queue: false })
		click(2, { shiftKey: true })
		expect(sent.at(-1)).toMatchObject({ queue: true })
		click(0, { altKey: true })
		expect(sent.at(-1)).toMatchObject({ type: 'ping' })
		// the other way round, as some play
		keys.bind('order', ['MouseLeft'])
		keys.bind('select', ['MouseRight'])
		const before = sent.length
		click(0)
		expect(sent).toHaveLength(before + 1)
		expect(sent.at(-1)).toMatchObject({ type: 'smart' })
		// a click on nothing with the button that selects: what is selected stays
		click(2)
		expect(controller.selection).toEqual([soldier.id])
	})

	it('a right-click held takes the formation of the keys held with it as they change: Ctrl pressed meanwhile a circle, let go the plain order again', async () => {
		const { controller, soldier, worker, hero, sent, main } = await setup()
		const canvas = main.querySelector('canvas')!
		controller.select([soldier.id, worker.id, hero.id])
		const event = (type: string, buttons: number, ctrlKey = false) =>
			canvas.dispatchEvent(new PointerEvent(type, { button: 2, buttons, clientX: 300, clientY: 200, ctrlKey }))
		const ctrl = (type: 'keydown' | 'keyup') =>
			window.dispatchEvent(new KeyboardEvent(type, { code: 'ControlLeft', key: 'Control', ctrlKey: type === 'keydown' }))
		const smart = () => sent.splice(0).filter((command) => command.type === 'smart') as { formation?: string }[]
		// pressed plain, Ctrl pressed while it is held: a circle
		event('pointerdown', 2)
		ctrl('keydown')
		event('pointerup', 0, true)
		expect(smart().map((command) => command.formation)).toEqual(['circle'])
		// pressed with Ctrl, which is let go of before the button: the plain order
		event('pointerdown', 2, true)
		ctrl('keyup')
		event('pointerup', 0)
		expect(smart().map((command) => command.formation)).toEqual([undefined])
		// and Ctrl held all along
		event('pointerdown', 2, true)
		event('pointerup', 0, true)
		expect(smart().map((command) => command.formation)).toEqual(['circle'])
	})

	it('a right-click dragged turns the formation: ghosts where each unit would stand, and the order sent with the way it points (MF5)', async () => {
		const { controller, soldier, worker, hero, sent, main } = await setup()
		const canvas = main.querySelector('canvas')!
		controller.select([soldier.id, worker.id, hero.id])
		const event = (type: string, x: number, y: number, buttons: number) =>
			canvas.dispatchEvent(new PointerEvent(type, { button: 2, buttons, clientX: x, clientY: y }))
		// held and not moved: nothing is sent yet, and there is nothing to draw
		event('pointerdown', 300, 200, 2)
		expect(sent.filter((command) => command.type === 'smart')).toHaveLength(0)
		expect(controller.formationGhosts({ x: 30, z: 20 }, undefined)).toHaveLength(3)
		// dragged to the east (ten pixels a cell): the drag points east, 90 degrees
		event('pointermove', 340, 200, 2)
		const ghosts = controller.formationGhosts({ x: 30, z: 20 }, Math.PI / 2)!
		expect(ghosts.map((ghost) => ghost.id).sort()).toEqual([soldier.id, worker.id, hero.id].sort())
		for (const ghost of ghosts) expect(ghost.radius).toBeGreaterThan(0)
		// turned, the places are not where the same group would stand facing the other way (the geometry is the engine's, `formations.test`)
		const at = (facing: number) => controller.formationGhosts({ x: 30, z: 20 }, facing)!.map((ghost) => ghost.at)
		expect(at(Math.PI / 2)).not.toEqual(at(0))
		expect(at(Math.PI / 2)).toEqual(ghosts.map((ghost) => ghost.at))
		event('pointerup', 340, 200, 0)
		const smart = sent.filter((command) => command.type === 'smart')
		expect(smart).toHaveLength(1)
		expect(smart[0]).toMatchObject({ type: 'smart', point: { x: 30, z: 20 }, queue: false })
		expect((smart[0] as { facing: number }).facing).toBeCloseTo(Math.PI / 2, 5)
		// a click, or a drag that comes back to where it began, is the plain order: no facing
		sent.length = 0
		event('pointerdown', 300, 200, 2)
		event('pointermove', 330, 200, 2)
		event('pointermove', 301, 200, 2)
		event('pointerup', 301, 200, 0)
		expect(sent.at(-1)).toMatchObject({ type: 'smart' })
		expect(sent.at(-1)).not.toHaveProperty('facing')
		// let go where the release was not heard: the order still goes
		sent.length = 0
		event('pointerdown', 300, 200, 2)
		event('pointermove', 300, 260, 2)
		event('pointermove', 300, 261, 0)
		expect(sent.at(-1)).toMatchObject({ type: 'smart', facing: 0 })
	})

	it('on nothing selectable keeps what is selected, as the game says; Esc lets go of it before the menu', async () => {
		const { client, controller, keys, click, key, soldier, worker } = await setup()
		controller.select([soldier.id])
		// the ground: it stays
		click(0)
		expect(controller.selection).toEqual([soldier.id])
		// a box that catches nothing: it stays too
		const canvas = document.querySelector('canvas')!
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 200, clientY: 200 }))
		canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, clientX: 200, clientY: 200 }))
		expect(controller.selection).toEqual([soldier.id])
		// another unit: that one
		const at = client.state.get(worker.id)!
		Object.assign(client, { entityAt: () => at })
		click(0)
		expect(controller.selection).toEqual([worker.id])
		Object.assign(client, { entityAt: () => undefined })
		// Esc lets go of it, and opens the menu once nothing is selected
		expect(key('Escape')).toBe(true)
		expect(controller.selection).toEqual([])
		expect(client.menu.open()).toBe(false)
		key('Escape')
		expect(client.menu.open()).toBe(true)
		key('Escape')
		// a locked selection stays: Esc goes on to the menu
		controller.select([soldier.id])
		controller.setSelectionLocked(true)
		key('Escape')
		expect([controller.selection, client.menu.open()]).toEqual([[soldier.id], true])
		key('Escape')
		// the action that lets go of it, on a key of the player's own, does whether locked or not
		keys.bind('selection.clear', ['KeyX'])
		expect(key('KeyX')).toBe(true)
		expect(controller.selection).toEqual([])
		expect(key('KeyX')).toBe(false)
	})

	it('ends a selection drag whose release was missed: on a move with the button up, or on the capture lost', async () => {
		const { client, controller, soldier } = await setup()
		const canvas = document.querySelector('canvas')!
		const box = { x: 100, y: 100, width: 100, height: 100 }
		const caught = [client.state.get(soldier.id)!]
		Object.assign(client, { boxCandidates: () => caught })
		// the release heard nowhere: the next move has no button down, and the box ends as a release would
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 200, clientY: 200 }))
		expect(client.selectionBox).toEqual(box)
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: -1, buttons: 0, clientX: 200, clientY: 200 }))
		expect(client.selectionBox).toBeNull()
		expect(controller.selection).toEqual([soldier.id])
		// the capture lost: the box is put away, nothing selected
		controller.select([])
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 200, clientY: 200 }))
		expect(client.selectionBox).toEqual(box)
		canvas.dispatchEvent(new PointerEvent('lostpointercapture'))
		expect(client.selectionBox).toBeNull()
		expect(controller.selection).toEqual([])
		// and the next move does not draw it again
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: -1, buttons: 1, clientX: 300, clientY: 300 }))
		expect(client.selectionBox).toBeNull()
	})

	it('takes a unit whose control is shared as its own: added with Shift, and grouped by a double click', async () => {
		// everything counts as the same sort, so that the double click groups the soldier with the worker
		const { client, controller, soldier, worker } = await setup({
			...plainView,
			input: {
				...plainView?.input,
				selection: { similar: () => true }
			}
		})
		// the worker is another player's, who shares control of it
		const other = client.state.get(worker.id)!
		Object.defineProperties(other, { owner: { value: PLAYER + 1 }, own: { value: { ...other.own, shared: true } } })
		controller.select([soldier.id])
		controller.select([worker.id], { add: true })
		expect([...controller.selection].sort()).toEqual([soldier.id, worker.id].sort())
		// a double click on it: everything that may be commanded and goes with it
		Object.assign(client, { entityAt: () => other })
		controller.select([])
		const canvas = document.querySelector('canvas')!
		for (let i = 0; i < 2; i++) {
			canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
			canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, clientX: 100, clientY: 100 }))
		}
		expect(controller.selection).toContain(soldier.id)
		expect(controller.selection).toContain(worker.id)
	})

	it('groups by a double click where the game left the setting of its range out (`hud.settings.hide`)', async () => {
		const view: GameView = {
			...plainView,
			input: { ...plainView.input, selection: { similar: () => true } },
			hud: { settings: { hide: ['selectRange'] } }
		}
		const { client, controller, soldier, worker, hero } = await setup(view)
		// the client's settings as the game has them: without the range (what their first values are read from stood in for)
		Object.assign(client, { sounds: { level: () => 1, setLevel: () => {} }, renderScale: 1 })
		const settings = new Settings(client, view.hud!.settings)
		Object.assign(client, { settings, entityAt: () => client.state.get(soldier.id) })
		const canvas = document.querySelector('canvas')!
		for (let i = 0; i < 2; i++) {
			canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
			canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, clientX: 100, clientY: 100 }))
		}
		expect([...controller.selection].sort()).toEqual([soldier.id, worker.id, hero.id].sort())
	})

	it('on nothing selectable clears what is selected where the game says so, in a word or click by click', async () => {
		const asked: unknown[] = []
		let rule: 'keep' | 'clear' = 'clear'
		const { client, controller, click, key, soldier } = await setup({
			...plainView,
			input: {
				...plainView?.input,
				selection: { ...plainView.input?.selection, clickEmpty: ({ selected, point }) => (asked.push([selected.map((e) => e.id), point]), rule) }
			}
		})
		controller.select([soldier.id])
		click(0)
		expect(controller.selection).toEqual([])
		expect(asked).toEqual([[[soldier.id], { x: 30, z: 20 }]])
		controller.select([soldier.id])
		// Shift adds: it stays, and nothing is asked
		click(0, { shiftKey: true })
		expect([controller.selection, asked.length]).toEqual([[soldier.id], 1])
		rule = 'keep'
		click(0)
		expect(controller.selection).toEqual([soldier.id])
		// the plain word 'clear': Esc is the menu's as before
		Object.assign(client.view, { input: { ...client.view.input, selection: { clickEmpty: 'clear' } } })
		key('Escape')
		expect([controller.selection, client.menu.open()]).toEqual([[soldier.id], true])
	})
})

describe('the pointer capture lost in a game', () => {
	const ring = ['look', 'danger', 'assist', 'onMyWay', 'missing', 'retreat'] as const

	it('while the ping wheel is held: it stays open, and the next move with the button up lets go of it as a release', async () => {
		const { client, sent } = await setup({
			...plainView,
			pings: {
				...plainView?.pings,
				kinds: presetPings([...ring]),
				wheel: { slots: 6 }
			}
		})
		const canvas = document.querySelector('canvas')!
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 300, clientY: 200, ctrlKey: true }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 300, clientY: 100, ctrlKey: true }))
		expect(client.pingWheel.open).toBe(true)
		const before = sent.length
		canvas.dispatchEvent(new PointerEvent('lostpointercapture'))
		// (the release may have gone to another window: nothing is sent until a move says the button is up)
		expect(sent).toHaveLength(before)
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: -1, buttons: 0, clientX: 300, clientY: 100 }))
		expect(client.pingWheel.state()).toBeNull()
		expect(sent.slice(before)).toMatchObject([{ type: 'ping', kind: 'look' }])
		// and once let go, nothing more: a move is only a move
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: -1, buttons: 0, clientX: 300, clientY: 150 }))
		expect(sent).toHaveLength(before + 1)
	})

	it('while a brush paints: the stroke ends, and the moves after it paint nothing', async () => {
		const { client } = await setup()
		const painted: unknown[] = []
		Object.assign(client.debugTools, { spawnTool: { brush: true }, paintAt: (ground: unknown, erase: boolean) => painted.push([ground, erase]) })
		const canvas = document.querySelector('canvas')!
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 120, clientY: 100 }))
		expect(painted).toEqual([
			[{ x: 10, z: 10 }, false],
			[{ x: 12, z: 10 }, false]
		])
		canvas.dispatchEvent(new PointerEvent('lostpointercapture'))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 140, clientY: 100 }))
		expect(painted).toHaveLength(2)
	})

	it('of another pointer: the drag of this one goes on', async () => {
		const { client } = await setup()
		const canvas = document.querySelector('canvas')!
		canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100, pointerId: 1 }))
		canvas.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: 200, clientY: 200, pointerId: 1 }))
		expect(client.selectionBox).not.toBeNull()
		canvas.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 2 }))
		expect(client.selectionBox).not.toBeNull()
		canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }))
		expect(client.selectionBox).toBeNull()
	})
})
