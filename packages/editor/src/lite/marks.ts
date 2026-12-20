/**
 * What the editor alone draws in the world: a flag at each start in its player's colour,
 * a box where a thing of no type the game has stands, a box where each model of a prefab about to be put down would
 * stand, the ring of what is about to be put down (red where it does not fit) and a ping's ring growing. The flags
 * and the boxes are copies of the units' solids (`createDrawKit`: a batch a solid, a copy a slot of it), the rings the
 * ground's own circles.
 */
import { createDrawKit, type DrawKit, type DrawnCopy, type GroundView, type Renderer, type ShapeSet } from './client'

type Rgb = readonly [number, number, number]
type Rings = GroundView['rings']

/** The box that stands for something of a type the game does not have: a colour nothing in a game is */
const STRANGER: Rgb = [1, 0.1, 0.8]
const DRAFT: Rgb = [0.55, 0.8, 1]
const FITS: Rgb = [0.35, 1, 0.45]
const BLOCKED: Rgb = [1, 0.25, 0.2]
/** Seconds a ping's ring grows for */
const PING_SECONDS = 0.6

export interface StartMark {
	id: number
	color: Rgb
	x: number
	z: number
}
export interface StrangerMark {
	id: number
	x: number
	z: number
	facing: number
	selected: boolean
}

/** The copies a flag is made of, in its base's, its pole's and its cloth's order: where each stands from the flag's foot */
export function flagParts(x: number, y: number, z: number): { solid: 'cylinder' | 'box'; x: number; y: number; z: number; scale: [number, number, number] }[] {
	return [
		{ solid: 'cylinder', x, y: y + 0.1, z, scale: [4, 0.2, 4] },
		{ solid: 'cylinder', x, y: y + 2.5, z, scale: [0.15, 5, 0.15] },
		{ solid: 'box', x: x + 0.8, y: y + 4.4, z, scale: [1.6, 1, 0.08] }
	]
}

export class EditorMarks {
	private readonly kit: DrawKit
	private readonly boxes: ShapeSet
	private readonly cylinders: ShapeSet
	private drawn: DrawnCopy[] = []
	private starts: readonly StartMark[] = []
	private strangers: readonly StrangerMark[] = []
	private draft: readonly { x: number; z: number; facing: number }[] = []
	private visible = true
	private ringing?: { x: number; z: number; color: Rgb; to: number; age: number }

	constructor(
		renderer: Renderer,
		private readonly rings: Rings,
		private readonly heightAt: (x: number, z: number) => number
	) {
		this.kit = createDrawKit(renderer)
		this.boxes = this.kit.shape('box', { casts: false })
		this.cylinders = this.kit.shape('cylinder', { casts: false })
	}

	/** Whether the flags and the boxes are drawn: not for a picture of the view */
	get shown(): boolean {
		return this.visible
	}
	set shown(on: boolean) {
		if (on === this.visible) return
		this.visible = on
		this.lay()
	}

	setStarts(starts: readonly StartMark[]): void {
		this.starts = starts
		this.lay()
	}

	setStrangers(strangers: readonly StrangerMark[]): void {
		if (!strangers.length && !this.strangers.length) return
		this.strangers = strangers
		this.lay()
	}

	/** A box where each model of a prefab about to be put down would stand: none takes them away */
	setDraft(parts: readonly { x: number; z: number; facing: number }[]): void {
		if (!parts.length && !this.draft.length) return
		this.draft = parts
		this.lay()
	}

	/** The ring of what is about to be put down, as wide as it is: green where it fits, red where it does not */
	setGhost(ghost: { x: number; z: number; radius: number; fits: boolean } | null): void {
		this.rings.set('ghost', ghost ? { x: ghost.x, z: ghost.z, radius: Math.max(ghost.radius, 0.3), width: 0.14, color: ghost.fits ? FITS : BLOCKED } : null)
	}

	/** A ring thrown on the ground that grows to `to` cells and fades: a ping looked at */
	ping(x: number, z: number, color: Rgb, to: number): void {
		this.ringing = { x, z, color, to, age: 0 }
	}

	/** Every copy laid again from what there is to mark: a few dozen at most, and only as one of the lists changes */
	private lay(): void {
		for (const copy of this.drawn) copy.remove()
		this.drawn = []
		if (!this.visible) return
		const { heightAt, boxes, cylinders } = this
		for (const start of this.starts)
			for (const part of flagParts(start.x, heightAt(start.x, start.z), start.z))
				this.drawn.push((part.solid === 'box' ? boxes : cylinders).add(part, start.color as [number, number, number]))
		for (const stranger of this.strangers) {
			const size = stranger.selected ? 1.3 : 1
			const bright = stranger.selected ? 1 : 0.6
			this.drawn.push(
				boxes.add(
					{ x: stranger.x, y: heightAt(stranger.x, stranger.z) + size / 2, z: stranger.z, yaw: stranger.facing, scale: size },
					[STRANGER[0] * bright, STRANGER[1] * bright, STRANGER[2] * bright]
				)
			)
		}
		for (const part of this.draft)
			this.drawn.push(boxes.add({ x: part.x, y: heightAt(part.x, part.z) + 0.5, z: part.z, yaw: part.facing, scale: 1 }, DRAFT as [number, number, number]))
	}

	frame(dt: number): void {
		const ring = this.ringing
		if (ring) {
			ring.age += dt
			const share = Math.min(ring.age / PING_SECONDS, 1)
			this.rings.set('ghost', share < 1 ? { x: ring.x, z: ring.z, radius: Math.max(ring.to * share, 0.1), width: 0.16, color: ring.color, alpha: 0.9 * (1 - share) } : null)
			if (share >= 1) this.ringing = undefined
		}
		this.kit.flush()
	}

	dispose(): void {
		for (const name of ['ghost']) this.rings.set(name, null)
		this.kit.dispose()
	}
}
