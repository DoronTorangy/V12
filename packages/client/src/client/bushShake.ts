import type { CellWalker } from './cellLayerViews'

/**
 * How bushes shake as units go into them and move about in them (`FoliageLook.shake`): bent away from who is in them and
 * wobbling on a spring that settles, the most as one steps in
 *
 * @beta
 */
export interface FoliageShake {
	/** How far they bend, 1 as made, 0 for not at all: 1 when left out */
	strength?: number
	/** How far around one in them they are bent, in world units (a cell is one): 1.6 when left out */
	radius?: number
	/** About how many seconds the wobble takes to settle once nobody moves them: 1.2 when left out */
	settle?: number
	/** How much harder they shake as one steps in than as one moves about in them: 2 when left out */
	entry?: number
	/**
	 * Who shakes them, of the units the player sees: `all` of them (when left out), `friends` (the player's own and
	 * allies'), `none`, or code. A unit the player does not see never shakes them on this screen: an enemy hidden in a
	 * bush does not give itself away, unless the rules tell of it (`ConcealmentOptions.rustle`, the tell of a hero arena
	 * game's brush), which shakes them wherever it is told
	 */
	who?: 'all' | 'friends' | 'none' | ((walker: CellWalker) => boolean)
}

/**
 * The most places bushes are shaken at once: the nearest the camera
 *
 * @internal
 */
export const SHAKE_SLOTS = 12

/** How fast a bent bush swings back and forth, and how fast it wobbles, in turns a second */
const SWING = 1.5
const WOBBLE = 2.4

interface Slot {
	/** A walker's id, or below 0 for a shake told (`disturb`) */
	key: number
	x: number
	z: number
	push: number
	speed: number
	wobble: number
	phase: number
	target: number
	/** Seconds a told shake still holds the bush bent */
	hold: number
	/** Whether it was kept up this frame */
	kept: boolean
	/** How far around it bends, in world units: the look's, or by the walker's size */
	radius: number
}

/**
 * Where bushes are shaken, worked out each frame on the CPU and handed to their shader as a few numbers a place: where,
 * how far around, how far they are bent now (a spring that overshoots and settles) and how much they wobble. The same
 * for tall grass and for a game's own models
 *
 * @beta
 */
export class BushShake {
	/** For the shader, a place each: x, z, how far around (0 for a place not shaken), how far bent */
	readonly places = new Float32Array(SHAKE_SLOTS * 4)
	/** For the shader, a place each: how much it wobbles, and where in its swing (radians) */
	readonly wobbles = new Float32Array(SHAKE_SLOTS * 4)
	private readonly slots: (Slot | undefined)[] = new Array(SHAKE_SLOTS).fill(undefined)
	/** A place's numbers, one a slot, taken again as the slot is: nothing made as walkers come and go */
	private readonly kept: Slot[] = Array.from({ length: SHAKE_SLOTS }, () => ({
		key: 0,
		x: 0,
		z: 0,
		push: 0,
		speed: 0,
		wobble: 0,
		phase: 0,
		target: 0,
		hold: 0,
		kept: false,
		radius: 1.6
	}))
	private told = 0

	/**
	 * How far around a walker it bends, by the walker (`FoliageWalked.radius` `size`: by the unit's own): the look's
	 * `radius` for every one when none
	 */
	radiusOf?: (walker: CellWalker) => number

	constructor(
		/** How it shakes: changed in place, it shakes so from the next frame */
		public look: FoliageShake = {}
	) {}

	/** How far they bend, 1 as made */
	get strength(): number {
		return this.look.strength ?? 1
	}

	/** How far around one in them they are bent, in world units */
	get radius(): number {
		return this.look.radius ?? 1.6
	}

	/** Whether this walker shakes them, as `who` says */
	counts(walker: CellWalker): boolean {
		const who = this.look.who ?? 'all'
		if (who === 'all') return true
		if (who === 'none') return false
		if (who === 'friends') return walker.own
		return who(walker)
	}

	/** Whether a walker shakes them by a spring of its own now (`update`): one of the nearest */
	holds(id: number): boolean {
		return this.slotOf(id) !== undefined
	}

	/** How many places are shaken now */
	get active(): number {
		let count = 0
		for (const slot of this.slots) if (slot) count++
		return count
	}

	/**
	 * Every frame: those in the bushes now who shake them, the nearest the camera first (those past the places there
	 * are shake none); `entered` hears of each that stepped in this frame. `count`: the first so many of `inside` (all
	 * of them when left out), for a list kept from frame to frame
	 */
	update(dt: number, inside: readonly CellWalker[], entered?: (walker: CellWalker) => void, count = inside.length): void {
		const { slots } = this
		const strength = this.strength
		const entry = this.look.entry ?? 2
		for (let i = 0; i < slots.length; i++) if (slots[i]) slots[i]!.kept = false
		for (let i = 0; i < count; i++) {
			const walker = inside[i]
			let slot = this.slotOf(walker.id)
			if (!slot) {
				slot = this.take(walker.id, walker.x, walker.z)
				if (!slot) continue
				// stepped in: a kick, and a wobble that dies down. Only one moving steps in: one found standing in them (there
				// as the game starts, come into sight, or nearer the camera than another now) parts them quietly, with no
				// rustle (a scene of units in tall grass would sound all of them at once as it opens)
				if (walker.moving) {
					slot.speed += 7 * strength
					slot.wobble = Math.max(slot.wobble, entry * strength * 0.5)
					entered?.(walker)
				}
			}
			slot.kept = true
			slot.x = walker.x
			slot.z = walker.z
			slot.radius = this.radiusOf ? this.radiusOf(walker) : this.radius
			// parted around one standing in it, pushed further by one moving through
			slot.target = walker.moving ? strength : strength * 0.4
			if (walker.moving) slot.wobble = Math.max(slot.wobble, 0.3 * strength)
		}
		this.step(dt)
	}

	/**
	 * A shake at a place, not of a walker the player sees: told by the rules (one hidden moving in it, `rustle`), or by
	 * a game's code (an explosion, a deer). `strength` 1 as one moving through
	 */
	disturb(x: number, z: number, strength = 1): void {
		let slot: Slot | undefined
		for (const each of this.slots) if (each && each.key < 0 && (each.x - x) ** 2 + (each.z - z) ** 2 < 1) slot = each
		const first = !slot
		slot ??= this.take(-1 - (this.told++ % 1_000_000), x, z)
		if (!slot) return
		slot.x = x
		slot.z = z
		slot.radius = this.radius
		const amount = strength * this.strength
		if (first) slot.speed += 7 * amount
		slot.hold = 0.35
		slot.target = amount
		slot.wobble = Math.max(slot.wobble, (first ? (this.look.entry ?? 2) * 0.5 : 0.4) * amount)
	}

	/** Every place let go */
	clear(): void {
		this.slots.fill(undefined)
		this.places.fill(0)
		this.wobbles.fill(0)
	}

	private slotOf(key: number): Slot | undefined {
		const { slots } = this
		for (let i = 0; i < slots.length; i++) if (slots[i]?.key === key) return slots[i]
		return undefined
	}

	/** A free place, or the one that has settled the most, if it has nearly settled */
	private take(key: number, x: number, z: number): Slot | undefined {
		const { slots } = this
		let at = slots.indexOf(undefined)
		if (at < 0) {
			let least = Infinity
			for (let i = 0; i < slots.length; i++) {
				const slot = slots[i]!
				if (slot.kept || (slot.key < 0 && slot.hold > 0)) continue
				const energy = Math.abs(slot.push) + Math.abs(slot.speed) * 0.2 + slot.wobble
				if (energy < least) {
					least = energy
					at = i
				}
			}
			if (at < 0) return undefined
		}
		const slot = this.kept[at]
		slot.key = key
		slot.x = x
		slot.z = z
		slot.push = slot.speed = slot.wobble = slot.phase = slot.target = slot.hold = 0
		slot.kept = false
		slot.radius = this.radius
		slots[at] = slot
		return slot
	}

	/** The springs moved on, settled places let go, the numbers for the shader written */
	private step(dt: number): void {
		const settle = Math.max(this.look.settle ?? 1.2, 0.05)
		const omega = 2 * Math.PI * SWING
		// settled to about a hundredth in `settle` seconds
		const damping = Math.min(4.6 / settle, omega * 0.95)
		const fade = Math.exp((-4.6 * Math.min(dt, 0.25)) / settle)
		const { slots, places, wobbles } = this
		for (let i = 0; i < slots.length; i++) {
			const slot = slots[i]
			if (!slot) {
				places[i * 4 + 2] = 0
				continue
			}
			if (slot.key < 0) {
				slot.hold -= dt
				if (slot.hold <= 0) slot.target = 0
			} else if (!slot.kept) slot.target = 0
			// in small steps: a long frame does not throw the spring off
			let left = Math.min(dt, 0.25)
			while (left > 0) {
				const h = Math.min(left, 1 / 120)
				slot.speed += (omega * omega * (slot.target - slot.push) - 2 * damping * slot.speed) * h
				slot.push += slot.speed * h
				left -= h
			}
			slot.wobble *= fade
			slot.phase = (slot.phase + dt * 2 * Math.PI * WOBBLE) % (Math.PI * 200)
			const kept = slot.kept || (slot.key < 0 && slot.hold > 0)
			if (!kept && Math.abs(slot.push) < 0.005 && Math.abs(slot.speed) < 0.02 && slot.wobble < 0.005) {
				slots[i] = undefined
				places[i * 4 + 2] = 0
				continue
			}
			places[i * 4] = slot.x
			places[i * 4 + 1] = slot.z
			places[i * 4 + 2] = slot.radius
			places[i * 4 + 3] = slot.push
			wobbles[i * 4] = slot.wobble
			wobbles[i * 4 + 1] = slot.phase
		}
	}
}
