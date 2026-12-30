/**
 * What the player sees of an order the moment it is given, for about half a second (`GameView.pings.mark`, `target`).
 *
 * **On the ground**, one mark where the click was, however many go there: four arrows and a ring that snap onto the
 * point, each lying on the ground as it slopes there, and are gone. In the colour of the order.
 *
 * **At something**, a unit, a building, a tree: that thing answers in the place of the ground. A bold dark ink round its
 * silhouette (`UnitOutlines`: the latest ask on a thing shows, so the pointer's fine line gives way to it and comes back
 * after), its body lit up (`UnitsView.flash`), and a ring that closes on it, beats once and fades, following it as it
 * walks. In the colour of whose it is; what is attacked in the attack's whoever it belongs to.
 *
 * The rings are the ground's own circles while it has room (sixteen, which a large selection takes whole), copies of a
 * torus past that. Where the player asked for less motion nothing closes or beats: it is there, and fades.
 */
import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { EntityView, GameState } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import type { OutlineLook } from '#client/client/looks'
import type { PingMode } from '#client/client/PlayerController'
import type { ViewPings, WhoseColors } from '#client/client/view'
import { type KitDraw, type KitRgb, type KitShape, torus } from '../kit'
import { MARK, NO_SET, Pool, ringSize, whoseColor } from './marks'

/** Seconds a mark on the ground is there, and what an order points at is lit, where the game says nothing */
const MARK_LASTS = 0.5
const TARGET_LASTS = 0.6
/** The part of its time a mark takes to snap in, and from when on it fades */
const SNAP = 0.34
const FADES = 0.6
/** How far from the point the arrows start and settle, and how long an arrow is, in cells at a size of 1 */
const ARROWS_FROM = 1.5
const ARROWS_TO = 0.5
const ARROW = 0.5
const ARROWS = 4
const LIFT = 0.08
const INK: OutlineLook = { color: [0.02, 0.012, 0.015], width: 5, throughWalls: true }
const LIGHT = 0.32
const WHITE = 0.5

/** What the marks ask of their client */
export interface OrderMarksHost {
	readonly state: GameState
	readonly terrain: Terrain
	/** The ground's circles, by name */
	readonly rings: { set(name: string, ring: GroundRing | null): boolean }
	/** The kit's shapes: none (a test of the hands), the ground's circles alone */
	readonly draw?: KitDraw
	/** Puts a line round an entity's silhouette until it is taken off */
	outline?(id: number, look: OutlineLook): { remove(): void }
	/** Lights an entity up in a colour, so strong, fading over so many seconds */
	light?(id: number, colour: KitRgb, strength: number, seconds: number): void
	/** Whether the player asked for less motion */
	still?(): boolean
}

interface Shown {
	name: string
	x: number
	z: number
	colour: KitRgb
	age: number
	lasts: number
	still: boolean
	/** How large, the client's 1 */
	size: number
	arrows: boolean
	ring: boolean
	/** What it is on, where it is not the ground's */
	target?: number
	line?: { remove(): void }
}

/** An arrow's head lying on the ground, a unit long, its tip ahead (+z), notched behind */
function arrowHead(): KitShape {
	return {
		positions: Float32Array.from([0, 0, 0.5, 0.42, 0, -0.5, 0, 0, -0.2, -0.42, 0, -0.5]),
		normals: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
		indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
		flat: true
	}
}

/** From 0 to 1, a little past it and back: what snaps into its place */
function snapped(t: number): number {
	const left = Math.min(t, 1) - 1
	return 1 + 2.4 * left * left * left + 1.4 * left * left
}

export class OrderMarks {
	private readonly shown: Shown[] = []
	private readonly arrows: Pool
	private readonly rings: Pool
	private readonly at: Vec2 = { x: 0, z: 0 }
	private count = 0

	constructor(
		private readonly host: OrderMarksHost,
		/** What the game says of them, read as each is made */
		private readonly said: () => ViewPings | undefined,
		/** The game's colours of whose a thing is */
		private readonly whose: () => WhoseColors | undefined = () => undefined
	) {
		const { draw } = host
		this.arrows = new Pool(draw ? draw.shape('order-arrow', arrowHead, MARK) : NO_SET)
		this.rings = new Pool(draw ? draw.shape('order-ring', () => torus({ diameter: 1, thickness: 0.08, tessellation: 40 }), MARK) : NO_SET)
	}

	/** An order given: at a point of the ground in its colour, or at something, which answers in its place */
	add(point: Vec2, colour: KitRgb, kind: PingMode, target?: EntityView): void {
		const said = this.said()
		const still = this.host.still?.() ?? false
		const name = `order ${this.count++}`
		if (target && said?.target !== false) {
			const look = said?.target ?? {}
			const lasts = look.lasts ?? TARGET_LASTS
			// (pointed at again before it was over: the one from before gives way)
			for (let i = this.shown.length - 1; i >= 0; i--) if (this.shown[i].target === target.id) this.drop(i)
			const of = this.colourOf(target, colour, kind)
			const line = look.outline === false ? undefined : this.host.outline?.(target.id, { ...INK, ...look.outline })
			const light = look.light ?? LIGHT
			// (paler than its ring: lit, not painted)
			if (light > 0) this.host.light?.(target.id, [of[0] + (1 - of[0]) * WHITE, of[1] + (1 - of[1]) * WHITE, of[2] + (1 - of[2]) * WHITE], light, lasts)
			this.shown.push({ name, x: 0, z: 0, colour: of, age: 0, lasts, still, size: ringSize(target), arrows: false, ring: look.ring !== false, target: target.id, line })
			return
		}
		if (said?.mark === false) return
		const { style = 'both', size = 1, lasts = MARK_LASTS } = said?.mark ?? {}
		this.shown.push({ name, x: point.x, z: point.z, colour, age: 0, lasts, still, size, arrows: style !== 'ring', ring: style !== 'arrows' })
	}

	/** Whether an order's line is round an entity now */
	inks(id: number): boolean {
		for (const mark of this.shown) if (mark.target === id && mark.line) return true
		return false
	}

	/** The colour of what is pointed at: an enemy's where it is attacked, else that of whose it is */
	private colourOf(target: EntityView, colour: KitRgb, kind: PingMode): KitRgb {
		const whose = this.whose()
		if (kind === 'attack') return whose?.enemy ?? deep(colour)
		const own = whoseColor(this.host.state, target, whose)
		// (the game's as it says them)
		return whose && (own === whose.own || own === whose.enemy || own === whose.neutral) ? own : deep(own)
	}

	/** A frame on: each a little further along, those over taken away */
	frame(dt: number, alpha: number): void {
		const { shown } = this
		for (let i = shown.length - 1; i >= 0; i--) {
			const mark = shown[i]
			// (its first frame shows it as it begins, however long the frame before took)
			const t = mark.age / mark.lasts
			mark.age += dt
			const target = mark.target === undefined ? undefined : this.host.state.get(mark.target)
			if (t >= 1 || (mark.target !== undefined && (!target || target.hidden))) {
				this.drop(i)
				continue
			}
			const there = t < FADES ? 1 : 1 - (t - FADES) / (1 - FADES)
			if (target) {
				const at = target.at(alpha, this.at)
				if (mark.ring) this.ring(mark, at.x, at.z, (mark.size / 2) * (mark.still ? 1 : beat(t)), Math.min(Math.max(mark.size * 0.09, 0.12), 0.4), there)
				continue
			}
			const near = mark.still ? 1 : snapped(t / SNAP)
			if (mark.ring) this.ring(mark, mark.x, mark.z, (1.1 - 0.78 * near) * mark.size, 0.1 * mark.size, there * Math.min(near + 0.25, 1))
			if (mark.arrows)
				for (let k = 0; k < ARROWS; k++) this.arrow(mark, (k + 0.5) * ((Math.PI * 2) / ARROWS), ARROWS_FROM + (ARROWS_TO - ARROWS_FROM) * near, there)
		}
		this.arrows.end()
		this.rings.end()
	}

	/** An arrow on the ground, out from the mark's middle on one side of it, its tip to the middle, tipped as the ground is under it */
	private arrow(mark: Shown, way: number, out: number, alpha: number): void {
		const { terrain } = this.host
		const long = ARROW * mark.size
		const dx = Math.sin(way)
		const dz = Math.cos(way)
		const x = mark.x + dx * (out * mark.size + long / 2)
		const z = mark.z + dz * (out * mark.size + long / 2)
		const heading = way + Math.PI
		const half = long / 2
		const rise = terrain.heightAt(x - dx * half, z - dz * half) - terrain.heightAt(x + dx * half, z + dz * half)
		const lean = terrain.heightAt(x - dz * half, z + dx * half) - terrain.heightAt(x + dz * half, z - dx * half)
		this.arrows.next(
			{
				x,
				y: terrain.heightAt(x, z) + LIFT,
				z,
				yaw: heading,
				pitch: -Math.atan2(rise, long),
				roll: Math.atan2(lean, long),
				scale: [long, 1, long]
			},
			{ colour: mark.colour, alpha }
		)
	}

	private ring(mark: Shown, x: number, z: number, radius: number, width: number, alpha: number): void {
		const { rings, terrain } = this.host
		if (rings.set(mark.name, { x, z, radius, width, color: mark.colour, alpha })) return
		this.rings.next({ x, y: terrain.heightAt(x, z) + LIFT, z, scale: [radius * 2, 1, radius * 2] }, { colour: mark.colour, alpha })
	}

	private drop(i: number): void {
		const [mark] = this.shown.splice(i, 1)
		this.host.rings.set(mark.name, null)
		mark.line?.remove()
	}

	dispose(): void {
		while (this.shown.length) this.drop(this.shown.length - 1)
		this.arrows.clear()
		this.rings.clear()
	}
}

/** A colour with most of its grey taken out: a ring glows on the ground, and a pale red by night is pink */
function deep([r, g, b]: KitRgb): KitRgb {
	const grey = Math.min(r, g, b) * 0.85
	return [r - grey, g - grey, b - grey]
}

/** How wide the ring round what is pointed at is, for its own width 1: it closes on it, swells once and settles */
function beat(t: number): number {
	if (t < 0.3) return 1.55 - 0.55 * snapped(t / 0.3)
	return 1 + 0.14 * Math.sin(Math.min((t - 0.3) / 0.45, 1) * Math.PI)
}
