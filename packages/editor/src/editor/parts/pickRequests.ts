import type { Vec2 } from '@v12-engine/engine'
import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { Named } from '#editor/editor/MapEditor'

/*
 * A click in the scene asked for by a panel, or by code (editor-panels D2): "click where the wave spawns", "pick the
 * tower to link". While a request is on, the next click in the scene goes to whoever asked, with the ground under
 * it, its cell and what stands there, instead of to the picked tool; Escape, another request, or the panel going
 * away stops it. One request at a time: the status line says what is asked, and the pointer shows it.
 */

/**
 * A click, or the pointer, in the scene as a panel asked for it (`panel.pick`, `editor.screen.pickFromScene`): where in
 * the view, where on the ground (none off the map), which cell, and what stands there as the editor picks it (an
 * object, a camp, a region, a point, a path, a doodad, a light, an effect, a thing of a game's own kind), with the
 * keys held
 *
 * @beta
 */
export interface MapPick {
	/** Where the pointer is in the view, in pixels from the canvas's left */
	x: number
	/** Where the pointer is in the view, in pixels from the canvas's top */
	y: number
	/** The point on the ground under the pointer, or `null` off the map */
	ground: Vec2 | null
	/** The map cell under the pointer, or `null` off the map */
	cell: { x: number; z: number } | null
	/** What stands under the pointer as the editor picks it, or `null` for the ground alone */
	picked: Named | null
	/** Whether Shift is held */
	shift: boolean
	/** Whether Alt is held */
	alt: boolean
	/** Whether Ctrl (or Cmd) is held */
	ctrl: boolean
}

/**
 * What is asked of the scene (`panel.pick`, `editor.screen.pickFromScene`): what to do with the click, and with the pointer
 * as it moves meanwhile (`hover`, told `null` as it leaves the scene), whether every click is asked for until it is
 * stopped (`many`) or the next alone, the pointer's look, words for the status line, and something to do when it
 * stops without a click (Escape, another request, the panel hidden or closed)
 *
 * @beta
 */
export interface MapPickOptions {
	/** Told of each click in the scene while the request lasts */
	pick: (at: MapPick) => void
	/**
	 * Asked as the left button goes down in the scene: a drag of something of the panel's there (a key of a path), told
	 * where the pointer is as it moves held (`move`) and as it is let go (`drop`); nothing, and the press is the picked
	 * tool's as if nothing were asked (no `pick` for it). With it, the pointer's moves are the tool's too unless `hover`
	 * is given. A panel that edits what it draws by dragging asks with `many` and this
	 */
	grab?: (at: MapPick) => MapPickDrag | undefined | false
	/**
	 * Whether a press here would be grabbed (`grab`), asked before it with nothing done: what floats over the scene (the
	 * bottom drawer) stays for a press there, as it goes for any other press of the scene's
	 */
	grabs?: (at: MapPick) => boolean
	/** Told where the pointer is as it moves over the scene, and `null` as it leaves; the picked tool keeps the pointer's moves when left out */
	hover?: (at: MapPick | null) => void
	/** Whether every click is asked for until the request is stopped; the next click alone when left out */
	many?: boolean
	/** The pointer's look over the scene: `target` or `arrow` */
	cursor?: 'target' | 'arrow'
	/** Words shown in the status line while the request lasts */
	hint?: string
	/** Called when the request stops without a click: Escape, another request, or the panel hidden or closed */
	cancelled?: () => void
}

/**
 * A drag of something a panel drew (`MapPickOptions.grab`): told where the pointer is as it moves held, and as it is
 * let go, or that it was not (Escape, the panel gone: `cancel`)
 *
 * @beta
 */
export interface MapPickDrag {
	/** Told where the pointer is as the drag moves, with the button held */
	move(at: MapPick): void
	/** Told where the pointer is as the drag is let go */
	drop(at: MapPick): void
	/** Told that the drag was stopped without being let go: Escape, or the panel gone */
	cancel?(): void
}

/** A request as it is kept: its options, and what stops it */
interface Request extends MapPickOptions {
	stop: () => void
}

/** What the clicks asked of the scene reach of the editor: these, and nothing else of it @internal */
export type PickRequestsHost = Pick<EditorClient, 'picking' | 'say' | 'screen' | 'status' | 'changes'>

/**
 * The clicks in the scene asked for by the panels and by code.
 *
 * A part of `EditorClient`, which hands on to it: what each thing here that the editor has too does is said there
 */
export class EditorPickRequests {
	/** The request on now, while there is one */
	private request: Request | undefined

	/** @internal */
	constructor(private readonly host: PickRequestsHost) {}

	/** Whether a click is asked for now: the input gives it the next click, and the pointer looks as it says */
	get active(): Request | undefined {
		return this.request
	}

	/** Asks for the next click in the scene (or every one, `many`). Gives back what stops asking, which does nothing once it stopped */
	ask(options: MapPickOptions): () => void {
		// one at a time: the one before is stopped, told it was
		this.cancel()
		const request: Request = {
			...options,
			stop: () => {
				if (this.request !== request) return
				this.request = undefined
				// the status line said what was asked: no longer
				if (options.hint && this.host.status === options.hint) this.host.say('')
				this.host.changes.mark('tool')
			}
		}
		this.request = request
		if (options.hint) this.host.say(options.hint)
		this.host.changes.mark('tool')
		return () => {
			if (this.request === request) request.stop()
		}
	}

	/**
	 * Escape: a drag of a panel's taken back, or a click asked for no longer. A panel that only drags what it drew
	 * (`grab`) is left asking, and the key goes on to the tool. True when it was taken
	 */
	escape(): boolean {
		if (this.dragging) {
			const drag = this.dragging
			this.dragging = undefined
			drag.cancel?.()
			return true
		}
		if (!this.request || this.request.grab) return false
		return this.cancel()
	}

	/** Stops asking without a click (Escape): true when something was asked */
	cancel(): boolean {
		const request = this.request
		const drag = this.dragging
		this.dragging = undefined
		if (drag) drag.cancel?.()
		if (!request) return !!drag
		request.stop()
		this.tell(request, 'cancelled', () => request.cancelled?.())
		return true
	}

	/** The drag of something of a panel's going on, while the button is held */
	dragging: MapPickDrag | undefined

	/** The left button down in the scene while a click is asked for: true when a drag of the panel's begins */
	pressed(x: number, y: number, keys: { shift: boolean; alt: boolean; ctrl: boolean }): boolean {
		const request = this.request
		if (!request?.grab) return false
		let drag: MapPickDrag | undefined | false
		this.tell(request, 'grab', () => (drag = request.grab!(this.at(x, y, keys))))
		if (!drag) return false
		this.dragging = drag
		return true
	}

	/** Whether a press at a point of the view would be grabbed by the panel asking (`grabs`), nothing done */
	grabsAt(x: number, y: number): boolean {
		const request = this.request
		if (!request?.grabs) return false
		let yes = false
		this.tell(request, 'grabs', () => (yes = request.grabs!(this.at(x, y, { shift: false, alt: false, ctrl: false }))))
		return yes
	}

	/** Whether the presses not grabbed are the tool's: a request that drags (`grab`) leaves them to it */
	passes(): boolean {
		return !!this.request?.grab
	}

	/** The pointer moved, or was let go of, while a drag of a panel's goes on */
	dragged(x: number, y: number, keys: { shift: boolean; alt: boolean; ctrl: boolean }, done: boolean): void {
		const drag = this.dragging
		const request = this.request
		if (!drag) return
		if (done) this.dragging = undefined
		const at = this.at(x, y, keys)
		const run = () => (done ? drag.drop(at) : drag.move(at))
		if (request) this.tell(request, done ? 'drop' : 'move', run)
		else run()
	}

	/** A click in the scene, while one is asked for: given to whoever asked, and the asking is done unless it wants every click */
	clicked(x: number, y: number, keys: { shift: boolean; alt: boolean; ctrl: boolean }): void {
		const request = this.request
		if (!request) return
		const at = this.at(x, y, keys)
		if (!request.many) request.stop()
		this.tell(request, 'pick', () => request.pick(at))
	}

	/** The pointer moved in the scene, or left it (`null`), while a click is asked for */
	moved(x: number, y: number, keys: { shift: boolean; alt: boolean; ctrl: boolean }): void {
		const request = this.request
		if (!request?.hover) return
		this.tell(request, 'hover', () => request.hover!(this.at(x, y, keys)))
	}
	left(): void {
		const request = this.request
		if (!request?.hover) return
		this.tell(request, 'hover', () => request.hover!(null))
	}

	/** What is under a point of the view, as a pick says it */
	at(x: number, y: number, keys: { shift: boolean; alt: boolean; ctrl: boolean }): MapPick {
		const ground = this.host.picking.groundAt(x, y)
		return {
			x,
			y,
			ground,
			cell: ground && { x: Math.floor(ground.x), z: Math.floor(ground.z) },
			picked: this.host.screen.pickAt(x, y),
			...keys
		}
	}

	/** One that throws is said in the Console, and the editor goes on */
	private tell(request: Request, what: string, run: () => void): void {
		try {
			run()
		} catch (error) {
			clientLog.error('editor', `what asked for a click in the scene failed on ${what}`, { hint: request.hint, error: errorFields(error) })
		}
	}
}
