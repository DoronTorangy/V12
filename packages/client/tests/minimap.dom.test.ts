/**
 * The minimap (`Minimap`), on a canvas that writes down what is drawn on it: the pointer on it (a press looks there,
 * a drag follows, the order button sends, the ping button pings, an ability being aimed is confirmed), the capture
 * given back, and the drawing (the dots by player and by side, what the game hides or changes, its layers in their
 * places, pings that fade, the view's outline, the fog, what is beyond the map's bounds darkened)
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocalSession, Terrain } from '@v12-engine/engine'
import { Actions } from '#client/client/actions'
import { actionsOf } from '#client/client/gameActions'
import type { GameClient } from '#client/client/GameClient'
import { GameState } from '#client/client/GameState'
import { mapPlacement, Minimap, type MinimapLook } from '#client/client/Minimap'
import type { GameView } from '#client/client/view'
import { ENEMY, PLAYER, run, testWorld } from './helpers'

/** Every call made on a context, in order, with the fill colour at the time */
type Call = { what: string; args: unknown[]; fill: unknown; stroke: unknown; alpha: unknown; on: HTMLCanvasElement }
function recorder(calls: Call[], on: HTMLCanvasElement) {
	const state: Record<string, unknown> = {}
	return new Proxy(state, {
		get: (_target, key) => {
			if (key === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
			if (key === 'getImageData')
				return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
			if (typeof key === 'string' && key in state) return state[key]
			return (...args: unknown[]) => {
				calls.push({ what: String(key), args, fill: state.fillStyle, stroke: state.strokeStyle, alpha: state.globalAlpha, on })
				return { addColorStop: () => undefined }
			}
		},
		set: (_target, key, value) => {
			state[key as string] = value
			return true
		}
	})
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

const plainView: GameView = {
	units: { looks: {} }
}

async function setup(look: MinimapLook = {}, view: GameView = plainView, terrain?: Terrain) {
	const world = await testWorld(terrain)
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const foe = world.spawn('soldier', ENEMY, { x: 24, z: 22 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const keys = new Actions(actionsOf(view))
	const calls: Call[] = []
	// (the canvases the minimap makes for itself, the dots' and the fog's, are written down too)
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
		return recorder(calls, this) as never
	})
	const canvas = document.createElement('canvas')
	document.body.append(canvas)
	const captured = new Set<number>()
	Object.assign(canvas, {
		setPointerCapture: (id: number) => captured.add(id),
		hasPointerCapture: (id: number) => captured.has(id),
		releasePointerCapture: (id: number) => captured.delete(id)
	})
	// 200 pixels over the map, from its corner at (0, 0)
	Object.defineProperty(canvas, 'clientWidth', { value: 200, configurable: true })
	canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200, x: 0, y: 0 }) as DOMRect
	const did: [string, ...unknown[]][] = []
	const note =
		(what: string, result?: unknown) =>
		(...args: unknown[]) => {
			did.push([what, ...args])
			return result
		}
	const { width, depth } = session.terrain
	const hands = {
		selection: [] as number[],
		mode: { kind: 'normal' } as { kind: 'normal' } | { kind: 'ability' } | { kind: 'target' },
		cancel: () => false,
		smart: note('smart'),
		confirmAbility: note('confirmAbility'),
		confirmTarget: note('confirmTarget')
	}
	const client = testClient<Pick<GameClient, 'mapPings' | 'viewCorners'> & { inputLocked: boolean }>({
		session,
		state,
		view,
		keys,
		hud: { minimap: () => look },
		mapPings: [] as { x: number; z: number; color: string; at: number }[],
		sideMarks: false,
		inputLocked: false as boolean,
		camera: { lookAt: note('lookAt') },
		pings: { quick: note('ping') },
		controller: hands,
		viewCorners: () => [
			{ x: 10, z: 10 },
			{ x: 30, z: 10 },
			{ x: 30, z: 30 },
			{ x: 10, z: 30 }
		]
	})
	keys.context = client
	const minimap = new Minimap(client, canvas)
	undo.push(() => minimap.dispose())
	const press = (init: PointerEventInit & { clientX: number; clientY: number }) =>
		canvas.dispatchEvent(new PointerEvent('pointerdown', { buttons: 1, ...init }))
	return { client, hands, minimap, canvas, calls, did, captured, press, soldier, foe, width, depth }
}

describe('the minimap’s pointer', () => {
	it('looks where it is pressed (the top of it is the far side of the map) and follows the drag, letting go of the capture at the end', async () => {
		const { canvas, press, did, captured, width, depth } = await setup()
		press({ button: 0, clientX: 100, clientY: 50, pointerId: 3 })
		expect(did).toEqual([['lookAt', { x: width / 2, z: depth * 0.75 }]])
		expect(captured.has(3)).toBe(true)
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 0, clientY: 200, buttons: 1 }))
		expect(did.at(-1)).toEqual(['lookAt', { x: 0, z: 0 }])
		// beyond the edge: held to the map
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 900, clientY: -50, buttons: 1 }))
		expect(did.at(-1)).toEqual(['lookAt', { x: width, z: depth }])
		canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3 }))
		expect(captured.has(3)).toBe(false)
		const looked = did.length
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 20, clientY: 20 }))
		expect(did).toHaveLength(looked)
	})

	it('stops following when the pointer is cancelled, and says where the pointer is over it while it is (hover), not after it leaves', async () => {
		const { canvas, press, did, minimap, width } = await setup()
		press({ button: 0, clientX: 10, clientY: 190, pointerId: 1 })
		canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }))
		const looked = did.length
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 100, clientY: 100 }))
		expect(did).toHaveLength(looked)
		expect(minimap.hover!.x).toBeCloseTo(width / 2)
		canvas.dispatchEvent(new PointerEvent('pointerleave'))
		expect(minimap.hover).toBeNull()
	})

	it('orders on the button that orders: a smart order there with Shift to queue; the map’s menu never opens', async () => {
		const { canvas, press, did, width, depth } = await setup()
		press({ button: 2, buttons: 2, clientX: 200, clientY: 0, shiftKey: true })
		expect(did).toEqual([['smart', { x: width, z: depth }, undefined, true]])
		const menu = new MouseEvent('contextmenu', { cancelable: true })
		canvas.dispatchEvent(menu)
		expect(menu.defaultPrevented).toBe(true)
	})

	it('cancels what is being aimed before an order, and pings for the allies on the ping button', async () => {
		const { hands, press, did } = await setup()
		const cancel = vi.fn(() => true)
		hands.cancel = cancel
		press({ button: 2, buttons: 2, clientX: 100, clientY: 100 })
		expect(cancel).toHaveBeenCalled()
		expect(did).toEqual([])
		press({ button: 0, clientX: 100, clientY: 100, altKey: true })
		expect(did).toEqual([['ping', expect.any(Object)]])
	})

	it('confirms an ability or a target being aimed at the spot, and does not move the camera for it', async () => {
		const { hands, press, did, width } = await setup()
		hands.mode = { kind: 'ability' }
		press({ button: 0, clientX: 0, clientY: 200, shiftKey: true })
		hands.mode = { kind: 'target' }
		press({ button: 0, clientX: 200, clientY: 200 })
		expect(did).toEqual([
			['confirmAbility', { x: 0, z: 0 }, undefined, true],
			['confirmTarget', { x: width, z: 0 }, undefined, false]
		])
	})

	it('does nothing while the player’s hands are off (`lockInput`: a cinematic that keeps the HUD), and lets go of a drag the lock came in', async () => {
		const { client, canvas, press, did, captured } = await setup()
		client.inputLocked = true
		// no order, no ping, no look, no capture
		press({ button: 2, buttons: 2, clientX: 100, clientY: 100 })
		press({ button: 0, clientX: 100, clientY: 100, altKey: true })
		press({ button: 0, clientX: 100, clientY: 100, pointerId: 4 })
		expect(did).toEqual([])
		expect(captured.has(4)).toBe(false)
		// a drag under way when the hands are taken off moves the view no more
		client.inputLocked = false
		press({ button: 0, clientX: 100, clientY: 100, pointerId: 5 })
		client.inputLocked = true
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 20, clientY: 20, buttons: 1 }))
		expect(did).toHaveLength(1)
	})

	it('hears nothing after it is disposed', async () => {
		const { minimap, press, did } = await setup()
		minimap.dispose()
		press({ button: 0, clientX: 100, clientY: 100 })
		expect(did).toEqual([])
	})
})

describe('the minimap’s drawing', () => {
	const filled = (calls: Call[]) => calls.filter((call) => call.what === 'fillRect').map((call) => call.fill)

	it('draws nothing while it has no size, and the ground, the dots, the fog and the view once it has one', async () => {
		const { canvas, calls, minimap } = await setup()
		Object.defineProperty(canvas, 'clientWidth', { value: 0, configurable: true })
		calls.length = 0
		minimap.draw()
		expect(calls).toEqual([])
		Object.defineProperty(canvas, 'clientWidth', { value: 200, configurable: true })
		minimap.draw()
		expect(canvas.width).toBe(canvas.height)
		const drawn = calls.map((call) => call.what)
		// the ground and the fog scaled to it on their own pictures; those and the dots put together, that on the canvas once; the view an outline, last before the clip is let go
		expect(calls.filter((call) => call.what === 'drawImage' && call.args.length === 9)).toHaveLength(2)
		expect(calls.filter((call) => call.what === 'drawImage' && call.on !== canvas && call.args.length === 3)).toHaveLength(3)
		expect(calls.filter((call) => call.what === 'drawImage' && call.on === canvas)).toHaveLength(1)
		expect(drawn.at(-1)).toBe('restore')
		expect(drawn.at(-2)).toBe('stroke')
		expect(drawn).toContain('closePath')
	})

	it('gives each side’s dots its own colour where the game or the player asks for sides, and the selected one white', async () => {
		const { minimap, calls, hands, soldier } = await setup({ allyColors: true, dotsEvery: 0 })
		minimap.draw()
		const sides = filled(calls)
		expect(sides).toContain('#3fd13a')
		expect(sides).toContain('#e2412f')
		calls.length = 0
		hands.selection = [soldier.id]
		minimap.draw()
		expect(filled(calls)).toContain('#ffffff')
		expect(filled(calls)).not.toContain('#3fd13a')
	})

	it('leaves out what the game hides, colours what it colours, and draws the dots again only every so often', async () => {
		const { minimap, calls, soldier } = await setup({
			dotsEvery: 0,
			entity: (entity) => (entity.id === soldier.id ? { color: 'hotpink', size: 9 } : { hidden: true })
		})
		minimap.draw()
		expect(filled(calls)).toEqual(['hotpink'])
		// 9 pixels at least: the unit is smaller than that on a map of this size
		const rect = calls.find((call) => call.what === 'fillRect')!.args as number[]
		expect(rect[2]).toBe(9)
		const slow = await setup({ dotsEvery: 3600 })
		slow.minimap.draw()
		const first = slow.calls.filter((call) => call.what === 'fillRect').length
		expect(first).toBeGreaterThan(0)
		slow.calls.length = 0
		slow.minimap.draw()
		expect(slow.calls.filter((call) => call.what === 'fillRect')).toHaveLength(0)
	})

	it('draws the game’s layers in their places: on the ground first, with the dots, over the fog last; a dark field without terrain', async () => {
		const order: string[] = []
		const layer = (id: string, at?: 'ground' | 'units' | 'over') => ({ id, at, draw: () => void order.push(id) })
		const { minimap, calls } = await setup({
			terrain: false,
			layers: [layer('over'), layer('units', 'units'), layer('ground', 'ground')],
			draw: () => void order.push('draw')
		})
		minimap.draw()
		expect(order).toEqual(['ground', 'units', 'over', 'draw'])
		// (the ground left out: a field, and only the fog is scaled)
		expect(calls.find((call) => call.what === 'fillRect')!.fill).toBe('#0d1218')
		expect(calls.filter((call) => call.what === 'drawImage' && call.args.length === 9)).toHaveLength(1)
		// the layers under the fog on what is put together, those over it on the canvas
		const given = new Map<string, unknown>()
		const seen = await setup({
			layers: [
				{ id: 'under', at: 'ground', draw: (context) => void given.set('under', context) },
				{ id: 'over', draw: (context) => void given.set('over', context) }
			]
		})
		seen.minimap.draw()
		expect(given.get('under')).toBeDefined()
		expect(given.get('under')).not.toBe(given.get('over'))
	})

	it('draws a ping as a ring that fades and is taken away when it is old', async () => {
		const { minimap, calls, client } = await setup()
		client.mapPings.push({ x: 10, z: 10, color: 'cyan', at: performance.now() }, { x: 20, z: 20, color: 'red', at: performance.now() - 10_000 })
		minimap.draw()
		expect(client.mapPings.map((ping) => ping.color)).toEqual(['cyan'])
		// (the ring is stroked in the ping's colour, a little faded; the old one has none)
		const rings = calls.filter((call) => call.what === 'stroke' && call.stroke === 'cyan')
		expect(rings).toHaveLength(1)
		expect(rings[0]!.alpha).toBeLessThanOrEqual(1)
		expect(calls.some((call) => call.stroke === 'red')).toBe(false)
	})

	it('draws the routes it is given, a line each', async () => {
		const { minimap, calls } = await setup()
		minimap.draw([
			{
				color: 'lime',
				points: [
					{ x: 0, z: 0 },
					{ x: 10, z: 10 },
					{ x: 20, z: 5 }
				]
			}
		] as never)
		const lines = calls.filter((call) => call.what === 'lineTo')
		// two for the route, three for the view's outline
		expect(lines).toHaveLength(2 + 3)
	})

	it('letterboxes a map longer one way: the same scale both ways, dark beside it, and the pointer held to the map (RV28)', async () => {
		expect(mapPlacement(200, 64, 32)).toEqual({ scale: 200 / 64, left: 0, top: 50 })
		expect(mapPlacement(200, 32, 64)).toEqual({ scale: 200 / 64, left: 50, top: 0 })
		const { minimap, calls, canvas, press, did, client } = await setup({ dotsEvery: 0 }, plainView, new Terrain(64, 32, new Float32Array(65 * 33)))
		minimap.draw()
		// dark first, then the ground and the fog the middle half of the height
		expect(calls.find((call) => call.what === 'fillRect')!.fill).toBe('#0d1218')
		const pictures = calls.filter((call) => call.what === 'drawImage' && call.args.length === 9)
		expect(pictures.map((call) => call.args.slice(5))).toEqual([
			[0, 50, 200, 100],
			[0, 50, 200, 100]
		])
		// the view's outline at the same scale: (10, 10) is 10 · 200 / 64 across, and that above the bottom of the map
		const start = calls.find((call) => call.what === 'moveTo' && call.on === canvas)!.args as number[]
		expect(start[0]).toBeCloseTo((10 * 200) / 64)
		expect(start[1]).toBeCloseTo(50 + ((32 - 10) * 200) / 64)
		// the middle is the middle; the bar above the map is its far edge
		press({ button: 0, clientX: 100, clientY: 100, pointerId: 1 })
		expect(did.at(-1)).toEqual(['lookAt', { x: 32, z: 16 }])
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 0, clientY: 10, buttons: 1 }))
		expect(did.at(-1)).toEqual(['lookAt', { x: 0, z: 32 }])
		expect(client.session.terrain.width).toBe(64)
	})

	it('shows only the map’s bounds, filling it: the pictures’ part in them, the view and the pointer in their cells', async () => {
		const terrain = new Terrain(64, 64, new Float32Array(65 * 65))
		terrain.bounds = { x: 8, z: 16, width: 48, depth: 32 }
		const { minimap, calls, canvas, press, did } = await setup({ dotsEvery: 0 }, plainView, terrain)
		minimap.draw()
		const mine = calls.filter((call) => call.on === canvas)
		const scaled = calls.filter((call) => call.what === 'drawImage' && call.args.length === 9)
		// 48 by 32 cells on 200 pixels: 200 / 48 a cell, the 32 deep in the middle of the height
		const k = 200 / 48
		const top = (200 - 32 * k) / 2
		expect(scaled).toHaveLength(2)
		for (const picture of scaled) {
			// of the picture, the cells of the bounds (its rows from the map's far edge): 64 - 48 = 16 from the top
			const per = (picture.args[0] as { width: number }).width / 64
			expect(picture.args.slice(1, 5)).toEqual([8 * per, 16 * per, 48 * per, 32 * per])
			expect(picture.args.slice(5).map((each) => Number((each as number).toFixed(6)))).toEqual([
				0,
				Number(top.toFixed(6)),
				200,
				Number((32 * k).toFixed(6))
			])
		}
		// nothing darkened, no line: all of it is play
		expect(calls.some((call) => call.what === 'strokeRect')).toBe(false)
		expect(calls.some((call) => call.what === 'fill' && call.args[0] === 'evenodd')).toBe(false)
		// the view's outline: its corner (10, 10) is 2 cells left of the bounds and 6 below them, clipped
		const start = mine.find((call) => call.what === 'moveTo')!.args as number[]
		expect(start[0]).toBeCloseTo((10 - 8) * k)
		expect(start[1]).toBeCloseTo(top + (48 - 10) * k)
		expect(mine.some((call) => call.what === 'clip')).toBe(true)
		// the middle of the minimap is the middle of the bounds; its corner, the bounds' far corner
		press({ button: 0, clientX: 100, clientY: 100, pointerId: 1 })
		expect(did.at(-1)).toEqual(['lookAt', { x: 32, z: 32 }])
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 0, clientY: 0, buttons: 1 }))
		expect(did.at(-1)).toEqual(['lookAt', { x: 8, z: 48 }])
	})

	it('darkens what is beyond the map’s bounds and draws a line round them where the whole map is asked for', async () => {
		const terrain = new Terrain(64, 64, new Float32Array(65 * 65))
		terrain.bounds = { x: 8, z: 16, width: 48, depth: 32 }
		const { minimap, calls } = await setup({ dotsEvery: 0, whole: true }, plainView, terrain)
		minimap.draw()
		const mine = calls
		const shade = mine.findIndex((call) => call.what === 'fill' && call.args[0] === 'evenodd')
		expect(shade).toBeGreaterThan(mine.findIndex((call) => call.what === 'drawImage' && call.args.length === 9))
		expect(mine[shade].fill).toMatch(/^rgba\(/)
		// the bounds at 200 / 64 a cell, their top the far side: z 48 is 16 cells below the map's top
		const line = mine.find((call) => call.what === 'strokeRect')!
		const k = 200 / 64
		expect(line.args).toEqual([8 * k, 16 * k, 48 * k, 32 * k])
		const outline = mine.map((call) => call.what).lastIndexOf('moveTo')
		expect(mine.findIndex((call) => call.what === 'strokeRect')).toBeLessThan(outline)
	})

	it('draws no bounds for a map that is all play area', async () => {
		const { minimap, calls } = await setup({ dotsEvery: 0 })
		minimap.draw()
		expect(calls.some((call) => call.what === 'strokeRect')).toBe(false)
	})
})

describe('the minimap redraws what changed (PF10)', () => {
	/** Corners that can be moved, a minimap with no dots due, drawn once */
	async function drawnOnce(look: MinimapLook = { dotsEvery: 3600 }) {
		const made = await setup(look)
		let corners = [
			{ x: 10, z: 10 },
			{ x: 30, z: 10 },
			{ x: 30, z: 30 },
			{ x: 10, z: 30 }
		]
		made.client.viewCorners = () => corners.map((corner) => ({ ...corner }))
		made.minimap.draw()
		made.calls.length = 0
		return { ...made, moveView: () => (corners = corners.map((corner) => ({ x: corner.x + 1, z: corner.z }))) }
	}
	const painted = (calls: Call[], canvas: HTMLCanvasElement) => calls.filter((call) => call.what === 'drawImage' && call.on === canvas).length
	const scaled = (calls: Call[]) => calls.filter((call) => call.what === 'drawImage' && call.args.length === 9).length

	it('leaves the canvas as it is on a frame where nothing changed', async () => {
		const { minimap, calls } = await drawnOnce()
		minimap.draw()
		minimap.draw()
		expect(calls.filter((call) => call.what !== 'getContext')).toEqual([])
	})

	it('paints the view again as it moves, scaling nothing and putting nothing together', async () => {
		const { minimap, calls, canvas, moveView } = await drawnOnce()
		moveView()
		minimap.draw()
		expect(painted(calls, canvas)).toBe(1)
		expect(calls.filter((call) => call.what === 'drawImage' && call.on !== canvas)).toEqual([])
		expect(calls.at(-2)!.what).toBe('stroke')
	})

	it('puts it together as the dots are due, the ground and the fog not scaled again', async () => {
		const { minimap, calls, canvas } = await drawnOnce({ dotsEvery: 0 })
		minimap.draw()
		expect(painted(calls, canvas)).toBe(1)
		expect(scaled(calls)).toBe(0)
	})

	it('paints the ground again where it was reshaped, a cell wider, and there alone', async () => {
		const { minimap, calls, canvas, depth } = await drawnOnce()
		minimap.groundChanged({ x: 10, z: 12, width: 4, depth: 3 })
		minimap.draw()
		const put = calls.filter((call) => call.what === 'putImageData')
		expect(put).toHaveLength(1)
		const [image, left, top] = put[0]!.args as [ImageData, number, number]
		const each = image.width / 6
		expect([image.height / each, left / each, top / each]).toEqual([5, 9, depth - 11 - 5])
		expect(painted(calls, canvas)).toBe(1)
		calls.length = 0
		minimap.draw()
		expect(calls).toEqual([])
	})

	it('writes the fog only where a cell changed, and scales it then; a new version with the same cells paints nothing', async () => {
		const { minimap, calls, canvas, client, width } = await drawnOnce()
		const fog = client.session.fog()
		const shown = { ...fog, visible: fog.visible, explored: fog.explored }
		client.session.fog = () => shown
		shown.version = fog.version + 1
		minimap.draw()
		expect(calls.filter((call) => call.what === 'putImageData')).toEqual([])
		expect(painted(calls, canvas)).toBe(0)

		const cell = Array.from(shown.visible).findIndex((value) => !value)
		const row = Math.floor(cell / width)
		shown.visible = Uint8Array.from(shown.visible)
		;(shown.visible as Uint8Array)[cell] = 1
		shown.version++
		minimap.draw()
		// only that row of the picture, its rows counted from the far side
		const put = calls.filter((call) => call.what === 'putImageData')
		expect(put).toHaveLength(1)
		expect(put[0]!.args.slice(1)).toEqual([0, 0, 0, shown.depth - 1 - row, width, 1])
		expect(scaled(calls)).toBe(1)
		expect(painted(calls, canvas)).toBe(1)
	})

	it('draws the fog as dark as the world does, whole again only as that changes, and as before once it does not', async () => {
		const { minimap, calls, client, width, depth } = await drawnOnce({ dotsEvery: 0 })
		const bytes = new Uint8Array(width * depth).fill(15)
		// a cell in sight, one seen before
		bytes[0] = 255
		bytes[1] = 128
		const drawn = { bytes, moved: 1, explored: 0.5, unexplored: 0.06 }
		Object.assign(client, { fogDrawn: drawn })
		const puts = () => calls.filter((call) => call.what === 'putImageData')
		minimap.draw()
		expect(puts()).toHaveLength(1)
		const { data } = puts()[0]!.args[0] as ImageData
		// (its rows are counted from the far side)
		const at = (cell: number) => data.subarray((depth - 1) * width * 4 + cell * 4, (depth - 1) * width * 4 + cell * 4 + 4)
		expect(at(0)[3]).toBe(0)
		expect(at(1)[3]).toBeGreaterThan(80)
		expect(at(1)[3]).toBeLessThan(160)
		expect(at(2)[3]).toBeGreaterThan(240)
		calls.length = 0
		minimap.draw()
		expect(puts()).toEqual([])
		// no shroud any more: the rules' fog, all of it
		Object.assign(client, { fogDrawn: undefined })
		minimap.draw()
		expect(puts()).toHaveLength(1)
	})

	it('paints each frame while a ping lasts or the game draws over it, and once more to take the ping away', async () => {
		const { minimap, calls, canvas, client } = await drawnOnce()
		client.mapPings.push({ x: 10, z: 10, color: 'cyan', at: performance.now() })
		minimap.draw()
		minimap.draw()
		expect(painted(calls, canvas)).toBe(2)
		calls.length = 0
		client.mapPings.length = 0
		minimap.draw()
		expect(painted(calls, canvas)).toBe(1)
		minimap.draw()
		expect(painted(calls, canvas)).toBe(1)

		const drawing = await drawnOnce({ dotsEvery: 3600, draw: () => undefined })
		drawing.minimap.draw()
		expect(painted(drawing.calls, drawing.canvas)).toBe(1)
	})

	it('runs the game’s layers over the fog each frame, on the canvas, and those under it with the dots', async () => {
		let under = 0
		let over = 0
		const { minimap, calls, canvas } = await drawnOnce({
			dotsEvery: 3600,
			layers: [
				{ id: 'under', at: 'units', draw: () => void under++ },
				{ id: 'over', draw: () => void over++ }
			]
		})
		;[under, over] = [0, 0]
		minimap.draw()
		expect([under, over]).toEqual([0, 1])
		expect(painted(calls, canvas)).toBe(1)
		expect(scaled(calls)).toBe(0)
		const often = await drawnOnce({ dotsEvery: 0, layers: [{ id: 'under', at: 'units', draw: () => void under++ }] })
		under = 0
		often.minimap.draw()
		expect(under).toBe(1)
	})

	it('lays the pictures again when the game asks for another look or the minimap changes size, and when a camp is cleared', async () => {
		const look: MinimapLook = { dotsEvery: 3600 }
		const { minimap, calls, canvas, client } = await drawnOnce(look)
		look.smooth = false
		minimap.draw()
		expect(scaled(calls)).toBe(2)
		calls.length = 0
		Object.defineProperty(canvas, 'clientWidth', { value: 150, configurable: true })
		minimap.draw()
		expect(canvas.width).toBe(150)
		expect(scaled(calls)).toBe(2)
		calls.length = 0
		const camp = { x: 5, z: 5, level: 1, cleared: false }
		client.session.camps = () => [camp] as never
		minimap.draw()
		expect(calls.some((call) => call.what === 'arc')).toBe(true)
		calls.length = 0
		camp.cleared = true
		minimap.draw()
		expect(painted(calls, canvas)).toBe(1)
		expect(calls.some((call) => call.what === 'arc')).toBe(false)
	})
})
