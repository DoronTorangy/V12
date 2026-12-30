import { orderLines, WAYPOINTS_COLOR } from './orderLines'
import { type CellRect, type DayCycle, isNight } from '@v12-engine/engine'
import type { DialogLook } from '../dialog'
import type { GameClient } from '../GameClient'
import type { GameClientApi } from '../clientApi'
import { guardUnitHud } from '../guard'
import { createHudEvents, type HudEventListener, type HudEventName, type HudEvents, type HudEventsHub } from '../hudEvents'
import { HudLayout } from '../layout'
import { Minimap, MINIMAP_SIZE, type MinimapLayer, type MinimapLook } from '../Minimap'
import { Overlay } from '../Overlay'
import type { ClockInfo, HudModelSlots, HudTitle } from '../ui'
import type { HudDescriber } from '../viewPack'
import {
	type CardSize,
	HUD_PLACES,
	type HudConsole,
	type HudWidget,
	type HudWidgetDef,
	type HudPlaces,
	type HudPortraits,
	type GameView
} from '../view'
import type { EntityView } from '../GameState'
import type { UnitLooks } from '../looks'
import { FrameList } from '../frameList'
import type { ScreenLine } from '../Overlay'
import type { LiteClientInput as ClientInput } from '../../lite/client/input'
import type { ClientTalk } from './talk'
import type { RouteLine } from '../debug/PathDebug'
import type { DrawOp } from './unitHud'
import type { FrameInfo } from './frame'
import {
	type UnitHudPlate,
	UnitHudLayer,
	type UnitHudEntry,
	type UnitHudSystem,
	type ProjectTo,
	type UnitHudDef,
	type UnitHudLook,
	type UnitHudSource
} from './unitHud'

/**
 * The HUD while the game runs (`client.hud`): what the top bar says, the HUD's events, its scale and places, the
 * minimap's look and layers, the debug panel, its parts (`parts`: the game's added, the client's changed) and parts
 * hidden and shown again
 *
 * @beta
 */
export interface HudApi {
	/**
	 * Has the top bar say what the game is (`HudTitle`, or words), over what the view says (`GameView.hud.title`);
	 * `null` for nothing, `undefined` to give it back to the view
	 */
	setTitle(title: HudTitle | string | null | undefined): void
	/** What the top bar says the game is now. A signal */
	title(): HudTitle | null
	/**
	 * Listens to what happens on the HUD (`HudEvents`): a hero levelled, an ability is ready, supply ran out, the
	 * selection changed. Gives back what stops it. What is, rather than what happens, is `client.ui`
	 */
	on<K extends HudEventName>(name: K, listener: HudEventListener<K>): () => void
	/** Tells a HUD event to whoever listens, as if it happened: to try what a game's own HUD does with it */
	emit<K extends HudEventName>(name: K, event: HudEvents[K]): void
	/**
	 * How much the HUD is scaled now: what fits the screen (or the game's `GameView.hud.scale`), times the player's
	 * own size. The HUD reads it as it changes
	 */
	scale(): number
	/** The player's own size of the HUD, over what fits the screen: 1 as it fits, kept for the next games */
	setScale(size: number): void
	/** The places of the HUD's layout (`HudPlaces`): the client's, as the game changes them. A signal */
	places(): HudPlaces
	/** Moves places of the HUD's layout: the parts placed by them follow */
	setPlaces(places: Partial<HudPlaces>): void
	/** How the HUD's console is laid out now (`HudConsole`): the view's (`GameView.hud.console`), as changed since. A signal */
	console(): HudConsole
	/** Lays the HUD's console out another way while the game runs: centred, or in the corners. The parts follow */
	setConsole(console: HudConsole): void
	/** The game's say over the minimap now (`MinimapLook`): its view's, as changed since. A signal */
	minimap(): MinimapLook
	/**
	 * Changes the minimap while the game runs: a sharper picture (`resolution`), no smoothing, another `size`, how
	 * entities show. What is given is laid over what it is; what sits beside the minimap follows its size, unless the
	 * game placed that itself (`HudPlaces.minimapWidth`)
	 */
	setMinimap(look: MinimapLook): void
	/**
	 * Adds a layer of the game's own to the minimap, after those it has (`MinimapLook.layers`), or in the place of one
	 * of the same id; gives back what takes it away again
	 */
	addMinimapLayer(layer: MinimapLayer): () => void
	/** What the faces of the selection's sheet and the hero's panel are now (`HudPortraits`): the view's, as changed since. A signal */
	portraits(): HudPortraits
	/**
	 * Has the selection's sheet and the hero's panel show the unit live (`'live'`, the default) or the type's picture
	 * (`'picture'`), over what the view says (`GameView.hud.portraits`)
	 */
	setPortraits(portraits: HudPortraits): void
	/** Opens the debug panel, or closes it (`open`), where the player may use the debug tools; the other way when not said */
	showDebug(open?: boolean): void
	/** Whether the debug panel is up. A signal */
	debugShown(): boolean
	/** Hides a widget of the HUD (one of the client's, `HudWidget`, or the game's by its id), or shows it again (`hidden` false) */
	hide(widget: string, hidden?: boolean): void
	/** The HUD's parts as the game has them while it runs (`HudWidgetsApi`) */
	readonly widgets: HudWidgetsApi
	/**
	 * Fills a slot of the HUD's model while the game runs (`HudModelSlots`; `client.ui.slot(name)` reads it), over the
	 * view's describer of it (`GameView.hud.describe`, `ViewPack.describe`), from the HUD's next update. Gives back what
	 * takes it away again
	 */
	describe<K extends keyof HudModelSlots>(slot: K, describer: HudDescriber<K>): () => void
}

/**
 * The HUD's parts as the game has them while it runs (`client.hud.widgets`): those of its view (`GameView.hud.widgets`)
 * and those added since, each of the game's own or one of the client's changed by its id (`HudWidgetDef`)
 *
 * @beta
 */
export interface HudWidgetsApi {
	/** Adds a part, after those there are (one of the client's changed again is changed by the last); gives back what takes it away */
	add(part: HudWidgetDef): () => void
	/** The parts of the game's, of its view and added, in that order. A signal */
	list(): readonly HudWidgetDef[]
}

/**
 * The HUD over units while the game runs (`client.unitHud`, indicators-plan U2, see `UnitHudDef`): one set for a unit (`null` for none, `undefined` to take it back), one set for a unit
 * type over its `UnitLook`'s, what a unit has and which plate it shows now, and the defaults of every def (`look`,
 * changed in place: `client.unitHud.look.within = 60`)
 *
 * @beta
 */
export interface UnitHudApi {
	/** Sets the HUD for a unit, a type's or none: `null` for no HUD, `undefined` to take the setting back */
	set(id: number, hud: UnitHudDef | UnitHudPlate | null | undefined): void
	/** The HUD a unit has, as said (set for it, its type's, the game's, the client's plate), before a plate is picked */
	of(id: number): UnitHudDef | UnitHudPlate | null
	/** The plate a unit shows now, as the client works it out: picked for this screen, its state and its distance */
	plate(id: number): UnitHudPlate | null
	/** A unit type's HUD while the game runs, over its `UnitLook`'s: `null` for none, `undefined` to take it back */
	readonly defs: {
		set(type: string, hud: UnitHudSource | null | undefined): void
		/** The type's HUD as said: set while the game runs, else its `UnitLook`'s */
		of(type: string): UnitHudSource | null | undefined
	}
	/** The defaults of every unit's HUD where its def does not say: from `GameView.units.hud.look`, changed in place */
	readonly look: UnitHudLook
}

/**
 * What the HUD's side is given of the client's own besides the client: the canvas of bars and words, the layer of what
 * is pinned to the world, what unit types look like, where a point of the world is on the screen, the player's hands
 * (what is drawn over the picture is drawn over what they point at) and what is said to the player (its marks and words)
 */
export interface ClientHudParts {
	/** The 2D canvas stacked on the main one: the bars, the plates, the floating words, the selection box */
	overlay: HTMLCanvasElement
	/** The layer of elements pinned to the world: where the plates' HTML goes */
	layer: HTMLElement
	/** What unit types look like, this client's own copy: a type's plate is read off it */
	looks: UnitLooks
	/** Where in the view a point of the world is (`ScreenSpace.projectTo`) */
	projectTo: ProjectTo
	/** Where the eye is, for what a plate shows by its distance */
	eye: () => { x: number; y: number; z: number } | undefined
	/** Units fading as their enemies cannot see them: their plates fade with them (`UnitHudLayer`) */
	unseen?: { leaving(): readonly EntityView[]; share(id: number): number }
	/** The routes the debug tools draw, projected onto the screen @internal */
	screen: { projectLines(lines: RouteLine[]): ScreenLine[] }
	/** The player's hands: what the pointer is over, the selection box, the bars shown for everyone */
	input: Pick<ClientInput, 'pick' | 'hoveredNow' | 'selectionBox' | 'showAllBars' | 'peekBars' | 'queueing'>
	/** What is said to the player: the marks and the words over the world, moved on by the frame */
	talk: Pick<ClientTalk, 'frame'>
}

const NO_LINES: ScreenLine[] = []
/** Seconds past its time the HUD's model waits at most for a frame the rules do not go on in */
const TICK_WAIT = 0.03
const NO_PLATES = new FrameList<DrawOp>()

/** What the clock at the top of the screen says at an hour */
function describeClock(day: DayCycle, hour: number): ClockInfo {
	const minutes = Math.floor(hour * 60) % (24 * 60)
	const night = isNight(day, hour)
	const span = night ? 24 - day.dusk + day.dawn : day.dusk - day.dawn
	const since = (hour - (night ? day.dusk : day.dawn) + 24) % 24
	return {
		time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
		night,
		progress: Math.min(since / span, 1),
		// the hours left of this half, in seconds of play
		next: { phase: night ? 'day' : 'night', seconds: Math.max(0, Math.ceil(((span - since) * day.length) / 24)) }
	}
}

/** What the HUD's side uses of its client: what the game's functions take, the minimap's pings and corners, the frames a second */
export type ClientHudHost = GameClientApi & Pick<GameClient, 'mapPings' | 'viewCorners' | 'fps' | 'inputLocked'>

/**
 * The HUD's side of the client (C1): what the HUD shows besides the player's hands, over the HUD's state (`Ui`), the
 * plates (`UnitHudLayer`) and the layout (`HudLayout`). It is `client.hud` (`HudApi`), and holds
 * `client.plates` and `client.unitHud`; it keeps the canvas of bars and words (`Overlay`), the minimap drawn on
 * the HUD's canvas, the HUD's events, the hides, the title and the dialog box's look; it draws what goes over the
 * picture (`drawOverlay`, the frame's `overlay` phase) and brings the HUD's model up to date on its time (`refresh`,
 * the frame's `hud` phase). Its client is what the game's functions it runs take (`GameView.hud.title`: `GameClientApi`),
 * and what the minimap and the debug panel use besides
 */
export class ClientHud implements HudApi {
	/** The canvas of bars, plates, floating words and the selection box, over the scene */
	readonly overlay: Overlay
	/** What is drawn over units: the game's (by type, for the game), or the client's */
	readonly plates: UnitHudLayer
	/** A system of plates of the game's own, in place of the client's (`GameView.units.hud.system`) */
	readonly plateSystem?: UnitHudSystem
	readonly plateEntries: UnitHudEntry[] = []
	/** The HUD's layout: every part and panel a section the player moves, scales, folds and locks (`client.layout`) */
	readonly layout: HudLayout
	/** The HUD's events over its model (`client.hud.on`) */
	private readonly events: HudEventsHub
	/** The minimap drawn on the HUD's canvas (`attachMinimap`), while one is */
	minimapView?: Minimap
	/** Each type's plate decided in code, guarded, by the type's id */
	private readonly typePlates = new Map<string, UnitHudSource | undefined>()
	/** What code set the top bar to say (`setTitle`): over the view's while it is set */
	private titleSet: HudTitle | null | undefined
	/** What sits beside the minimap (`HudPlaces.minimapWidth`), as the minimap's size last put it: not the game's own placing */
	private minimapWidthSet?: number
	/** How many hides of the HUD are on (see `hideHud`) */
	private hides = 0
	/** Seconds since the HUD's model was last brought up to date */
	private timer = 0
	/** The tick the last frame stood at */
	private tickSeen = -1

	constructor(
		private readonly client: ClientHudHost,
		private readonly pieces: ClientHudParts
	) {
		const { ui, view, state, session, renderer, controller } = client
		const { terrain } = session
		const { layer } = pieces
		this.events = createHudEvents(ui)
		ui.filterMessage = view.hud?.onMessage
		ui.setDebugOpen(!!view.hud?.debug?.open)
		ui.setMinimapLook(view.hud?.minimap ?? {})
		ui.setPortraits(view.hud?.portraits ?? 'live')
		this.overlay = new Overlay(pieces.overlay)
		this.plates = new UnitHudLayer(state, terrain, (id) => renderer.heightOf(id), {
			game: view.units.hud?.def,
			ofType: (entity) => this.plateOfType(entity.def.id),
			look: view.units.hud?.look,
			camera: pieces.eye,
			bars: view.units.hud?.bars,
			measure: (font, text) => this.overlay.measure(font, text),
			layer,
			icons: view.hud?.icons,
			unseen: pieces.unseen
		})
		this.plateSystem = view.units.hud?.system?.({
			state,
			context: this.overlay.context2d,
			layer,
			project: pieces.projectTo
		})
		this.layout = new HudLayout(
			client.runtime.storage.key(`hud-layout:${session.registry.game}`),
			view.hud?.layout,
			`hud-layout:${session.registry.game}`
		)
		ui.setCardSize(controller.cardSize)
		ui.setPlaces({ ...HUD_PLACES, ...view.hud?.places })
		ui.setHudConsole(view.hud?.console ?? 'centered')
		if (view.hud?.minimap?.size !== undefined) this.placeBesideMinimap(view.hud?.minimap.size)
		ui.setDialogLook({ ...view.cinematics?.dialog })
	}

	// ---- `client.hud`

	setTitle(title: HudTitle | string | null | undefined): void {
		this.titleSet = typeof title === 'string' ? { title } : title
		this.client.ui.setTitle(this.titleNow())
	}

	title(): HudTitle | null {
		return this.client.ui.title()
	}

	on<K extends HudEventName>(name: K, listener: HudEventListener<K>): () => void {
		return this.events.on(name, listener)
	}

	emit<K extends HudEventName>(name: K, event: HudEvents[K]): void {
		this.events.emit(name, event)
	}

	scale(): number {
		const { ui, view } = this.client
		const screen = ui.viewport()
		const rule = view.hud?.scale
		const fits =
			typeof rule === 'number' ? rule : rule ? rule(screen) : Math.min(1.4, Math.max(0.7, Math.min(screen.width / 1600, screen.height / 900)))
		return fits * ui.hudSize()
	}

	setScale(size: number): void {
		this.client.settings.set('hudSize', size)
	}

	places(): HudPlaces {
		return this.client.ui.places()
	}

	setPlaces(places: Partial<HudPlaces>): void {
		const { ui } = this.client
		ui.setPlaces({ ...ui.places(), ...places })
	}

	console(): HudConsole {
		return this.client.ui.hudConsole()
	}

	setConsole(console: HudConsole): void {
		this.client.ui.setHudConsole(console)
	}

	minimap(): MinimapLook {
		return this.client.ui.minimapLook()
	}

	setMinimap(look: MinimapLook): void {
		const { ui } = this.client
		ui.setMinimapLook({ ...ui.minimapLook(), ...look })
		if (look.size !== undefined) this.placeBesideMinimap(look.size)
	}

	portraits(): HudPortraits {
		return this.client.ui.portraits()
	}

	setPortraits(portraits: HudPortraits): void {
		this.client.ui.setPortraits(portraits)
	}

	addMinimapLayer(layer: MinimapLayer): () => void {
		const { ui } = this.client
		const others = (ui.minimapLook().layers ?? []).filter((each) => each.id !== layer.id)
		this.setMinimap({ layers: [...others, layer] })
		return () => this.setMinimap({ layers: (ui.minimapLook().layers ?? []).filter((each) => each !== layer) })
	}

	showDebug(open?: boolean): void {
		const { ui } = this.client
		ui.setDebugOpen(open ?? !ui.debugOpen())
	}

	debugShown(): boolean {
		return this.client.ui.debugOpen()
	}

	hide(widget: string, hidden = true): void {
		const { ui } = this.client
		const widgets = new Set(ui.hiddenParts())
		if (hidden) widgets.add(widget)
		else widgets.delete(widget)
		ui.setHiddenParts(widgets)
	}

	readonly widgets: HudWidgetsApi = {
		add: (part) => {
			const { ui } = this.client
			ui.setAddedParts([...ui.addedParts(), part])
			return () => ui.setAddedParts(ui.addedParts().filter((other) => other !== part))
		},
		list: () => [...(this.client.view.hud?.widgets ?? []), ...this.client.ui.addedParts()]
	}

	describe<K extends keyof HudModelSlots>(slot: K, describer: HudDescriber<K>): () => void {
		return this.client.controller.describe(slot, describer)
	}

	// ---- `client.unitHud`

	// (made over the HUD itself: the object's own `this` is not it in its getter)
	readonly unitHud: UnitHudApi = ((hud: ClientHud): UnitHudApi => ({
		set: (id, unitHud) => {
			if (unitHud === undefined) hud.plates.overrides.delete(id)
			else hud.plates.overrides.set(id, unitHud)
		},
		of: (id) => {
			const { state, controller } = hud.client
			const entity = state.get(id)
			const { input } = hud.pieces
			return entity ? hud.plates.hudOf(entity, controller.selected.has(id), input.hoveredNow()?.id === id, input.showAllBars) : null
		},
		plate: (id) => {
			const { state, controller } = hud.client
			const entity = state.get(id)
			const { input } = hud.pieces
			return entity ? hud.plates.plateNow(entity, controller.selected.has(id), input.hoveredNow()?.id === id, input.showAllBars) : null
		},
		defs: {
			set: (type, unitHud) => {
				if (unitHud === undefined) hud.plates.typeDefs.delete(type)
				else hud.plates.typeDefs.set(type, typeof unitHud === 'function' ? guardUnitHud(`unitHud of "${type}"`, unitHud, hud.client.guard)! : unitHud)
			},
			of: (type) => (hud.plates.typeDefs.has(type) ? hud.plates.typeDefs.get(type) : hud.plateOfType(type))
		},
		get look(): UnitHudLook {
			return hud.plates.look
		}
	}))(this)

	/** A type's HUD (`UnitLook.unitHud`), guarded when it is decided in code */
	plateOfType(type: string): UnitHudSource | undefined {
		let plate = this.typePlates.get(type)
		if (plate === undefined && !this.typePlates.has(type)) {
			const visual = this.pieces.looks[type]
			plate = guardUnitHud(`plate of "${type}"`, visual?.unitHud, this.client.guard)
			this.typePlates.set(type, plate)
		}
		return plate
	}

	/** A type's look changed (`client.looks.set`): its plate is decided again from it */
	forgetType(type: string): void {
		this.typePlates.delete(type)
	}

	/**
	 * The HUD over units as a view says now (`unitHud`, and each type's `UnitLook.unitHud`): what the editor's Unit HUD
	 * panel writes into `hud.json`, drawn at once in the game played there
	 */
	takeHud(view: Pick<GameView, 'units'>): void {
		const { looks } = this.pieces
		this.plates.setGame(guardUnitHud('units.hud.def', view.units.hud?.def, this.client.guard))
		for (const [type, visual] of Object.entries(view.units.looks)) {
			const mine = looks[type]
			if (!mine || mine.unitHud === visual.unitHud) continue
			const next = { ...mine, unitHud: visual.unitHud }
			if (visual.unitHud === undefined) delete next.unitHud
			looks[type] = next
		}
		this.typePlates.clear()
	}

	/** Whether a mark by side (yours, an ally's, an enemy's) is drawn under every unit and on the minimap (`client.sideMarks`) */
	get sideMarks(): boolean {
		return this.plates.sideMarks
	}

	set sideMarks(on: boolean) {
		this.plates.sideMarks = on
	}

	/** How many columns and rows the command card has (`client.cardSize`): set, the card is put together again on it */
	get cardSize(): CardSize {
		return this.client.ui.cardSize()
	}

	set cardSize(size: CardSize) {
		const { view, ui, controller } = this.client
		view.hud = { ...view.hud, cardSize: size }
		ui.setCardSize(controller.cardSize)
	}

	// ---- the title

	/** What the top bar says the game is now: what code set, the view's, or the name of where it is played */
	titleNow(): HudTitle | null {
		if (this.titleSet !== undefined) return this.titleSet
		const { view, menu } = this.client
		const said = view.hud?.title
		const title = typeof said === 'function' ? said(this.client) : said
		if (title !== undefined) return typeof title === 'string' ? { title } : title
		const scene = menu.scene().name
		return scene ? { title: scene } : null
	}

	/**
	 * Moves what sits beside the minimap to a minimap of `size`, as the client's places have it, unless the game placed
	 * that itself (`GameView.hud.places`, `client.hud.setPlaces`)
	 */
	private placeBesideMinimap(size: number): void {
		const { ui, view } = this.client
		const now = ui.places().minimapWidth
		const placed = view.hud?.places?.minimapWidth !== undefined || (now !== HUD_PLACES.minimapWidth && now !== this.minimapWidthSet)
		if (placed) return
		this.minimapWidthSet = size + (HUD_PLACES.minimapWidth - MINIMAP_SIZE)
		ui.setPlaces({ ...ui.places(), minimapWidth: this.minimapWidthSet })
	}

	// ---- hidden, the dialog box, the minimap

	/**
	 * Hides the HUD, the bars and what is pinned to the world until what it returns is called; lines of dialog still
	 * show, and so do the parts named (`kept`: the minimap, the objectives). Hides add up, like locks
	 */
	hideHud(kept?: readonly HudWidget[]): () => void {
		this.hides++
		if (kept) this.client.ui.setHudKept(new Set(kept))
		this.show(false)
		let undone = false
		return () => {
			if (undone) return
			undone = true
			if (--this.hides === 0) this.show(true)
		}
	}

	private show(shown: boolean): void {
		const { ui, layers } = this.client
		ui.setHudHidden(!shown)
		if (shown) ui.setHudKept(null)
		layers.bars.style.visibility = layers.world.style.visibility = shown ? '' : 'hidden'
	}

	/** Changes how the dialog box looks while the game runs, over what it is (`GameView.cinematics.dialog`); `null` for the view's look again */
	setDialogLook(look: Partial<DialogLook> | null): void {
		const { ui, view } = this.client
		ui.setDialogLook(look ? { ...ui.dialogLook(), ...look } : { ...view.cinematics?.dialog })
	}

	/** Draws the minimap on the given canvas from now on. Returns a function that stops it */
	attachMinimap(canvas: HTMLCanvasElement): () => void {
		this.minimapView?.dispose()
		const minimap = (this.minimapView = new Minimap(this.client, canvas))
		return () => {
			minimap.dispose()
			if (this.minimapView === minimap) this.minimapView = undefined
		}
	}

	/** This part of the ground was reshaped: the minimap paints it again */
	groundChanged(area: CellRect): void {
		this.minimapView?.groundChanged(area)
	}

	// ---- the frame

	/** The canvas of bars and the HUD's viewport fitted to the view's size */
	resize(width: number, height: number): void {
		this.overlay.resize(width, height)
		this.client.ui.setViewport({ width, height })
	}

	/**
	 * What is drawn over the picture once the scene is (the frame's `overlay` phase): the line around what the pointer
	 * is over, the bars and plates, the pings' marks, the floating words, the ping wheel, the minimap
	 */
	drawOverlay(frame: FrameInfo): void {
		const { dt, alpha } = frame
		const { input, talk, projectTo, screen } = this.pieces
		const { controller, debugTools, pingWheel } = this.client
		const { pathDebug } = debugTools
		const times = debugTools.perf.phases
		let t = times.stamp()
		const routes = pathDebug.lines(alpha)
		// what the pointer is over, the line around it drawn as the game draws it
		const hovered = input.pick()
		t = times.lap('pick', t, 'overlay')
		// the game's own system draws them all, or the client's lays out what each unit has; everyone's bars while the
		// player asks for them: for good in the debug panel, or for as long as a key is held
		const { selected } = controller
		const everyone = input.showAllBars || input.peekBars
		// a plate that is what the overlay has a picture of brings no shapes (the overlay's canvas alone: `Overlay.keepsPlate`)
		this.plates.kept ??= this.overlay.keepsPlate
		const plates = this.plateSystem ? NO_PLATES : this.plates.collect(alpha, selected, hovered?.id, everyone, projectTo)
		// the pings' marks and the floating words moved on: the words over the world this frame
		const texts = talk.frame(dt, projectTo)
		// the orders queued for what is selected, while the key that queues is held (RV87), and the debug panel's paths
		const look = this.client.view.fx?.marks?.waypoints
		const queued = look !== false && input.queueing ? orderLines(this.client.state, controller.selection, alpha, look?.color ?? WAYPOINTS_COLOR) : []
		const lines = pathDebug.enabled ? (queued.length ? [...routes, ...queued] : routes) : queued
		t = times.lap('plates', t, 'overlay')
		this.overlay.draw(
			plates,
			input.selectionBox,
			lines.length ? screen.projectLines(lines) : NO_LINES,
			texts,
			this.plateSystem ? undefined : this.plates.groups
		)
		t = times.lap('overlay draw', t, 'overlay')
		// the ping wheel, where the game draws it on the overlay
		const wheel = pingWheel.state()
		if (wheel && pingWheel.look.render === 'canvas') this.overlay.drawWheel(wheel, pingWheel.look)
		this.plateSystem?.frame(this.plates.entries(alpha, selected, hovered?.id, projectTo, this.plateEntries, everyone), dt)
		t = times.lap('plate system', t, 'overlay')
		this.minimapView?.draw(pathDebug.onMinimap ? routes : [])
		times.lap('minimap', t, 'overlay')
	}

	/** The HUD's model brought up to date when its time comes (every `Limits.uiInterval`): the frame's `hud` phase, after the hands' cursor */
	refresh(frame: FrameInfo): void {
		this.timer += frame.dt
		const { limits, state } = this.client
		const ticked = state.tick !== this.tickSeen
		this.tickSeen = state.tick
		if (this.timer < limits.uiInterval) return
		// the next frame's where the rules went on in this one: the two together are what makes a frame late
		if (ticked && this.timer < limits.uiInterval + TICK_WAIT && limits.uiInterval > 0) return
		this.timer = 0
		this.sync()
	}

	/** What the HUD shows besides the player's hands: the clock, the game's own lines and buttons, the stats */
	private sync(): void {
		const { ui, controller, session, state, view, dialog } = this.client
		ui.batch(() => {
			controller.sync()
			const { day } = session.registry
			ui.setClock(day && state.hour !== undefined ? describeClock(day, state.hour) : null)
			ui.setTitle(this.titleNow())
			const { report } = state
			ui.setGame({
				lines: view.hud?.status?.(report) ?? [],
				actions: (view.hud?.actions ?? [])
					.filter(({ visible }) => visible?.(report) ?? true)
					.map(({ id, label, description, enabled }) => ({
						id,
						label,
						description,
						enabled: enabled?.(report) ?? true
					}))
			})
			const { ping } = session
			ui.setStats({
				fps: Math.round(this.client.fps),
				ping: ping === undefined ? undefined : Math.round(ping),
				tick: state.tick,
				entities: state.entities.size,
				speed: this.client.speed
			})
			// a line of dialog lasts its seconds of the game's time: paused, it stays
			const line = ui.line()
			if (line && line.from === 'rules' && state.tick >= line.endsAt) dialog.remove(line.id)
		})
	}

	/** The HUD's events, the plates and the minimap taken down */
	dispose(): void {
		this.events.dispose()
		this.plates.dispose()
		this.plateSystem?.dispose?.()
		this.minimapView?.dispose()
	}
}
