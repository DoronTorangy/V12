import { dist, type Vec2 } from '@v12-engine/engine'
import { pressed } from './actions'
import type { EntityView } from './GameState'
import type { GameClient } from './GameClient'
import type { GameClientApi } from './clientApi'
import { isBrowserKey, isTyping, keyIsFor } from './keys'
import { buttonHeld, capturePointer } from './locks'
import { SELECT_RANGE } from './settings'
import type { ScreenRect } from './Overlay'
import type { ClickEmpty } from './view'

/** Pixels the cursor has to travel before a press turns into a selection box */
const DRAG_THRESHOLD = 5
const DOUBLE_CLICK_TIME = 320
/** How far on the ground, in cells, a right-click has to be dragged before it points the formation anywhere */
const MIN_TURN = 0.6

/** What the pointer and the keys use of the client: what the game's `onKey` and `clickEmpty` take, and where the pointer is and what is under it */
export type InputHost = GameClientApi &
	Pick<GameClient, 'pointer' | 'inputLocked' | 'cutInput' | 'groundAt' | 'entityAt' | 'itemAt' | 'selectionBox' | 'boxCandidates'> &
	Partial<Pick<GameClient, 'groundToward'>> & {
		readonly asleep?: boolean
	}

/**
 * The pointer and the keyboard for the game view. Which key or button does what is not said here: every one is an
 * action (`client.keys`), on the keys it comes with or the player's own, and this asks which action an event is
 */
export class InputController {
	private press: { x: number; y: number; pointerId: number; button: number } | null = null
	/** The ping wheel held open by a button, until it is let go */
	private wheel: { pointerId: number; button: number } | null = null
	private lastClick = { time: 0, typeId: '' }
	/** A brush stroke is under way */
	private painting = false
	private readonly disposers: (() => void)[] = []
	/** Whether Shift is held, as the last key or pointer event said: the orders queued are shown while it is (RV87) */
	shift = false

	constructor(
		private readonly client: InputHost,
		private readonly canvas: HTMLCanvasElement,
		/** What the game is on the page: keys pressed with the focus elsewhere of the page are not the game's */
		private readonly root: Element = canvas.parentElement ?? canvas
	) {
		this.listen(canvas, 'pointerdown', (e) => this.onPointerDown(e))
		this.listen(canvas, 'pointermove', (e) => this.onPointerMove(e))
		this.listen(canvas, 'pointerup', (e) => this.onPointerUp(e))
		this.listen(canvas, 'pointercancel', () => this.endDrag())
		// the capture taken away (the window lost the pointer, the element left the page): the drag it held is over
		this.listen(canvas, 'lostpointercapture', (e) => this.onCaptureLost(e))
		this.listen(canvas, 'pointerleave', () => {
			if (!this.press) this.client.pointer = null
		})
		this.listen(canvas, 'contextmenu', (e) => e.preventDefault())
		this.listen(window, 'keydown', (e) => {
			this.shift = e.shiftKey
			this.reform(e)
			this.onKeyDown(e)
		})
		this.listen(window, 'keyup', (e) => {
			this.shift = e.shiftKey
			this.reform(e)
			// the key of an ability held to charge let go: it goes off where the pointer is (AB15)
			if (!this.client.inputLocked && keyIsFor(e, this.root) && !isTyping(e.target) && this.client.controller.releasesHeld(e)) {
				const at = this.client.pointer
				this.client.controller.releaseHeld(at ? this.client.groundAt(at.x, at.y) : null)
			}
			// what the key held (the view kept on the selection, the bars shown) is over
			if (!this.client.keys.keyUp(e)) return
			// a button of the game's that has the focus would take the space for a click
			if (keyIsFor(e, this.root) && !isTyping(e.target)) e.preventDefault()
		})
		this.listen(window, 'blur', () => {
			this.shift = false
			this.client.keys.release()
		})
	}

	private listen<K extends keyof GlobalEventHandlersEventMap>(
		target: EventTarget,
		type: K,
		handler: (event: GlobalEventHandlersEventMap[K]) => void
	): void {
		target.addEventListener(type, handler as EventListener)
		this.disposers.push(() => target.removeEventListener(type, handler as EventListener))
	}

	private position(e: PointerEvent): { x: number; y: number } {
		const bounds = this.canvas.getBoundingClientRect()
		return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
	}

	private onPointerDown(e: PointerEvent): void {
		const { client } = this
		// the player's hands are off: a cinematic, a tutorial. A click is the cinematic's to hear (a wait for one)
		if (client.inputLocked) {
			const at = this.position(e)
			client.cutInput({ kind: 'click', x: at.x, y: at.y, button: e.button })
			return
		}
		const at = this.position(e)
		client.pointer = at

		// which button with which keys held does what is the actions' to say: the player may have put them elsewhere
		const { keys } = client
		const select = keys.is('select', e)
		if (client.debugTools.spawnTool?.brush) {
			if (!select) {
				client.debugTools.setSpawnTool(null)
				return
			}
			this.painting = true
			capturePointer(this.canvas, e.pointerId)
			this.paint(at, e.shiftKey)
			return
		}
		if (client.debugTools.fxTool) {
			const ground = client.groundAt(at.x, at.y)
			if (select && ground) client.debugTools.fxAt(ground, client.entityAt(at.x, at.y)?.id)
			if (!select || !e.shiftKey) client.debugTools.setFxTool(null)
			return
		}
		if (client.debugTools.spawnTool) {
			const ground = client.groundAt(at.x, at.y)
			if (select && ground) client.debugTools.spawnAt(ground)
			if (!select || !e.shiftKey) client.debugTools.setSpawnTool(null)
			return
		}

		// a click lets go of an ability held to charge, where it was (AB15)
		if (keys.is('select', e) && client.controller.mode.kind === 'normal' && client.controller.releaseHeld(client.groundAt(at.x, at.y))) return
		for (const action of keys.match(e)) {
			switch (action.id) {
				// a ping for the allies, wherever, whatever else is going on
				case 'ping': {
					const ground = client.groundAt(at.x, at.y)
					if (ground) client.pings.quick(ground)
					return
				}
				// the wheel of pings, held open at the pointer until the button is let go
				case 'ping.wheel': {
					const ground = client.groundAt(at.x, at.y)
					if (ground && client.pingWheel.show(at, ground)) {
						this.wheel = { pointerId: e.pointerId, button: e.button }
						capturePointer(this.canvas, e.pointerId)
					}
					return
				}
				case 'order':
					this.order(at, e.shiftKey, e)
					return
				// the same order, the group sent to stand in a ring
				case 'order.circle':
					this.order(at, e.shiftKey, e, 'circle')
					return
				case 'select':
					this.pressSelect(at, e)
					return
				// the camera's own
				case 'camera.drag':
					break
				// one of the game's own
				default:
					if (keys.run(action, { id: action.id, down: true, shift: e.shiftKey, binding: pressed(e), event: e })) return
			}
		}
	}

	/** The button that orders: what is being aimed is put away, or what is selected is sent to what was clicked */
	private order(at: { x: number; y: number }, queue: boolean, e: PointerEvent, formation?: string): void {
		const { client } = this
		const { controller } = client
		if (controller.cancel()) return
		const target = client.entityAt(at.x, at.y)
		// (past the edge of the land: to the edge, rather than nowhere)
		const ground = client.groundAt(at.x, at.y) ?? (target ? null : (client.groundToward?.(at.x, at.y) ?? null))
		const item = target ? undefined : client.itemAt(at.x, at.y)
		if (item !== undefined && controller.pickUp(item, queue)) return
		// bare ground with something to move on it: the order waits for the button to be let go, so that a drag can turn
		// the formation the group stands in (`orderDrag`)
		if (ground && !target && controller.movers && client.view.input?.dragToFace !== false) {
			this.orderDrag = { from: ground, at, pointerId: e.pointerId, button: e.button, queue, dragging: false, formation }
			capturePointer(this.canvas, e.pointerId)
			return
		}
		if (ground || target) controller.smart(ground ?? target!.pos, target, queue, undefined, formation)
	}

	/** Where an order to bare ground was pressed and is still held, and whether it was dragged far enough to turn the formation */
	private orderDrag: {
		from: Vec2
		at: { x: number; y: number }
		pointerId: number
		button: number
		queue: boolean
		dragging: boolean
		to?: Vec2
		formation?: string
	} | null = null

	/**
	 * The formation of an order still held follows the keys held with its button: Ctrl pressed or let go meanwhile
	 * (`order.circle`, wherever the player put it) changes it, and the ghosts with it, until the button is let go
	 */
	private reform(e: Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>, drag = this.orderDrag): void {
		if (!drag) return
		const ids = this.client.keys
			.match({ button: drag.button, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey })
			.map((action) => action.id)
		if (ids.includes('order.circle')) drag.formation = 'circle'
		else if (ids.includes('order')) drag.formation = undefined
	}

	/**
	 * An order dragged, for the ghosts of where each unit would stand: the ground it was pressed on, the formation it
	 * takes now, and the way the drag points (a direction as an entity's `facing` is, 0 along +z); `facing` none while
	 * it is not dragged far enough from where it began to point anywhere. None for a press that has not moved: a plain
	 * click is one mark where it was (`OrderMarks`), not a place for each unit
	 */
	get formationDrag(): { point: Vec2; facing: number | undefined; formation?: string } | undefined {
		const drag = this.orderDrag
		if (!drag?.dragging) return undefined
		return { point: drag.from, facing: this.dragFacing(drag), formation: drag.formation }
	}

	private dragFacing(drag: { from: Vec2; to?: Vec2 }): number | undefined {
		if (!drag.to) return undefined
		const x = drag.to.x - drag.from.x
		const z = drag.to.z - drag.from.z
		return x * x + z * z >= MIN_TURN * MIN_TURN ? Math.atan2(x, z) : undefined
	}

	/** The button that selects: it says where what is being aimed or placed goes, or starts a click or a box on the map */
	private pressSelect(at: { x: number; y: number }, e: PointerEvent): void {
		const { client } = this
		const { controller } = client
		if (controller.mode.kind !== 'normal') {
			const ground = client.groundAt(at.x, at.y)
			const target = client.entityAt(at.x, at.y)
			if (controller.mode.kind === 'place') {
				// a piece of wall: a drag lays a line of them (`buildLineCommand`), sent as it is let go
				if (ground && client.session.registry.units.has(controller.mode.unitType) && client.session.registry.unit(controller.mode.unitType).wall) {
					this.wallFrom = { from: ground, pointerId: e.pointerId }
					capturePointer(this.canvas, e.pointerId)
				} else if (ground) controller.place(ground, e.shiftKey)
			} else if (controller.mode.kind === 'drop') {
				if (ground || target) controller.confirmDrop(ground ?? target!.pos, target, e.shiftKey)
			} else if (controller.mode.kind === 'ability') {
				if (ground || target) controller.confirmAbility(ground ?? target!.pos, target, e.shiftKey)
			} else if (ground || target) {
				controller.confirmTarget(ground ?? target!.pos, target, e.shiftKey)
			}
			return
		}

		// locked: no box to select with either
		if (controller.selectionLocked) return
		this.press = { ...at, pointerId: e.pointerId, button: e.button }
		capturePointer(this.canvas, e.pointerId)
	}

	private onPointerMove(e: PointerEvent): void {
		this.shift = e.shiftKey
		const at = this.position(e)
		this.client.pointer = at
		if (this.wheel) {
			// its button let go where it was not heard: let go of it here
			if (!buttonHeld(e, this.wheel.button)) return this.onPointerUp(e)
			this.client.pingWheel.aim(at)
			return
		}
		if (this.client.inputLocked) return
		const drag = this.orderDrag
		if (drag) {
			// its button let go where the release was not heard: the order goes as a release would send it
			if (!buttonHeld(e, drag.button)) return this.onPointerUp(e, true)
			this.reform(e)
			if (!drag.dragging && Math.hypot(at.x - drag.at.x, at.y - drag.at.y) > DRAG_THRESHOLD) drag.dragging = true
			if (drag.dragging) drag.to = this.client.groundAt(at.x, at.y) ?? drag.to
			return
		}
		if (this.painting) this.paint(at, e.shiftKey)
		if (!this.press) return
		// its button let go of where the release was not heard: the box ends as a release would end it
		if (!buttonHeld(e, this.press.button)) return this.onPointerUp(e, true)
		const box = this.boxTo(at)
		if (this.client.selectionBox || box.width > DRAG_THRESHOLD || box.height > DRAG_THRESHOLD) this.client.selectionBox = box
	}

	private boxTo(at: { x: number; y: number }): ScreenRect {
		const from = this.press!
		return { x: Math.min(from.x, at.x), y: Math.min(from.y, at.y), width: Math.abs(at.x - from.x), height: Math.abs(at.y - from.y) }
	}

	private paint(at: { x: number; y: number }, erase: boolean): void {
		const ground = this.client.groundAt(at.x, at.y)
		if (ground) this.client.debugTools.paintAt(ground, erase)
	}

	/** Where a drag that lays a wall went down, while it is held */
	private wallFrom: { from: Vec2; pointerId: number } | null = null

	/** Where a drag laying a wall began, while it goes on: what its preview draws the line from (RV88) */
	get wallStart(): Vec2 | undefined {
		return this.wallFrom?.from
	}

	/** `missed`: the release was not heard, this is a move that found the button up (its own `button` is -1) */
	private onPointerUp(e: PointerEvent, missed = false): void {
		if (this.wallFrom) {
			const { from, pointerId } = this.wallFrom
			this.wallFrom = null
			if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId)
			const at = this.position(e)
			this.client.controller.placeLine(from, this.client.groundAt(at.x, at.y) ?? from, e.shiftKey)
			return
		}
		if (this.wheel) {
			const { pointerId } = this.wheel
			this.wheel = null
			if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId)
			const { pingWheel } = this.client
			if (pingWheel.open) {
				pingWheel.aim(this.position(e))
				pingWheel.release()
			}
			return
		}
		const drag = this.orderDrag
		if (drag && (missed || e.button === drag.button)) {
			this.orderDrag = null
			if (this.canvas.hasPointerCapture(drag.pointerId)) this.canvas.releasePointerCapture(drag.pointerId)
			// the hands taken off while it was held: it comes to nothing, as a press does
			if (!this.client.inputLocked) {
				// let go by the button itself: what is held with it now says the formation, as the ghosts showed
				if (!missed) this.reform(e, drag)
				const at = this.position(e)
				const to = drag.dragging ? (this.client.groundAt(at.x, at.y) ?? drag.to) : undefined
				this.client.controller.smart(drag.from, undefined, drag.queue, this.dragFacing({ from: drag.from, to }), drag.formation)
			}
			return
		}
		// what was pressed before the hands were taken off comes to nothing
		if (this.client.inputLocked) {
			this.press = null
			this.client.selectionBox = null
			return
		}
		if (this.painting) {
			this.painting = false
			if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId)
			return
		}
		if (!this.press || (!missed && e.button !== this.press.button)) return
		const at = this.position(e)
		const box = this.client.selectionBox ? this.boxTo(at) : null
		this.endDrag()
		if (box) this.selectBox(box, e.shiftKey)
		else this.selectAt(at, e.shiftKey)
	}

	private onCaptureLost(e: PointerEvent): void {
		if (this.wallFrom?.pointerId === e.pointerId) this.wallFrom = null
		if (this.press?.pointerId === e.pointerId) this.endDrag()
		if (this.orderDrag?.pointerId === e.pointerId) this.orderDrag = null
		this.painting = false
	}

	private endDrag(): void {
		if (this.press && this.canvas.hasPointerCapture(this.press.pointerId)) this.canvas.releasePointerCapture(this.press.pointerId)
		this.press = null
		this.client.selectionBox = null
	}

	private isOwn = (entity: EntityView) => this.client.state.mayCommand(entity)

	private selectBox(box: ScreenRect, add: boolean): void {
		const { client } = this
		// locked: what is selected stays
		if (client.controller.selectionLocked) return
		const found = client.boxCandidates(box)
		if (found.length === 0) return
		client.controller.select(
			found.map((entity) => entity.id),
			{ add }
		)
	}

	private selectAt(at: { x: number; y: number }, add: boolean): void {
		const { client } = this
		// locked: a click on the map does not lose what is selected
		if (client.controller.selectionLocked) return
		const entity = client.entityAt(at.x, at.y)
		if (!entity) {
			// nothing selectable there: what is selected stays, or goes as the game says (Shift adds: it stays)
			if (!add && this.clickEmpty(at) === 'clear') client.controller.select([])
			return
		}

		const now = performance.now()
		const doubleClick = now - this.lastClick.time < DOUBLE_CLICK_TIME && this.lastClick.typeId === entity.def.id
		this.lastClick = { time: now, typeId: entity.def.id }
		if (doubleClick && this.isOwn(entity)) {
			// everything of that type around it, whether it is on screen or not: as near as the player set, or as near as
			// the client has it where the game left the setting out (`GameSettings.hide`)
			const range = client.settings.def('selectRange') ? client.settings.get<number>('selectRange') : SELECT_RANGE
			// or as the game says what goes with it
			const similar =
				client.view.input?.selection?.similar ??
				((one: EntityView, other: EntityView) => other.def.id === one.def.id && dist(other.pos, one.pos) <= range)
			const same = [...client.state.entities.values()].filter((other) => !other.hidden && this.isOwn(other) && similar(entity, other))
			client.controller.select(
				same.map((other) => other.id),
				{ add }
			)
			return
		}
		client.controller.select([entity.id], { add: add && this.isOwn(entity) })
	}

	/** What a click on nothing selectable does to what is selected: the game's `selection.clickEmpty`, keep when left out */
	private clickEmpty(at: { x: number; y: number }): ClickEmpty {
		const { client } = this
		const rule = client.view.input?.selection?.clickEmpty ?? 'keep'
		if (typeof rule === 'string') return rule
		const { state } = client
		const selected = client.controller.selection.map((id) => state.entities.get(id)).filter((entity) => entity !== undefined)
		return rule({ selected, point: client.groundAt(at.x, at.y) ?? undefined, client })
	}

	private onKeyDown(e: KeyboardEvent): void {
		// a key pressed with the focus on something else of the page is that one's
		if (!keyIsFor(e, this.root)) return
		// (nor is one pressed while this game sleeps behind another of the page: `GameClient.rest`)
		if (this.client.asleep) return
		const typing = isTyping(e.target)
		const { client } = this
		const { keys } = client
		// Esc a dialog of the HUD took already (the pause menu closing itself) is not the game's too: it would open the
		// menu again at once
		if (e.defaultPrevented && !client.inputLocked && (keys.is('back', e) || keys.is('menu', e))) return
		// with the player's hands off, nothing does anything, but what puts things away (Esc) skips a cinematic. The
		// browser's keys stay its own, and so does what is typed
		if (client.inputLocked) {
			if (typing) return
			if (!e.repeat && keys.is('back', e)) client.skipCinematic()
			// the line said now goes on to the next, as a click on it does
			else if (!e.repeat && keys.is('dialog.next', e) && client.ui.line()) client.skipLine()
			// any other key is the cinematic's to hear (a wait for one)
			else if (!e.repeat) client.cutInput({ kind: 'key', code: e.code, key: e.key })
			if (!isBrowserKey(e)) e.preventDefault()
			return
		}
		// the ping wheel open: Esc puts it away, the arrows go round it, Enter sends what is picked
		const { pingWheel } = client
		if (pingWheel.open && !typing) {
			if (keys.is('back', e)) pingWheel.cancel()
			else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') pingWheel.turn(1)
			else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') pingWheel.turn(-1)
			else if (e.key === 'Enter') pingWheel.release()
			else return
			e.preventDefault()
			return
		}
		// the layout mode of the HUD: its own key, and Esc, end it; the game's keys wait until it is over
		const { layout } = client
		if (!typing && !e.repeat && keys.is('layout.edit', e)) {
			layout.edit()
			e.preventDefault()
			return
		}
		if (layout.editing()) {
			if (typing) return
			if (keys.is('back', e)) layout.edit(false)
			if (!isBrowserKey(e)) e.preventDefault()
			return
		}
		// the pause menu open: Esc goes back out of a screen of it, then closes it; the game's keys wait
		const { menu } = client
		if (menu.open()) {
			if (typing) return
			// (one the menu's own dialog took already is done)
			if (!e.repeat && !e.defaultPrevented && (keys.is('back', e) || keys.is('menu', e))) {
				if (menu.page() !== 'main') menu.go('main')
				else menu.close()
			}
			if (!isBrowserKey(e)) e.preventDefault()
			return
		}
		// the game's first: whatever it takes is its own
		const onKey = client.view.input?.onKey
		if (onKey && !typing && onKey(e, client)) {
			e.preventDefault()
			return
		}
		// what is typed is not the game's
		if (typing) return
		// a button of the card that is on the key (Shift with it: after what is already ordered), then the actions: the
		// first the key is that takes it
		if ((!e.repeat && client.controller.hotkey(pressed(e), e.shiftKey)) || keys.keyDown(e)) e.preventDefault()
	}

	dispose(): void {
		for (const dispose of this.disposers) dispose()
	}
}
