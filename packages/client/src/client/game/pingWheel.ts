import type { Vec2 } from '@v12-engine/engine'
import { type Accessor, createSignal } from 'solid-js'
import type { PingDef } from './pingDefs'
import { wheelOf } from './pingDefs'
import type { PlayerPings } from './playerPings'

/*
 * The ping wheel (indicators-plan P2): held open at the pointer (Ctrl and the left button, `ping.wheel`), a ring of the
 * pings there are, the one the pointer is dragged toward picked, sent as the button is let go, nothing past a release
 * in the middle. The controller is here, in numbers; it is drawn as the game says (`GameView.pings.wheel.render`): by the
 * HUD as elements, on the overlay canvas, or by the game's own.
 */

/**
 * How the wheel looks and works (`GameView.pings.wheel`, `client.pingWheel.look`)
 *
 * @beta
 */
export interface PingWheelLook {
	/** Pixels from the middle to the items: 96 when left out */
	radius?: number
	/** Pixels from the middle within which nothing is picked: 26 when left out */
	deadZone?: number
	/** Pixels across an item: 44 when left out */
	itemSize?: number
	/** The items' labels: all of them, the picked one alone (default, in the middle), or none */
	labels?: 'always' | 'hover' | 'never'
	/** How many slots the ring has (`PingDef.wheel.slot`): 8 when left out, more for more pings */
	slots?: number
	/** A release in the middle: sends nothing (default), or the first kind on the wheel */
	release?: 'nothing' | 'default'
	/**
	 * How it is drawn: by the HUD as elements (default), on the overlay canvas with the plates, or by the game's
	 * own (`PingWheelMount`)
	 */
	render?: 'dom' | 'canvas' | PingWheelMount
}

/**
 * A wheel drawn by the game (`PingWheelLook.render`): given an element of its own over the view, the wheel's
 * controller (its `state` a signal) and the client; gives back what takes it down
 *
 * @beta
 */
export type PingWheelMount = (element: HTMLElement, wheel: PingWheel) => () => void

/**
 * An item of the wheel as it is now: its def, its slot, where it is from the middle (pixels), and whether it may be sent
 * (its cooldown)
 *
 * @beta
 */
export interface PingWheelItem {
	/** The kind on this item */
	def: PingDef
	/** Its place on the ring: 0 is up, clockwise */
	slot: number
	/** Radians, 0 to the right and the screen's way round (clockwise): the first slot is up */
	angle: number
	/** Pixels from the wheel's middle, to the right */
	x: number
	/** Pixels from the wheel's middle, down */
	y: number
	/** Whether it may be sent now: off its cooldown and let go by the rules (greyed when not) */
	ready: boolean
}

/**
 * The wheel while it is open: where (pixels of the view) and over which spot of the map, its items, the one picked,
 * where the pointer is from the middle
 *
 * @beta
 */
export interface PingWheelState {
	/** Where the wheel's middle is, in pixels of the view */
	at: { x: number; y: number }
	/** The spot of the map a ping sent from it marks */
	ground: Vec2
	/** The kinds on the ring, with their places */
	items: readonly PingWheelItem[]
	/** The id of the kind picked now: null inside the dead zone */
	hovered: string | null
	/** Where the pointer is from the middle, in pixels */
	pointer: { x: number; y: number }
}

/**
 * The defaults of the look: what a field the game leaves out is
 *
 * @beta
 */
export const PING_WHEEL_DEFAULTS = { radius: 96, deadZone: 26, itemSize: 44, slots: 8 } as const

/**
 * The ping wheel's controller (`client.pingWheel`): opened at a spot, aimed, sent or put away. Its `state` is a signal
 * the drawings follow; it works with no pointer too (`aimAt` an angle: the keys)
 *
 * @beta
 */
export class PingWheel {
	private readonly current = createSignal<PingWheelState | null>(null)
	/** The wheel as it is now, or null while it is closed. A signal */
	readonly state: Accessor<PingWheelState | null> = this.current[0]
	/** How it looks and works (`GameView.pings.wheel`), changed in place while the game runs */
	look: PingWheelLook

	constructor(
		private readonly pings: PlayerPings,
		look: PingWheelLook = {}
	) {
		this.look = look
	}

	/** Whether it is open */
	get open(): boolean {
		return this.state() !== null
	}

	/** Opens it at a spot of the view, over a spot of the map. Not where there is nothing to ping with */
	show(at: { x: number; y: number }, ground: Vec2): boolean {
		const items = this.items()
		if (!items.length) return false
		this.current[1]({ at: { ...at }, ground: { x: ground.x, z: ground.z }, items, hovered: null, pointer: { x: 0, y: 0 } })
		return true
	}

	/** The items as they are now, from the defs on the wheel */
	private items(): PingWheelItem[] {
		const radius = this.look.radius ?? PING_WHEEL_DEFAULTS.radius
		const placed = wheelOf(this.pings.defs, this.look.slots ?? PING_WHEEL_DEFAULTS.slots)
		const slots = Math.max(this.look.slots ?? PING_WHEEL_DEFAULTS.slots, placed.length)
		return placed.map(({ def, slot }) => {
			const angle = -Math.PI / 2 + (slot / slots) * Math.PI * 2
			return { def, slot, angle, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, ready: this.pings.canSend(def.id) }
		})
	}

	/** The pointer at a spot of the view: the item it is toward picked, none within the dead zone */
	aim(pointer: { x: number; y: number }): void {
		const state = this.state()
		if (!state) return
		const x = pointer.x - state.at.x
		const y = pointer.y - state.at.y
		const far = Math.hypot(x, y) > (this.look.deadZone ?? PING_WHEEL_DEFAULTS.deadZone)
		const hovered = far ? this.nearest(state.items, Math.atan2(y, x)) : null
		if (hovered === state.hovered && x === state.pointer.x && y === state.pointer.y) return
		this.current[1]({ ...state, hovered, pointer: { x, y } })
	}

	/** An item picked by an angle (radians, as `PingWheelItem.angle`), as the keys do: the nearest */
	aimAt(angle: number): void {
		const state = this.state()
		if (!state) return
		this.current[1]({ ...state, hovered: this.nearest(state.items, angle) })
	}

	/** The next item round (or back, `step` -1) from the one picked: the keys' way round the wheel */
	turn(step: 1 | -1): void {
		const state = this.state()
		if (!state || !state.items.length) return
		const at = state.items.findIndex((item) => item.def.id === state.hovered)
		const next = at < 0 ? (step > 0 ? 0 : state.items.length - 1) : (at + step + state.items.length) % state.items.length
		this.current[1]({ ...state, hovered: state.items[next].def.id })
	}

	private nearest(items: readonly PingWheelItem[], angle: number): string | null {
		let best: PingWheelItem | undefined
		let bestGap = Number.POSITIVE_INFINITY
		for (const item of items) {
			const gap = Math.abs(Math.atan2(Math.sin(angle - item.angle), Math.cos(angle - item.angle)))
			if (gap < bestGap) {
				bestGap = gap
				best = item
			}
		}
		return best?.def.id ?? null
	}

	/**
	 * Lets go: the picked kind sent at the spot (or the first one, for a release in the middle, as the look says), and
	 * the wheel closed. The kind sent, or nothing
	 */
	release(): string | undefined {
		const state = this.state()
		if (!state) return undefined
		this.current[1](null)
		const kind = state.hovered ?? (this.look.release === 'default' ? state.items[0]?.def.id : undefined)
		if (!kind) return undefined
		return this.pings.send(kind, state.ground) ? kind : undefined
	}

	/** Puts it away, nothing sent */
	cancel(): void {
		this.current[1](null)
	}
}
