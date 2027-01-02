import type { Vec2 } from '@v12-engine/engine'
import { type Binding, isPointer } from '#client/client/actions'
import type { InputHost } from '#client/client/InputController'
import { inputDevice, type InputDevice } from './device'
import { padMenus } from './menus'
import { type PadPress, pads } from './reader'
import type { Stick } from './sticks'
import { stickOnGround } from './steer'

/*
 * A game by a controller. Its buttons are its actions' (`client.keys`, `ActionDef.pad`), asked in the order the keyboard's
 * keys are. A game played with a mouse has a cursor here that the left stick moves and A and X click with: what it does to the page is
 * what a mouse does, so that all a mouse reaches (the map, the card, the minimap) is reached. A game of one hero turns the
 * cursor off (`GameView.input.pad`) and reads the sticks in a phase of its own.
 */

/** Pixels a second the cursor goes with the stick pushed all the way, for a view 1000 pixels tall, and times as fast after a while */
const CURSOR = { speed: 900, faster: 1.7, after: 0.45 }
/** The view panned by the right stick: shares of the camera's distance a second */
const PAN = 1.3
/** Wheel notches a second with LT and the right stick */
const ZOOM = 900

/** What the controller uses of its client */
export type PadHost = InputHost & { readonly camera: { yaw: number; distance: number; pan(right: number, forward: number): void; stopPan(): void } }

/**
 * The controller in a game (`client.pad`): the sticks, the way they point on the ground, where the aim is put, shaking it
 *
 * @beta
 */
export class ClientPad {
	/**
	 * Whether the game is the controller's to play. Set to false for one that only plays behind a menu, whose buttons the controller is for
	 */
	enabled = true
	/** The cursor's spot, in pixels of the view */
	private readonly at = { x: 0, y: 0 }
	private placed = false
	private moving = 0
	private shown = false
	private arrow?: HTMLElement
	/** The button of the mouse the controller holds down on the page, and where it went down */
	private clicking?: { code: string; button: number; on: Element; keys: Pick<MouseEventInit, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'> }
	private over?: Element
	private last: InputDevice = 'keyboard'
	/** What the ability held to charge was pressed with: let go of, it goes off */
	private charging?: string
	private readonly undo: (() => void)[]

	constructor(
		private readonly client: PadHost,
		private readonly canvas: HTMLCanvasElement,
		private readonly root: HTMLElement
	) {
		this.undo = [padMenus.use(), padMenus.plays({ takes: () => this.takes() }), pads.listen((press) => this.hear(press))]
	}

	private get cursor(): boolean {
		return this.client.view.input?.pad?.cursor !== false
	}

	/** Whether the controller plays this game now: used last, and no menu or other screen over it */
	get on(): boolean {
		return inputDevice() === 'gamepad' && !padMenus.busy && this.takes()
	}

	/** Whether the controller's buttons are this game's, whatever was used last */
	takes(): boolean {
		const { client, root } = this
		return this.enabled && !client.asleep && !client.menu.open() && root.isConnected && !root.closest('[inert]') && (root.checkVisibility?.() ?? true)
	}

	/** The left stick: how far it is pushed, 0 to 1 long */
	get left(): Readonly<Stick> {
		return pads.left
	}

	/** The right stick, as `left` */
	get right(): Readonly<Stick> {
		return pads.right
	}

	/** The way a stick points on the ground as the camera looks at it. None while it is at rest */
	way(stick: 'left' | 'right'): Vec2 | undefined {
		const pushed = pads[stick]
		return pushed.x || pushed.y ? stickOnGround(pushed, this.client.camera.yaw) : undefined
	}

	/** Whether a button of an action's is held on the controller */
	held(action: string): boolean {
		return this.client.keys.padBindings(action).some((bound) => {
			if (isPointer(bound)) return false
			const down = (code: string) => pads.down(code.slice(4) as Parameters<typeof pads.down>[0])
			return down(bound.code) && (!bound.pad || down(bound.pad))
		})
	}

	/**
	 * Puts the aim at a spot of the ground, as if the pointer were there: what is being aimed is drawn to it, and what is cast
	 * goes to it. One past the edge of the view is brought in toward `from`. `null` takes the pointer away
	 */
	aim(point: Vec2 | null, from?: Vec2): void {
		const { client } = this
		if (!point) return void (client.pointer = null)
		for (let share = 1; share > 0.05; share -= 0.1) {
			const x = from ? from.x + (point.x - from.x) * share : point.x
			const z = from ? from.z + (point.z - from.z) * share : point.z
			const at = client.project(x, client.session.terrain.heightAt(x, z), z)
			if (at) return void (client.pointer = at)
			if (!from) return
		}
	}

	/** Shakes the controller (`Pads.rumble`) */
	rumble(how: { strong?: number; weak?: number; seconds?: number }): void {
		if (this.on) pads.rumble(how)
	}

	/** The frame's: the controllers read, before the rules go on, and the cursor and the view moved */
	frame(dt: number): void {
		pads.poll()
		const device = inputDevice()
		if (device !== this.last) {
			this.last = device
			if (device === 'keyboard') this.dropPointer()
			// (the mouse left at an edge of the view scrolls it no more)
			else if (!this.cursor) {
				const box = this.canvas.getBoundingClientRect()
				const middle = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }
				pads.act(() => window.dispatchEvent(new PointerEvent('pointermove', middle)))
			}
		}
		if (this.cursor && this.on) this.steerCursor(dt)
		else if (this.shown) this.show(false)
	}

	// ---- the cursor

	private steerCursor(dt: number): void {
		const { client, canvas } = this
		const box = canvas.getBoundingClientRect()
		if (!this.placed) {
			this.placed = true
			this.at.x = box.width / 2
			this.at.y = box.height / 2
		}
		if (!this.shown) {
			this.show(true)
			this.movePointer()
		}
		const { left, right } = pads
		this.moving = Math.hypot(left.x, left.y) > 0.9 ? this.moving + dt : 0
		if (left.x || left.y) {
			const speed = CURSOR.speed * (box.height / 1000) * (this.moving > CURSOR.after ? CURSOR.faster : 1) * dt
			this.at.x = Math.min(Math.max(this.at.x + left.x * speed, 0), box.width - 1)
			this.at.y = Math.min(Math.max(this.at.y + left.y * speed, 0), box.height - 1)
			this.movePointer()
		}
		if (client.inputLocked || (!right.x && !right.y)) return
		if (pads.down('LT')) {
			if (right.y) pads.act(() => canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: right.y * ZOOM * dt, bubbles: true, cancelable: true })))
			return
		}
		client.camera.stopPan()
		client.camera.pan(right.x * client.camera.distance * PAN * dt, -right.y * client.camera.distance * PAN * dt)
		this.movePointer()
	}

	private show(on: boolean): void {
		this.shown = on
		if (!on) {
			this.arrow?.remove()
			if (this.clicking) this.up()
			return
		}
		if (!this.arrow) {
			this.arrow = document.createElement('div')
			this.arrow.dataset.padCursor = ''
			this.arrow.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none;will-change:transform'
			this.arrow.innerHTML =
				'<svg width="30" height="30" viewBox="0 0 30 30" style="position:absolute;left:-2px;top:-2px;filter:drop-shadow(0 1px 2px #000a)"><path d="M3 3 L3 22 L8.4 17.6 L12 25.4 L15.8 23.7 L12.3 16.2 L19.4 15.6 Z" fill="#fff4d2" stroke="#1a1208" stroke-width="1.8" stroke-linejoin="round"/></svg>'
		}
		this.root.append(this.arrow)
	}

	/** The mouse gone from the page again, as far as the page was told of one */
	private dropPointer(): void {
		if (this.clicking) this.up()
		this.over = undefined
	}

	private where(): { clientX: number; clientY: number } {
		const box = this.canvas.getBoundingClientRect()
		return { clientX: box.left + this.at.x, clientY: box.top + this.at.y }
	}

	/** An event of the pointer, as a mouse's: the same things hear it */
	private tell(on: EventTarget, type: string, more: PointerEventInit = {}): void {
		const keys = this.clicking?.keys ?? { shiftKey: pads.down('LT') }
		const buttons = this.clicking ? [1, 4, 2][this.clicking.button] : 0
		const init = {
			bubbles: true,
			cancelable: true,
			composed: true,
			view: window,
			pointerType: 'mouse',
			isPrimary: true,
			buttons,
			...keys,
			...this.where(),
			...more
		}
		const pointer = type.startsWith('pointer') && typeof PointerEvent !== 'undefined'
		pads.act(() => on.dispatchEvent(pointer ? new PointerEvent(type, { ...init, pointerId: 1e6 }) : new MouseEvent(type, init)))
	}

	private movePointer(): void {
		this.arrow?.style.setProperty('transform', `translate(${this.at.x}px, ${this.at.y}px)`)
		const { clientX, clientY } = this.where()
		const over = this.clicking?.on ?? document.elementFromPoint(clientX, clientY) ?? this.canvas
		if (over !== this.over) {
			if (this.over) {
				this.tell(this.over, 'pointerout', { relatedTarget: over })
				this.tell(this.over, 'pointerleave', { bubbles: false, relatedTarget: over })
				this.tell(this.over, 'mouseout', { relatedTarget: over })
			}
			this.tell(over, 'pointerover', { relatedTarget: this.over })
			this.tell(over, 'pointerenter', { bubbles: false, relatedTarget: this.over })
			this.tell(over, 'mouseover', { relatedTarget: this.over })
			this.over = over
		}
		this.tell(over, 'pointermove')
		this.tell(over, 'mousemove')
	}

	/** A button of the mouse pressed where the cursor is */
	private press(code: string, bound: Binding | undefined, otherwise: number): void {
		if (this.clicking) this.up()
		const { clientX, clientY } = this.where()
		const on = document.elementFromPoint(clientX, clientY) ?? this.canvas
		const pointer = bound && isPointer(bound) ? bound : { button: otherwise }
		const keys = { ctrlKey: !!pointer.ctrl, altKey: !!pointer.alt, metaKey: !!pointer.meta, shiftKey: !!pointer.shift || pads.down('LT') }
		this.clicking = { code, button: pointer.button, on, keys }
		this.tell(on, 'pointerdown', { button: pointer.button })
		this.tell(on, 'mousedown', { button: pointer.button })
	}

	private up(): void {
		const { clicking } = this
		if (!clicking) return
		const { on, button } = clicking
		this.tell(on, 'pointerup', { button, buttons: 0 })
		this.tell(on, 'mouseup', { button, buttons: 0 })
		if (on !== this.canvas && on.isConnected)
			this.tell(on, button === 0 ? 'click' : button === 2 ? 'contextmenu' : 'auxclick', { button, buttons: 0 })
		this.clicking = undefined
	}

	// ---- the buttons, in the order the keyboard's keys are asked (`InputController.onKeyDown`)

	private hear(press: PadPress): boolean {
		const own = this.client.view.input?.pad?.hear
		if (!press.down) {
			own?.(press, this.client)
			if (this.clicking?.code === press.code) this.up()
			if (this.charging === press.code) this.letFly()
			this.client.keys.padUp(press.code)
			return true
		}
		if (!this.takes()) return false
		if (!this.client.inputLocked && own?.(press, this.client)) return true
		this.down(press)
		return true
	}

	private down({ code, held, repeat }: PadPress): void {
		const { client } = this
		const { keys, controller, pingWheel, layout } = client
		const is = (action: string) => keys.isPadAction(action, code, held)
		if (client.inputLocked) {
			if (repeat) return
			if (is('back') || code === 'Pad:B' || code === 'Pad:Start') client.skipCinematic()
			else if (client.ui.line()) client.skipLine()
			else client.cutInput({ kind: 'key', code: 'Enter', key: 'Enter' })
			return
		}
		if (pingWheel.open && this.cursor) {
			if (is('back')) pingWheel.cancel()
			else if (code === 'Pad:Right' || code === 'Pad:Down') pingWheel.turn(1)
			else if (code === 'Pad:Left' || code === 'Pad:Up') pingWheel.turn(-1)
			else if (is('select')) pingWheel.release()
			return
		}
		if (layout.editing() && is('back')) return layout.edit(false)
		if (this.cursor && !repeat) {
			for (const [action, otherwise] of [
				['select', 0],
				['order', 2],
				['ping', 0]
			] as const) {
				if (!is(action)) continue
				this.press(code, keys.bindings(action).find(isPointer), otherwise)
				return
			}
			if (is('ping.wheel')) {
				const ground = client.pointer && client.groundAt(client.pointer.x, client.pointer.y)
				if (ground) pingWheel.show(client.pointer!, ground)
				return
			}
		}
		if (!repeat && controller.hotkey(keys.padPress(code, held), this.cursor && pads.down('LT'))) this.charging = code
		else keys.padDown(code, held, repeat)
	}

	/** The button of an ability held to charge let go of: it goes off where the aim is */
	private letFly(): void {
		const { client } = this
		this.charging = undefined
		if (client.inputLocked || client.controller.aiming()?.held === undefined) return
		const at = client.pointer
		client.controller.releaseHeld(at ? client.groundAt(at.x, at.y) : null)
	}

	/** It hears nothing any more */
	dispose(): void {
		for (const undo of this.undo.splice(0)) undo()
		this.show(false)
	}
}
