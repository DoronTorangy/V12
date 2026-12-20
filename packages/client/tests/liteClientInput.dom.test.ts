/**
 * The player's hands on the renderer of our own (`lite/client`: `LiteClientInput`), over the client's own
 * `InputController` and `Hands` with what is under a pixel answered by `ScreenPick` and `CameraMaths` from the lite
 * camera: the cases the client's input is held to (`input.dom.test.ts` holds the same `InputController` to the keys
 * and buttons over a stand-in of the screen), here with the pointer on real places of the screen. A click selects the
 * unit under it and Shift adds; a second click soon after selects its kind in view; a box dragged selects what is in
 * it; a right click orders what is selected to the ground under it; a group kept under a number comes back; with the
 * hands taken off nothing answers; and what is selected is ringed on the ground, an order's ring fading after
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalSession, type PlayerCommand } from '@v12-engine/engine'
import { Actions, setLayoutMap } from '#client/client/actions'
import { actionsOf } from '#client/client/gameActions'
import type { GameClient } from '#client/client/GameClient'
import { type EntityView, GameState } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import { Hands } from '#client/client/hands/hands'
import { PingWheel } from '#client/client/game/pingWheel'
import { PlayerPings } from '#client/client/game/playerPings'
import type { PlayerController } from '#client/client/PlayerController'
import { pageRuntime } from '#client/client/runtime'
import { createPauseMenu } from '#client/client/screens/menu'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { CameraMaths, RtsCamera } from '#client/lite/camera/index'
import { LiteClientInput, type LiteInputHost } from '#client/lite/client/index'
import { PickIndex, ScreenPick } from '#client/lite/picking/index'
import { PLAYER, run, testWorld } from './helpers'

const WIDTH = 800
const HEIGHT = 600
// (a click on bare ground puts the selection away here: the client keeps it unless the game says)
const view: GameView = { units: { looks: {} }, input: { selection: { clickEmpty: 'clear' } } }

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo.splice(0)) each()
	document.body.replaceChildren()
	setLayoutMap()
})

/** A game as far as the hands go, on the lite screen: three soldiers and a worker of the player's in view of the lite camera */
async function setup() {
	const world = await testWorld()
	const soldiers = [0, 1, 2].map((n) => world.spawn('soldier', PLAYER, { x: 18 + n * 2.5, z: 20 }))
	const worker = world.spawn('worker', PLAYER, { x: 21, z: 24 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	const send = session.send.bind(session)
	session.send = (command) => (sent.push(command), send(command))
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const { terrain } = session
	const ui = createUi()
	const keys = new Actions(actionsOf(view))
	const main = document.createElement('main')
	const canvas = document.createElement('canvas')
	Object.defineProperty(canvas, 'clientWidth', { value: WIDTH })
	Object.defineProperty(canvas, 'clientHeight', { value: HEIGHT })
	canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0 }) as DOMRect
	Object.assign(canvas, { setPointerCapture: () => {}, hasPointerCapture: () => false, releasePointerCapture: () => {} })
	main.append(canvas)
	document.body.append(main)
	// the lite camera over the units, its matrices worked out as the world does each frame (`LiteWorldView.placed`)
	const camera = new RtsCamera(canvas, terrain, {}, keys)
	camera.lookAt({ x: 21, z: 21 })
	camera.update(0)
	const maths = new CameraMaths().update(camera.view, WIDTH, HEIGHT)
	const screen = new ScreenPick<EntityView>(new PickIndex(), maths, terrain, {
		entities: () => state.entities.values(),
		get: (id) => state.entities.get(id),
		items: () => state.items,
		mayCommand: (entity) => state.mayCommand(entity),
		spanOf: () => ({ bottom: 0, top: 1.6 }),
		drawnBox: () => undefined,
		middleOf: () => 0.8
	})
	const rings = new Map<string, GroundRing>()
	const client = testClient<
		{ inputLocked: boolean; root: HTMLElement } & Pick<
			GameClient,
			'pointer' | 'selectionBox' | 'groundAt' | 'entityAt' | 'itemAt' | 'boxCandidates' | 'cutInput'
		>
	>({
		runtime: pageRuntime,
		controller: null as unknown as PlayerController,
		state,
		view,
		ui,
		keys,
		session,
		root: main,
		inputLocked: false,
		pointer: null,
		selectionBox: null,
		peekBars: false,
		following: false,
		camera,
		debugTools: { spawnTool: null, fxTool: null, setSpawnTool: () => {}, update: () => {} },
		groundAt: (x: number, y: number) => screen.groundAt(x, y),
		entityAt: (x: number, y: number) => screen.entityAt(x, y),
		itemAt: (x: number, y: number) => screen.itemAt(x, y),
		boxCandidates: (rect: { x: number; y: number; width: number; height: number }) => screen.boxCandidates(rect),
		settings: { get: () => 18, def: () => ({}) },
		layout: { editing: () => false, edit: () => {} },
		log: { debug: () => {}, warn: () => {}, error: () => {}, info: () => {} },
		cutInput: () => {}
	})
	const controller = new Hands(session, state, ui, view, keys, client)
	const pings = new PlayerPings({ send: () => {}, allowed: () => [], warn: () => {}, now: () => 0 }, undefined)
	Object.assign(client, { stopped: null, controller, menu: createPauseMenu(client), pings, pingWheel: new PingWheel(pings, undefined) })
	keys.context = client
	const input = new LiteClientInput(client as unknown as LiteInputHost, {
		canvas,
		audio: { respond: () => {}, click: () => {} },
		hud: () => ({ minimapView: undefined }),
		rings: { set: (name, ring) => (ring ? rings.set(name, ring) : rings.delete(name), true) },
		camera
	})
	// the client's own members the hands write through are the hands' here
	Object.defineProperties(client, {
		pointer: { get: () => input.pointer, set: (at) => (input.pointer = at) },
		selectionBox: { get: () => input.selectionBox, set: (box) => (input.selectionBox = box) },
		inputLocked: { get: () => input.locked }
	})
	undo.push(() => {
		input.dispose()
		camera.dispose()
	})
	/** Where a unit is on the screen: its middle */
	const at = (id: number) => {
		const entity = state.get(id)!
		const point = screen.project(entity.pos.x, terrain.heightAt(entity.pos.x, entity.pos.z) + 0.8, entity.pos.z)
		if (!point) throw new Error(`unit ${id} is behind the camera`)
		return point
	}
	const pointer = (type: string, button: number, point: { x: number; y: number }, init: PointerEventInit = {}) =>
		canvas.dispatchEvent(new PointerEvent(type, { button, buttons: type === 'pointerup' ? 0 : 1, clientX: point.x, clientY: point.y, pointerId: 1, bubbles: true, ...init }))
	const click = (button: number, point: { x: number; y: number }, init: PointerEventInit = {}) => {
		pointer('pointerdown', button, point, init)
		pointer('pointerup', button, point, init)
	}
	const drag = (from: { x: number; y: number }, to: { x: number; y: number }) => {
		pointer('pointerdown', 0, from)
		pointer('pointermove', 0, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })
		pointer('pointermove', 0, to)
		const box = input.selectionBox
		pointer('pointerup', 0, to)
		return box
	}
	const key = (code: string, init: KeyboardEventInit = {}) => {
		document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init }))
		document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }))
	}
	const frame = (dt = 1 / 60) => input.drawMarks({ dt, alpha: 1, frozen: false } as never)
	return { input, controller, sent, soldiers, worker, state, screen, rings, at, click, drag, key, frame, camera }
}

describe('the hands on the lite screen', () => {
	it('selects the unit under a click, adds another with Shift, and nothing on bare ground', async () => {
		const { controller, soldiers, worker, at, click } = await setup()
		click(0, at(soldiers[0].id))
		expect(controller.selection).toEqual([soldiers[0].id])
		// (one of another kind: a second click on the same kind soon after is the double click)
		click(0, at(worker.id), { shiftKey: true })
		expect([...controller.selection].sort()).toEqual([soldiers[0].id, worker.id].sort())
		click(0, { x: 40, y: 40 })
		expect(controller.selection).toEqual([])
	})

	it('selects every unit of the kind in view at a second click soon after', async () => {
		const { controller, soldiers, worker, at, click } = await setup()
		click(0, at(soldiers[1].id))
		click(0, at(soldiers[1].id))
		expect([...controller.selection].sort()).toEqual(soldiers.map((each) => each.id).sort())
		expect(controller.selection).not.toContain(worker.id)
	})

	it('selects what a box dragged holds, the box shown while it is dragged', async () => {
		const { controller, soldiers, worker, at, drag } = await setup()
		const [left, right] = [at(soldiers[0].id), at(soldiers[1].id)]
		const box = drag({ x: left.x - 30, y: left.y - 40 }, { x: right.x + 20, y: right.y + 40 })
		expect(box && box.width).toBeGreaterThan(20)
		expect([...controller.selection].sort()).toEqual([soldiers[0].id, soldiers[1].id].sort())
		expect(controller.selection).not.toContain(worker.id)
	})

	it('orders what is selected to the ground under a right click, and nothing with nothing selected', async () => {
		const { sent, soldiers, at, click, screen } = await setup()
		const spot = { x: 600, y: 200 }
		click(2, spot)
		expect(sent.filter((command) => command.type !== 'select')).toEqual([])
		click(0, at(soldiers[0].id))
		click(2, spot)
		const order = sent.find((command) => 'point' in command && 'entities' in command) as { point: { x: number; z: number }; entities: number[] } | undefined
		const ground = screen.groundAt(spot.x, spot.y)!
		expect(order?.entities).toEqual([soldiers[0].id])
		expect(order!.point.x).toBeCloseTo(ground.x, 3)
		expect(order!.point.z).toBeCloseTo(ground.z, 3)
	})

	it('keeps a group under a number and brings it back', async () => {
		const { controller, soldiers, worker, at, click, key } = await setup()
		click(0, at(soldiers[0].id))
		click(0, at(worker.id), { shiftKey: true })
		key('Digit1', { ctrlKey: true })
		click(0, { x: 40, y: 40 })
		expect(controller.selection).toEqual([])
		key('Digit1')
		expect([...controller.selection].sort()).toEqual([soldiers[0].id, worker.id].sort())
	})

	it('answers nothing while the hands are taken off, and again once they are back', async () => {
		const { input, controller, soldiers, at, click, camera } = await setup()
		const back = input.lock()
		expect(input.locked).toBe(true)
		expect(camera.held).toBe(true)
		click(0, at(soldiers[0].id))
		expect(controller.selection).toEqual([])
		expect(input.pick()).toBeUndefined()
		back()
		expect(camera.held).toBe(false)
		click(0, at(soldiers[0].id))
		expect(controller.selection).toEqual([soldiers[0].id])
	})

	it('rings what is selected on the ground, and an order’s spot for a moment', async () => {
		const { soldiers, at, click, frame, rings, state } = await setup()
		click(0, at(soldiers[0].id))
		frame()
		const ring = rings.get(`ring:${soldiers[0].id}`)!
		expect(ring.x).toBeCloseTo(state.get(soldiers[0].id)!.pos.x, 3)
		click(2, { x: 600, y: 200 })
		frame()
		expect([...rings.keys()].some((name) => name.startsWith('order '))).toBe(true)
		for (let i = 0; i < 40; i++) frame()
		expect([...rings.keys()].some((name) => name.startsWith('order '))).toBe(false)
		click(0, { x: 40, y: 40 })
		frame()
		expect(rings.has(`ring:${soldiers[0].id}`)).toBe(false)
	})

	it('finds the unit under a still pointer, and keeps the answer until the pointer, the tick or the camera moves', async () => {
		const { input, soldiers, at, screen } = await setup()
		let asked = 0
		const entityAt = screen.entityAt.bind(screen)
		screen.entityAt = (x, y) => (asked++, entityAt(x, y))
		input.pointer = at(soldiers[0].id)
		expect(input.pick()?.id).toBe(soldiers[0].id)
		expect(input.hoveredId).toBe(soldiers[0].id)
		input.pick()
		expect(asked).toBe(1)
		input.pointer = at(soldiers[1].id)
		expect(input.pick()?.id).toBe(soldiers[1].id)
		expect(asked).toBe(2)
	})
})
