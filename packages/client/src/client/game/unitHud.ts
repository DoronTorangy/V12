import { poolFullness } from '#client/client/pools'
import type { Component, Terrain, UnitTypeDef, Vec2 } from '@v12-engine/engine'
import { FrameList } from '#client/client/frameList'
import { PlateGroups, plateSignature } from './plateSlots'
import type { EntityView, GameState } from '#client/client/GameState'
import type { BarsChooser, BarsLook } from './barsOverlay'
import type { IconSet } from '#client/client/ui'
import { DomPlates, type PlacedWidget, type PlatePose, plateToDom } from './plateDom'

/*
 * Plates: what is drawn over a unit. A plate is widgets laid out in a column over the unit's head: bars,
 * words, badges, icons, in rows and columns, and widgets of a game's own (an element of the page, drawing on the
 * canvas). The game declares it (`UnitLook.unitHud`, `GameView.units.hud.def`), with any
 * property a value or a function of the unit; the client lays it out, draws what it can on the one 2D overlay (no
 * element for each unit: hundreds of them stay cheap), puts the game's own where the layout says, shows and hides it.
 * The usual bars are the default plate, made of the same widgets (`defaultPlate`). A game that wants none of
 * it draws them all itself (`GameView.units.hud.system`): it is told where every unit in view is on the screen
 */

/**
 * A value of a widget: as it is, or worked out from the unit every frame
 *
 * @beta
 */
export type Value<T> = T | ((entity: EntityView) => T)

/**
 * Who a part of a unit's HUD is for, by what the player at this screen is to the unit's owner: the owner alone, the
 * owner and allies, everyone else (enemies and the neutral), everyone. A courtesy over what the screen is told: an
 * enemy's screen has no `own` of the unit (its abilities, orders) whatever the plate says, and what a game wants kept
 * from enemies it keeps in the simulation (a component's `replicate`) @beta
 */
export type HudAudience = 'owner' | 'allies' | 'enemies' | 'everyone'

/** What the player at this screen is to a unit's owner: the owner, an ally, an enemy, neither (creeps, the map's) @beta */
export type HudRelation = 'self' | 'ally' | 'enemy' | 'neutral'

/** What every widget may say besides its own fields @beta */
export interface WidgetRules {
	/** For whom it is drawn (`HudAudience`): left out of the plate for the others. Everyone when left out @beta */
	for?: HudAudience
}

/**
 * When a plate of a unit's HUD is the one (`UnitHudPlate.when`): every field said must hold. By what the player at
 * this screen is to the unit, the unit's state, or a function @beta
 */
export interface UnitHudWhen {
	/** What the player at this screen is to the unit's owner: one of these */
	relation?: readonly HudRelation[]
	/** Selected by the player at this screen */
	selected?: boolean
	/** Under the pointer */
	hovered?: boolean
	/** Below its whole health */
	hurt?: boolean
	/** A creep sleeping through the night */
	asleep?: boolean
	/** Being built */
	constructing?: boolean
	/** A building under the fog that the player remembers, not in sight now (see `UnitHudDef.remembered`) @beta */
	remembered?: boolean
	/** The game's own test, asked every frame for each unit in view: a plate with one is not picked from the kept pick */
	of?: (entity: EntityView, context: UnitHudContext) => boolean
}

/**
 * The HUD over a unit (`GameView.units.hud.def`, `UnitLook.unitHud`, `client.unitHud`): a plate with rules around it.
 * Plates by situation (the first whose `when` holds), for whom, how far from the camera, at which size, how high over
 * the unit, faded in and out. A plain `UnitHudPlate` is a def of one plate with no rules @public
 */
export interface UnitHudDef {
	/** The plate, or plates picked by the first whose `when` holds (none drawn where none does) */
	plates: UnitHudPlate | readonly UnitHudPlate[]
	/** Cells from the camera within which the plates are drawn; past it, the `far` plate or nothing. No limit when left out */
	within?: number
	/** The plate past `within`: a dot, a thin bar. Nothing when left out */
	far?: UnitHudPlate | null
	/** Whether the plate keeps its size on the screen (true, default) or grows and shrinks with the camera's distance */
	fixedSize?: boolean
	/** Cells from the camera at which a plate that is not `fixedSize` is the size it says. 32 (the camera's usual) when left out */
	sizeAt?: number
	/** Cells over the unit's head (its `UnitLook.height`) where the plate stands. 0.3 when left out */
	above?: number
	/** Seconds over which it fades in as it starts to show and out as it stops. 0.15 when left out (a plain `UnitHudPlate`: none) */
	fade?: number
	/** For whom the whole HUD is drawn. Everyone when left out */
	audience?: HudAudience
	/**
	 * How the plate is drawn: on the overlay's canvas with the others (`canvas`, the cheapest: no element for each unit),
	 * as elements of the page (`dom`: one for the plate, one for each widget and shape, for a game that styles its
	 * plates with CSS). The same widgets, laid out the same way.
	 * The look's (`UnitHudLook.render`), else `canvas`, when left out @beta
	 */
	render?: PlateRender
	/**
	 * What a building the player remembers under the fog shows, as it was last seen: nothing (`none`, default), its
	 * plate (`plate`, picked with `when.remembered`), or its `far` plate (`far`; the plate where there is none); greyed
	 * by `grey`. A unit the player does not see now is not drawn at all @beta
	 */
	remembered?: 'none' | 'plate' | 'far'
	/** A CSS filter over a remembered building's plate: `grayscale(1) brightness(0.75)` when left out, none for `false` @beta */
	grey?: string | false
}

/** How a plate is drawn (`UnitHudDef.render`): on the overlay's canvas, or as elements of the page @beta */
export type PlateRender = 'canvas' | 'dom'

/**
 * The defaults of every unit's HUD where its def does not say (`GameView.units.hud.look`, `client.unitHud.look`):
 * plain plates and the client's own too @beta
 */
export interface UnitHudLook {
	/** Cells from the camera past which a plate is not drawn (or its `far` one is): `UnitHudDef.within` */
	within?: number
	/** Plates keep their size on the screen at every distance (`UnitHudDef.fixedSize`) */
	fixedSize?: boolean
	/** The distance a plate is its own size at, where it is not fixed (`UnitHudDef.sizeAt`) */
	sizeAt?: number
	/** Cells over the unit's head a plate stands (`UnitHudDef.above`) */
	above?: number
	/** Seconds a plate fades in and out over (`UnitHudDef.fade`) */
	fade?: number
	/** How every plate is drawn where its def does not say (`UnitHudDef.render`): `canvas` when left out @beta */
	render?: PlateRender
	/** What a remembered building shows where its def does not say (`UnitHudDef.remembered`): `none` when left out @beta */
	remembered?: 'none' | 'plate' | 'far'
	/** The filter over a remembered building's plate where its def does not say (`UnitHudDef.grey`) @beta */
	grey?: string | false
	/**
	 * What tells whose a unit is, in its name's colour and a widget's `owner` colour (CSS): the player's own, an ally's,
	 * an enemy's. Pale cream, pale blue and coral where nothing is said @beta
	 */
	ownerColors?: { self?: string; ally?: string; enemy?: string }
	/** The plates' typeface, as CSS (`'Cinzel', serif`): the client's Alegreya Sans when left out @beta */
	font?: string
	/**
	 * The bars' colours where a widget says none, as CSS: health by how full it is (the first whose `above` it is over,
	 * the last for the rest; green over 60%, yellow over 30%, red), mana, shield, experience, progress @beta
	 */
	barColors?: BarColors
}

/** The bars' colours where a widget says none (`UnitHudLook.barColors`) @beta */
export interface BarColors {
	/** Health's, by how full it is (0 to 1): the first whose `above` it is over, the last for the rest */
	health?: readonly { above: number; color: string }[]
	/** The same of who is against the player looking, for one side to be told from the other in a fight: as `health` when left out */
	enemyHealth?: readonly { above: number; color: string }[]
	/** Mana's: a blue when left out */
	mana?: string
	/** A shield's: white when left out */
	shield?: string
	/** Experience's: a violet when left out */
	xp?: string
	/** What it builds or makes: a light blue when left out */
	progress?: string
}

/** A unit's HUD: a def, a plain plate, or a function deciding either every frame for each unit in view (`null`: none) @beta */
export type UnitHudSource =
	UnitHudDef | UnitHudPlate | ((entity: EntityView, context: UnitHudContext) => UnitHudDef | UnitHudPlate | null | undefined)

/** Whether the player at this screen is among those a part of the HUD is for */
export const inAudience = (audience: HudAudience | undefined, relation: HudRelation): boolean =>
	audience === undefined || audience === 'everyone'
		? true
		: audience === 'owner'
			? relation === 'self'
			: audience === 'allies'
				? relation === 'self' || relation === 'ally'
				: relation === 'enemy' || relation === 'neutral'

/**
 * What a game's component says of a unit on this screen, where the host sends it here (`Component.replicate`, and what
 * its `snapshot` makes of it for this player): how a plate shows a game's own data on every screen it is meant for.
 * The data lives in the simulation (`entity.set(component, …)` in the rules); this reads what reached this player,
 * `undefined` where nothing did. For a widget's value: `{ bar: (entity) => hudData(entity, rage)?.fill ?? 0 }`
 *
 * @beta
 */
export function hudData<T, S>(entity: EntityView, component: Component<T, S>): S | undefined
/** The same by the component's id, for one this code does not import (`hudData<Fury>(entity, 'mygame.fury')`) @beta */
export function hudData<S = unknown>(entity: EntityView, id: string): S | undefined
export function hudData(entity: EntityView, component: { readonly id: string } | string): unknown {
	return entity.state.components?.[typeof component === 'string' ? component : component.id]
}

/**
 * A bar: how full it is from a part of the unit, or a number (0..1) or a function of it. `xp` is a hero's way to its
 * next level: its side's (`HeroSent.xp`), or anyone's where the rules share it (`RuleSettings.hud.shareXp`)
 *
 * @beta
 */
export interface BarWidget extends WidgetRules {
	/** What the bar shows: a part of the unit (`health`, `mana`, `shield`, `progress`, `xp`), or a number 0..1 from a function */
	bar: 'health' | 'mana' | 'shield' | 'progress' | 'xp' | Value<number>
	/** Pixels. As wide as the unit is big when left out */
	width?: Value<number>
	/** Pixels. 5 for health, 4 for the others */
	height?: number
	/** CSS colour of what is full: by how full for health, of its kind for the others, when left out */
	color?: Value<string>
	/** CSS colour of what is empty */
	background?: string
	/** A mark every so many points of health (or mana): a MOBA's way of showing how much there is */
	ticks?: number
	/**
	 * What was just lost shown a while in another colour, draining to the bar (an action game's chunk of damage): its
	 * colour and the seconds it drains over. None when left out
	 */
	ghost?: { color?: string; seconds?: number }
	/** Seconds over which the bar follows its value, rather than jumping to it: none when left out */
	smooth?: number
	/** The bar cut into so many equal parts (the pips of a pool): none when left out */
	segments?: number
	/** Words on the bar: the points (`value`: 340/500), how full (`percent`), or the game's own */
	label?: 'value' | 'percent' | Value<string>
	/** Which way it fills: from the left (default), from the right, from the middle out */
	direction?: 'ltr' | 'rtl' | 'center'
}

/**
 * Words. `owner` for the colour of whose the unit is to the player: theirs, an ally's, an enemy's
 *
 * @beta
 */
export interface TextWidget extends WidgetRules {
	/** The words: `{level}` and `{name}` in them are the unit's level and its type's name (for a plate of `hud.json`) */
	text: Value<string>
	/** Pixels high. 13 when left out */
	size?: number
	/** Whether the words are bold; no when left out */
	bold?: boolean
	/** CSS colour of the words, by a function of the unit, or the player's relation to its owner with `owner`; the overlay's when left out */
	color?: Value<string> | 'owner'
	/** A CSS font family of its own: the overlay's when left out */
	font?: string
}

/**
 * A circle or a square with a number or a few letters in it: a level, a count of stacks
 *
 * @beta
 */
export interface BadgeWidget extends WidgetRules {
	/** A number, or a few letters: `{level}` and `{name}` in them are the unit's level and its type's name */
	badge: Value<string | number>
	/** Shape of the badge, a circle or a square */
	shape?: 'circle' | 'square'
	/** Pixels across. 18 when left out */
	size?: number
	/** CSS colour of the letters */
	color?: Value<string>
	/** CSS colour inside */
	background?: Value<string>
	/** CSS colour of its edge. None when left out */
	border?: Value<string> | 'owner'
}

/**
 * A picture: the address of an image file
 *
 * @beta
 */
export interface IconWidget extends WidgetRules {
	/** The picture's file address, or a function of the unit that gives it */
	icon: Value<string>
	/** Pixels across. 16 when left out */
	size?: number
}

/**
 * The unit's abilities, as pictures in a row (`IconSet.abilities`, the game's `icons`): each darkened by how much of its
 * cooldown is left, a sweep as it comes back. Its own (`own`: what the owner and allies are told, `OwnEntityState.
 * abilities`; to the others, what the rules share, `EntityState.abilities`, `RuleSettings.hud.shareAbilities`), or a list
 * of the game's. Those with no picture are a dot with the ability's first letter
 *
 * @beta
 */
export interface AbilitiesWidget extends WidgetRules {
	/** The unit's own (`own`; to the others, what the rules share), or the game's list: an id each, with its cooldown left in seconds and its level */
	abilities: 'own' | Value<readonly { id: string; cooldown?: number; level?: number }[]>
	/** Pixels across each. 18 when left out */
	size?: number
	/** Pixels between two. 2 when left out */
	gap?: number
	/** At most so many. 6 when left out */
	most?: number
	/** All of them (default), those on their cooldown, those ready */
	show?: 'all' | 'cooldown' | 'ready'
}

/**
 * The unit's buffs, as pictures in a row (`IconSet.buffs`): with a sweep of how much is left, where the game says
 * (`left`: 0 to 1 of the buff's time) or where this screen is told the seconds left (`EntityState.buffTimes`, as the
 * rules share them: `RuleSettings.hud.shareBuffTimes`; of the longest left seen since the buff came, as an ability's
 * cooldown). Those with no picture are left out, or a dot of the first letter (`dots`)
 *
 * @beta
 */
export interface BuffsWidget extends WidgetRules {
	/** All the unit's buffs (`all`), or the game's list of buff ids */
	buffs: 'all' | Value<readonly string[]>
	/** Pixels across each. 14 when left out */
	size?: number
	/** Pixels between two. 2 when left out */
	gap?: number
	/** At most so many. 8 when left out */
	most?: number
	/** How much of a buff's time is left, 0 to 1: from the seconds this screen is told when left out, none for `undefined` */
	left?: (entity: EntityView, buff: string) => number | undefined
	/** A sweep of the time left where it is known: yes when left out */
	timers?: boolean
	/** A dot with the first letter for a buff with no picture: no, left out, when left out */
	dots?: boolean
}

/**
 * A picture of the unit (its type's portrait, `IconSet.units`, when left out), round or square, with an edge
 *
 * @beta
 */
export interface PortraitWidget extends WidgetRules {
	/** `true` for the type's picture, or a picture's address */
	portrait: true | Value<string>
	/** Pixels across. 26 when left out */
	size?: number
	/** Round (when left out) or square */
	shape?: 'circle' | 'square'
	/** CSS colour of the edge: none when left out */
	border?: Value<string> | 'owner'
}

/**
 * A bar bent into a circle: how full a part of the unit is, as `BarWidget`
 *
 * @beta
 */
export interface RingWidget extends WidgetRules {
	/** What it shows, as a bar's `bar`: `health`, `mana`, a number from 0 to 1, a function */
	ring: BarWidget['bar']
	/** Pixels across. 22 when left out */
	size?: number
	/** Pixels the line is thick. 3 when left out */
	width?: number
	/** CSS colour of the full part: the bar's own colour when left out */
	color?: Value<string>
	/** CSS colour of the empty part */
	background?: string
}

/**
 * Widgets drawn one on the other, each in the middle of the biggest: a ring around a portrait, a badge on a bar
 *
 * @beta
 */
export interface StackWidget extends WidgetRules {
	/** The widgets, the first drawn first (under the others) */
	stack: Widget[]
}

/**
 * Widgets side by side, or one over the other. Those that are `false`, `null` or `undefined` are left out
 *
 * @beta
 */
export interface RowWidget extends WidgetRules {
	/** The widgets in the row, in order from left to right */
	row: Widget[]
	/** Pixels between them. 3 when left out */
	gap?: number
}

/**
 * A column of widgets, one over the other, the first at the top
 *
 * @beta
 */
export interface ColumnWidget extends WidgetRules {
	/** The widgets in the column, the first at the top */
	column: Widget[]
	/** Pixels between the widgets */
	gap?: number
}

/**
 * Empty room
 *
 * @beta
 */
export interface SpaceWidget extends WidgetRules {
	/** Pixels of empty room it takes */
	space: number
}

/**
 * An element of the page of the game's own, at its place in the layout: made once for the unit (`dom` fills it in),
 * moved with it, hidden with the plate, taken out when the unit is gone. What `dom` gives back is called every
 * frame the plate shows, to keep the element up to date
 *
 * @beta
 */
export interface DomWidget extends WidgetRules {
	/** Fills the element for the unit; what it gives back is called every frame to keep the element up to date */
	dom: (element: HTMLElement, entity: EntityView) => ((entity: EntityView) => void) | void
	/** The element's width in pixels */
	width: number
	/** The element's height in pixels */
	height: number
}

/**
 * Drawing of the game's own on the overlay's canvas, in the box the layout gives it
 *
 * @beta
 */
export interface DrawWidget extends WidgetRules {
	/** Draws on the overlay's canvas in the box the layout gives it */
	draw: (context: CanvasRenderingContext2D, entity: EntityView, box: Box) => void
	/** The width the layout reserves, pixels */
	width: number
	/** The height the layout reserves, pixels */
	height: number
}

/**
 * Any widget a plate can hold: a bar, words, a badge, a picture, a row, a column, a space or one of the game's own
 *
 * @beta
 */
export type Widget =
	| BarWidget
	| TextWidget
	| BadgeWidget
	| IconWidget
	| RowWidget
	| ColumnWidget
	| SpaceWidget
	| DomWidget
	| DrawWidget
	| AbilitiesWidget
	| BuffsWidget
	| PortraitWidget
	| RingWidget
	| StackWidget
	| false
	| null
	| undefined

/**
 * When a plate shows: always, when the unit is hurt (or selected, or everyone's are asked for), selected, under the pointer, never
 *
 * @beta
 */
export type UnitHudShow = 'always' | 'hurt' | 'selected' | 'hover' | 'never'

/** A plate of a unit's HUD: widgets in a column over its head, when it shows, and among a def's plates when it is the one @beta */
export interface UnitHudPlate {
	/** When the plate shows; always when left out */
	show?: Value<UnitHudShow | boolean>
	/** Widgets one over the other, the first at the top */
	items: Widget[]
	/** Pixels between them. 2 when left out */
	gap?: number
	/** Pixels above the unit's head where the plate's bottom is. 4 when left out */
	lift?: number
	/** Among a def's plates (`UnitHudDef.plates`), when this one is the one: the first whose `when` holds is drawn. Always when left out */
	when?: UnitHudWhen
}

/**
 * What a plate function is told besides the unit
 *
 * @beta
 */
export interface UnitHudContext {
	/** The game state the plate is worked out from */
	state: GameState
	/** Whether the unit is selected, under the pointer, and whether everyone's bars are asked for */
	selected: boolean
	/** Whether the unit is under the pointer */
	hovered: boolean
	/** Whether everyone's bars are asked for, as the setting `all` */
	all: boolean
	/** What the player at this screen is to the unit's owner @beta */
	relation: HudRelation
	/** Cells from the camera to the plate's place over the unit: undefined where the camera is not known @beta */
	distance: number | undefined
	/** A building under the fog the player remembers as it was last seen: not in sight now @beta */
	remembered: boolean
	/** The plate the client would give the unit: to start from, or to fall back on */
	default(): UnitHudPlate | null
}

/**
 * A rectangle of the screen, in CSS pixels
 *
 * @beta
 */
export interface Box {
	/** Left edge, in CSS pixels */
	x: number
	/** Top edge, in CSS pixels */
	y: number
	/** Width in CSS pixels */
	width: number
	/** Height in CSS pixels */
	height: number
}

/** Seconds between two layouts of a plate that stays the same (`UnitHudLayer.placeSteady`): what shows late of what nothing knows changed it, at most */
const STEADY_CHECK = 0.1
/** Seconds a plate is laid out every frame after its shapes changed with nothing told of its unit: a ghost draining, a cooldown going round */
const STEADY_AFTER = 2

/** What a unit's plate was made of the last time it was laid out (`UnitHudLayer.placeSteady`) */
interface Steady {
	/** The unit's state as told then (the same object while nothing told of it changed), its plate and layout, and whether it was selected, under the pointer, among everyone's */
	state: unknown
	plate: UnitHudPlate
	root: object
	flags: number
	/** What its shapes came to (`plateSignature`), and how many layouts running they came to that for the same of the above */
	sig: number | undefined
	held: number
	/** The layer's time until which it is laid out every frame, having changed by itself; and when it was last laid out */
	unsteady: number
	checked: number
	/** Whether it has a widget of the page or the GUI in it, placed anew each frame */
	lively: boolean
}

/**
 * What the overlay draws for the plates: the widgets as shapes, in the order they are drawn
 *
 * @beta
 */
export type DrawOp =
	| { kind: 'rect'; x: number; y: number; width: number; height: number; color: string; tag?: string; entity?: number }
	| { kind: 'text'; x: number; y: number; text: string; font: string; color: string }
	| { kind: 'circle'; x: number; y: number; radius: number; color: string; border?: string }
	| { kind: 'image'; x: number; y: number; size: number; src: string; round?: boolean }
	/** A part of a circle filled from the top, the clock's way: a cooldown's darkness, `fraction` of it */
	| { kind: 'sweep'; x: number; y: number; radius: number; fraction: number; color: string }
	/** A part of a circle's line from the top, the clock's way: a ring's bar */
	| { kind: 'arc'; x: number; y: number; radius: number; width: number; fraction: number; color: string }
	| { kind: 'custom'; box: Box; entity: EntityView; draw: DrawWidget['draw'] }
	/** A mark by side under a unit (`sideMarks`): a circle yours, a square an ally's, a triangle an enemy's */
	| { kind: 'mark'; x: number; y: number; side: 'self' | 'ally' | 'enemy' }
	/**
	 * What follows, up to the next of these, is one plate drawn at an opacity and scaled about its foot (`x`, `y`, over
	 * the unit's head), under a CSS `filter` where it has one: a fade, a size by the camera's distance, a remembered
	 * building's grey. Only where any is said; one with none after it @beta
	 */
	| { kind: 'plate'; x: number; y: number; scale: number; alpha: number; filter?: string }

/**
 * Puts where on the screen a point of the world is into `out`; false when it is behind the camera
 *
 * @beta
 */
export type ProjectTo = (x: number, y: number, z: number, out: { x: number; y: number }) => boolean

/**
 * A unit in view, where its head is on the screen, for a system of the game's own (`GameView.units.hud.system`)
 *
 * @beta
 */
export interface UnitHudEntry {
	/** The unit in view */
	entity: EntityView
	/** Over its head, in CSS pixels of the overlay */
	x: number
	/** How far down the screen the plate's place over its head is, CSS pixels of the overlay */
	y: number
	/** Whether the unit is selected */
	selected: boolean
	/** Whether the unit is under the pointer */
	hovered: boolean
	/** A building under the fog the player remembers, not in sight now @beta */
	remembered: boolean
	/**
	 * The HUD the client would give it, as declared (set for it, its type's, the game's, the client's plate as a def of
	 * one): for a system of the game's own to draw what the game declared its own way. `null` for none @beta
	 */
	def: UnitHudDef | null
	/** The plate of `def` the client would draw now, for who looks, from how far, in its state: `null` for none @beta */
	plate: UnitHudPlate | null
}

/**
 * What a system of plates of the game's own works with
 *
 * @beta
 */
export interface UnitHudKit {
	/** The game state, for reading the unit's components and the rest */
	state: GameState
	/** The overlay's canvas, cleared and drawn on every frame before the system is told */
	context: CanvasRenderingContext2D
	/** An element over the view for elements of the page, which moves nothing by itself */
	layer: HTMLElement
	/** Turns a point of the world into one of the overlay and says whether it is in view */
	project: ProjectTo
}

/**
 * A system of plates of the game's own, in place of the client's: told every frame of every unit in view
 *
 * @beta
 */
export interface UnitHudSystem {
	/** Called every frame with every unit in view and the seconds since the last frame */
	frame(entries: readonly UnitHudEntry[], dt: number): void
	/** Called when the client takes the system away */
	dispose?(): void
}

const FONT = "'Alegreya Sans', sans-serif"
/** The fonts made, by typeface, then by size and weight */
const fonts = new Map<string, Map<number, string>>()
/** The light of a sweep over a lettered dot, which is dark: a dark sweep over it is not seen at 16 px */
const LETTERED_SWEEP = 'rgba(244, 236, 214, 0.55)'

/** The colour of a cooldown's or a buff's sweep: the dark one over a picture, a light one over a lettered dot (a game with pictures never has it) */
export const sweepShade = (dark: string, lettered: boolean) => (lettered ? LETTERED_SWEEP : dark)

const fontOf = (size: number, bold: boolean, face = FONT) => {
	let ofFace = fonts.get(face)
	if (!ofFace) fonts.set(face, (ofFace = new Map()))
	// a number for a key: nothing made to look a font up
	const key = size * 2 + (bold ? 1 : 0)
	let font = ofFace.get(key)
	if (!font) ofFace.set(key, (font = `${bold ? 700 : 500} ${size}px ${face}`))
	return font
}

/** What a widget of a unit keeps from frame to frame: a bar's value shown and its ghost, a cooldown's whole */
interface WidgetMemory {
	shown: number
	ghost: number
	/** When the ghost last fell behind (seconds) */
	lost: number
	/** The longest cooldown seen of each ability since it was last ready, or seconds left of each buff since it came: its whole, for the sweep */
	wholes?: Map<string, number>
	/**
	 * The seconds last told of each and when (the layer's clock): a host sends whole seconds, rounded up, and the
	 * plate counts down from them to the next
	 */
	told?: Map<string, { seconds: number; at: number }>
	seen: number
	/** When it was last drawn (seconds) */
	at: number
}

const ownFonts = new Map<string, string>()
/** An empty list, the same every time: none made for a unit with no abilities or buffs */
const NONE: readonly never[] = []
/** The words of whole numbers, made once each: a level, a count, points on a bar */
const numbers: string[] = []
const wordsOf = (value: number): string =>
	Number.isInteger(value) && value >= 0 && value < 100_000 ? (numbers[value] ??= String(value)) : String(value)

const valueOf = <T>(value: Value<T>, entity: EntityView): T => (typeof value === 'function' ? (value as (entity: EntityView) => T)(entity) : value)

/** The type a unit's plate speaks of: whom it looks like, or its own. A name of its own would give an illusion or a mask away */
const shownAs = (entity: EntityView): UnitTypeDef => (entity.likeness ? entity.game.unit(entity.likeness.type) : entity.def)

/**
 * Words of a text or a badge with `{level}` or `{name}` in them, those said for the unit: its level (nothing for none),
 * its type's name. What a plate of `hud.json` says of a unit, as data
 */
const plateWords = (words: string, entity: EntityView): string =>
	words.includes('{')
		? words.replace(/\{(level|name)\}/g, (_, token: string) =>
				token === 'name' ? shownAs(entity).name : entity.level === undefined ? '' : wordsOf(entity.level)
			)
		: words

/** A hero's experience as this screen knows it: its side's own, or what the rules share with everyone */
const xpOf = (entity: EntityView) => entity.hero?.xp

/** The experience on a bar's label: how far into its level out of what the level takes */
function xpWords(entity: EntityView): string {
	const xp = xpOf(entity)
	return xp ? `${xp.xp - xp.levelXp}/${xp.nextXp - xp.levelXp}` : ''
}

/** How full a bar of a part of the unit is, 0..1 */
function fullness(bar: BarWidget['bar'], entity: EntityView): number {
	switch (bar) {
		case 'health':
			return entity.maxHealth ? entity.health / entity.maxHealth : 0
		case 'mana':
			return entity.maxMana ? (entity.state.mana ?? 0) / entity.maxMana : 0
		case 'shield':
			return entity.maxHealth ? Math.min((entity.state.shield ?? 0) / entity.maxHealth, 1) : 0
		case 'progress':
			return entity.construction ?? entity.queue[0]?.progress ?? 0
		case 'xp': {
			const xp = xpOf(entity)
			if (!xp) return 0
			return xp.nextXp > xp.levelXp ? (xp.xp - xp.levelXp) / (xp.nextXp - xp.levelXp) : 1
		}
		default:
			return valueOf(bar, entity)
	}
}

/** The colour of a pool's bar (`PoolDef`) that says none */
const POOL_COLOR = '#e8a33c'

/** The client's health colours, the fullest first: the last is for the rest */
const HEALTH_COLORS: readonly { above: number; color: string }[] = [
	{ above: 0.6, color: '#3fd13a' },
	{ above: 0.3, color: '#e8c22c' },
	{ above: -Infinity, color: '#e2412f' }
]

/** A bar's colour where its widget says none: the look's (`UnitHudLook.barColors`), by whose it is, else the client's */
const barColor = (bar: BarWidget['bar'], value: number, colors: BarColors | undefined, relation: HudRelation) => {
	if (bar === 'health') {
		const steps = (relation === 'enemy' ? colors?.enemyHealth : undefined) ?? colors?.health ?? HEALTH_COLORS
		for (const step of steps) if (value > step.above) return step.color
		return steps[steps.length - 1]?.color ?? '#e2412f'
	}
	return bar === 'mana'
		? (colors?.mana ?? '#4b6fff')
		: bar === 'shield'
			? (colors?.shield ?? '#f2f2f2')
			: bar === 'xp'
				? (colors?.xp ?? '#b98cf2')
				: (colors?.progress ?? '#5ab4ff')
}

/**
 * How wide a unit's bars are when the plate does not say: as big as the unit, within reason
 *
 * @internal
 */
export const barWidthOf = (def: UnitTypeDef) => Math.min(Math.max(def.radius * 44, 30), 110)

/** A size worked out for a widget, kept with it for placing it */
interface Sized {
	widget: Exclude<Widget, false | null | undefined>
	width: number
	height: number
	children?: Sized[]
	/** Where it is in the plate, for the game's own widgets that live on from frame to frame */
	path: string
}

/** The default plate of a unit, kept while what it is made from stays the same, with its layout */
interface DefaultPlate {
	plate: UnitHudPlate | null
	root?: Sized
	def: UnitTypeDef
	selected: boolean
	all: boolean
	hurt: boolean
	operational: boolean
	level: number | undefined
	inSight: boolean
	shield: boolean
	mana: boolean
	progress: boolean
	/** What the game's `bars` said of the unit, as a key (`barsKey`): empty where it says nothing */
	bars: string
}

/** What a `BarsLook` says, as words to compare: the same words, the same plate */
const barsKey = (look: BarsLook): string => {
	const { colors, extra } = look
	let key = `${look.hide ? 1 : 0}${look.show ? 1 : 0}|${look.label === null ? '\u0000' : (look.label ?? '\u0001')}|${look.labelColor ?? ''}`
	if (colors) key += `|${colors.health ?? ''},${colors.progress ?? ''},${colors.mana ?? ''},${colors.shield ?? ''}`
	if (extra) for (const bar of extra) key += `|${bar.value}:${bar.color}`
	return key
}

type OpOf<K extends DrawOp['kind']> = Extract<DrawOp, { kind: K }>

/** Which of a def's plates a unit has, and what it was picked by */
interface PickedPlate {
	def: UnitHudDef
	key: number
	plate: UnitHudPlate | null
}

/** A unit's plate fading in or out: how far in (0..1), the plate last shown, when, over how long */
interface Fading {
	alpha: number
	plate: UnitHudPlate | null
	at: number
	fade: number
}

/** Whether a HUD said draws anything at all: one of no plates does not (melee's for its trees and mines) */
const saysAny = (said: UnitHudSource | UnitHudDef | UnitHudPlate | null | undefined): boolean =>
	said != null && !(typeof said === 'object' && 'plates' in said && Array.isArray(said.plates) && !said.plates.length)

const RELATION_BITS: Record<HudRelation, number> = { self: 0, ally: 1, enemy: 2, neutral: 3 }

const isPlates = (plates: UnitHudDef['plates']): plates is readonly UnitHudPlate[] => Array.isArray(plates)

/** One of the game's own widgets that lives on: an element, and what keeps it up to date */
interface Living {
	entity: number
	element?: HTMLElement
	update?: (entity: EntityView) => void
	widget: DomWidget
	/** The frame it was last placed in */
	seen: number
	/** Whether it shows, and where and how it was put last: the page is written to when these change only */
	shown?: boolean
	x: number
	y: number
	width: number
	height: number
	scale: number
	alpha: number
	filter: string
}

/** The filter over a remembered building's plate, when its def and the look do not say */
const GREY = 'grayscale(1) brightness(0.75)'

/**
 * The client's plates: works out each unit's (a plate set for it while the game runs, its type's, the
 * game's, the default), lays it out over its head, and gives the overlay what to draw. The game's own widgets of the
 * page it keeps, places and hides
 *
 * @beta
 */
export class UnitHudLayer {
	/** The shapes the overlay draws this frame, in order; refilled every frame */
	readonly ops = new FrameList<DrawOp>()
	/** Which of `ops` are which unit's plate, for the overlay to draw each as one picture (`PlateSlots`) @internal */
	readonly groups = new PlateGroups()
	/** Whether a mark by side is drawn under every unit and building in sight (the setting `sideMarks`) */
	sideMarks = false
	private readonly at: Vec2 = { x: 0, z: 0 }
	private readonly head = { x: 0, y: 0 }
	private readonly titles = new WeakMap<UnitTypeDef, string[]>()
	private readonly living = new Map<string, Living>()
	private frameNumber = 0
	/** Plates or HUDs set for units while the game runs (`client.unitHud.set`): `null` for none */
	readonly overrides = new Map<number, UnitHudDef | UnitHudPlate | null>()
	/** HUDs set for unit types while the game runs (`client.unitHud.defs`), over their `UnitLook`'s: `null` for none */
	readonly typeDefs = new Map<string, UnitHudSource | null>()
	/** The defaults of every unit's HUD where its def does not say (`client.unitHud.look`) */
	look: UnitHudLook
	/** Which of a def's plates each unit has, kept while what picks it is the same */
	private readonly picks = new WeakMap<EntityView, PickedPlate>()
	/** Whether a def's plates ask the game's `when.of`: then picked every frame */
	private readonly dynamic = new WeakMap<UnitHudDef, boolean>()
	/** Each unit's fade, where one ever faded */
	private readonly fading = new WeakMap<EntityView, Fading>()
	private everFaded = false
	/** Where the camera is this frame, when the layer is told */
	private eye: { x: number; y: number; z: number } | undefined
	/** The unit being worked on, what the player is to it, its distance from the camera (NaN until asked for) */
	private current: EntityView | undefined
	private relation: HudRelation = 'self'
	private distance = Number.NaN
	/** What the game's functions are told, one filled in again for each unit: none made a unit a frame */
	private readonly context: UnitHudContext
	/** Each unit's default plate and its layout, made again only when what it is made from changed */
	private readonly defaults = new WeakMap<EntityView, DefaultPlate>()
	/** What is drawn, made once and filled in again each frame: the list is good until the next `collect` */
	private readonly pools: { [K in 'rect' | 'text' | 'circle' | 'image' | 'mark' | 'sweep' | 'arc' | 'plate']: OpOf<K>[] } = {
		rect: [],
		text: [],
		circle: [],
		image: [],
		mark: [],
		sweep: [],
		arc: [],
		plate: []
	}
	private readonly used = { rect: 0, text: 0, circle: 0, image: 0, mark: 0, sweep: 0, arc: 0, plate: 0 }
	/** What widgets keep of a unit from frame to frame (`WidgetMemory`), by the unit and the widget's place */
	private readonly memory = new WeakMap<EntityView, Map<string, WidgetMemory>>()
	/** Each unit's layout as it was last laid out, by the widget's place: filled in again every frame */
	private readonly layouts = new WeakMap<EntityView, Map<string, Sized>>()
	/** The paths of children, by their parent's */
	private readonly paths = new Map<string, string[]>()
	/** The column of each plate's items */
	private readonly roots = new WeakMap<UnitHudPlate, ColumnWidget>()
	/** The clock this frame, seconds */
	private time = 0
	/** The plates drawn as elements of the page (`UnitHudDef.render`): made when first asked for */
	private domPlates?: DomPlates
	/** The widgets of a plate drawn as elements, as they are placed: each with its box and its ops */
	private readonly placed: PlacedWidget[] = []
	private placedCount = 0
	private recording = false
	/** How full the bar or ring just placed is, for `placed` */
	private fillNow = Number.NaN
	/** The element of the plate being placed, where it is drawn as elements: the game's own elements go in it */
	private plateParent: HTMLElement | undefined
	/** How the plate being placed stands: the game's own elements and controls are faded, scaled and greyed with it */
	private readonly pose: PlatePose = { x: 0, y: 0, footX: 0, footY: 0, scale: 1, alpha: 1, filter: '' }
	/** Whether the unit being worked on is a building remembered under the fog */
	private remembered = false
	/** A plain plate as a def of one plate, for a system of the game's own: made once for each */
	private readonly asDefs = new WeakMap<UnitHudPlate, UnitHudDef>()

	constructor(
		private readonly state: GameState,
		private readonly terrain: Terrain,
		/** How high an entity is drawn, for the plate to go over it */
		private readonly heightOf: (id: number) => number,
		private readonly options: {
			/** The game's plate (or HUD) for every unit, and each type's */
			game?: UnitHudSource
			ofType?: (entity: EntityView) => UnitHudSource | undefined
			/** The defaults of every unit's HUD (`GameView.units.hud.look`): kept as `look`, changed there */
			look?: UnitHudLook
			/** Where the camera is, asked once a frame: for `within` and a plate not `fixedSize`. Neither without */
			camera?: () => { x: number; y: number; z: number } | undefined
			/** The default's changes, item 73's way (`GameView.units.hud.bars`) */
			bars?: BarsChooser
			/** How wide a text is in a font, for laying it out. Guessed from its length without */
			measure?: (font: string, text: string) => number
			layer?: HTMLElement
			/** The game's pictures: of abilities, buffs and unit types (`GameView.hud.icons`) */
			icons?: IconSet
			/**
			 * Units that fade as their enemies cannot see them (`UnseenLook`): those already out of the game as the screen
			 * knows it but still to be seen going, and how much of a unit's plate is drawn (1 whole)
			 */
			unseen?: { leaving(): readonly EntityView[]; share(id: number): number }
			/** Seconds, for what moves with time (a ghost draining, a smooth bar): the page's clock when left out */
			now?: () => number
		} = {}
	) {
		this.look = { ...options.look }
		const layer = this
		this.context = {
			state,
			selected: false,
			hovered: false,
			all: false,
			relation: 'self',
			remembered: false,
			get distance() {
				return layer.distanceNow()
			},
			default: () => (this.current ? this.defaultPlate(this.current, this.context.selected, this.context.all) : null)
		}
	}

	/**
	 * The game's HUD for every unit (`GameView.units.hud.def`), changed while the game runs: what the editor's Unit HUD panel
	 * writes, in the game played there
	 *
	 * @internal
	 */
	setGame(game: UnitHudSource | undefined): void {
		this.options.game = game
	}

	/** What tells whose a unit is, in words over it */
	private ownerColor(entity: EntityView): string {
		const { state } = this
		const colors = this.look.ownerColors
		return state.isEnemy(entity) ? (colors?.enemy ?? '#ff8a78') : state.isMine(entity) ? (colors?.self ?? '#f4ecd6') : (colors?.ally ?? '#9fd0ff')
	}

	/** A hero's level and the name of its type, put together once for each */
	titleOf(def: UnitTypeDef, level: number): string {
		let byLevel = this.titles.get(def)
		if (!byLevel) this.titles.set(def, (byLevel = []))
		return (byLevel[level] ??= `${level}  ${def.name}`)
	}

	/**
	 * The client's plate for a unit: a hero's level and name, then its health (with its shield under it), mana where
	 * it is selected or a hero, and what it is building or making. Over what is hurt, selected or a hero, or everything
	 * when everyone's are asked for. What `bars` (item 73) changes, changed: `look` is what it says of the unit, asked
	 * when left out
	 */
	defaultPlate(entity: EntityView, selected: boolean, all: boolean, look = this.options.bars?.(entity)): UnitHudPlate | null {
		const { def } = entity
		// a mine, a tree: nothing of the client's over it; a game's own HUD for it is drawn (RV62)
		if (entity.isResource) return null
		if (look?.hide) return null
		if (!look?.show && !selected && !entity.hurt && entity.operational && !entity.level && !(all && !def.invulnerable)) return null
		const colors = look?.colors
		const items: Widget[] = []
		if (look?.label !== undefined) {
			if (look.label !== null && entity.inSight) items.push({ text: look.label, color: look.labelColor ?? this.ownerColor(entity), bold: true })
		} else if (entity.level && entity.inSight) {
			items.push({ text: this.titleOf(shownAs(entity), entity.level), color: this.ownerColor(entity), bold: true })
		}
		const bars: Widget[] = []
		if (!def.invulnerable) {
			bars.push({ bar: 'health', color: colors?.health })
			if (entity.state.shield) bars.push({ bar: 'shield', color: colors?.shield })
		}
		if (entity.maxMana > 0 && entity.state.mana !== undefined && (selected || all || entity.level || look?.show))
			bars.push({ bar: 'mana', color: colors?.mana })
		// its pools beside mana (the resources pack), shown as its mana is
		if (def.pools && (selected || all || entity.level || look?.show))
			for (const id in def.pools) bars.push({ bar: (shown: EntityView) => poolFullness(shown, id), color: def.pools[id].color ?? POOL_COLOR })
		for (const extra of look?.extra ?? []) bars.push({ bar: extra.value, color: extra.color, height: 4 })
		if ((entity.construction ?? entity.queue[0]?.progress) !== undefined) bars.push({ bar: 'progress', color: colors?.progress })
		if (bars.length) items.push({ column: bars, gap: 2 })
		return items.length ? { items, gap: 3, lift: 2 } : null
	}

	/** Whether a plate shows now, by its `show` */
	private shows(show: UnitHudPlate['show'], entity: EntityView, selected: boolean, hovered: boolean, all: boolean): boolean {
		const when = show === undefined ? 'always' : valueOf(show, entity)
		if (typeof when === 'boolean') return when
		switch (when) {
			case 'always':
				return true
			case 'hurt':
				return entity.hurt || selected || all
			case 'selected':
				return selected
			case 'hover':
				return hovered || selected
			default:
				return false
		}
	}

	/** Makes `entity` the unit being worked on: what the player is to it, its distance from the camera to be asked for */
	private focus(entity: EntityView, selected: boolean, hovered: boolean, all: boolean): UnitHudContext {
		this.current = entity
		this.relation = this.state.player(entity.owner).relation as HudRelation
		this.distance = Number.NaN
		this.remembered = !entity.inSight
		const { context } = this
		context.selected = selected
		context.hovered = hovered
		context.all = all
		context.relation = this.relation
		context.remembered = this.remembered
		return context
	}

	/** Cells from the camera to the unit being worked on, over its head: worked out once, when asked */
	private distanceNow(): number | undefined {
		const { eye, current } = this
		if (!eye || !current) return undefined
		if (Number.isNaN(this.distance)) {
			const { x, z } = current.at(1, this.at)
			const dx = x - eye.x
			const dy = this.terrain.heightAt(x, z) + this.heightOf(current.id) - eye.y
			const dz = z - eye.z
			this.distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
		}
		return this.distance
	}

	/**
	 * The HUD a unit has, as said: set for it while the game runs, set for its type while the game runs, its type's,
	 * the game's, or the client's plate. Not yet picked from (`plateOf`)
	 */
	hudOf(entity: EntityView, selected: boolean, hovered: boolean, all: boolean): UnitHudDef | UnitHudPlate | null {
		const context = this.focus(entity, selected, hovered, all)
		if (this.overrides.has(entity.id)) return this.overrides.get(entity.id) ?? null
		const set = this.typeDefs.get(entity.def.id)
		const source = set !== undefined ? set : (this.options.ofType?.(entity) ?? this.options.game)
		if (source === null) return null
		// the client's plate: none over a resource (a forest's trees, asked nothing every frame)
		if (!source) return entity.isResource ? null : this.keptDefault(entity, selected, all).plate
		if (typeof source !== 'function') return source
		return source(entity, context) ?? null
	}

	/** The plate a unit has now: its HUD's plate for who looks, from how far, in its state (`hudOf`, then `plateOf`) */
	plateNow(entity: EntityView, selected: boolean, hovered: boolean, all: boolean): UnitHudPlate | null {
		return this.plateOf(this.hudOf(entity, selected, hovered, all), entity, selected, hovered)
	}

	/**
	 * The plate of a HUD for the unit being worked on (`focus`): none for who it is not for, the `far` one past `within`,
	 * else the first whose `when` holds, kept while what it is picked by stays the same
	 */
	private plateOf(hud: UnitHudDef | UnitHudPlate | null, entity: EntityView, selected: boolean, hovered: boolean): UnitHudPlate | null {
		if (!hud) return null
		const { look, relation } = this
		// a building remembered under the fog: nothing unless the def says (or it is selected, as it always was)
		const remembered = this.remembered ? (('items' in hud ? undefined : hud.remembered) ?? look.remembered ?? 'none') : undefined
		if (remembered === 'none' && !selected) return null
		if ('items' in hud) {
			if (look.within === undefined) return hud
			const distance = this.distanceNow()
			return distance !== undefined && distance > look.within ? null : hud
		}
		if (!inAudience(hud.audience, relation)) return null
		if (remembered === 'far' && hud.far) return hud.far
		const within = hud.within ?? look.within
		if (within !== undefined) {
			const distance = this.distanceNow()
			if (distance !== undefined && distance > within) return hud.far ?? null
		}
		const { plates } = hud
		if (!isPlates(plates)) return plates
		let dynamic = this.dynamic.get(hud)
		if (dynamic === undefined) this.dynamic.set(hud, (dynamic = plates.some((plate) => plate.when?.of)))
		// what picks a plate, as bits: compared, nothing made
		const key =
			RELATION_BITS[relation] |
			(selected ? 4 : 0) |
			(hovered ? 8 : 0) |
			(entity.hurt ? 16 : 0) |
			(entity.asleep ? 32 : 0) |
			(entity.construction !== undefined ? 64 : 0) |
			(this.remembered ? 128 : 0)
		let picked = dynamic ? undefined : this.picks.get(entity)
		if (picked && picked.def === hud && picked.key === key) return picked.plate
		let plate: UnitHudPlate | null = null
		for (let i = 0; i < plates.length; i++) {
			if (!this.holds(plates[i].when, entity, selected, hovered)) continue
			plate = plates[i]
			break
		}
		if (!dynamic) {
			if (!picked) this.picks.set(entity, (picked = { def: hud, key, plate }))
			picked.def = hud
			picked.key = key
			picked.plate = plate
		}
		return plate
	}

	/** Whether a plate's `when` holds for the unit being worked on */
	private holds(when: UnitHudWhen | undefined, entity: EntityView, selected: boolean, hovered: boolean): boolean {
		if (!when) return true
		if (when.relation && !when.relation.includes(this.relation)) return false
		if (when.selected !== undefined && when.selected !== selected) return false
		if (when.hovered !== undefined && when.hovered !== hovered) return false
		if (when.hurt !== undefined && when.hurt !== entity.hurt) return false
		if (when.asleep !== undefined && when.asleep !== entity.asleep) return false
		if (when.constructing !== undefined && when.constructing !== (entity.construction !== undefined)) return false
		if (when.remembered !== undefined && when.remembered !== this.remembered) return false
		return !when.of || when.of(entity, this.context)
	}

	/**
	 * The default plate as it was, while nothing it is made from changed, what the game's `bars` says of the unit
	 * among it (CL3): made again, and laid out again, only then
	 */
	private keptDefault(entity: EntityView, selected: boolean, all: boolean): DefaultPlate {
		const { state } = entity
		const shown = shownAs(entity)
		const look = this.options.bars?.(entity)
		const bars = look ? barsKey(look) : ''
		const hurt = entity.hurt
		const operational = entity.operational
		const level = entity.level
		const inSight = entity.inSight
		const shield = !!state.shield
		const mana = entity.maxMana > 0 && state.mana !== undefined
		const progress = (entity.construction ?? entity.queue[0]?.progress) !== undefined
		let plate = this.defaults.get(entity)
		if (
			plate &&
			plate.def === shown &&
			plate.selected === selected &&
			plate.all === all &&
			plate.hurt === hurt &&
			plate.operational === operational &&
			plate.level === level &&
			plate.inSight === inSight &&
			plate.shield === shield &&
			plate.mana === mana &&
			plate.progress === progress &&
			plate.bars === bars
		)
			return plate
		plate = {
			plate: this.defaultPlate(entity, selected, all, look),
			def: shown,
			selected,
			all,
			hurt,
			operational,
			level,
			inSight,
			shield,
			mana,
			progress,
			bars
		}
		this.defaults.set(entity, plate)
		return plate
	}

	/** An op of a kind for this frame: one made before, filled in again, or a new one */
	private op<K extends keyof UnitHudLayer['used']>(kind: K): OpOf<K> {
		const pool = this.pools[kind] as OpOf<K>[]
		let op = pool[this.used[kind]]
		if (!op) pool.push((op = { kind } as OpOf<K>))
		this.used[kind]++
		this.ops.add(op)
		return op
	}

	private rect(x: number, y: number, width: number, height: number, color: string, tag?: string, entity?: number): void {
		const op = this.op('rect')
		op.x = x
		op.y = y
		op.width = width
		op.height = height
		op.color = color
		op.tag = tag
		op.entity = entity
	}

	private text(x: number, y: number, text: string, font: string, color: string): void {
		const op = this.op('text')
		op.x = x
		op.y = y
		op.text = text
		op.font = font
		op.color = color
	}

	/** The font of words: the overlay's, or the widget's own family */
	private fontFor(widget: TextWidget, size: number): string {
		if (!widget.font) return fontOf(size, widget.bold ?? true, this.look.font)
		const key = `${widget.font}|${size}|${widget.bold ?? true}`
		let font = ownFonts.get(key)
		if (!font) ownFonts.set(key, (font = `${(widget.bold ?? true) ? 700 : 500} ${size}px ${widget.font}`))
		return font
	}

	/** A part of a bar filled, from its side or its middle as the bar says */
	private barPart(
		direction: BarWidget['direction'],
		left: number,
		top: number,
		span: number,
		height: number,
		value: number,
		color: string,
		tag: string | undefined,
		entity: number
	): void {
		const filled = Math.round(span * value)
		const from = direction === 'rtl' ? left + span - filled : direction === 'center' ? Math.round(left + (span - filled) / 2) : left
		this.rect(from, top, filled, height, color, tag, entity)
	}

	/** What a widget of a unit kept from the frames before, made with `value` the first time */
	private remember(entity: EntityView, path: string, value: number): WidgetMemory {
		let byPath = this.memory.get(entity)
		if (!byPath) this.memory.set(entity, (byPath = new Map()))
		let kept = byPath.get(path)
		if (!kept) byPath.set(path, (kept = { shown: value, ghost: value, lost: -1, seen: this.frameNumber, at: this.time }))
		return kept
	}

	/** Seconds since a widget was last drawn: what a smooth bar and a ghost move by */
	private since(kept: WidgetMemory): number {
		const last = kept.at
		kept.at = this.time
		return Math.max(0, Math.min(this.time - last, 0.25))
	}

	/**
	 * Seconds left of something as told (a cooldown, a buff's time), counted down by the layer's clock since it was
	 * told: a host sends whole seconds rounded up (`quantize`), so what is left is within the second under it
	 */
	private countdown(kept: WidgetMemory, key: string, seconds: number): number {
		if (seconds <= 0) {
			kept.told?.delete(key)
			return seconds
		}
		const told = (kept.told ??= new Map())
		let last = told.get(key)
		if (!last || last.seconds !== seconds) told.set(key, (last = { seconds, at: this.time }))
		return Math.max(seconds - (this.time - last.at), seconds - 1, 0)
	}

	/** The abilities an abilities widget shows of a unit: its own, or the game's list, filtered and at most so many */
	private abilitiesOf(widget: AbilitiesWidget, entity: EntityView): readonly { id: string; cooldown?: number }[] {
		// its side's own, or what the rules share with everyone (indicators-plan U3)
		const all = widget.abilities === 'own' ? (entity.own?.abilities ?? entity.state.abilities ?? NONE) : valueOf(widget.abilities, entity)
		const show = widget.show ?? 'all'
		const shown = show === 'all' ? all : all.filter((ability) => (show === 'cooldown' ? (ability.cooldown ?? 0) > 0 : (ability.cooldown ?? 0) <= 0))
		return shown.length > (widget.most ?? 6) ? shown.slice(0, widget.most ?? 6) : shown
	}

	/** The buffs a buffs widget shows of a unit: those with a picture (or every one, with dots), at most so many */
	private buffsOf(widget: BuffsWidget, entity: EntityView): readonly string[] {
		const all = widget.buffs === 'all' ? (entity.state.buffs ?? NONE) : valueOf(widget.buffs, entity)
		const shown = widget.dots ? all : all.filter((buff) => this.options.icons?.buffs?.[buff])
		return shown.length > (widget.most ?? 8) ? shown.slice(0, widget.most ?? 8) : shown
	}

	/** A picture, or a dark dot with the first letter of its name where there is none */
	/** Draws an icon: its picture, else a dot with the first letter of its name. Whether it is the dot */
	private picture(src: string | undefined, name: string, x: number, y: number, size: number, round: boolean): boolean {
		if (src) {
			const image = this.op('image')
			image.x = x
			image.y = y
			image.size = size
			image.src = src
			image.round = round
			return false
		}
		this.circle(Math.round(x + size / 2), Math.round(y + size / 2), size / 2, 'rgba(20, 22, 26, 0.9)', 'rgba(244, 236, 214, 0.5)')
		this.text(
			Math.round(x + size / 2),
			Math.round(y + size * 0.72),
			name.slice(0, 1).toUpperCase(),
			fontOf(Math.round(size * 0.6), true, this.look.font),
			'#f4ecd6'
		)
		return true
	}

	private plateOp(x: number, y: number, scale: number, alpha: number, filter: string | undefined): void {
		const op = this.op('plate')
		op.x = x
		op.y = y
		op.scale = scale
		op.alpha = alpha
		op.filter = filter
	}

	private circle(x: number, y: number, radius: number, color: string, border?: string): void {
		const op = this.op('circle')
		op.x = x
		op.y = y
		op.radius = radius
		op.color = color
		op.border = border
	}

	private sweep(x: number, y: number, radius: number, fraction: number, color: string): void {
		const op = this.op('sweep')
		op.x = x
		op.y = y
		op.radius = radius
		op.fraction = fraction
		op.color = color
	}

	private arc(x: number, y: number, radius: number, width: number, fraction: number, color: string): void {
		const op = this.op('arc')
		op.x = x
		op.y = y
		op.radius = radius
		op.width = width
		op.fraction = fraction
		op.color = color
	}

	private measure(font: string, size: number, text: string): number {
		return this.options.measure ? this.options.measure(font, text) : text.length * size * 0.52
	}

	/** Works out how big a widget is, and its children */
	/**
	 * Works out how big a widget is, and its children. With `reuse`, the records of the unit's layout made last frame are
	 * filled in again (a game's plate is laid out every frame for every unit: made anew, its records and their lists were
	 * 3 KB a plate a frame to collect); without, made anew, for a layout kept as it is (the default's)
	 */
	private size(widget: Widget, entity: EntityView, path: string, reuse = true): Sized | undefined {
		if (!widget) return undefined
		// what is for others than who looks is left out
		if (widget.for !== undefined && !inAudience(widget.for, this.relation)) return undefined
		let width: number
		let height: number
		if ('bar' in widget) {
			width = widget.width === undefined ? barWidthOf(entity.def) : valueOf(widget.width, entity)
			height = (widget.height ?? (widget.bar === 'health' ? 5 : 4)) + 2
		} else if ('text' in widget) {
			const size = widget.size ?? 13
			width = this.measure(this.fontFor(widget, size), size, plateWords(valueOf(widget.text, entity), entity))
			height = size
		} else if ('badge' in widget) width = height = widget.size ?? 18
		else if ('icon' in widget) width = height = widget.size ?? 16
		else if ('space' in widget) width = height = widget.space
		else if ('abilities' in widget || 'buffs' in widget) {
			const size = widget.size ?? ('abilities' in widget ? 18 : 14)
			const count = 'abilities' in widget ? this.abilitiesOf(widget, entity).length : this.buffsOf(widget, entity).length
			width = count ? count * size + (count - 1) * (widget.gap ?? 2) : 0
			height = count ? size : 0
		} else if ('portrait' in widget) width = height = widget.size ?? 26
		else if ('ring' in widget) width = height = widget.size ?? 22
		else if ('stack' in widget || 'row' in widget || 'column' in widget) {
			const list = 'stack' in widget ? widget.stack : 'row' in widget ? widget.row : widget.column
			const sized = this.record(entity, path, widget, reuse)
			const children = (sized.children ??= [])
			children.length = 0
			for (let i = 0; i < list.length; i++) {
				const child = this.size(list[i], entity, this.childPath(path, i), reuse)
				if (child) children.push(child)
			}
			const gap = 'stack' in widget ? 0 : (widget.gap ?? 3)
			let sum = 0
			let most = 0
			let tallest = 0
			let mostTall = 0
			// (index loops: an iterator made in a function laid out every frame for every unit is one more to collect)
			for (let i = 0; i < children.length; i++) {
				const child = children[i]
				sum += child.width
				most = Math.max(most, child.width)
				tallest += child.height
				mostTall = Math.max(mostTall, child.height)
			}
			const between = Math.max(children.length - 1, 0) * gap
			if ('row' in widget) {
				sized.width = sum + between
				sized.height = mostTall
			} else if ('column' in widget) {
				sized.width = most
				sized.height = tallest + between
			} else {
				sized.width = most
				sized.height = mostTall
			}
			return sized
		} else {
			width = widget.width
			height = widget.height
		}
		const sized = this.record(entity, path, widget, reuse)
		sized.width = width
		sized.height = height
		sized.children = undefined
		return sized
	}

	/** The column a plate's items are laid out in: made once for a plate kept as it is, anew for one made every frame */
	private rootOf(plate: UnitHudPlate): ColumnWidget {
		let root = this.roots.get(plate)
		if (!root) this.roots.set(plate, (root = { column: plate.items, gap: plate.gap ?? 2 }))
		return root
	}

	/** The record of a widget's size in a unit's layout: last frame's, filled in again, or a new one */
	private record(entity: EntityView, path: string, widget: Exclude<Widget, false | null | undefined>, reuse: boolean): Sized {
		if (!reuse) return { widget, width: 0, height: 0, path }
		let byPath = this.layouts.get(entity)
		if (!byPath) this.layouts.set(entity, (byPath = new Map()))
		let sized = byPath.get(path)
		if (!sized) byPath.set(path, (sized = { widget, width: 0, height: 0, path }))
		sized.widget = widget
		return sized
	}

	/** The path of a widget's child, made once: no string made a frame */
	private childPath(path: string, i: number): string {
		let paths = this.paths.get(path)
		if (!paths) this.paths.set(path, (paths = []))
		return (paths[i] ??= `${path}.${i}`)
	}

	/**
	 * Puts a widget at a spot (its top left), and what it draws into the list. For a plate drawn as elements or a
	 * control, each widget's box and ops are kept too (`placed`): what it is drawn from
	 */
	private place(sized: Sized, x: number, y: number, entity: EntityView): void {
		const { widget } = sized
		if (!this.recording || 'row' in widget || 'column' in widget || 'stack' in widget || 'space' in widget) {
			this.placeWidget(sized, x, y, entity)
			return
		}
		const start = this.ops.count
		this.fillNow = Number.NaN
		this.placeWidget(sized, x, y, entity)
		let placed = this.placed[this.placedCount]
		if (!placed) this.placed.push((placed = { widget, x: 0, y: 0, width: 0, height: 0, start: 0, end: 0, fill: 0 }))
		this.placedCount++
		placed.widget = widget
		placed.x = x
		placed.y = y
		placed.width = sized.width
		placed.height = sized.height
		placed.start = start
		placed.end = this.ops.count
		placed.fill = this.fillNow
	}

	private placeWidget(sized: Sized, x: number, y: number, entity: EntityView): void {
		const { widget, width, height } = sized
		const { ops } = this
		if ('bar' in widget) {
			const real = Math.min(Math.max(fullness(widget.bar, entity), 0), 1)
			// a smooth bar and its ghost go on from where they were last frame
			const kept = widget.smooth || widget.ghost ? this.remember(entity, sized.path, real) : undefined
			let value = real
			// seconds since it was last drawn, once for both
			const dt = kept ? this.since(kept) : 0
			if (kept && widget.smooth) {
				value = kept.shown + (real - kept.shown) * Math.min(1, dt / widget.smooth)
				kept.shown = value
			}
			this.fillNow = value
			const inner = height - 2
			const left = Math.round(x) + 1
			const span = width - 2
			this.rect(Math.round(x), Math.round(y), Math.round(width), height, widget.background ?? 'rgba(0, 0, 0, 0.75)')
			const color = widget.color === undefined ? undefined : valueOf(widget.color, entity)
			// what was just lost, draining after a moment, under the bar
			if (kept && widget.ghost) {
				if (real >= kept.ghost) kept.ghost = real
				else if (kept.lost >= 0 && this.time - kept.lost > 0.25) kept.ghost = Math.max(real, kept.ghost - dt / (widget.ghost.seconds ?? 0.6))
				if (kept.ghost > value)
					this.barPart(widget.direction, left, Math.round(y) + 1, span, inner, kept.ghost, widget.ghost.color ?? '#f5f0d8', 'ghost', entity.id)
				if (real < kept.ghost && kept.lost < 0) kept.lost = this.time
				if (real >= kept.ghost) kept.lost = -1
			}
			// which bar of whose (the tag and the entity): for tests and tools
			this.barPart(
				widget.direction,
				left,
				Math.round(y) + 1,
				span,
				inner,
				value,
				color ?? barColor(widget.bar, value, this.look.barColors, this.relation),
				typeof widget.bar === 'string' ? widget.bar : 'custom',
				entity.id
			)
			if (kept) kept.seen = this.frameNumber
			if (widget.segments && widget.segments > 1) {
				for (let i = 1; i < widget.segments; i++)
					this.rect(Math.round(left + (span * i) / widget.segments), Math.round(y) + 1, 1, inner, 'rgba(0, 0, 0, 0.75)')
			}
			if (widget.label !== undefined) {
				const words =
					widget.label === 'percent'
						? `${Math.round(real * 100)}%`
						: widget.label === 'value'
							? widget.bar === 'mana'
								? `${Math.floor(entity.state.mana ?? 0)}/${entity.maxMana}`
								: widget.bar === 'xp'
									? xpWords(entity)
									: `${Math.ceil(entity.health)}/${entity.maxHealth}`
							: valueOf(widget.label, entity)
				const size = Math.max(Math.min(inner + 1, 11), 7)
				this.text(Math.round(x + width / 2), Math.round(y + inner), words, fontOf(size, true, this.look.font), '#ffffff')
			}
			// a mark every so many points
			const max = widget.bar === 'health' ? entity.maxHealth : widget.bar === 'mana' ? entity.maxMana : 0
			if (widget.ticks && max > widget.ticks) {
				for (let points = widget.ticks; points < max; points += widget.ticks) {
					this.rect(Math.round(x + 1 + ((width - 2) * points) / max), Math.round(y) + 1, 1, inner, 'rgba(0, 0, 0, 0.6)')
				}
			}
			return
		}
		if ('text' in widget) {
			const size = widget.size ?? 13
			const color = widget.color === 'owner' || widget.color === undefined ? this.ownerColor(entity) : valueOf(widget.color, entity)
			this.text(
				Math.round(x + width / 2),
				Math.round(y + height),
				plateWords(valueOf(widget.text, entity), entity),
				this.fontFor(widget, size),
				color
			)
			return
		}
		if ('badge' in widget) {
			const radius = width / 2
			const border = widget.border === 'owner' ? this.ownerColor(entity) : widget.border === undefined ? undefined : valueOf(widget.border, entity)
			const background = widget.background === undefined ? 'rgba(20, 22, 26, 0.9)' : valueOf(widget.background, entity)
			if (widget.shape === 'square') {
				if (border) this.rect(x - 1, y - 1, width + 2, height + 2, border)
				this.rect(x, y, width, height, background)
			} else {
				const circle = this.op('circle')
				circle.x = x + radius
				circle.y = y + radius
				circle.radius = radius
				circle.color = background
				circle.border = border
			}
			const size = Math.round(height * 0.62)
			const color = widget.color === undefined ? '#f4ecd6' : valueOf(widget.color, entity)
			const badge = valueOf(widget.badge, entity)
			this.text(
				Math.round(x + radius),
				Math.round(y + radius + size * 0.36),
				typeof badge === 'number' ? wordsOf(badge) : plateWords(badge, entity),
				fontOf(size, true, this.look.font),
				color
			)
			return
		}
		if ('icon' in widget) {
			const image = this.op('image')
			image.x = x
			image.y = y
			image.size = width
			image.src = valueOf(widget.icon, entity)
			return
		}
		if ('space' in widget) return
		if ('abilities' in widget) {
			const size = widget.size ?? 18
			const gap = widget.gap ?? 2
			const kept = this.remember(entity, sized.path, 0)
			kept.seen = this.frameNumber
			const wholes = (kept.wholes ??= new Map())
			let left = x
			for (const ability of this.abilitiesOf(widget, entity)) {
				const cooldown = this.countdown(kept, ability.id, ability.cooldown ?? 0)
				const whole = Math.max(wholes.get(ability.id) ?? 0, cooldown)
				if (cooldown > 0) wholes.set(ability.id, whole)
				else wholes.delete(ability.id)
				const lettered = this.picture(this.options.icons?.abilities?.[ability.id], ability.id, left, y, size, false)
				if (cooldown > 0 && whole > 0)
					this.sweep(Math.round(left + size / 2), Math.round(y + size / 2), size / 2, cooldown / whole, sweepShade('rgba(0, 0, 0, 0.65)', lettered))
				left += size + gap
			}
			return
		}
		if ('buffs' in widget) {
			const size = widget.size ?? 14
			const gap = widget.gap ?? 2
			let left = x
			const shown = this.buffsOf(widget, entity)
			// the seconds left, where this screen is told them (indicators-plan U3): against the longest seen since the buff came
			const { buffs, buffTimes } = entity.state
			const timed = !widget.left && widget.timers !== false && buffTimes && buffs
			const kept = timed ? this.remember(entity, sized.path, 0) : undefined
			const wholes = kept ? (kept.wholes ??= new Map()) : undefined
			if (kept) kept.seen = this.frameNumber
			for (const buff of shown) {
				const lettered = this.picture(this.options.icons?.buffs?.[buff], buff, left, y, size, true)
				let remaining: number | undefined
				if (widget.left) remaining = widget.left(entity, buff)
				else if (timed && wholes) {
					const sent = buffTimes[buffs.indexOf(buff)] ?? -1
					if (sent >= 0) {
						const seconds = this.countdown(kept!, buff, sent)
						const whole = Math.max(wholes.get(buff) ?? 0, seconds)
						wholes.set(buff, whole)
						remaining = whole > 0 ? seconds / whole : 0
					}
				}
				if (remaining !== undefined)
					this.sweep(
						Math.round(left + size / 2),
						Math.round(y + size / 2),
						size / 2,
						1 - Math.min(Math.max(remaining, 0), 1),
						sweepShade('rgba(0, 0, 0, 0.55)', lettered)
					)
				left += size + gap
			}
			// a buff that went starts over if it comes again
			if (wholes) for (const buff of wholes.keys()) if (!shown.includes(buff)) wholes.delete(buff)
			if (kept?.told) for (const buff of kept.told.keys()) if (!shown.includes(buff)) kept.told.delete(buff)
			return
		}
		if ('portrait' in widget) {
			const round = widget.shape !== 'square'
			const src = widget.portrait === true ? this.options.icons?.units?.[entity.def.id] : valueOf(widget.portrait, entity)
			const border = widget.border === 'owner' ? this.ownerColor(entity) : widget.border === undefined ? undefined : valueOf(widget.border, entity)
			if (border) {
				if (round) this.circle(Math.round(x + width / 2), Math.round(y + height / 2), width / 2 + 1.5, border)
				else this.rect(x - 1.5, y - 1.5, width + 3, height + 3, border)
			}
			this.picture(src, entity.def.name, x, y, width, round)
			return
		}
		if ('ring' in widget) {
			const value = Math.min(Math.max(fullness(widget.ring, entity), 0), 1)
			this.fillNow = value
			const thick = widget.width ?? 3
			const radius = width / 2 - thick / 2
			this.arc(Math.round(x + width / 2), Math.round(y + height / 2), radius, thick, 1, widget.background ?? 'rgba(0, 0, 0, 0.6)')
			const color = widget.color === undefined ? barColor(widget.ring, value, this.look.barColors, this.relation) : valueOf(widget.color, entity)
			if (value > 0) this.arc(Math.round(x + width / 2), Math.round(y + height / 2), radius, thick, value, color)
			return
		}
		const children = sized.children ?? NONE
		if ('stack' in widget) {
			for (let i = 0; i < children.length; i++) {
				const child = children[i]
				this.place(child, Math.round(x + (width - child.width) / 2), Math.round(y + (height - child.height) / 2), entity)
			}
			return
		}
		if ('row' in widget) {
			let left = x
			for (let i = 0; i < children.length; i++) {
				const child = children[i]
				// in the middle of the row's height
				this.place(child, Math.round(left), Math.round(y + (height - child.height) / 2), entity)
				left += child.width + (widget.gap ?? 3)
			}
			return
		}
		if ('column' in widget) {
			let top = y
			for (let i = 0; i < children.length; i++) {
				const child = children[i]
				// in the middle of the column's width
				this.place(child, Math.round(x + (width - child.width) / 2), Math.round(top), entity)
				top += child.height + (widget.gap ?? 3)
			}
			return
		}
		if ('draw' in widget) {
			ops.add({ kind: 'custom', box: { x, y, width, height }, entity, draw: widget.draw })
			return
		}
		this.keep(widget, entity, sized.path, { x, y, width, height })
	}

	/**
	 * Puts one of the game's own widgets of the page where the layout says, making it the first time: faded,
	 * scaled about the plate's foot and greyed with its plate, or in the plate's element where it is drawn as elements
	 */
	private keep(widget: DomWidget, entity: EntityView, path: string, box: Box): void {
		const key = `${entity.id}${path}`
		let living = this.living.get(key)
		if (!living || living.widget !== widget) {
			this.forget(key)
			living = { entity: entity.id, widget, seen: 0, x: Number.NaN, y: Number.NaN, width: 0, height: 0, scale: 1, alpha: 1, filter: '' }
			const parent = this.plateParent ?? this.options.layer
			if ('dom' in widget && parent) {
				const element = parent.ownerDocument.createElement('div')
				element.style.position = 'absolute'
				element.style.left = element.style.top = '0'
				element.style.pointerEvents = 'none'
				element.style.transformOrigin = '0 0'
				parent.append(element)
				living.element = element
				living.update = widget.dom(element, entity) ?? undefined
			}
			this.living.set(key, living)
		}
		living.seen = this.frameNumber
		this.lively++
		const { element } = living
		const { pose } = this
		// in the plate's element, where it is one, its place in it; else on the screen, scaled about the plate's foot
		const inside = !!element && !!this.plateParent
		const scale = inside ? 1 : pose.scale
		const x = inside ? Math.round(box.x - pose.x) : Math.round(pose.footX + (box.x - pose.footX) * scale)
		const y = inside ? Math.round(box.y - pose.y) : Math.round(pose.footY + (box.y - pose.footY) * scale)
		const alpha = inside ? 1 : pose.alpha
		const filter = inside ? '' : pose.filter
		const moved = living.x !== x || living.y !== y || living.scale !== scale
		const sized = living.width !== box.width || living.height !== box.height
		living.x = x
		living.y = y
		living.scale = scale
		living.width = box.width
		living.height = box.height
		if (element) {
			const parent = this.plateParent ?? this.options.layer
			if (parent && element.parentElement !== parent) parent.append(element)
			const { style } = element
			if (!living.shown) style.display = ''
			if (moved) style.transform = scale === 1 ? `translate(${x}px, ${y}px)` : `translate(${x}px, ${y}px) scale(${scale})`
			if (sized) {
				style.width = `${box.width}px`
				style.height = `${box.height}px`
			}
			if (living.alpha !== alpha) style.opacity = alpha === 1 ? '' : String(alpha)
			if (living.filter !== filter) style.filter = filter
		}
		living.alpha = alpha
		living.filter = filter
		living.shown = true
		living.update?.(entity)
	}

	private forget(key: string): void {
		const living = this.living.get(key)
		if (!living) return
		living.element?.remove()
		this.living.delete(key)
	}

	/**
	 * The plates of everything in view, at `alpha` between two ticks, as what the overlay draws: a list that is good
	 * until the next call. `selected` is what is selected, `hovered` what is under the pointer, `all` whether everyone's
	 * bars are asked for
	 */
	collect(alpha: number, selected: ReadonlySet<number>, hovered: number | undefined, all: boolean, projectTo: ProjectTo): FrameList<DrawOp> {
		this.ops.clear()
		this.groups.clear()
		const { used } = this
		used.rect = used.text = used.circle = used.image = used.mark = used.sweep = used.arc = used.plate = 0
		const frame = ++this.frameNumber
		this.time = this.options.now?.() ?? performance.now() / 1000
		this.eye = this.options.camera?.()
		this.domPlates?.begin()
		const { state, terrain, head, look, pose } = this
		// the marks by side first, on the ground under everything that has a side: under the plates
		if (this.sideMarks) {
			for (const entity of state.entities.values()) {
				if (entity.hidden || entity.isResource || !entity.inSight) continue
				const { relation } = state.player(entity.owner)
				if (relation === 'neutral') continue
				const { x, z } = entity.at(alpha, this.at)
				if (!projectTo(x, terrain.heightAt(x, z), z, head)) continue
				const mark = this.op('mark')
				mark.x = head.x
				mark.y = head.y
				mark.side = relation
			}
		}
		// (a resource has a plate where a HUD is said for it, RV62: the client's gives it none, so with none said it is not
		// among those that may have one, `mayHavePlates`)
		const { unseen } = this.options
		const leaving = unseen?.leaving()
		const may = leaving?.length ? [...this.mayHavePlates(), ...leaving] : this.mayHavePlates()
		for (let each = 0; each < may.length; each++) {
			const entity = may[each]
			if (entity.hidden) continue
			const chosen = selected.has(entity.id)
			// (what is only remembered shows nothing unless selected, or its HUD says: `plateOf`)
			const isHovered = hovered === entity.id
			const hud = this.hudOf(entity, chosen, isHovered, all)
			let plate = this.plateOf(hud, entity, chosen, isHovered)
			const shown = !!plate && this.shows(plate.show, entity, chosen, isHovered, all)
			// the rules of a def, where it is one: a plain plate has the look's alone
			const rules = hud && !('items' in hud) ? hud : undefined
			const fade = hud ? (rules ? (rules.fade ?? look.fade ?? 0.15) : (look.fade ?? 0)) : 0
			let opacity = 1
			let fading: Fading | undefined
			if (fade > 0 || (this.everFaded && (fading = this.fading.get(entity)))) {
				this.everFaded = true
				fading ??= this.fading.get(entity)
				if (!fading) this.fading.set(entity, (fading = { alpha: 0, plate: null, at: this.time, fade }))
				const dt = Math.max(0, Math.min(this.time - fading.at, 0.25))
				fading.at = this.time
				if (fade > 0) fading.fade = fade
				if (shown) {
					fading.alpha = fade > 0 ? Math.min(1, fading.alpha + dt / fade) : 1
					fading.plate = plate
				} else {
					fading.alpha = fading.fade > 0 ? Math.max(0, fading.alpha - dt / fading.fade) : 0
					plate = fading.alpha > 0 ? fading.plate : null
				}
				// eased in and out
				opacity = fading.alpha * fading.alpha * (3 - 2 * fading.alpha)
				if (!plate || opacity <= 0) continue
			} else if (!shown) continue
			if (!plate) continue
			if (unseen) opacity *= unseen.share(entity.id)
			if (opacity <= 0) continue
			const { x, z } = entity.at(alpha, this.at)
			if (!projectTo(x, terrain.heightAt(x, z) + this.heightOf(entity.id) + (rules?.above ?? look.above ?? 0.3), z, head)) continue
			// the default's layout is kept with it: made again only with it
			const kept = this.defaults.get(entity)
			const root =
				kept && kept.plate === plate
					? (kept.root ??= this.size({ column: plate.items, gap: plate.gap ?? 2 }, entity, '', false))
					: this.size(this.rootOf(plate), entity, '')
			if (!root) continue
			// grown and shrunk with the camera's distance, where it is not to keep its size
			let scale = 1
			if (!(rules?.fixedSize ?? look.fixedSize ?? true)) {
				const distance = this.distanceNow()
				if (distance) scale = Math.min(Math.max((rules?.sizeAt ?? look.sizeAt ?? 32) / distance, 0.25), 4)
			}
			// greyed, where it is a building remembered under the fog and its HUD shows it so
			const filter = this.remembered && (rules?.remembered ?? look.remembered ?? 'none') !== 'none' ? (rules?.grey ?? look.grey ?? GREY) || '' : ''
			// the plate's bottom middle just over the head
			pose.footX = head.x
			pose.footY = head.y
			pose.x = Math.round(head.x - root.width / 2)
			pose.y = Math.round(head.y - (plate.lift ?? 4) - root.height)
			pose.scale = scale
			pose.alpha = opacity
			pose.filter = filter
			const render = rules?.render ?? look.render ?? 'canvas'
			if (render === 'dom' && this.options.layer) this.drawApart(root, entity, 'dom')
			else {
				const marked = opacity < 1 || scale !== 1 || filter !== ''
				if (marked) {
					this.plateOp(pose.footX, pose.footY, scale, opacity, filter || undefined)
					this.place(root, pose.x, pose.y, entity)
					this.plateOp(0, 0, 1, 1, undefined)
				}
				// a plate drawn as it is: its shapes are one picture to the overlay while they stay the same, and not laid out again
				else this.placeSteady(root, plate, entity, (chosen ? 1 : 0) | (isHovered ? 2 : 0) | (all ? 4 : 0))
			}
		}
		this.current = undefined
		this.domPlates?.end()
		// the game's own widgets of what was not drawn this frame: hidden, and gone with their unit
		for (const [key, living] of this.living) {
			if (living.seen === frame) continue
			if (!state.get(living.entity)) {
				this.forget(key)
				continue
			}
			if (!living.shown) continue
			living.shown = false
			if (living.element) living.element.style.display = 'none'
		}
		// what was said of a unit that is gone goes with it
		for (const id of this.overrides.keys()) if (!state.get(id)) this.overrides.delete(id)
		return this.ops
	}

	/**
	 * Places a plate drawn apart from the canvas (`render: 'dom'`) and draws it there: its widgets placed as for the
	 * canvas, their ops handed to the plate's elements, then taken off the canvas's list
	 */
	private drawApart(root: Sized, entity: EntityView, _render: 'dom'): void {
		const { pose, ops } = this
		const start = ops.count
		const dom = (this.domPlates ??= new DomPlates(this.options.layer!)).open(entity.id)
		this.plateParent = dom.element
		this.recording = true
		this.placedCount = 0
		this.place(root, pose.x, pose.y, entity)
		this.recording = false
		this.plateParent = undefined
		plateToDom(dom, ops.items, this.placed, this.placedCount, pose)
		ops.count = start
	}

	/** A unit's plate drawn as elements of the page this frame (`render: 'dom'`), for tests and tools */
	plateElement(id: number): HTMLElement | undefined {
		return this.domPlates?.of(id)
	}

	/**
	 * Where every unit in view is, for a system of the game's own: over its head, on the screen, with the HUD the client
	 * would give it and the plate it would draw
	 */
	entries(
		alpha: number,
		selected: ReadonlySet<number>,
		hovered: number | undefined,
		projectTo: ProjectTo,
		out: UnitHudEntry[],
		all = false
	): UnitHudEntry[] {
		out.length = 0
		this.eye = this.options.camera?.()
		const { state, terrain, head, look } = this
		for (const entity of state.entities.values()) {
			const chosen = selected.has(entity.id)
			if (entity.hidden || (!entity.inSight && !chosen)) continue
			const isHovered = hovered === entity.id
			const hud = this.hudOf(entity, chosen, isHovered, all)
			const plate = this.plateOf(hud, entity, chosen, isHovered)
			const def = hud && 'items' in hud ? this.asDef(hud) : hud
			const { x, z } = entity.at(alpha, this.at)
			if (!projectTo(x, terrain.heightAt(x, z) + this.heightOf(entity.id) + (def?.above ?? look.above ?? 0.3), z, head)) continue
			out.push({ entity, x: head.x, y: head.y, selected: chosen, hovered: isHovered, remembered: !entity.inSight, def, plate })
		}
		this.current = undefined
		return out
	}

	/** Whether a HUD is said for a unit, beyond the client's plate: set for it or its type, its type's, or the game's */
	private hudSaidFor(entity: EntityView): boolean {
		if (this.overrides.has(entity.id)) return saysAny(this.overrides.get(entity.id))
		if (this.typeDefs.has(entity.def.id)) return saysAny(this.typeDefs.get(entity.def.id))
		// the type's, or the game's: the same for every entity of a type, asked once (a forest's trees, every frame)
		let said = this.saidOfType.get(entity.def)
		if (said === undefined) this.saidOfType.set(entity.def, (said = saysAny(this.options.ofType?.(entity) ?? this.options.game)))
		return said
	}
	/**
	 * Whether the overlay keeps a picture of a unit's plate whose shapes come to `sig` (`Overlay.keepsPlate`): a plate
	 * that is as it was then brings no shapes (`placeSteady`). Nobody's when left out: every plate brings its shapes every
	 * frame, as whoever reads them expects (a game's own system of plates, a test)
	 *
	 * @internal
	 */
	kept?: (entity: number, sig: number) => boolean
	/** What each unit's plate was made of the last time it was laid out, and whether it has stayed the same since (`placeSteady`) */
	private readonly steady = new WeakMap<EntityView, Steady>()
	/** The game's own widgets of the page or the GUI placed so far: a plate with one is laid out every frame (`keep` moves them) */
	private lively = 0

	/**
	 * A plate's shapes for this frame, or none where they would be what the overlay has a picture of (`kept`): the unit's
	 * state as it was told (the same object while nothing told of it changed), the same plate and layout, selected and
	 * under the pointer as it was, and the shapes the same two layouts running. What changes with nothing told (a ghost
	 * draining, a cooldown going round, a second counted down) is seen where the shapes differ for the same state: the
	 * plate is then laid out every frame for `STEADY_AFTER` seconds more. And each is laid out anew every `STEADY_CHECK`
	 * seconds whatever it is, so that what nothing here knows of shows that much late at most. Laying the plates out was
	 * the most of what they took of a fight's frame once they were drawn as pictures (2026-11-11)
	 */
	private placeSteady(root: Parameters<UnitHudLayer['place']>[0], plate: UnitHudPlate, entity: EntityView, flags: number): void {
		const { pose, groups, ops, time } = this
		let steady = this.steady.get(entity)
		const same = !!steady && steady.state === entity.state && steady.plate === plate && steady.root === root && steady.flags === flags
		if (
			same &&
			this.kept &&
			steady!.sig !== undefined &&
			steady!.held >= 2 &&
			!steady!.lively &&
			time >= steady!.unsteady &&
			// (not all at once: each a little sooner or later than the others, by its id)
			time - steady!.checked < STEADY_CHECK * (0.75 + 0.5 * ((entity.id * 0.6180339887) % 1)) &&
			this.kept(entity.id, steady!.sig)
		) {
			groups.kept(entity.id, pose.x, pose.y, ops.count, steady!.sig)
			return
		}
		const start = ops.count
		const lively = this.lively
		groups.begin(entity.id, pose.x, pose.y, start)
		this.place(root, pose.x, pose.y, entity)
		const sig = plateSignature(ops, start, ops.count, pose.x, pose.y)
		groups.finish(ops.count, sig)
		if (!steady)
			this.steady.set(entity, (steady = { state: entity.state, plate, root, flags, sig, held: 0, unsteady: 0, checked: time, lively: false }))
		else if (!same) {
			steady.state = entity.state
			steady.plate = plate
			steady.root = root
			steady.flags = flags
			steady.held = 0
		} else if (sig === steady.sig) steady.held++
		else {
			// other shapes for what was told the same: it changes by itself, and is laid out every frame while it may
			steady.held = 0
			steady.unsteady = time + STEADY_AFTER
		}
		steady.sig = sig
		steady.checked = time
		steady.lively = this.lively !== lively
	}

	/**
	 * The entities that may have a plate: all but the resources no HUD is said for (a forest's trees). Worked out again
	 * as a snapshot comes in, an entity comes or goes, or a HUD is said for a unit or a type, not every frame: the sandbox's
	 * 5,800 entities are 5,500 trees, and passing each was a third of what the plates took of a frame (2026-11-10)
	 */
	private mayHavePlates(): readonly EntityView[] {
		const { state, may } = this
		const said = this.overrides.size * 4099 + this.typeDefs.size
		if (state.tick === this.mayTick && state.entities.size === this.mayCount && said === this.maySaid) return may
		this.mayTick = state.tick
		this.mayCount = state.entities.size
		this.maySaid = said
		may.length = 0
		for (const entity of state.entities.values()) if (!entity.isResource || this.hudSaidFor(entity)) may.push(entity)
		return may
	}
	private readonly may: EntityView[] = []
	private mayTick = NaN
	private mayCount = -1
	private maySaid = -1

	/** Whether a type's own HUD or the game's says any, by the type: `hudSaidFor` */
	private readonly saidOfType = new WeakMap<UnitTypeDef, boolean>()

	/** A plain plate as a def of one plate, the same each time */
	private asDef(plate: UnitHudPlate): UnitHudDef {
		let def = this.asDefs.get(plate)
		if (!def) this.asDefs.set(plate, (def = { plates: plate, fade: 0 }))
		return def
	}

	/** Takes the page elements the plates made away */
	dispose(): void {
		for (const key of [...this.living.keys()]) this.forget(key)
		this.domPlates?.dispose()
	}
}
