/**
 * The player's hands on the renderer of our own (`lite/client`: `LiteClientInput`), over the client's own
 * `InputController` and `Hands` with what is under a pixel answered by `ScreenPick` and `CameraMaths` from the lite
 * camera: the cases the client's input is held to (`input.dom.test.ts` holds the same `InputController` to the keys
 * and buttons over a stand-in of the screen), here with the pointer on real places of the screen. A click selects the
 * unit under it and Shift adds; a second click soon after selects its kind in view; a box dragged selects what is in
 * it; a right click orders what is selected to the ground under it; a group kept under a number comes back; with the
 * hands taken off nothing answers; what is selected is ringed on the ground; an order leaves one mark where it was given,
 * or inks, lights and rings what it points at, as the game's view says; a dragged one alone shows where each will stand
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalSession, type PlayerCommand, Terrain } from '@v12-engine/engine'
import { Actions, setLayoutMap } from '#client/client/actions'
import { actionsOf } from '#client/client/gameActions'
import type { GameClient } from '#client/client/GameClient'
import { type EntityView, GameState } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import { Hands } from '#client/client/hands/hands'
import { ClientPad, type PadHost } from '#client/client/pad/clientPad'
import { pads } from '#client/client/pad/reader'
import { PingWheel } from '#client/client/game/pingWheel'
import { PlayerPings } from '#client/client/game/playerPings'
import type { OutlineLook } from '#client/client/looks'
import type { PlayerController } from '#client/client/PlayerController'
import { pageRuntime } from '#client/client/runtime'
import { createPauseMenu } from '#client/client/screens/menu'
import { createUi } from '#client/client/ui'
import type { AimShown, GameView } from '#client/client/view'
import { CameraMaths, RtsCamera } from '#client/lite/camera/index'
import { LiteClientInput, type LiteInputHost } from '#client/lite/client/index'
import type { KitDraw, KitPlace } from '#client/lite/kit/index'
import { PickIndex, ScreenPick } from '#client/lite/picking/index'
import { ENEMY, NEUTRAL, PLAYER, run, testWorld } from './helpers'
import { fakePad } from './padFake'

const WIDTH = 800
const HEIGHT = 600
// (a click on bare ground puts the selection away here: the client keeps it unless the game says)
const plain: GameView = { units: { looks: {} }, input: { selection: { clickEmpty: 'clear' } } }

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo.splice(0)) each()
	document.body.replaceChildren()
	setLayoutMap()
})

/** A game as far as the hands go, on the lite screen: three soldiers and a worker of the player's in view of the lite camera */
/** The kit's shapes by their names, each copy the place it was last put */
function drawnShapes() {
	const shapes = new Map<string, Set<{ place: KitPlace }>>()
	const draw = {
		shape: (key: string) => {
			const copies = shapes.get(key) ?? new Set()
			shapes.set(key, copies)
			return {
				add: (place: KitPlace) => {
					const copy = { place }
					copies.add(copy)
					return { set: (next: KitPlace) => (copy.place = next), paint: () => {}, remove: () => copies.delete(copy), on: () => () => {} }
				},
				count: 0,
				dispose: () => {}
			}
		}
	} as unknown as KitDraw
	return { draw, of: (key: string) => [...(shapes.get(key) ?? [])].map(({ place }) => place) }
}

async function setup(said: Omit<Partial<GameView>, 'units'> & { units?: Partial<GameView['units']> } = {}, ground?: Terrain) {
	const view: GameView = { ...plain, ...said, units: { ...plain.units, ...said.units } }
	const world = await testWorld(ground)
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
	const shapes = drawnShapes()
	const outlined = new Map<number, OutlineLook>()
	const lit: [number, readonly number[]][] = []
	const hovered: (OutlineLook | undefined)[] = []
	Object.assign(client, { renderer: { kit: { hover: (_id: number | undefined, look: OutlineLook | undefined) => hovered.push(look) } } })
	const input = new LiteClientInput(client as unknown as LiteInputHost, {
		draw: shapes.draw,
		outline: (id, look) => (outlined.set(id, look), { remove: () => outlined.delete(id) }),
		light: (id, colour) => lit.push([id, colour]),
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
		canvas.dispatchEvent(
			new PointerEvent(type, {
				button,
				buttons: type === 'pointerup' ? 0 : 1,
				clientX: point.x,
				clientY: point.y,
				pointerId: 1,
				bubbles: true,
				...init
			})
		)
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
	return {
		world,
		session,
		shapes,
		outlined,
		lit,
		hovered,
		pointer,
		input,
		controller,
		sent,
		soldiers,
		worker,
		state,
		screen,
		rings,
		at,
		click,
		drag,
		key,
		frame,
		camera
	}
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
		const order = sent.find((command) => 'point' in command && 'entities' in command) as
			{ point: { x: number; z: number }; entities: number[] } | undefined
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

	it('marks a plain click on the ground once, however many go, and is gone in half a second', async () => {
		const { controller, soldiers, worker, click, frame, rings, shapes } = await setup()
		controller.select([...soldiers.map((each) => each.id), worker.id])
		click(2, { x: 600, y: 200 })
		frame()
		const marks = () => [...rings.keys()].filter((name) => name.startsWith('order '))
		expect(marks()).toHaveLength(1)
		expect(shapes.of('order-arrow')).toHaveLength(4)
		// (no place for each of them: not while the button is held still, nor after)
		expect(shapes.of('formation-ghost')).toHaveLength(0)
		// the arrows close on the point, and the ring with them
		const { x, z } = rings.get(marks()[0])!
		const out = () => shapes.of('order-arrow').map((place) => Math.hypot(place.x - x, place.z - z))
		const [wide, first] = [rings.get(marks()[0])!.radius, out()]
		for (let i = 0; i < 10; i++) frame()
		expect(rings.get(marks()[0])!.radius).toBeLessThan(wide / 2)
		out().forEach((far, i) => expect(far).toBeLessThan(first[i] - 0.5))
		for (let i = 0; i < 25; i++) frame()
		expect(marks()).toHaveLength(0)
		expect(shapes.of('order-arrow')).toHaveLength(0)
	})

	it('shows where each would stand while a right click is dragged, and not once it is let go', async () => {
		const { controller, soldiers, pointer, frame, shapes, sent } = await setup()
		controller.select(soldiers.map((each) => each.id))
		const held = { buttons: 2 }
		pointer('pointerdown', 2, { x: 500, y: 250 }, held)
		frame()
		expect(shapes.of('formation-ghost')).toHaveLength(0)
		pointer('pointermove', -1, { x: 600, y: 250 }, held)
		frame()
		expect(shapes.of('formation-ghost')).toHaveLength(3)
		pointer('pointerup', 2, { x: 600, y: 250 })
		frame()
		expect(shapes.of('formation-ghost')).toHaveLength(0)
		expect(shapes.of('order-arrow')).toHaveLength(4)
		expect(sent.at(-1)).toMatchObject({ type: 'smart', facing: expect.any(Number) })
	})

	it('lays the arrows on the ground as it slopes', async () => {
		// (a hill that rises a half to a cell the way of x)
		const heights = new Float32Array(49 * 49)
		for (let z = 0; z < 49; z++) for (let x = 0; x < 49; x++) heights[z * 49 + x] = x / 2
		const { controller, soldiers, click, frame, shapes } = await setup({}, new Terrain(48, 48, heights))
		controller.select([soldiers[0].id])
		click(2, { x: 450, y: 250 })
		frame()
		const arrows = shapes.of('order-arrow')
		expect(arrows).toHaveLength(4)
		for (const { x, y, yaw = 0, pitch = 0, roll = 0 } of arrows) {
			expect(y).toBeCloseTo(x / 2 + 0.08, 3)
			expect(Math.tan(-pitch)).toBeCloseTo(Math.sin(yaw) / 2, 3)
			expect(Math.tan(roll)).toBeCloseTo(Math.cos(yaw) / 2, 3)
		}
	})

	it('answers an order at something on that thing: inked, lit up and ringed in the colour of whose it is, then let go', async () => {
		const { world, session, state, controller, soldiers, worker, frame, rings, shapes, outlined, lit } = await setup({
			units: { whose: { own: [0, 0.5, 0], neutral: [0.5, 0.5, 0] } }
		})
		const foe = world.spawn('soldier', ENEMY, { x: 24, z: 26 })
		const beast = world.spawn('soldier', NEUTRAL, { x: 27, z: 26 })
		state.apply(session.snapshot())
		controller.select([soldiers[0].id])
		const ringed = () => [...rings].filter(([name]) => name.startsWith('order ')).map(([, ring]) => ring)
		controller.smart(foe.pos, state.get(foe.id), false)
		frame()
		expect([...outlined.keys()]).toEqual([foe.id])
		expect(lit[0][0]).toBe(foe.id)
		expect(ringed()).toHaveLength(1)
		expect(ringed()[0]).toMatchObject({ x: foe.pos.x, z: foe.pos.z })
		// (red, and no mark of the ground's beside)
		expect(ringed()[0].color[0]).toBeGreaterThan(ringed()[0].color[1] * 5)
		expect(shapes.of('order-arrow')).toHaveLength(0)
		// (pointed at again: one line, one ring)
		controller.smart(foe.pos, state.get(foe.id), false)
		frame()
		expect(ringed()).toHaveLength(1)
		for (let i = 0; i < 40; i++) frame()
		expect([outlined.size, ringed().length]).toEqual([0, 0])
		controller.smart(worker.pos, state.get(worker.id), false)
		frame()
		expect(ringed()[0].color).toEqual([0, 0.5, 0])
		controller.smart(beast.pos, state.get(beast.id), false)
		frame()
		expect(ringed().at(-1)!.color).toEqual([0.5, 0.5, 0])
	})

	it('marks as the game says: another size and time, a ring alone, or nothing', async () => {
		const ring = await setup({ pings: { mark: { style: 'ring', size: 2, lasts: 1 }, target: false } })
		ring.controller.select([ring.soldiers[0].id])
		ring.click(2, { x: 600, y: 200 })
		for (let i = 0; i < 40; i++) ring.frame()
		expect([...ring.rings.keys()].filter((name) => name.startsWith('order '))).toHaveLength(1)
		expect(ring.shapes.of('order-arrow')).toHaveLength(0)
		// (nothing of what is pointed at: the ground's mark in its place)
		ring.controller.smart(ring.worker.pos, ring.state.get(ring.worker.id), false)
		expect(ring.outlined.size).toBe(0)
		const none = await setup({ pings: { mark: false } })
		none.controller.select([none.soldiers[0].id])
		none.click(2, { x: 600, y: 200 })
		none.frame()
		expect([...none.rings.keys()].some((name) => name.startsWith('order '))).toBe(false)
	})

	it('draws a fine line round what the pointer is over where the game says none, and none where it says so', async () => {
		const usual = await setup()
		usual.input.pointer = usual.at(usual.soldiers[0].id)
		usual.input.pick()
		expect(usual.hovered.at(-1)).toMatchObject({ color: [0.2, 1, 0.25], width: 1.5 })
		// (an order just given it: its own line is the one to see)
		usual.controller.select([usual.soldiers[1].id])
		usual.controller.smart(usual.soldiers[0].pos, usual.state.get(usual.soldiers[0].id), false)
		usual.input.pick()
		expect(usual.hovered.at(-1)).toBeUndefined()
		const none = await setup({ units: { hover: false } })
		none.input.pointer = none.at(none.soldiers[0].id)
		none.input.pick()
		expect(none.hovered.at(-1)).toBeUndefined()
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

	it('leaves the aim of an ability to the game that draws its own, and tells it once there is none', async () => {
		const told: (AimShown | undefined)[] = []
		const own = await setup({ fx: { marks: { aim: (aim) => told.push(aim) } } })
		const from = { x: 20, z: 20 }
		Object.assign(own.controller, { indicator: () => ({ from, range: 6, at: 'pointer' }), indicated: () => 'bolt' })
		own.frame()
		expect(told.at(-1)).toMatchObject({ ability: 'bolt', from, range: 6 })
		expect(own.shapes.of('aim-range')).toHaveLength(0)
		Object.assign(own.controller, { indicator: () => undefined })
		own.frame()
		expect(told.at(-1)).toBeUndefined()
		// (and the client's, where the game says a colour or nothing)
		const usual = await setup()
		Object.assign(usual.controller, { indicator: () => ({ from, range: 6, at: 'pointer' }) })
		usual.frame()
		expect(usual.shapes.of('aim-range')).toHaveLength(1)
	})
})

describe('the hands by a controller', () => {
	async function played(said: Partial<GameView> = {}) {
		const all = await setup(said as never)
		const { input, controller } = all
		const host = (input as unknown as { client: PadHost }).client
		Object.assign(host, { project: (x: number, y: number, z: number) => all.screen.project(x, y, z) })
		document.elementFromPoint = () => host.root.querySelector('canvas')
		const pad = new ClientPad(host, host.root.querySelector('canvas')!, host.root)
		const fake = fakePad(pads)
		undo.push(() => {
			fake.gone()
			pad.dispose()
		})
		const go = (seconds: number) => {
			for (let t = 0; t < seconds - 1e-6; t += 0.016) {
				fake.frame()
				pad.frame(0.016)
			}
		}
		/** The cursor brought over a spot of the view by the stick, as a hand would */
		const over = (to: { x: number; y: number }) => {
			for (let i = 0; i < 400; i++) {
				const at = input.pointer ?? { x: WIDTH / 2, y: HEIGHT / 2 }
				const [x, y] = [to.x - at.x, to.y - at.y]
				const far = Math.hypot(x, y)
				if (input.pointer && far < 4) break
				const push = far > 40 ? 1 : 0.45
				fake.stick((x / (far || 1)) * push, (y / (far || 1)) * push)
				pad.frame(0.016)
			}
			fake.stick(0, 0)
		}
		return { ...all, pad, fake, go, over, controller }
	}

	it('selects and orders with a cursor of its own', async () => {
		const { controller, soldiers, at, fake, over, sent } = await played()
		over(at(soldiers[0].id))
		fake.tap('A')
		expect(controller.selection).toEqual([soldiers[0].id])
		over({ x: 300, y: 420 })
		fake.tap('X')
		expect(sent.at(-1)).toMatchObject({ type: 'smart', entities: [soldiers[0].id] })
	})

	it('drags a box with A held, and lets go of what is selected with B', async () => {
		const { controller, soldiers, at, fake, over } = await played()
		const spots = soldiers.map(({ id }) => at(id))
		over({ x: Math.min(...spots.map(({ x }) => x)) - 30, y: Math.min(...spots.map(({ y }) => y)) - 40 })
		fake.down('A')
		over({ x: Math.max(...spots.map(({ x }) => x)) + 30, y: Math.max(...spots.map(({ y }) => y)) + 30 })
		fake.up('A')
		expect(controller.selection).toEqual(expect.arrayContaining(soldiers.map(({ id }) => id)))
		fake.tap('B')
		expect(controller.mode.kind).toBe('normal')
	})

	it('pans the view with the right stick, and leaves a game with its own way of playing alone', async () => {
		const { camera, fake, pad } = await played()
		const was = camera.focus.x
		fake.stick(1, 0, true)
		pad.frame(0.1)
		expect(camera.focus.x).not.toBe(was)
		const own = await played({ input: { pad: { cursor: false } } })
		own.fake.stick(1, 0)
		own.pad.frame(0.1)
		expect(own.input.pointer).toBeNull()
		own.pad.aim({ x: 21, z: 21 })
		const point = own.screen.groundAt(own.input.pointer!.x, own.input.pointer!.y)!
		expect([point.x, point.z]).toEqual([expect.closeTo(21, 0), expect.closeTo(21, 0)])
	})
})
