/**
 * The pointer over the kit's pickable copies (`KitCopy.on`): what tells a copy the pointer came over it, left it,
 * pressed it, let go and clicked it, before the game's own hands hear the pointer. It listens on the element the
 * canvas is in, as events go down to the canvas (the capture), so that it hears them first:
 *
 * - a move: what the ray under the pointer first goes into is the copy hovered (`enter`, `move`, `leave`), and its
 *   cursor is what `cursor` says while it is (the client's input shows it over the hands' own); the move goes on to
 *   the game (its hands follow the pointer still);
 * - a press of a button the copy takes, on a copy: the copy's (`down`), the pointer held for it until it is let go,
 *   and the game told nothing of the press nor of its letting go; let go on it, a click (`click`);
 * - a press elsewhere: the game's, as ever.
 *
 * The copies move and the camera moves under a still pointer: once a frame (`frame`) the ray under it is asked again.
 * With no pickable copy it asks nothing. Events on what is over the canvas (the HUD) are not its.
 */
import type { PickRay } from '#client/client/pickBox'
import type { KitDraw, KitHit, KitPointerHandlers } from './draw'

/** What the pointer asks of the client: the ray under a point of the canvas (CSS pixels from its top left) */
export type KitRayAt = (x: number, y: number) => PickRay | undefined

type Found = KitHit & { handlers: KitPointerHandlers }

/** The pointer over the kit's copies, for a canvas: see the file's head */
export class KitPointer {
	/** What the pointer is over now */
	private over: Found | undefined
	/** What a button was pressed on, and by which pointer */
	private pressed: { found: Found; pointerId: number } | undefined
	/** Where the pointer is on the canvas, and its last event: none while it is off it */
	private at: { x: number; y: number; event: PointerEvent } | undefined
	private readonly undo: (() => void)[] = []

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly draw: Pick<KitDraw, 'pick' | 'pickable'>,
		private readonly rayAt: KitRayAt
	) {
		const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (event: HTMLElementEventMap[K]) => void) => {
			const target = canvas.parentElement ?? canvas
			target.addEventListener(type, listener as EventListener, { capture: true })
			this.undo.push(() => target.removeEventListener(type, listener as EventListener, { capture: true }))
		}
		on('pointermove', (event) => this.moved(event))
		on('pointerdown', (event) => this.down(event))
		on('pointerup', (event) => this.up(event, false))
		on('pointercancel', (event) => this.up(event, true))
		on('lostpointercapture', (event) => {
			if (this.pressed?.pointerId === event.pointerId) this.up(event, true)
		})
		on('pointerleave', (event) => {
			if (event.target !== this.canvas) return
			this.at = undefined
			if (!this.pressed) this.hover(undefined, event)
		})
	}

	/** The cursor of the copy the pointer is over, where it says one: what the game's hands show over their own */
	get cursor(): string | undefined {
		return this.over?.handlers.cursor
	}

	/** Once a frame: the ray under a still pointer asked again, as the copies and the camera move */
	frame(): void {
		if (!this.at) return
		if (!this.draw.pickable && !this.over) return
		this.hover(this.find(this.at.x, this.at.y), this.at.event)
	}

	/** Lets go of the canvas: what was hovered left */
	dispose(): void {
		for (const undo of this.undo.splice(0)) undo()
		this.hover(undefined, undefined)
		this.pressed = undefined
	}

	private find(x: number, y: number): Found | undefined {
		if (!this.draw.pickable) return undefined
		const ray = this.rayAt(x, y)
		return ray ? this.draw.pick(ray) : undefined
	}

	/** Where on the canvas an event is, or nothing where it is not the canvas's (a part of the HUD over it) */
	private place(event: PointerEvent): { x: number; y: number } | undefined {
		if (event.target !== this.canvas && !this.pressed) return undefined
		const rect = this.canvas.getBoundingClientRect()
		return { x: event.clientX - rect.left, y: event.clientY - rect.top }
	}

	private moved(event: PointerEvent): void {
		const at = this.place(event)
		if (!at) {
			// over the HUD: nothing of the world is hovered
			if (event.target !== this.canvas && !this.pressed) this.hover(undefined, event)
			return
		}
		this.at = { ...at, event }
		const found = this.find(at.x, at.y)
		this.hover(found, event)
		if (found && this.over) this.over.handlers.move?.(found, event)
	}

	private down(event: PointerEvent): void {
		if (this.pressed) return
		const at = this.place(event)
		if (!at) return
		const found = this.find(at.x, at.y)
		if (!found) return
		if (!(found.handlers.buttons ?? [0]).includes(event.button)) return
		// the press is the copy's: the game's hands are not told of it
		event.stopImmediatePropagation()
		event.preventDefault()
		this.at = { ...at, event }
		this.hover(found, event)
		this.pressed = { found, pointerId: event.pointerId }
		try {
			this.canvas.setPointerCapture(event.pointerId)
		} catch {
			// (a pointer that is not active: the press is still the copy's)
		}
		found.handlers.down?.(found, event)
	}

	private up(event: PointerEvent, cancelled: boolean): void {
		const pressed = this.pressed
		if (!pressed || pressed.pointerId !== event.pointerId) return
		this.pressed = undefined
		event.stopImmediatePropagation()
		const at = cancelled ? undefined : this.place(event)
		const found = at && this.find(at.x, at.y)
		const still = !!found && found.copy === pressed.found.copy
		pressed.found.handlers.up?.(still, event)
		if (still) pressed.found.handlers.click?.(found, event)
		try {
			if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId)
		} catch {
			// (let go already)
		}
		if (at) this.hover(found, event)
	}

	/**
	 * What the pointer is over now: the one before told it left, the new one that it came. A copy taken away or let go
	 * of while it was over it is told here, once, as the next frame finds it no longer there
	 */
	private hover(found: Found | undefined, event: PointerEvent | undefined): void {
		const before = this.over
		if (before?.copy === found?.copy) {
			if (found) this.over = found
			return
		}
		this.over = found
		if (before) before.handlers.leave?.(event)
		if (found && event) found.handlers.enter?.(found, event)
	}
}
