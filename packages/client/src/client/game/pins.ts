import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { GameState } from '#client/client/GameState'
import type { ProjectTo } from './barsOverlay'

/**
 * Where a pinned element is: over an entity, or at a spot of the map. `height` is how far above it, in the world's units
 *
 * @beta
 */
export type PinAt = { entity: number; height?: number } | { x: number; z: number; height?: number }

/**
 * How to pin an element: where on it the spot is, what to do on removal, how far to move it, and when it is hidden
 *
 * @beta
 */
export interface PinOptions {
	/**
	 * Which part of the element is at the spot: its bottom middle (`above`, the way a label sits over a unit), its
	 * middle, or its top middle (`below`). `above` when left out
	 */
	anchor?: 'above' | 'center' | 'below'
	/** Told when the pin is taken away for its entity being gone, after the element is taken out */
	onRemoved?: () => void
	/** Pixels to move it from its spot on the screen, right and down: a label's own margin, a marker's tip */
	offset?: { x?: number; y?: number }
	/**
	 * Whether it is hidden while its spot is in the fog, where the player sees nothing of it. A pin over an entity is
	 * hidden over what is not in sight anyway; this is for one at a spot of the map. No when left out
	 */
	hideWhenUnseen?: boolean
}

/**
 * An element pinned to the world. It goes with its entity, and is taken out of the page when the entity is gone
 *
 * @beta
 */
export interface Pin {
	/** The pinned element, which the pin moves on the page */
	readonly element: HTMLElement
	/** Puts it somewhere else */
	move(at: PinAt): void
	/** Takes it out of the page. Its entity being gone does this by itself */
	remove(): void
}

interface Pinned {
	pin: Pin
	at: PinAt
	shift: string
	offset: { x: number; y: number }
	hideWhenUnseen: boolean
	onRemoved?: () => void
	/** As last written into the element's style, for not writing it again when it did not change */
	shown: boolean
	x: number
	y: number
}

const SHIFT = { above: 'translate(-50%, -100%)', center: 'translate(-50%, -50%)', below: 'translate(-50%, 0)' }

/**
 * Elements of the page pinned to the world: a label over a tower, a marker at a spot of the map. Each frame, the
 * client puts them where their spot is on the screen, hides those that are out of the view or over what the player
 * does not see, and takes out those whose entity is gone. They are in a layer of their own over the view and under
 * the HUD, which lets the pointer through: an element that is to be clicked says so (`pointer-events: auto`)
 *
 * @beta
 */
export class WorldPins {
	private readonly pinned: Pinned[] = []
	private readonly at: Vec2 = { x: 0, z: 0 }
	private readonly spot = { x: 0, y: 0 }

	constructor(
		/** The layer they go into */
		readonly layer: HTMLElement,
		private readonly state: GameState,
		private readonly terrain: Terrain,
		/** How high an entity is drawn, for a pin to go over it */
		private readonly heightOf: (id: number) => number,
		private readonly projectTo: ProjectTo,
		/** Whether the player sees a spot of the map now (the fog's) */
		private readonly seen: (x: number, z: number) => boolean = () => true
	) {}

	/** Pins an element to the world: it is put into the layer, and moved with its spot from the next frame on */
	pin(element: HTMLElement, at: PinAt, options: PinOptions = {}): Pin {
		element.style.position = 'absolute'
		element.style.left = element.style.top = '0'
		element.style.visibility = 'hidden'
		this.layer.append(element)
		const pin: Pin = {
			element,
			move: (to) => (pinned.at = to),
			remove: () => this.remove(pinned)
		}
		const pinned: Pinned = {
			pin,
			at,
			shift: SHIFT[options.anchor ?? 'above'],
			offset: { x: options.offset?.x ?? 0, y: options.offset?.y ?? 0 },
			hideWhenUnseen: !!options.hideWhenUnseen,
			onRemoved: options.onRemoved,
			shown: false,
			x: NaN,
			y: NaN
		}
		this.pinned.push(pinned)
		return pin
	}

	/** How many are pinned */
	get size(): number {
		return this.pinned.length
	}

	/** Puts every pin where its spot is in the view, at `alpha` between two ticks. The client calls it every frame */
	update(alpha: number, width: number, height: number): void {
		const { spot } = this
		for (let i = this.pinned.length - 1; i >= 0; i--) {
			const pinned = this.pinned[i]
			const shown = this.place(pinned, alpha)
			if (shown === null) {
				this.remove(pinned)
				pinned.onRemoved?.()
				continue
			}
			// a little past the edge still: an element is wider than the spot it is pinned to
			const visible = shown && spot.x > -100 && spot.x < width + 100 && spot.y > -100 && spot.y < height + 100
			if (visible !== pinned.shown) {
				pinned.shown = visible
				pinned.pin.element.style.visibility = visible ? '' : 'hidden'
			}
			if (!visible) continue
			const x = Math.round(spot.x + pinned.offset.x)
			const y = Math.round(spot.y + pinned.offset.y)
			if (x === pinned.x && y === pinned.y) continue
			pinned.x = x
			pinned.y = y
			pinned.pin.element.style.transform = `translate(${x}px, ${y}px) ${pinned.shift}`
		}
	}

	/**
	 * Works out where a pin's spot is in the view, into `spot`. Whether it is to be shown there; null when its entity
	 * is gone, and the pin with it
	 */
	private place(pinned: Pinned, alpha: number): boolean | null {
		const { at } = pinned
		const { terrain } = this
		if ('entity' in at) {
			const entity = this.state.get(at.entity)
			if (!entity) return null
			// what is inside something, or only remembered, has nothing over it
			if (entity.hidden || !entity.inSight) return false
			const { x, z } = entity.at(alpha, this.at)
			return this.projectTo(x, terrain.heightAt(x, z) + this.heightOf(at.entity) + (at.height ?? 0.3), z, this.spot)
		}
		if (pinned.hideWhenUnseen && !this.seen(at.x, at.z)) return false
		return this.projectTo(at.x, terrain.heightAt(at.x, at.z) + (at.height ?? 0), at.z, this.spot)
	}

	private remove(pinned: Pinned): void {
		const index = this.pinned.indexOf(pinned)
		if (index < 0) return
		this.pinned.splice(index, 1)
		pinned.pin.element.remove()
	}

	/** Takes every pin out: the game is over */
	clear(): void {
		for (const pinned of this.pinned) pinned.pin.element.remove()
		this.pinned.length = 0
	}
}
