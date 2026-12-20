import { isTyping, keyIsFor } from '@v12-engine/client/common'
import { buttonHeld } from '@v12-engine/client/common'
import { ACTION_HEADINGS, type EditorAction, turnPutDown } from '#editor/editor/actions'
import { sizeBrush, strengthenBrush } from '#editor/editor/tools/brush'
import { TURN_STEP } from '#editor/editor/tools/select'
import { type ToolPointer } from '#editor/editor/tools/index'
import type { EditorClient } from '#editor/editor/EditorClient'

/** Pixels a drag of the right button goes before it looks around rather than being a click */
const LOOK_SLACK = 4

/**
 * What the input part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type InputHost = Pick<
	EditorClient,
	| 'active'
	| 'camera'
	| 'canvas'
	| 'changes'
	| 'contextMenu'
	| 'doc'
	| 'endNudge'
	| 'hovered'
	| 'keys'
	| 'listen'
	| 'pickRequests'
	| 'picking'
	| 'plays'
	| 'setTool'
	| 'tool'
>

/**
 * The pointer and the keys: what moves the view is taken here, the rest is handed to the picked tool or is one of the
 * editor's own keys.
 *
 * A part of `EditorClient`, which hands on to it: what each thing here that the editor has too does is said there
 */
export class EditorInput {
	/**
	 * A drag that moves the view, as in Unity: the right button looks around and flies with W, A, S and D (`look`), Alt
	 * and the left one turns about where it looks (`orbit`), Alt and the right one comes closer and goes back (`dolly`)
	 */
	private viewing: { kind: 'look' | 'orbit' | 'dolly'; x: number; y: number; moved: boolean; button: number } | null = null
	pointer: { x: number; y: number } | null = null

	constructor(private readonly host: InputHost) {}

	/** Listens to the pointer over the scene and to the keys: until the editor is taken apart */
	attach(): void {
		const { host } = this
		const { canvas } = host
		host.listen(canvas, 'pointerdown', (e) => this.onPointerDown(e))
		host.listen(canvas, 'pointermove', (e) => this.onPointerMove(e))
		host.listen(canvas, 'pointerup', (e) => this.onPointerUp(e))
		host.listen(canvas, 'pointercancel', () => {
			this.toolPressed = false
			if (this.viewing) this.endViewing()
			host.active.cancel?.()
		})
		host.listen(canvas, 'pointerleave', () => {
			if (!host.active.busy) this.pointer = null
			host.pickRequests.left()
		})
		host.listen(canvas, 'contextmenu', (e) => e.preventDefault())
		// ahead of the camera's own (which comes closer): Shift and the wheel turn a prefab about to be put down
		host.listen(window, 'wheel', (e) => this.onWheel(e), { capture: true, passive: false })
		host.listen(window, 'keydown', (e) => this.onKeyDown(e))
		// what a key held (the view's scrolling, the arrows' moves) is over when it is let go of, or when the window loses the keyboard
		host.listen(window, 'keyup', (e) => {
			host.keys.keyUp(e)
			// the arrows' moves of what is selected, one step for as long as they were held (EQ5)
			host.endNudge()
		})
		host.listen(window, 'blur', () => {
			host.keys.release()
			host.endNudge()
			// the window left with a button held: whatever it moved stops
			if (this.viewing) this.endViewing()
		})
		// the pointer taken from the scene (a menu, a dialog, the browser): the view no longer follows it
		host.listen(canvas, 'lostpointercapture', () => {
			if (this.viewing) this.endViewing()
		})
	}

	// ---- input

	private toolPointer(e: PointerEvent): ToolPointer {
		const bounds = this.host.canvas.getBoundingClientRect()
		const at = { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
		this.pointer = at
		const ground = this.host.picking.groundAt(at.x, at.y)
		this.host.hovered = ground
		return { ...at, ground, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey }
	}

	/**
	 * Shift and the wheel with the prefab tool picked turn the prefab a step each notch, as [ and ] do; Alt and the wheel
	 * with a brush picked size it, Alt+Shift and the wheel make it stronger or weaker. The camera does not hear them
	 */
	private onWheel(e: WheelEvent): void {
		const { host } = this
		// Alt and the wheel with a brush picked: the brush bigger or smaller, a notch at a time (as ] and [ do); with Shift
		// too, stronger or weaker (as ' and ; do)
		if (e.target === host.canvas && e.altKey && host.tool.picked.kind === 'brush') {
			e.preventDefault()
			e.stopPropagation()
			const delta = e.deltaY || e.deltaX
			if (delta && e.shiftKey) strengthenBrush(host, delta > 0 ? -1 : 1)
			else if (delta) sizeBrush(host, delta > 0 ? -1 : 1)
			return
		}
		if (e.target !== host.canvas || !e.shiftKey || host.tool.picked.kind !== 'prefab' || host.plays.paused) return
		e.preventDefault()
		e.stopPropagation()
		// a notch down turns it right; a wheel that sends the sideways delta with Shift held (macOS) is read the same
		const delta = e.deltaY || e.deltaX
		if (delta) turnPutDown(host, delta > 0 ? TURN_STEP : -TURN_STEP)
	}

	private onPointerDown(e: PointerEvent): void {
		const pointer = this.toolPointer(e)
		// moving the view, as in Unity: which button with what held is the actions' to say (`view.look`, `view.orbit`, `view.dolly`)
		const { keys } = this.host
		// the lasso's button with the select tool (`select.lasso`, Alt+Shift): before the orbit's, which Shift does not stop
		const lasso = this.host.tool.picked.kind === 'select' && keys.is('select.lasso', e)
		// Alt and the left one with the Patch tool: cells taken out of what it picked, not the view turned
		const patching = this.host.tool.picked.kind === 'patch' && e.altKey && e.button === 0
		const kind = lasso || patching
			? undefined
			: keys.is('view.orbit', e)
				? 'orbit'
				: keys.is('view.dolly', e)
					? 'dolly'
					: keys.is('view.look', e)
						? 'look'
						: undefined
		if (kind) {
			// a click of that button goes back to selecting, let go of without moving
			this.host.canvas.setPointerCapture(e.pointerId)
			this.viewing = { kind, x: e.clientX, y: e.clientY, moved: false, button: e.button }
			if (kind === 'look') this.host.camera.flying = true
			return
		}
		if (e.button !== 0) return
		this.host.canvas.setPointerCapture(e.pointerId)
		// a panel asked for the click (`pickFromScene`): it is the panel's as the button is let go, not the tool's
		const picks = this.host.pickRequests
		if (picks.active) {
			// a drag of something the panel drew (a key of a camera's path), or the tool's press where the panel drags and this is not its
			if (picks.pressed(pointer.x, pointer.y, EditorInput.keysOf(e))) return
			if (!picks.passes()) {
				this.pickPressed = true
				return
			}
		}
		this.toolPressed = true
		this.host.active.pointerDown?.(lasso ? { ...pointer, lasso } : pointer)
	}

	/** Whether the left button pressed on the scene is held for whoever asked for a click (`pickFromScene`) */
	private pickPressed = false

	/** The keys held with the pointer, for a click asked for */
	private static keysOf(e: PointerEvent): { shift: boolean; alt: boolean; ctrl: boolean } {
		return { shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey }
	}

	/** Whether the left button pressed on the scene is held for the tool: its release ends what it does */
	private toolPressed = false

	/** The view no longer moved by a held button: looking around, orbiting, flying with the keys */
	private endViewing(): void {
		this.viewing = null
		this.host.camera.flying = false
	}

	private onPointerMove(e: PointerEvent): void {
		// on a line of its own: where the pointer is has to be kept for every tool, also one that does nothing on a move
		const pointer = this.toolPointer(e)
		const viewing = this.viewing
		// a button let go of where its release was not heard (over a menu that opened, in another window): what it held ends
		if (viewing && !buttonHeld(e, viewing.button)) {
			this.endViewing()
			return
		}
		if (!viewing && this.toolPressed && !buttonHeld(e, 0)) {
			this.toolPressed = false
			this.host.active.pointerUp?.(pointer)
			return
		}
		if (!viewing && this.pickPressed && !buttonHeld(e, 0)) this.pickPressed = false
		if (viewing) {
			const dx = e.clientX - viewing.x
			const dy = e.clientY - viewing.y
			if (!viewing.moved && Math.hypot(dx, dy) < LOOK_SLACK) return
			viewing.moved = true
			viewing.x = e.clientX
			viewing.y = e.clientY
			if (viewing.kind === 'dolly') this.host.camera.dolly(dy)
			else this.host.camera.look(dx, dy)
			return
		}
		const picks = this.host.pickRequests
		if (picks.dragging) {
			if (buttonHeld(e, 0)) picks.dragged(pointer.x, pointer.y, EditorInput.keysOf(e), false)
			else picks.dragged(pointer.x, pointer.y, EditorInput.keysOf(e), true)
			return
		}
		// while a panel asks for a click, the pointer is told to it, not to the tool (whose ghost would follow it); a
		// panel that drags leaves it to the tool unless it hears it itself
		if (picks.active && (picks.active.hover || !picks.passes()) && !this.toolPressed) {
			this.host.pickRequests.moved(pointer.x, pointer.y, EditorInput.keysOf(e))
			return
		}
		this.host.active.pointerMove?.(pointer)
	}

	private onPointerUp(e: PointerEvent): void {
		// what the button held, read before its capture is let go of (which ends a drag of the view)
		const viewing = this.viewing
		if (this.host.canvas.hasPointerCapture(e.pointerId)) this.host.canvas.releasePointerCapture(e.pointerId)
		const pointer = this.toolPointer(e)
		if (viewing && e.button === viewing.button) {
			const { moved, kind } = viewing
			this.endViewing()
			if (!moved && kind === 'look') {
				// a click: back to selecting from another tool, and the menu of what is under it from selecting
				if (this.host.tool.picked.kind !== 'select') this.host.setTool({ kind: 'select' })
				else this.host.contextMenu({ x: e.clientX, y: e.clientY }, pointer, pointer.ground)
			}
			return
		}
		if (e.button !== 0) return
		if (this.host.pickRequests.dragging) {
			this.host.pickRequests.dragged(pointer.x, pointer.y, EditorInput.keysOf(e), true)
			return
		}
		if (this.pickPressed) {
			this.pickPressed = false
			this.host.pickRequests.clicked(pointer.x, pointer.y, EditorInput.keysOf(e))
			return
		}
		if (!this.toolPressed) return
		this.toolPressed = false
		this.host.active.pointerUp?.(pointer)
	}

	/**
	 * A key pressed: whose it is, then which action of the editor (`editor.keys`). With the focus on something else of
	 * the page it is that one's. What is typed is the field's, and a game played over the editor has the keys, but for
	 * the actions that say they count then too (`EDITOR_WHEN`: the search from a field; play, pause and step over a
	 * game; the cheats, `play`, over a game alone). The picked tool is handed what none of the editor's own took (`Tool.key`), before the handles' keys and
	 * those that pick another tool, which is the order they always had
	 */
	private onKeyDown(e: KeyboardEvent): void {
		const { host } = this
		if (!keyIsFor(e, host.canvas.closest('[data-vg]') ?? host.canvas.parentElement ?? host.canvas)) return
		const typing = isTyping(e.target)
		// words selected on the page (the console's): the browser copies them, not the editor what is selected on the map
		if ((e.metaKey || e.ctrlKey) && e.code === 'KeyC' && globalThis.getSelection?.()?.toString()) return
		// paused under a game played over it: Backspace there is the game's, not a deletion of what is selected here
		const played = host.plays.paused
		const mine = !typing && !played
		// (the cheats of Play here over the game alone, not while typing in a field of it or of a panel)
		// a key a panel took (a list's or a grid's arrows) holds nothing of the scene's: the view does not scroll under it
		const counts = (def: EditorAction) =>
			!(def.held && e.defaultPrevented) &&
			(def.when === 'always' || (def.when === 'play' ? played && !typing : !played && (!typing || def.when === 'typing')))
		// the view's while the right button is held, as in Unity: the camera hears them itself
		if (mine && host.camera.flying && !e.ctrlKey && !e.metaKey && /^Key[WASDQE]$/.test(e.code)) return
		const late = (def: EditorAction) => def.group === ACTION_HEADINGS.tools
		const taken =
			host.keys.keyDown(e, (def) => counts(def) && !late(def)) ||
			(mine && !!host.active.key?.(e)) ||
			host.keys.keyDown(e, (def) => counts(def) && late(def))
		// an action's key is the editor's, not the page's or the browser's
		if (taken) e.preventDefault()
	}
}
