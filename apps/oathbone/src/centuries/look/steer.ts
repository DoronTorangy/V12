/**
 * The hero sent by the pointer as in any game of this kind: Cmd or Ctrl and a click (or A and a click) goes there and fights whatever is on the way; the
 * other button held down keeps the hero going to wherever the pointer is, with small rings along the way
 */
import type { ActionDef, FxDef, GameClient, GameClientApi, GameFramePhase } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { ownHero } from './hand'

/** Seconds of holding before it is more than a click, seconds between two orders, and how far the pointer has to have gone on the land */
const HELD = { after: 0.2, every: 0.12, far: 0.4 }
/** Pixels the pointer moves for a press to be a drag at once */
const DRAGGED = 8
/** Cells between two of the small rings */
const RINGS = 1.5

interface Press {
	button: number
	from: { x: number; y: number }
	held: number
	since: number
	dragging: boolean
	/** The press was on somebody: the order is to them until it is dragged away */
	on: boolean
	sent?: Vec2
	ringed?: Vec2
}
const presses = new WeakMap<object, Press | null>()

/** The client whole: where the pointer is and what is under it is not in what a frame's phase is promised, and is there all the same */
const whole = (client: GameClientApi) => client as unknown as GameClient

const at = ({ root }: GameClientApi, event: PointerEvent) => {
	const box = root.getBoundingClientRect()
	return { x: event.clientX - box.left, y: event.clientY - box.top }
}

/** Hears the button as it goes down on the land and up anywhere. Once for each game */
function listen(client: GameClient): void {
	presses.set(client.state, null)
	client.root.addEventListener(
		'pointerdown',
		(event) => {
			if (!(event.target instanceof HTMLCanvasElement) || event.target.closest('[data-minimap]')) return
			if (client.inputLocked || client.controller.mode.kind !== 'normal' || !client.keys.is('order', event)) return
			const from = at(client, event)
			presses.set(client.state, { button: event.button, from, held: 0, since: 0, dragging: false, on: !!client.entityAt(from.x, from.y) })
		},
		{ capture: true }
	)
	const ends = () => presses.set(client.state, null)
	client.root.addEventListener('pointerup', (event) => event.button === presses.get(client.state)?.button && ends(), { capture: true })
	client.root.addEventListener('pointercancel', ends, { capture: true })
	// (let go of outside the window: the next move says that no button is down)
	client.root.addEventListener('pointermove', (event) => event.buttons === 0 && presses.get(client.state) && ends(), { capture: true })
}

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

export const steerPhase: GameFramePhase = {
	name: 'rc.steer',
	run({ dt }, api) {
		const client = whole(api)
		if (!presses.has(client.state)) listen(client)
		const press = presses.get(client.state)
		const { pointer } = client
		if (!press || !pointer) return
		press.held += dt
		press.since += dt
		if (!press.dragging) {
			const moved = Math.hypot(pointer.x - press.from.x, pointer.y - press.from.y) > DRAGGED
			// (pressed on somebody, a quick click that slid a little is an attack still: led away only once the button is held and the pointer off them)
			if (press.on ? !moved || press.held < HELD.after || !!client.entityAt(pointer.x, pointer.y) : !moved && press.held < HELD.after) return
			press.dragging = true
		}
		if (press.since < HELD.every || client.inputLocked) return
		const hero = ownHero(client)
		const point = client.groundToward(pointer.x, pointer.y)
		if (!hero || hero.health <= 0) return
		if (press.sent && apart(point, press.sent) < HELD.far) return
		press.since = 0
		press.sent = { x: point.x, z: point.z }
		client.session.send({ type: 'smart', entities: [hero.id], point: press.sent })
		if (press.ringed && apart(point, press.ringed) < RINGS) return
		press.ringed = press.sent
		client.fx.play('rc.step', { at: press.sent })
	}
}

/** The small ring where the hero is led while the button is held: one flat ring closing on the point */
export const steerEffects: Record<string, FxDef> = {
	'rc.step': {
		parts: [
			{
				offset: [0, 0.1, 0],
				particles: {
					texture: 'ring',
					billboard: 'flat',
					blend: 'alpha',
					bursts: [{ at: 0, count: 1 }],
					lifetime: 0.38,
					speed: 0,
					size: [
						[0, 1.5],
						[1, 0.55]
					],
					color: [
						[0, [0.5, 1, 0.42, 0.9]],
						[0.6, [0.5, 1, 0.42, 0.8]],
						[1, [0.5, 1, 0.42, 0]]
					]
				}
			}
		]
	}
}

export const advance: ActionDef<GameClientApi> = {
	id: 'rc.advance',
	label: 'Attack-move',
	hint: 'Click the ground to go there and fight whatever is on the way, or an enemy to attack them',
	group: 'orders',
	default: ['Meta+MouseLeft', 'Ctrl+MouseLeft'],
	pointer: true,
	run(api, { event }) {
		const client = whole(api)
		if (!(event instanceof PointerEvent)) return false
		const { controller } = client
		const where = at(client, event)
		const target = client.entityAt(where.x, where.y)
		const ground = client.groundAt(where.x, where.y) ?? target?.pos ?? client.groundToward(where.x, where.y)
		if (!ownHero(client)) return false
		controller.cancel()
		// (as A and a click: the same order, the same mark)
		controller.press('attack')
		if (controller.mode.kind !== 'target') return false
		controller.confirmTarget(ground, target, false)
		return true
	}
}
