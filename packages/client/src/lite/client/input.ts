/**
 * The player's hands over the view on the renderer of our own: the client's `ClientInput` (`client/game/input.ts`)
 * with its rules as they are (the pointer and what is under it, the selection box, the camera kept on an entity or
 * the selection, the hands taken off, the cursor, the locks) and what hears the keys and the pointer the client's own
 * (`InputController`, which asks the client for the ground and the entity under a pixel: `ScreenPick` here).
 *
 * What it draws in the world is the client's, on the ground's circles and the kit's shapes (`marks.ts`): a ring
 * under each of what is selected in the colour of whose it is and a paler one under what a box would select (as many
 * as there are: the ground's sixteen circles first, copies of a torus past them), the rings of a formation dragged,
 * the ghost of a building being placed, the aim of an ability as hero arena games draw it; one mark where an order was
 * given, or what it points at inked, lit up and ringed (`OrderMarks`); and on the ground's circles alone the ground a
 * spell waits to be cast on, the circle of an attack at the ground and the spawn tool's brush.
 *
 * Copied from `ClientInput` less Babylon (the frame's logic, 250 lines of it the same): to be one file again once
 * the client is on the renderer. The line around what the pointer is over is the kit's (`kit.hover`, asked in `pick`:
 * `UnitOutlines`): the game's, or a fine one in the colour of whose it is. TODO(lite): a game's own preview of a building (`GameView.input.placement` as code: made for
 * Babylon's scene).
 */
import { siteOf, type Vec2, wallLine } from '@v12-engine/engine'
import type { EntityView } from '#client/client/GameState'
import type { GameClientApi } from '#client/client/clientApi'
import type { ClientHud } from '#client/client/game/hud'
import type { AudioDirector } from '#client/client/game/audio'
import type { CameraFollow } from '#client/client/game/input'
import type { FrameInfo } from '#client/client/game/frame'
import type { GroundRing } from '#client/client/groundMaterial'
import { type InputHost, InputController } from '#client/client/InputController'
import { KeyboardLock, type LockHost, PointerLock } from '#client/client/locks'
import type { ScreenRect } from '#client/client/Overlay'
import type { OutlineLook } from '#client/client/looks'
import type { PingMode } from '#client/client/PlayerController'
import type { RtsCamera } from '../camera'
import type { KitDraw } from '../kit'
import { type GhostModelHost, LiteAimIndicator, LiteFormationRings, LitePlacementGhost, LiteSelectionRings, whoseColor } from './marks'
import { notYet } from './notYet'
import { OrderMarks, type OrderMarksHost } from './orderMarks'

/** Milliseconds between picks under a still pointer while only the camera moves: about a tick (the client's) */
const HOVER_EVERY = 50

/** The line round what the pointer is over, where the game's view says none: fine, in the colour of whose it is (`whoseColor`) */
const HOVER_WIDTH = 1.5

/** The colour of the mark an order leaves on the ground, by what the order is, where the game's view says none (the client's) */
const PING_COLORS: Record<PingMode, [number, number, number]> = {
	move: [0.25, 1, 0.3],
	attack: [1, 0.2, 0.15],
	gather: [1, 0.85, 0.2],
	rally: [0.4, 0.75, 1],
	ability: [0.8, 0.6, 1]
}

/** The circles of the ground, as the hands lay them (`GroundView.rings`) */
export interface GroundRings {
	set(name: string, ring: GroundRing | null): boolean
}

/** What the hands are given besides their client: the canvas, what answers them, the ground's circles */
export interface LiteInputParts {
	canvas: HTMLCanvasElement
	audio: Pick<AudioDirector, 'respond' | 'click'>
	/** The HUD's side, asked as it is called (it is made after the hands) */
	hud(): Pick<ClientHud, 'minimapView'>
	rings: GroundRings
	/** The camera, whose move alone picks again a tick later */
	camera: RtsCamera
	/**
	 * The kit's shapes (`lite/kit`): what the rings past the ground's sixteen, the formation's rings, the ghost of a
	 * building and the aim are drawn with. None (a test of the hands): the ground's circles alone
	 */
	draw?: KitDraw
	/** Puts a line round an entity's silhouette (`UnitOutlines.outline`), and lights it up for a moment (`UnitsView.flash`): what an order points at */
	outline?: OrderMarksHost['outline']
	light?: OrderMarksHost['light']
	/** How tall a unit type stands, as its look says: what the ghost of a building is as tall as */
	heightOf?: (type: string) => number | undefined
	/**
	 * Where a game's own draws the selection's rings (`GameView.replace.rings`, C16): what provides them now, told the
	 * selection as it changes and what a box would select; none are drawn here then
	 */
	ringsOf?: () => { setSelection(before: ReadonlySet<number>): void; setPreview(ids: number[]): void } | undefined
	/** What draws a building being placed as its own model, seen through (the units' view's props): none, a box of its height */
	ghostModels?: GhostModelHost
	/** The cursor of the kit's copy the pointer is over (`KitPointer.cursor`): shown over the hands' own */
	kitCursor?: () => string | undefined
}

/** What the hands' side uses of its client: what the input and the locks use, and the game's functions take */
export type LiteInputHost = InputHost & LockHost

export class LiteClientInput {
	/** Last known cursor position over the view, in CSS pixels */
	pointer: { x: number; y: number } | null = null
	selectionBox: ScreenRect | null = null
	/** The camera stays with what is selected */
	following = false
	private followed?: number
	private followHow: CameraFollow = {}
	showAllBars = false
	peekBars = false
	hoverOutline = true
	hoverEveryFrame = false
	/** The entity the pointer was over this frame, as the overlay found it: for the cursor */
	hovered?: EntityView
	private outlined?: number
	private hoverPicked: { x: number; y: number; view: number; tick: number; at: number; entity: EntityView | undefined } | undefined
	readonly pointerLock: PointerLock
	readonly keyboardLock: KeyboardLock
	/** What hears the keys and the pointer's buttons: the client's own */
	private readonly heard: InputController
	private locks = 0
	private readonly scratch: Vec2 = { x: 0, z: 0 }
	/** What is selected, in the order it was selected */
	private selection: readonly number[] = []
	private readonly selectionRings: LiteSelectionRings
	private readonly formation?: LiteFormationRings
	private formationKey = ''
	private formationVersion = -1
	private readonly ghost?: LitePlacementGhost
	private readonly indicator?: LiteAimIndicator
	/** Whether a building being placed fits where the pointer is, as last asked: asked again when its cell, its type or the world changed */
	private readonly placing = { unitType: '', cellX: 0, cellZ: 0, version: -1, fits: false, blocked: undefined as readonly boolean[] | undefined }
	/** The line of a wall being dragged, as last worked out */
	private readonly walling = { key: '', version: -1, pieces: [] as { point: Vec2; fits: boolean }[] }
	private readonly previewed: number[] = []
	/** What a box would select as a game's own rings were last told it */
	private toldPreview = ''
	/** Where the orders were given and what they point at, shown for a moment */
	private readonly orderMarks: OrderMarks
	/** The line of what the pointer is over, by its colour: the client's own */
	private readonly hoverLooks = new Map<readonly number[], OutlineLook>()
	/** The ground each spell waits to be cast on, by the command's number */
	private readonly pending = new Set<number>()

	constructor(
		private readonly client: LiteInputHost,
		private readonly parts: LiteInputParts
	) {
		const { view, controller, root } = client
		const { canvas, audio, hud, rings } = parts
		// the hands answered on the screen: what is selected ringed, and the one picked answering
		let selected = new Set<number>()
		controller.onSelectionChanged = (ids) => {
			this.selection = ids
			const picked = ids.find((id) => !selected.has(id))
			const before = selected
			selected = new Set(ids)
			parts.ringsOf?.()?.setSelection(before)
			if (picked !== undefined) audio.respond(picked, 'select')
			view.input?.selectionChanged?.(ids, client)
		}
		controller.onFocus = (point) => client.camera.lookAt(point)
		controller.cursor = () => {
			// over the minimap, it points at the spot of the world that is drawn there
			const minimap = hud().minimapView
			if (minimap?.hover) return { point: minimap.hover }
			const at = this.pointer
			return at ? { point: client.groundAt(at.x, at.y) ?? undefined, target: client.entityAt(at.x, at.y) } : undefined
		}
		this.orderMarks = new OrderMarks(
			{
				state: client.state,
				terrain: client.session.terrain,
				rings,
				draw: parts.draw,
				outline: parts.outline,
				light: parts.light,
				still: () => getComputedStyle(root).getPropertyValue('--vg-motion').trim() === '0'
			},
			() => view.pings,
			() => view.units.whose
		)
		controller.onPing = (point, kind, target) => {
			this.orderMarks.add(point, view.pings?.orderColors?.[kind] ?? PING_COLORS[kind], kind, target)
			audio.click()
			const unit = controller.selection.find((id) => client.state.get(id)?.isUnit)
			if (unit !== undefined) audio.respond(unit, 'order', kind)
		}
		// the ground a spell is cast on shows until the simulation answers: over a network, the round trip
		controller.onPending = (seq, pending) => {
			if (!pending.cast) return
			const { x, z, radius } = pending.cast
			if (rings.set(`cast ${seq}`, { x, z, radius, width: 0.1, color: PING_COLORS.ability, alpha: 0.8 })) this.pending.add(seq)
		}
		controller.onAnswered = (seq) => {
			if (this.pending.delete(seq)) rings.set(`cast ${seq}`, null)
		}
		const { draw } = parts
		const { terrain } = client.session
		const aim = view.fx?.marks?.aim
		this.selectionRings = new LiteSelectionRings(
			{ state: client.state, terrain, ringLook: view.units.ring && ((entity) => view.units.ring!(entity)), preview: view.fx?.marks?.preview, whose: () => view.units.whose },
			rings,
			draw
		)
		if (draw) {
			const colour = Array.isArray(aim) ? aim : undefined
			this.formation = new LiteFormationRings(draw, terrain, colour)
			this.indicator = new LiteAimIndicator(draw, terrain, colour)
			const placement = view.input?.placement
			if (typeof placement === 'function') notYet(client.log, "the game's own preview of a building being placed (GameView.input.placement as code)")
			this.ghost = new LitePlacementGhost(draw, terrain, parts.heightOf ?? (() => undefined), typeof placement === 'function' ? {} : placement, parts.ghostModels)
		}
		this.heard = new InputController(client, canvas, root)
		this.pointerLock = new PointerLock(client)
		this.keyboardLock = new KeyboardLock(client)
		if (view.input?.lockKeys === false) this.keyboardLock.enabled = false
	}

	/** Whether the key that queues orders (Shift) is held: what shows the orders queued */
	get queueing(): boolean {
		return this.heard.shift && !this.locked
	}

	/** The entity the pointer is over, as last picked */
	get hoveredId(): number | undefined {
		return this.outlined
	}

	/**
	 * The entity under the pointer this frame: picked again only when the pointer moved or a tick came in since; the
	 * camera moving alone picks again every `HOVER_EVERY` milliseconds (the client's rule)
	 */
	hoveredNow(): EntityView | undefined {
		const { pointer } = this
		if (!pointer) return (this.hoverPicked = undefined)
		const { client } = this
		const { camera } = this.parts
		// (where the camera stands, as one number: any move of it changes it)
		const view = camera.focus.x * 7.13 + camera.focus.z * 3.71 + camera.distance * 1.37 + camera.yaw * 11.3 + camera.pitch * 5.9
		const { tick } = client.state
		const now = performance.now()
		const last = this.hoverPicked
		if (
			!this.hoverEveryFrame &&
			last &&
			last.x === pointer.x &&
			last.y === pointer.y &&
			last.tick === tick &&
			(last.view === view || now - last.at < HOVER_EVERY) &&
			(!last.entity || client.state.get(last.entity.id) === last.entity)
		)
			return last.entity
		const entity = client.entityAt(pointer.x, pointer.y)
		this.hoverPicked = { x: pointer.x, y: pointer.y, view, tick, at: now, entity }
		return entity
	}

	/** Keeps the camera on an entity for as long as it is there; `null` lets it go */
	follow(id: number | null, options: CameraFollow = {}): void {
		this.followed = id ?? undefined
		this.followHow = options
		if (id !== null) this.parts.camera.stopPan()
	}

	get followedId(): number | undefined {
		return this.followed
	}

	/** Takes the player's hands off until what it returns is called: locks add up */
	lock(): () => void {
		const { keys, controller } = this.client
		const { camera } = this.parts
		this.locks++
		camera.held = true
		keys.release()
		this.following = false
		this.selectionBox = null
		controller.cancel()
		let undone = false
		return () => {
			if (undone) return
			undone = true
			camera.held = --this.locks > 0
		}
	}

	get locked(): boolean {
		return this.locks > 0
	}

	/** Which pointer to show for what the next click is going to do */
	cursor(): string {
		const { controller, debugTools } = this.client
		if (this.parts.camera.dragging) return 'pan'
		const { mode } = controller
		if (debugTools.spawnTool || debugTools.fxTool) return 'target'
		switch (mode.kind) {
			case 'ability':
				return 'spell'
			case 'target':
				return mode.command === 'attack' || mode.command === 'attackGround' || mode.command === 'patrol'
					? 'attack'
					: mode.command === 'harvest' || mode.command === 'repair'
						? 'gather'
						: 'target'
			case 'place':
			case 'drop':
				return 'target'
			default:
				return ''
		}
	}

	// ---- the frame

	/** The camera over the entity it follows while it is there, else over the selection while it is to stay with it: the frame's `follow` phase */
	followCamera(alpha: number, dt: number): void {
		const { state } = this.client
		const { camera } = this.parts
		if (camera.panning) {
			this.followed = undefined
			return
		}
		if (this.followed !== undefined) {
			const entity = state.get(this.followed)
			if (entity && !entity.hidden) {
				const { offset, smoothing } = this.followHow
				const at = entity.at(alpha, this.scratch)
				const point = offset ? { x: at.x + offset.x, z: at.z + offset.z } : at
				if (smoothing) camera.chase(point, dt, smoothing)
				else camera.lookAt(point)
			} else this.followed = undefined
		} else if (this.following) this.followSelection()
	}

	private followSelection(): void {
		const { state, session, controller } = this.client
		let x = 0
		let z = 0
		let count = 0
		for (const id of controller.selection) {
			const entity = state.get(id)
			if (!entity || entity.hidden) continue
			const at = entity.at(session.alpha, this.scratch)
			x += at.x
			z += at.z
			count++
		}
		if (count) this.parts.camera.lookAt({ x: x / count, z: z / count })
	}

	/**
	 * What is drawn in the world for the player's hands, before the picture is (the frame's `marks` phase): the rings
	 * of the selection and of a box's preview, the orders' rings, the circle of an attack at the ground, the brush
	 */
	drawMarks(frame: FrameInfo): void {
		const { client } = this
		const { controller, debugTools } = client
		const { rings } = this.parts
		debugTools.update(frame.dt)
		// the selection and what a box being dragged would add to it, each ringed where it is drawn between two ticks
		const { previewed } = this
		previewed.length = 0
		if (this.selectionBox) for (const entity of client.boxCandidates(this.selectionBox)) previewed.push(entity.id)
		const { ringsOf } = this.parts
		if (!ringsOf) this.selectionRings.frame(frame.alpha, this.selection, previewed)
		else if (previewed.join() !== this.toldPreview) {
			// (a game's own rings: told what a box would select as it changes)
			this.toldPreview = previewed.join()
			ringsOf()?.setPreview([...previewed])
		}
		this.updateGhost()
		this.updateFormation()
		this.orderMarks.frame(frame.dt, frame.alpha)
		const { spawnTool } = debugTools
		const brushAt = spawnTool?.brush && this.pointer ? client.groundAt(this.pointer.x, this.pointer.y) : null
		rings.set('brush', brushAt ? { x: brushAt.x, z: brushAt.z, radius: spawnTool!.brush!, width: 0.1, color: [1, 1, 1], alpha: 0.7 } : null)
		const aim = controller.aim()
		const indicator = controller.indicator()
		const pointed = (aim || indicator) && this.pointer ? client.groundAt(this.pointer.x, this.pointer.y) : null
		// an attack at the ground keeps its circle. What an ability covers is drawn the way hero arena games draw it
		// (where there is no kit to draw it with, its circle on the ground)
		const circle = aim?.shape === 'circle' && pointed && (!indicator || !this.indicator) ? { at: pointed, radius: aim.radius } : null
		rings.set('aim', circle ? { x: circle.at.x, z: circle.at.z, radius: circle.radius, width: 0.1, color: PING_COLORS.ability, alpha: 0.85 } : null)
		// what a selected unit aims as it goes (a hold, a channel aimed) follows the pointer, and is drawn at it
		const aiming = controller.mode.kind === 'normal' && controller.aiming()
		const at = controller.mode.kind === 'ability' || aiming ? pointed : this.ahead(indicator)
		const own = client.view.fx?.marks?.aim
		if (typeof own === 'function')
			own(indicator && { ...indicator, ability: controller.indicated(), pointer: at }, client as unknown as GameClientApi)
		else this.indicator?.show(indicator, at, this.aimColour())
		if (this.pointer && aiming) controller.aimHeld(pointed ?? client.groundAt(this.pointer.x, this.pointer.y))
		if (this.pointer && controller.steering()) controller.steer(pointed ?? client.groundAt(this.pointer.x, this.pointer.y))
	}

	/**
	 * The rings of where each selected unit would stand if the right button were let go now, while it is held and dragged,
	 * turned the way the drag points. Asked again only when the drag's ground cell, its direction, or the world moved
	 */
	private updateFormation(): void {
		const { formation } = this
		if (!formation) return
		const drag = this.heard.formationDrag
		if (!drag) {
			if (formation.shown > 0) formation.show(undefined)
			this.formationKey = ''
			return
		}
		const { controller, state } = this.client
		// a degree of turn is the finest it changes by: a ring does not shiver with the hand
		const turn = drag.facing === undefined ? 'none' : Math.round((drag.facing * 180) / Math.PI)
		const key = `${Math.floor(drag.point.x)},${Math.floor(drag.point.z)}:${turn}:${drag.formation ?? ''}`
		if (key === this.formationKey && state.version === this.formationVersion) return
		this.formationKey = key
		this.formationVersion = state.version
		formation.show(controller.formationGhosts(drag.point, drag.facing, drag.formation)?.map(({ at, radius }) => ({ at, radius })))
	}

	/** The ghost of a building being placed, where the pointer is on the ground: in the colour of whether it fits, a wall's line piece by piece */
	private updateGhost(): void {
		const { client, ghost } = this
		if (!ghost) return
		const { controller, session, state } = client
		const { mode } = controller
		const point = mode.kind === 'place' && this.pointer ? client.groundAt(this.pointer.x, this.pointer.y) : null
		if (mode.kind !== 'place' || !point) {
			ghost.hide()
			return
		}
		const def = session.registry.unit(mode.unitType)
		const from = this.heard.wallStart
		if (from) {
			const walling = this.walling
			const key = `${def.id}:${Math.floor(from.x)},${Math.floor(from.z)}:${Math.floor(point.x)},${Math.floor(point.z)}`
			if (walling.key !== key || walling.version !== state.version) {
				walling.key = key
				walling.version = state.version
				walling.pieces = wallLine(from, point).map((piece) => ({ point: piece, fits: controller.canPlace(mode.unitType, piece) }))
			}
			ghost.showLine(def, walling.pieces)
			return
		}
		// whether it fits only changes with the cell it would go on, the building, or the world: not every frame
		const { cellX, cellZ } = siteOf(def, point)
		const asked = this.placing
		if (asked.unitType !== def.id || asked.cellX !== cellX || asked.cellZ !== cellZ || asked.version !== state.version) {
			asked.unitType = def.id
			asked.cellX = cellX
			asked.cellZ = cellZ
			asked.version = state.version
			asked.fits = controller.canPlace(mode.unitType, point)
			asked.blocked = session.placeCells?.(mode.unitType, point)
		}
		ghost.show(def, point, asked.fits, asked.blocked)
	}

	/** The colour an ability is aimed in where the game leaves it to each one's look: none, the indicator's own */
	private aimColour(): [number, number, number] | undefined {
		const { fx } = this.client.view
		const id = fx?.marks?.aim === 'ability' ? this.client.controller.indicated() : undefined
		return id === undefined ? undefined : fx?.abilities?.looks?.[id]?.color
	}

	/** Where an ability that is only looked at, not aimed yet, is drawn pointing: straight ahead of the caster, as far as it reaches */
	private ahead(indicator: ReturnType<LiteInputHost['controller']['indicator']>): Vec2 | null {
		if (!indicator || indicator.at === 'caster') return null
		const caster = this.client.controller.primary()
		if (!caster) return null
		const far = indicator.range ?? 4
		return { x: indicator.from.x + Math.sin(caster.facing) * far, z: indicator.from.z + Math.cos(caster.facing) * far }
	}

	/** What the pointer is over this frame (`hovered`): the start of the overlay */
	pick(): EntityView | undefined {
		// the hands locked (a cinematic): nothing is under the pointer for them, and nothing is picked
		const hovered = (this.hovered = this.locked ? (this.hoverPicked = undefined) : this.hoveredNow())
		this.outlined = hovered?.id
		const { units } = this.client.view
		// while an ability is aimed, what it could be cast on is outlined as the view says of a target (`units.target`), else as of the pointer
		const { mode } = this.client.controller
		const aimed = hovered && this.hoverOutline && mode.kind === 'ability' && units.target
		const targeted = aimed ? (typeof aimed === 'function' ? aimed(hovered, mode.ability) : aimed) : undefined
		const declared = units.hover ?? this.usualHover
		// (inked for an order just given: that line is the one to see)
		const inked = hovered && this.orderMarks.inks(hovered.id)
		const look = inked ? undefined : targeted || (hovered && this.hoverOutline && declared ? (typeof declared === 'function' ? declared(hovered) : declared) : undefined)
		// (a host that draws no line has no kit to tell)
		;(this.client.renderer as Partial<LiteInputHost['renderer']> | undefined)?.kit?.hover(look ? hovered!.id : undefined, look || undefined)
		return hovered
	}

	/** The client's own line round what the pointer is over: what stands for someone, and what is gathered while someone who gathers is selected */
	private readonly usualHover = (entity: EntityView): OutlineLook | undefined => {
		const { state, controller } = this.client
		if (entity.isResource && !controller.selection.some((id) => state.get(id)?.def.harvester)) return undefined
		const colour = whoseColor(state, entity, this.client.view.units.whose)
		let look = this.hoverLooks.get(colour)
		if (!look) this.hoverLooks.set(colour, (look = { color: [colour[0], colour[1], colour[2]], width: HOVER_WIDTH }))
		return look
	}

	/** The cursor for what the next click would do, and the kept pointer drawn with it: the frame's `hud` phase, before the HUD's own */
	refresh(): void {
		const { canvas } = this.parts
		const pointer = this.cursor()
		if (canvas.dataset.cursor !== pointer) canvas.dataset.cursor = pointer
		const cursor = this.parts.kitCursor?.() ?? this.client.view.input?.cursor?.(this.client.controller.mode, this.hovered) ?? ''
		if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor
		this.pointerLock.refresh()
	}

	/** What hears the keys and the pointer, the locks and the rings taken down */
	dispose(): void {
		this.heard.dispose()
		this.pointerLock.dispose()
		this.keyboardLock.dispose()
		const { rings } = this.parts
		this.selectionRings.dispose()
		this.formation?.dispose()
		this.ghost?.dispose()
		this.indicator?.dispose()
		this.orderMarks.dispose()
		for (const seq of this.pending) rings.set(`cast ${seq}`, null)
		rings.set('aim', null)
		rings.set('brush', null)
	}
}
