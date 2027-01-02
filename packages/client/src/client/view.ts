import type { FeelLook } from './feel'
import type { LaidFile } from './files/viewFile'
import type { ChoiceLook } from './cinematics/choice'
import type { PortraitRef } from './cinematics/portrait'
import type { TransitionDef } from './cinematics/transitionDefs'
import type { DialogLook } from './dialog'
import type { AssetKind, AssetCategory, AssetCategoryHook } from './assetCategories'
import type { CellLayerViewFactories } from './cellLayerViews'
import type { LiteSkyFactory } from '../lite/fx/worldFx'
import type { LiteWeatherFactory } from '../lite/fx/weather'
import type { WeatherLook } from './weather'
import type { DecalLook } from './mapDecals'
import type { GroundColoring } from './groundColors'
import type { GroundBorders, GroundTint } from './groundLooks'
import type { CliffShape } from './groundCliffShape'
import type { CliffStyleDef } from './cliffStyles'
import type { PlacementLook } from './PlacementGhost'
import type { QualityLook } from './quality'
import type { JSX } from 'solid-js'
import type { GameActions } from './actions'
import type { OverlayLooks } from './overlays'
import type { GameSettings } from './settings'
import type { MenuLook } from './screens/menu'
import type { ScoreLook } from './score'
import type { Alert, AlertLook } from './game/alerts'
import type {
	BloodEvent,
	BloodLook,
	DeathEvent,
	DeathLook,
	HoverLook,
	InkLook,
	ModelDef,
	ModelLightDef,
	ModelMaterials,
	OutlineLook,
	StandOutLook,
	UnseenLook,
	ViewBurning
} from './looks'
import type { SceneryBatchLook } from './DoodadView'
import type { SceneryView } from '../lite/scenery/SceneryView'
import type { ThemeSpec } from './theme'
import type { AbilityTip } from './abilityTip'
import type { LayoutSpec } from './layout'
import type { TracksFile } from './cinematic'
import type { ChatAudience, ModCommand, PlayerCommand, PlayerId, StatKey, Vec2, WorldSave } from '@v12-engine/engine'
import type { Mode, PingMode } from './hands/modes'
import type { PadPlay } from './pad/defaults'
import type { CommandButton, HudTitle, StatLine } from './ui'
import type { CinematicEntry } from './cinematics/def'
import type { AnyLane } from './cinematics/lanes'
import type { Ease } from './viewTimers'
import type { ScreenLook } from './screenState'
import type { FxDef } from './fx/types'
import type { FxBudget, FxDetail } from '../lite/fx/FxView'
import type { FrameBudgetLook } from './frameBudget'
import type { ViewWarm } from './warmLook'
import type { WitherLook } from './wither'
import type { SurfacesLook } from '#client/lite/scenery/surfaces'
import type { DaylightLook, Lighting } from './Daylight'
import type { WorldLamps } from '../lite/world/lamps'
import type { ViewLimits } from './limits'
import type { LiteGlow } from '../lite/world/glow'
import type { SeeThroughLook } from './seeThrough'
import type { DetailLevel, DetailLook, WorldDetail } from './WorldDetail'
import type { LitePicture } from '../lite/world/picture'
import type { PicturePassDef } from './picturePasses'
import type { FogBrightness } from './FogRenderer'
import type { BarsChooser } from './game/barsOverlay'
import type { UnitHudKit, UnitHudSystem, UnitHudLook, UnitHudSource } from './game/unitHud'
import type { FloatSet } from './game/floatSets'
import type { PingDef } from './game/pingDefs'
import type { PingWheelLook } from './game/pingWheel'
import type { EntityView, GameState } from './GameState'
import type { MinimapLook } from './Minimap'
import type { PatternDef } from './groundTextures'
import type { TileLook } from './groundColors'
import type { RingLook, Rgb } from './render/kit'
import type { RtsCameraOptions } from './RtsCamera'
import type { Indicator } from './AimIndicator'
import type { GameClientApi } from './clientApi'
import type { HudClient } from './hudClient'
import type { HudWordsChange } from './hudWords'
import type { HudDescribers, ViewPack } from './viewPack'
import type { ViewListeners } from './gameEvents'
import type { MessageWords } from './messages'
import type { Languages } from './language'
import type { AchievementDef } from './achievements'
import type { RendererFactory } from './render/kit'
import type { LiteRenderKit } from '../lite/kit/kit'
import type { SpellStyleFactory } from './spells/types'
import type { BuffMarkerLook, RallyFlagLook } from './render/unitAppearance'
import type { SoundSet } from './sounds'
import type { UiSounds } from './uiSounds'
import type { HudCover } from './hudCovers'
import type { IconSet } from './ui'
import type { AbilityLook, AbilityLooks, Keyed, KeyedAll, UnitLook, UnitLooks } from './looks'
import type { EngineMessages, MapDoodad, MapEnvironment, MapRule, RevealState } from '@v12-engine/engine'
import type { FrameInfo, PhasePlace } from './game/frame'
import type { MapGlow, MapPicture, MapShadows, MapTransition } from '#client/client/maps/looks'

/**
 * A phase of the frame of the game's own (`GameView.framePhases`): its name, where it goes among the client's phases
 * (`before` or `after` one of `CLIENT_PHASES`; at the end when neither is said), and what it does with the frame
 *
 * @beta
 */
export interface GameFramePhase extends PhasePlace {
	/** The phase's name, shown in the frame profile and used to order phases against each other */
	name: string
	/** Runs once every frame at the phase's place, given the frame's timing and the client's API */
	run(frame: FrameInfo, client: GameClientApi): void
}

/**
 * How a game looks and sounds: the client side of a game module. The rules of a game (`Rules`) run
 * wherever the simulation runs, a server included; this part only ever runs on a player's screen.
 * Everything in here is keyed by the ids the game module gives its units, abilities, buffs and items.
 *
 * `GameView<Units, Resources, Messages>` names those ids, for the compiler to check what is written by them (see
 * `defineIds`): unit types in `units.looks`, resources in `resources`, message keys in `messages` (next to the engine's own).
 * A look for every unit type and words for every message are then asked for, too.
 * Left out, an id is any text, and is checked as the game's view is fetched (`loadGame`, `checkGame`)
 */
/**
 * The client's own renderers a game can put another in the place of, or take away (`GameView.replace`)
 *
 * @beta
 */
export type CoreRenderer = 'units' | 'statics' | 'rings' | 'marks' | 'projectiles' | 'groundItems' | 'blood' | 'damage' | 'burning'

/**
 * The marks the client puts on the ground for what happens (`GameView.fx.marks`): each its colour, `false` for none, or
 * the game's own in code in its place
 *
 * @beta
 */
export interface MarksLook {
	/** Rings where a shot or a spell hit an area (the `impact` event) */
	impact?: false | [number, number, number] | ((event: { x: number; z: number; radius: number }, kit: LiteRenderKit) => void)
	/** A ring under a hero that levelled up (the `levelUp` event) */
	levelUp?: false | [number, number, number] | ((hero: EntityView, kit: LiteRenderKit) => void)
	/** Sparks and an edge over areas someone sees for a while: the game's own drawing of them, every frame, in their place */
	reveal?: false | ((reveals: readonly RevealState[], dt: number, kit: LiteRenderKit) => void)
	/**
	 * The colour of the indicator of where an ability will go, while aiming it: its circle and its line too. `'ability'`
	 * draws each in the colour of its own look (`AbilityLook.color`). The game's own drawing of it in code, told every
	 * frame what is aimed and where the pointer is, and nothing once nothing is: the client draws none then
	 */
	aim?: [number, number, number] | 'ability' | ((aim: AimShown | undefined, client: GameClientApi) => void)
	/** The colour of the circle a brush covers (the editor's, a game's own tool): white when left out */
	brush?: [number, number, number]
	/** The colour of the ring under what a selection box being dragged is over: a pale green when left out */
	preview?: [number, number, number]
	/**
	 * The lines of the orders queued for what is selected, drawn on the ground while Shift (the key that queues) is
	 * held: from each unit to where it goes now, then to each order waiting, a flag at each (RV87). The client's in a
	 * gold when left out; `false` none
	 */
	waypoints?: false | WaypointsLook
}

/**
 * An ability being aimed, or looked at in the panel, for a game that draws its aim itself (`MarksLook.aim`)
 *
 * @beta
 */
export interface AimShown extends Pick<Indicator, 'from' | 'range' | 'area' | 'pieces' | 'at' | 'clamp'> {
	/** The ability */
	ability?: string
	/** Where on the ground the player points: straight ahead of the caster for one that is only looked at, nothing where that is no ground */
	pointer: Vec2 | null
}

/**
 * How the lines of the orders queued look (`MarksLook.waypoints`)
 *
 * @beta
 */
export interface WaypointsLook {
	/** The colour of the lines and their flags, as CSS: a gold when left out */
	color?: string
}

/**
 * How an item lying on the ground looks (`GameView.units.items.looks`)
 *
 * @beta
 */
export interface ItemLook {
	/** A model: the client's chest in its place until it has loaded */
	model?: ModelDef
	/** The colour of the chest, 0 to 1 each, for an item with no model */
	color?: [number, number, number]
	/** How big it is drawn: 1 when left out */
	size?: number
	/** Nothing drawn: a game that draws items its own way (`replace.groundItems`), or one that hides some */
	hidden?: boolean
}

/**
 * What scenery of a model gives besides its model (`GameView.ground.scenery`)
 *
 * @beta
 */
export interface SceneryDef {
	/** The lights each doodad of it gives: a lamppost's lamp, a brazier's fire */
	lights?: ModelLightDef[]
	/** How what its model is made to shine glows past its edges (`ModelDef.glow`): a lamppost's glass only at night */
	glow?: ModelDef['glow']
	/**
	 * A clip of its model its doodads play over and over, by its name: a windmill's sails. A doodad's own over it
	 * (`MapDoodad.animation`); code plays others (`client.doodads.play`)
	 */
	animation?: string
	/**
	 * Its doodads merged with the scenery near them, to be drawn in one go (`GameView.world.sceneryBatching`): yes when left out,
	 * as far as it can be, but for a model of many doodads (`SceneryBatchLook.instanced`), which is copies of its mesh. Yes
	 * merges it however many: grass of a few triangles, a draw a chunk as copies. No keeps every one a copy of its mesh
	 */
	batch?: boolean
	/**
	 * How its doodads are drawn by their distance (`DetailLevel`): its full self, lighter ones, nothing past a distance. A
	 * doodad's own over it (`MapDoodad.detail`); the game's and the map's by model over it (`GameView.world.detail`)
	 */
	detail?: DetailLevel[]
}

/**
 * The game's files, as its view says them (`GameView.files`): its own folder of models, sounds and pictures, the
 * categories the editor sorts them in, what is kept in the browser between visits, the unit types loaded late, and the
 * files laid over the view's code (`layFiles`)
 *
 * @beta
 */
export interface ViewFiles {
	/**
	 * The game's own folder of files, under `public` (`'games/td'`): sounds, models and music, with an `assets.json`
	 * saying what is in it (see `Assets`). What is not in it comes from the shared folders. Only those when left out
	 */
	assets?: string
	/**
	 * The game's categories of asset files, which the editor sorts its models, pictures and sounds into (Content, Assets,
	 * Place): each with what it is called and the files it holds (`{ id: 'my-weapons', name: 'My weapons', files:
	 * ['models/blades/*'] }`). A folder is a category without being said (`models/my-weapons/axe.glb`), and a group of
	 * `@v12-engine/assets` is one; the editor keeps those it makes in the game folder's `assets.json`. See `assetCategoryOf`
	 */
	assetCategories?: AssetCategory[]
	/** Says the category of any file in code, by its id, before the declared ones: nothing leaves it to them */
	assetCategory?: AssetCategoryHook
	/**
	 * Where else a file of the game's is used, as the game knows it (a wave's icon, a mission's picture): what the editor's
	 * Assets panel lists under Used by, and takes into account before a delete. Given the file, by its path and kind
	 */
	assetUses?: (asset: { path: string; kind: AssetKind }) => { what: string; where: string }[]
	/**
	 * Keeps the game's models and sounds in the browser between visits (the Cache API), under this version: the next
	 * visit takes them from there, with nothing asked of the network. A new version (a new build: its hash, or the
	 * game's version) starts over and lets go of the one before. Fetched every visit, as the browser's own cache
	 * allows, when left out. See `KeptFiles`
	 */
	keepFiles?: string
	/**
	 * The game's files laid over what its code says, in the order they were laid (`layFiles`): what each was laid over,
	 * so that the editor lays one again as it writes it (`relayFile`) and a copy of the view knows it too. Set by
	 * `layFiles`, not by hand
	 *
	 * @beta
	 */
	laid?: readonly LaidFile[]
	/**
	 * Unit types whose models are not loaded before the game starts: big ones that come late, like a boss. The view
	 * loads them while the game runs (`kit.load`, `client.loadUnits`), or they load when one first shows up
	 */
	later?: string[]
	/**
	 * What is loaded before the game starts. `map` (when left out): the models and sounds of the unit types the game starts
	 * with and of what those make, build or turn into, the rest coming behind the game as it plays, drawn with their parts
	 * until they are there. `all`: of every unit type, as for a map with no units on it. A list: of these unit types and no
	 * more, before the game or behind it, any other as it first shows up: a cinematic's scene that brings its own cast says
	 * `[]`. `later` and `GameView.sounds.preload` say first either way
	 */
	preload?: 'map' | 'all' | readonly string[]
	/**
	 * Which of the other unit types come behind the game (`preload: 'map'`): every one when left out, which for a game of
	 * many units is all the card's room for what a map never shows. A game whose maps know their cast says it by the map's
	 * name: these, and what they make, build or turn into. Any other type is read as it first shows up; `undefined` for a
	 * map is every one
	 */
	behind?: (map: string) => readonly string[] | undefined
}

/**
 * The HUD over every unit, as the game's view says it (`GameView.units.hud`): the plates and the rules around them, the
 * defaults of every unit's, the bars, or a system of the game's own in the client's place
 *
 * @beta
 */
export interface ViewUnitHud {
	/**
	 * The HUD over every unit (see `UnitHudDef`): a plate (`UnitHudPlate`: widgets as data) or plates with rules around them,
	 * picked by who looks and the unit's state, how far, at which size, faded; or a function deciding it every frame for
	 * each unit in view (it is given the client's to start from). A type's own (`UnitLook.unitHud`)
	 * goes first, the client's when left out. `client.unitHud` changes them while the game runs
	 */
	def?: UnitHudSource
	/** The defaults of every unit's HUD where its def does not say (`within`, `fixedSize`, `fade`...): `client.unitHud.look` while the game runs */
	look?: UnitHudLook
	/** How the bars over an entity look, decided for each in view, every frame: hidden, shown, coloured, a bar of its own (see `BarsLook`) */
	bars?: BarsChooser
	/**
	 * A system of plates of the game's own, in place of the client's: made once, told every frame where every unit in view
	 * is on the screen, drawing with the overlay's canvas, the page or Babylon GUI as it likes
	 */
	system?: (kit: UnitHudKit) => UnitHudSystem
}

/**
 * The game's units as its view draws them (`GameView.units`): the looks of each type, the HUD over every unit, the ring
 * under one picked, the outline of one pointed at, its ink, blood, death and building, and the models' baking,
 * materials and sharing
 *
 * @beta
 */
export interface ViewUnits<U extends string = string> {
	/** Models of the unit types, and how they are drawn */
	looks: UnitLooks<U>
	/**
	 * How unit types whose look says nothing of `baked` (`UnitLook.baked`) are drawn: as copies of one mesh, their
	 * animations baked, past so many cells of the camera (`near`, 25 when left out; `true` is the same), a skeleton of
	 * their own nearer where they are in view or a few cells from it (out of view, a unit up close is a copy too, and
	 * takes its skeleton before it comes into view); `false` draws every such type with its own skeleton, as before. A
	 * type's own `baked` has the last word. The editor's Set up as a unit writes a type's into `looks.json`.
	 *
	 * `most` caps how many units have a skeleton of their own for being up close, the nearest the camera: past it, units
	 * in view up close are copies too, whose clips step at the bake's 30 frames a second (left out, no cap). For a game
	 * that zooms in on hundreds of units at once
	 */
	baked?: boolean | { near?: number; most?: number }
	/**
	 * Whether the copies of models with a skeleton of their own (units up close, portraits, cinematics' props) have their
	 * parts that move with one skeleton and are painted alike merged into one mesh, where the model does not say
	 * (`ModelDef.merge`, which has the last word): one draw a unit rather than one a part, in the view and every shadow
	 * pass. `true` when left out; `false` keeps every part a mesh of its own by its name, for a game whose code hides or
	 * recolours parts of a unit. The copies of a baked crowd are one mesh either way
	 */
	merge?: boolean
	/** The HUD over every unit: its plates, their defaults, the bars, or a system of the game's own (`ViewUnitHud`) */
	hud?: ViewUnitHud
	/**
	 * The colours that tell whose a thing is (`WhoseColors`): the ring under what is selected, the line round what the
	 * pointer is over, the ring and the light of what an order points at. The client's green, red and yellow when left out
	 */
	whose?: WhoseColors
	/** The ring under a selected entity, decided for each: its colour, its size, none */
	ring?: (entity: EntityView) => RingLook | undefined
	/**
	 * A selected building's rally point, as data (`RallyFlagLook`: a model, a colour, a size): none where nothing is
	 * said; `{}` the ready-made pole and cloth (`presetView` lays it in). A type's own over it (`UnitLook.rallyFlag`)
	 */
	rallyFlag?: RallyFlagLook
	/**
	 * What shows over a unit with a buff of a colour that no style draws, as data (`BuffMarkerLook`): none where nothing
	 * is said; `{}` the ready-made glow (`presetView` lays it in)
	 */
	buffMarker?: BuffMarkerLook
	/**
	 * How units are inked when the player has ink on (`client.inking`): a dark line around each model. A unit type says
	 * otherwise, or decides in code, with `UnitLook.ink`
	 */
	ink?: InkLook
	/**
	 * The outline of what the pointer is over, unit or building, drawn around its silhouette on the screen (`HoverLook`:
	 * its colour, its width in pixels): one look for all, or decided for each entity (`false` or nothing for none).
	 * When left out, a fine line in the colour of whose it is, round what can be fought, helped or selected, and round a
	 * tree or a mine while someone who gathers is selected; `false` none. `client.hoverOutline` turns it off for a player
	 */
	hover?: HoverLook | false | ((entity: EntityView) => HoverLook | false | undefined)
	/**
	 * The outline of what is selected (`OutlineLook`: a line around its silhouette on the screen, or a glow; its colour,
	 * width, pulse, whether it is seen through walls), beside or in the place of the ring under it: one look for all, or
	 * decided for each entity (`false` or nothing for none). None when left out. `kit.outline` draws one on anything in code
	 */
	select?: OutlineLook | ((entity: EntityView) => OutlineLook | false | undefined)
	/**
	 * The outline of what the pointer is over while an ability is aimed (`PlayerController.mode` of kind `ability`), in
	 * the place of `hover`: a glow on what the spell could be cast on. One look for all, or decided for the entity and the
	 * ability (`false` or nothing for none: `hover` shows then). Left out, `hover` shows while aiming as at any other time
	 */
	target?: OutlineLook | ((entity: EntityView, ability: string) => OutlineLook | false | undefined)
	/**
	 * How units fade that their enemies cannot see (`UnseenLook`): how far, how fast, the light on their edges, an effect
	 * as they go and come back. The client's own when left out; a unit type says otherwise with `UnitLook.unseen`
	 *
	 * @beta
	 */
	unseen?: UnseenLook
	/**
	 * How units are told from a detailed land: as much light on them on every map, an edge of light round them. On every
	 * model that moves, not on buildings and trees, and off while a cinematic plays, which has light of its own. Drawn as
	 * they are when left out
	 *
	 * @beta
	 */
	standOut?: StandOutLook
	/** How units bleed when the player has blood on (`client.blood`). A unit type says otherwise with `UnitLook.blood` */
	blood?: BloodLook
	/**
	 * How a hit or a death bleeds, for any entity, decided in code before its type has a say: a look, `null` for none,
	 * nothing to leave it to the type. Every hit is asked, magic too, once the game has this
	 */
	bloodFor?: (entity: EntityView, event: BloodEvent) => BloodLook | null | undefined
	/**
	 * How anything of the game dies, decided in code before its type has a say (`DeathLook`): one look for every
	 * building that burns down, a death of the game's own for a `how`. Nothing leaves it to the type (`UnitLook.death`,
	 * `onDeath`)
	 *
	 * @beta
	 */
	deathFor?: (entity: EntityView, death: DeathEvent) => DeathLook | undefined
	/**
	 * How things burn, in a game with the burning pack (`ViewBurning`): the look of every type that says nothing of its
	 * own (`UnitLook.burning`), and how many effects and lights may play at once. The client's fire when left out
	 *
	 * @beta
	 */
	burning?: ViewBurning
	/**
	 * How any building goes up, decided in code before its type has a say (`UnitLook.construction`): every building of
	 * a race rising from dust, by `entity.owner`'s race. Nothing leaves it to the type
	 *
	 * @beta
	 */
	constructionFor?: (entity: EntityView) => UnitLook['construction'] | undefined
	/**
	 * How models' materials are drawn: `standard`, lit as the client's own shapes are (what every model of the example's
	 * is made for), or `pbr`, as their makers made them (metal, roughness, normal maps), with light from around them
	 * (a default environment, made in the page, where the scene has none). By model as well (`ModelDef.materials`).
	 * `standard` when left out. A model whose file the map brought (taken in in the editor) is `pbr` unless it says
	 */
	materials?: ModelMaterials
	/** How the items lying on the ground look: by item id, and decided in code (`ViewItemLooks`) */
	items?: ViewItemLooks
}

/**
 * How the items lying on the ground look, as the game's view says it (`GameView.units.items`): by item id, and decided
 * in code before that
 *
 * @beta
 */
export interface ViewItemLooks {
	/**
	 * How each looks, by item id (`ItemLook`): a model, a colour, a size, or nothing drawn. A small chest of the client's
	 * for one not listed
	 */
	looks?: Record<string, ItemLook>
	/** How an item on the ground looks, decided in code: before `looks`, and what it gives nothing for goes to it */
	for?: (item: string) => ItemLook | undefined
}

/**
 * What the abilities and buffs look like, as the game's view says it (`GameView.fx.abilities`): their colours by id,
 * the look decided in code each time, and the styles they are drawn in
 *
 * @beta
 */
export interface ViewAbilityLooks {
	/** Colours of abilities and buffs, by id */
	looks?: AbilityLooks
	/**
	 * How an ability looks this time, decided in code from who casts it and at what level: a hero's own colours, a
	 * fireball that grows with its level. What `looks` says when it gives nothing
	 */
	for?: (ability: string, context: { caster?: EntityView; level?: number }) => AbilityLook | undefined
	/**
	 * Styles of the game's own for what abilities look like, by name (`AbilityLook.style`), beside the client's eleven
	 * (`ring`, `burst`, `missile`...): one of a client's name takes its place. Made from the render kit (`SpellContext`)
	 */
	styles?: Record<string, SpellStyleFactory>
}

/**
 * The game's effects as its view says them (`GameView.fx`): its effects by id (`fx.json` over them) and by event in
 * code, how much they may cost and how much of them is drawn, the looks of its abilities and spells, and the marks on
 * the ground
 *
 * @beta
 */
export interface ViewFx {
	/**
	 * The game's effects by name (`FxDef`): fire, a blast, a glow, each a timeline of particles, a model, a light, a
	 * mark on the ground, a sound, a shake, other effects; with knobs (`params`) that tune it without copying it. Played
	 * in code (`kit.fx.play`, `client.fx.play`), by the rules for every player (`world.fx`), and by what names them
	 * (a death, a building going up). Ready-made ones are there to take (`presetFx`). None when left out: the client
	 * plays no effect a game did not ask for
	 *
	 * @beta
	 */
	defs?: Record<string, FxDef>
	/** An effect decided in code by its name, before those of `defs`: one made for this game's settings, a mod's. Nothing leaves it to them @beta */
	for?: (id: string) => FxDef | undefined
	/**
	 * How much of the effects may be alive at once at full quality (`FxBudget`: particles, systems, lights, effects),
	 * over the client's (`FX_BUDGET`); a part of it at a lower quality. Past it, the least important and farthest go.
	 * In code: `client.fx.budget`
	 *
	 * @beta
	 */
	budget?: Partial<FxBudget>
	/**
	 * How many pictures the effects are drawn with at most, every frame of a flipbook one of them: 64 when left out,
	 * 256 at most. Each takes a third of a megabyte of the graphics card's memory; one past them is drawn as a dot
	 *
	 * @beta
	 */
	pictures?: number
	/**
	 * How many of an effect's particles there are by its distance (`FxDetail`), over the client's (`FX_DETAIL`). In code:
	 * `client.fx.detail`, and `client.fx.pick` to decide effect by effect
	 *
	 * @beta
	 */
	detail?: Partial<FxDetail>
	/** What the abilities and buffs look like: their colours, decided in code, their styles (`ViewAbilityLooks`) */
	abilities?: ViewAbilityLooks
	/** The marks on the ground for what happens: impacts, levelling up, areas revealed, the aim indicator (`MarksLook`) */
	marks?: MarksLook
}

/**
 * The ground as the game's view draws it (`GameView.ground`): the looks of its tiles and their patterns, the cliffs,
 * the ground's own look, its colours on the minimap and in pictures, the borders between tiles, the layers of cells, and
 * the doodads and scenery on it
 *
 * @beta
 */
export interface ViewGround {
	/**
	 * What the game's tiles look like, by id (`Rules.tiles`): a colour, a picture, a pattern (the client's, or the
	 * game's own in code). Nothing is laid on a tile the game says nothing of; the client's preset (`TILE_LOOKS`: grass,
	 * road, sand...) is there to take
	 */
	tiles?: Record<string, TileLook>
	/**
	 * Patterns of the game's own to make a ground's texture of in code (`PatternDef`), by id: a shade written from a
	 * noise with the parameters it declares, or pixels. The Ground editor offers them before the client's, each
	 * parameter a slider; a tile's look names one (`TileLook.pattern: 'cobbles'`) and so does a map's own ground
	 * (`MapTile.pattern.kind`)
	 */
	patterns?: Record<string, PatternDef>
	/**
	 * The models the editor offers as scenery (`MapDoodad`), by their path in `models/`. While developing, every model of
	 * the game's folder and the shared ones is offered too, and those a map brings
	 */
	doodads?: string[]
	/**
	 * The marks the game lays on its maps' ground (`MapDecal`), by id: scorches, blood, a road's ruts, runes, each a
	 * picture and how a new one is tinted and sized (`DecalLook`). The editor's Decals palette offers them; the client's
	 * ready-made ones are there to take (`presetDecals`). A map's decal names one of these, or a picture by its path
	 *
	 * @beta
	 */
	decals?: Record<string, DecalLook>
	/**
	 * What scenery (`MapDoodad`) of a model gives besides its model, by the model's path in `models/`: its lights
	 * (`SceneryDef`). Every doodad of the file gives them, placed, turned and scaled with it
	 *
	 * @beta
	 */
	scenery?: Record<string, SceneryDef>
	/**
	 * The lights a doodad gives, decided for it: by its name, where it stands, its tint. Its model's (`scenery`) when it
	 * gives back nothing; none for an empty list
	 *
	 * @beta
	 */
	sceneryLights?: (doodad: MapDoodad, declared: readonly ModelLightDef[]) => readonly ModelLightDef[] | undefined
	/**
	 * How the game's layers of cells (`Rules.cellLayers`) look, sound and behave on the screen, by id: the parts
	 * each is drawn with (`CellLayerView`), made by the game, or ready-made ones it takes: tall grass over the bushes
	 * (`foliage`), paint on the ground (`groundPaint`), and its own beside them (gases rising off blight). The client
	 * knows nothing of what a layer is; a layer with none is not drawn. Changed in code too (`client.cellLayers.set`)
	 */
	cellLayers?: Record<string, CellLayerViewFactories>
	/** What cliff faces look like: a texture, or a pattern in a colour (see `TileLook`). Rock when left out */
	cliff?: TileLook
	/**
	 * What the ground looks like where nothing is painted: a texture drawn as it is, or a pattern laid over the colours
	 * of its slope and height. Grass over them when left out
	 */
	ground?: Partial<TileLook>
	/**
	 * Textures along the borders of the game's tiles (see `MapTransition`): grass next to sand drawn with an edge of its
	 * own. A map's go over these for the same two tiles
	 */
	transitions?: MapTransition[]
	/**
	 * The colours of the ground where nothing is painted, by height and slope: lush, dry, dirt, rock, a bed under water
	 * (`GroundColors`), or a function of the slope and the height. The client's grass and rock when left out; the ground,
	 * the minimap and pictures of maps go by it
	 */
	colors?: GroundColoring
	/**
	 * The side of every texture of the ground, in pixels: the client's `TEXTURE_SIZE` (256) when left out. 512 or 1024
	 * draws files and patterns sharper close up, at 4 or 16 times the memory of the card a layer (1024: about 5.3 MB a
	 * layer with its smaller sizes) and the time to make the patterns (about 0.2 s each at 1024, in the ground's worker).
	 * A power of two from 64 to 2048. `SHARP_GROUND` is a preset of it with the ground's other sharpening
	 *
	 * @beta
	 */
	textureSize?: number
	/**
	 * Which tiles' textures are loaded with a map: `all` of the game's when left out, or those the map is painted with and,
	 * by their ids, the ones listed (`[]`: none more). For a game of many tiles with large textures, whose maps have a few
	 * each: every tile left out is a layer less on the card (`textureSize`) and less to load. List the tiles the rules paint
	 * while a game runs: another one is loaded as it is first painted, its colour alone until then
	 *
	 * @beta
	 */
	load?: 'all' | readonly string[]
	/**
	 * How deep the ground's pictures stand out as it is lit: each tile's normals tilt the ground's, from its file's normal
	 * map where there is one beside it (`<texture>_n.png`, x right and y up the picture, as most are drawn) or made from
	 * its height (`heightNormals`, the height tiles blend by: a file's lightness or its `height` picture, a pattern's
	 * `PatternDef.height`). 0 or left out: flat, and nothing more is sampled; 1 as `SHARP_GROUND` has it. It doubles the
	 * ground's samples of its tiles (a normal beside each colour) and the memory of its textures
	 *
	 * @beta
	 */
	relief?: number
	/**
	 * How the borders between two tiles run (`GroundBorders`): how far they wander from the cells, how ragged they are, and
	 * whether a border painted in steps is rounded to a line. As they always ran when left out
	 *
	 * @beta
	 */
	borders?: GroundBorders
	/**
	 * How steep a slope that is no cliff is where it begins to be drawn as a wall, and where it is one, in degrees
	 * (`GroundLooks.steep`): 55 and 70 when left out. A wall's rock is laid along its face, where a tile's picture, laid
	 * from above, is drawn out in streaks
	 *
	 * @beta
	 */
	steep?: readonly [from: number, to: number]
	/**
	 * A tint over many cells that breaks the repeats of the ground's pictures (`GroundTint`): the ground multiplied by one
	 * colour where a large, slow noise is low and another where it is high (drier and greener, the client's), patches of
	 * it `size` cells across (24). Costs a few operations a point, no sample. None when left out; `SHARP_GROUND` has the
	 * client's
	 *
	 * @beta
	 */
	tint?: GroundTint
	/**
	 * The walls of cliffs drawn shaped (`CliffShape`): each cell of a wall cut `detail` times each way (4), curved from its
	 * foot to its lip, pushed out and in by a noise halfway up (`roughness`, 0.18 of a cell), the corners of cliffs a
	 * quarter of a circle (`round`). Only what is drawn: units stand, walk and are picked on the grid's heights as before.
	 * The grid's two triangles a cell when left out; `SHARP_GROUND` has the client's (`cliffShape: {}`). It costs the
	 * vertices of the walls: `(detail + 1)²` a cell of a wall, 25 at 4 (melee's Bay: 1,120 cells of walls, 28,000 vertices;
	 * nothing of the frame that can be measured)
	 *
	 * @beta
	 */
	cliffShape?: CliffShape
	/**
	 * The game's own styles of the walls of cliffs, by id (`defineCliffStyle`): over the client's of the same id
	 * (`CLIFF_STYLES`: rough, strata, columns, boulders, eroded), offered in the Ground editor beside them
	 *
	 * @beta
	 */
	cliffStyles?: Readonly<Record<string, CliffStyleDef>>
}

/**
 * A part of the scene as a game's view says it (`GameView.world`: its glow, shadows, lights, picture...): its look as
 * data, or code given the part itself to change as it likes, which gives back what undoes what it did
 *
 * @beta
 */
export type WorldLayer<Look, Part> = Look | ((part: Part) => void | (() => void))

/**
 * The scene as the game's view draws it (`GameView.world`): its lights, glow and shadows, what is seen through, what
 * is drawn at a distance, the picture's grade, the environments and the weather, the sky and the day, how the scenery
 * is batched, the limits and the quality, and the map's rules for its looks
 *
 * @beta
 */
export interface ViewWorld {
	/**
	 * How the scenery is merged by chunks of the map, to be drawn in a few draws a chunk (`SceneryBatchLook`: on or off,
	 * how big a chunk is, how many of a model make it copies instead, how long what changed is drawn on its own). Or a
	 * function given the scenery (`SceneryView`) once, as the world is made, in a game and in the editor: its
	 * `batching`, its `batches` to decide doodad by doodad. What it gives back is called when the world goes.
	 * A model says too (`SceneryDef.batch`), and a doodad (`MapDoodad.batch`)
	 *
	 * @beta
	 */
	sceneryBatching?: WorldLayer<SceneryBatchLook, SceneryView>
	/**
	 * How much detail things are drawn with by their distance (`DetailLook`): levels for every model that says none,
	 * levels by model, nothing past a distance, code that picks thing by thing; or a function given the scene's
	 * (`WorldDetail`, `client.detail`) once, which may give back what undoes it. The map's over it (`MapEnvironment.detail`).
	 * Everything at full when left out
	 */
	detail?: WorldLayer<DetailLook, WorldDetail>
	/**
	 * How much of a frame the work done in pieces may take (`FrameBudgetLook`, or the total alone in milliseconds): the
	 * switches of level, the scenery's merging, the debris, the units' skeletons asked for, the grass laid, which draw
	 * from one budget, the first in its `order` first where there is not room for all. 6 ms all together when left out;
	 * the 📊 window shows what each took. In code: `client.frameBudget`
	 *
	 * @beta
	 */
	frameBudget?: number | FrameBudgetLook
	/**
	 * The warm-up behind the loading screen (`ViewWarm`): what is compiled and built ahead so that the frame that first
	 * draws it does not (a unit's copy as it comes up close, its shaders in every pass, a transition's pass), and how
	 * (its time, whether the loading screen waits on it). The unit types on the map, in their owners' colours, the cut's
	 * pass, 4 seconds at most, when left out; `false` for none; a function deciding by scene and map. The map's over it
	 * (`MapEnvironment.warm`). In code, at any time: `client.warm`
	 *
	 * @beta
	 */
	warm?: ViewWarm
	/**
	 * The client's caps (`ViewLimits`): lights at low quality, sounds at once, splashes, areas of weather and of mist,
	 * how often the ground paint uploads, the longest frame simulated, how often the HUD updates. Each as it has always
	 * been when left out: what a game of thousands of units, or one for weak machines, tunes. Each client its own (`client.limits`)
	 *
	 * @beta
	 */
	limits?: ViewLimits
	/**
	 * Checks of the game's own on what its maps look like (`MapRule`): the editor runs them after the engine's and the
	 * client's (`LOOK_RULES`), and shows what they say with the rest of the map's problems. A rule of what a map's world
	 * plays like is the game's module's (`MapEditorDef.check`)
	 *
	 * @beta
	 */
	mapRules?: readonly MapRule[]
	/**
	 * Lights of the game's own, besides the sun and the sky (`WorldLamps.add`: a lamp, a torch, a glowing rune): called
	 * once, as the world is made, in a game and in the editor. What it gives back is called when the world goes
	 *
	 * @beta
	 */
	lights?: WorldLayer<never, WorldLamps>
	/**
	 * How what is emissive glows past its edges: how bright by day and at night, how far (`MapGlow`), before a map's
	 * own (`MapEnvironment.glow`); or a function given the world's glow once (`LiteGlow`), as the world is made, in a
	 * game and in the editor. What it gives back is called when the world goes
	 *
	 * @beta
	 */
	glow?: WorldLayer<MapGlow, LiteGlow>
	/**
	 * Which things cast the sun's shadow: small things (`small`, in cells) farther from the camera than `near` do not, as
	 * a shadow a few pixels across is not seen and costs a draw; `cull: false` draws every shadow. Before a map's own
	 * (`MapEnvironment.shadows`)
	 *
	 * @beta
	 */
	shadows?: MapShadows
	/**
	 * Trees and scenery seen through where they hide units (`SeeThroughLook`): for whose units (the player's own, those
	 * selected, allies', all, or code), faded or a hole cut round each unit, how much is left, how fast, and which kinds
	 * of thing (trees, doodads, buildings). Nothing is seen through when left out (nor `false`), unless the map says
	 * (`MapEnvironment.seeThrough`, over the game's); `{}` turns it on as it comes. In code: `client.seeThrough`
	 *
	 * @beta
	 */
	seeThrough?: SeeThroughLook | false
	/**
	 * How the picture is finished after the world is drawn: tone, exposure, contrast, colours, a grade, bloom, a
	 * vignette, sharpening, by day and at night (`MapPicture`), before a map's own (`MapEnvironment.picture`); or a
	 * function given the world's picture once (`LitePicture`), as the world is made, in a game and in the editor (its
	 * `look`, its `adjust`). What it gives back is called when the world goes. Nothing is done to the picture when left out
	 *
	 * @beta
	 */
	picture?: WorldLayer<MapPicture, LitePicture>
	/**
	 * Passes of the game's own over the picture (`PicturePassDef`: an outline, a pixelation, a painterly filter, in WGSL),
	 * each before one of the client's passes (`before`: `taa`, `tone`,
	 * `screen` when left out, `end`) and in its `order` there: drawn in every scene of the world, in a game and in the
	 * editor's view, once each one's shader is ready. In code, `client.picture.addPass` adds one while the game runs
	 *
	 * @beta
	 */
	passes?: readonly PicturePassDef[]
	/**
	 * Land that dies (`WitherLook`): the layer of the game's cells that says how dead each is, and how it looks: the ground
	 * it turns to, in veins ahead of the rest, the leaves and the grass going, the mist over it. Nothing dies when left out
	 *
	 * @beta
	 */
	wither?: WitherLook
	/**
	 * What the scenery is made of, seen from close (`SurfacesLook`): pictures that repeat (sawn wood, laid stones, thatch),
	 * by name, laid over every model whose file says what of it is of which (`_SURFACE`, a guide has how), its colours and
	 * its relief. One set for all the models of a game: a wall keeps its joints and its grain at a film's distance, and each
	 * model's own picture may be small. A sample more a pixel of what is laid over, and 1.4 MB a picture on the card.
	 * Nothing is laid over anything, and nothing made, when left out
	 *
	 * @beta
	 */
	surfaces?: SurfacesLook
	/** What every map of the game looks like where the map does not say: its sky, mist, water, light, weather */
	environment?: MapEnvironment
	/**
	 * Looks by name for the game's maps to start from (`winter`, `swamp`, `dusk`): the map editor's Look panel puts one on
	 * a map (`editor.applyEnvironment`), a scene plays a map with one (`gameScene({ environment: 'dusk' })`), the rules
	 * change to one (`world.setEnvironment(view.world.environments.storm, { over: 20 })`). Each replaces the parts of a look
	 * (`LOOK_FIELDS`) and keeps the map's own sounds, grounds and cliffs. The client has none of its own
	 */
	environments?: Record<string, MapEnvironment>
	/**
	 * The weather of the game, by kind (`MapWeather.kind`): nothing falls of a kind not here (`presetWeather()` is the
	 * ready-made rain and snow). What falls as particles (`WeatherLook`), or the game's own
	 * in code (`LiteWeatherFactory`: ash, fireflies, a sandstorm with its thunder). Rain and snow are the client's, which a
	 * game's of the same kind stands in the place of. The editor offers every kind
	 */
	weather?: Record<string, WeatherLook | LiteWeatherFactory>
	/**
	 * The sky's and the mist's colours by the hour, where a map says nothing of them: the client's preset
	 * (`DAYLIGHT_COLORS`: blue by day, dark at night, warm at dawn and dusk) or the game's own. None when left out: the sky
	 * and the mist are the same at any hour
	 */
	daylight?: DaylightLook
	/** A sky of the game's own, in code, in the place of the client's dome of clouds: a skybox, two moons */
	sky?: LiteSkyFactory
	/**
	 * How much drawing asks of the device: what it changes of the presets, the preset for a first run from the device,
	 * the frame budget, whether a slow game goes lower by itself, and the GPU asked for. In code: `client.quality`
	 */
	quality?: QualityLook
	/**
	 * The camera: how steeply and how far it looks, how far it may zoom, where on the map the player may look
	 * (`bounds`), which way the view rests (`yaw`) and whether it may be turned. `client.camera` changes it while the game runs
	 * (`panTo`, `lock`, `free`, `setLimits`), `client.follow(id, { offset, smoothing })` keeps it on an entity, and the rules
	 * say something of one player's with `cameraFor`
	 */
	camera?: RtsCameraOptions
	/**
	 * The light of the scene, as data or decided from the hour and the report every frame: a storm, a lair. Over the
	 * day's light. `client.setLighting` changes it while the game runs
	 */
	lighting?: Lighting
	/** How bright the fog of war is drawn: what was seen once, and what never was */
	fog?: FogBrightness
}

/**
 * The colours that tell whose a thing is (`GameView.units.whose`): each the client's where left out
 *
 * @beta
 */
export interface WhoseColors {
	/** One's own and one's allies': green */
	own?: Rgb
	/** An enemy's, and what is attacked: red */
	enemy?: Rgb
	/** What is nobody's: yellow */
	neutral?: Rgb
}

/**
 * The mark on the ground where an order was given (`GameView.pings.mark`): what is left out is the client's
 *
 * @beta
 */
export interface OrderMarkLook {
	/** What closes on the point: four arrows (`arrows`), a ring (`ring`), or both when left out */
	style?: 'arrows' | 'ring' | 'both'
	/** How large it is, 1 the client's: about a cell and a half across as it settles */
	size?: number
	/** Seconds from the click until it is gone: 0.5 when left out */
	lasts?: number
}

/**
 * How what an order points at is shown (`GameView.pings.target`): what is left out is the client's
 *
 * @beta
 */
export interface OrderTargetLook {
	/** The line round its silhouette: a bold dark ink when left out. `false` none */
	outline?: OutlineLook | false
	/** How strongly it lights up in the colour of whose it is (`GameView.units.whose`) as it is clicked, 0 to 1, fading: 0.32 when left out, 0 not at all */
	light?: number
	/** The ring pulsing on the ground round it, in the same colour: `false` none */
	ring?: boolean
	/** Seconds from the click until it is gone: 0.6 when left out */
	lasts?: number
}

/**
 * The pings as the game's view says them (`GameView.pings`): the kinds a player puts on the map for the others, the
 * wheel they are picked from, and the colours of the marks where units are sent
 *
 * @beta
 */
export interface ViewPings {
	/** Colours of the marks where the player sends units, by what they were sent to do */
	orderColors?: Partial<Record<PingMode, Rgb>>
	/**
	 * The one mark where the player sends units on the ground (`OrderMarkLook`): arrows and a ring that close on the
	 * point and are gone in half a second, in the order's colour. The client's when left out; `false` none
	 */
	mark?: OrderMarkLook | false
	/**
	 * How what an order points at answers, a unit, a building, a tree (`OrderTargetLook`): inked round its silhouette, lit
	 * up, a ring pulsing under it, for half a second. The client's when left out; `false` none, the ground's `mark` in its place
	 */
	target?: OrderTargetLook | false
	/**
	 * The pings a player sends (indicators-plan P1): each kind a def of what it says, how it looks and sounds, who hears
	 * it and where it is on the wheel (`PingDef`). The engine lets only the kinds its rules name go
	 * (`RuleSettings.talk.pings.kinds: pingKindsOf(pings)`). `presetPings()` is a ready-made set; `client.pings` changes them while
	 * the game plays and sends one in code
	 */
	kinds?: readonly PingDef[]
	/**
	 * The wheel of pings (indicators-plan P2, the `ping.wheel` action, Ctrl and the left button): its size, dead zone,
	 * labels, slots, what a release in the middle does, and how it is drawn (by the HUD, on the overlay canvas, or the
	 * game's own). `client.pingWheel` opens and aims it in code
	 */
	wheel?: PingWheelLook
}

/**
 * The game's cinematics as its view says them (`GameView.cinematics`): each by id, the lanes, transitions between shots
 * and eases of the game's own, the screen's frame, the speakers and their recorded lines, and how the dialog and its
 * choices look
 *
 * @beta
 */
export interface ViewCinematics {
	/**
	 * The game's cinematics, by id: each as data made in the editor (`CinematicDef`, its `cinematics/<id>.json`), as a
	 * script (`Cinematic`), or both with how it is played (`CinematicEntry`: `{ def, play, back: true }`). The rules
	 * play them (`playCinematic`, or `cinematic` in a sequence), at the moment of the game they are about; the view
	 * plays them too (`client.play('td.intro')`), or plays one it makes then (`kit.play(cinematic)`)
	 */
	defs?: Record<string, CinematicEntry>
	/**
	 * Lanes of the game's own for its cinematics (`LaneDef`: how a kind of item is read, played and drawn in the
	 * editor), beside the client's camera, dialog, units and the rest; one of a built-in's kind takes its place
	 */
	lanes?: AnyLane[]
	/**
	 * Transitions of the game's own between the shots of its cinematics (`TransitionDef`: a mask of its own in WGSL),
	 * beside the client's (cut, fade, dissolve, wipe, iris, push, slide, blur, zoom, flash); one of a client's id
	 * takes its place. (`transitions` is the ground's: the borders between its tiles)
	 */
	transitions?: TransitionDef[]
	/**
	 * Eases of the game's own for its cinematics, by the name a key or a shot names them (`"ease": "bounce"`), beside
	 * the client's (`linear`, `inOutQuad`...); one of a client's name takes its place. See `EaseRegistry`
	 */
	eases?: Record<string, Ease>
	/**
	 * The screen's frame as the renderer draws it for a cinematic: its look (`look`: the bars' colour and edge, the
	 * fade's colour, the share `letterbox: true` bars take)
	 */
	screen?: { look?: ScreenLook }
	/** Who speaks in the game's dialog, by the speaker ids its rules use (see `world.dialog`): their name and portrait */
	speakers?: Record<string, SpeakerLook>
	/**
	 * How the dialog box looks: where it is, how wide, the portrait and the name, a typewriter's pace, subtitles, how
	 * many lines are kept; or a box of the game's own (`component`, `mount`). See `DialogLook`
	 *
	 * @beta
	 */
	dialog?: DialogLook
	/**
	 * How a cinematic's choice menu looks (C3, `ChoiceLook`): where, how wide, or a menu of the game's own in the
	 * client's place (`component`, `mount`); the whole part is the game's too (`hud.widgets: [{ id: 'choice', component }]`)
	 */
	choice?: ChoiceLook
	/** Recorded lines of dialog, by the key of their words: a sound that is played on the voice bus as the line shows */
	voices?: Record<string, string>
}

/**
 * What the player does, as the game's view takes it (`GameView.input`): the keys and the actions on them, how units
 * are selected and what follows a selection, what a press of a button, a key and a right click do, the commands
 * before they are sent, the keys locked, the cursor, and how a building is put down
 *
 * @beta
 */
export interface ViewInput {
	/**
	 * What is shown where a building is about to be put down: the client's (the building's own model, see-through, in
	 * the colour of whether it fits, over its cells) in the look given here (`PlacementLook`)
	 */
	placement?: PlacementLook
	/**
	 * Steps in when a button of the card is pressed, by mouse or key, before it does anything: a tutorial that waits for
	 * one button, a confirmation. True when it is the game's to handle: the button then does nothing of its own
	 */
	onPress?: (button: CommandButton, context: PressContext) => boolean | void
	/**
	 * A key pressed, before any key of the client's does anything. True when it is the game's: the client then does
	 * nothing with it. A key the player can put elsewhere is an action (`keys.actions`), not this
	 */
	onKey?: (event: KeyboardEvent, client: GameClientApi) => boolean | void
	/**
	 * Whether, in full screen, the keys the game uses are asked of the browser (Esc, the F keys, Ctrl with a digit), so
	 * that they are the game's and not the browser's. Yes when left out. In code: `client.keyboardLock.enabled`
	 */
	lockKeys?: boolean
	/**
	 * Every command the player's hands send, before it goes: the same, another, several, or `null` for none. A tutorial
	 * that allows only what it teaches, a confirmation, orders that fan out
	 */
	beforeSend?: (command: PlayerCommand, client: GameClientApi) => PlayerCommand | PlayerCommand[] | null | undefined
	/**
	 * A right-click on the map with something selected, before the smart order goes. True when it is the game's to
	 * handle; `{ ping }` lets the smart order go, marked as the game says (`null` for no mark)
	 */
	onRightClick?: (click: ClickContext) => boolean | void | { ping: PingMode | null }
	/**
	 * Whether an order to bare ground, its button held and dragged, turns the way the group will face, with a ring shown
	 * where each unit would stand. Without it the order goes as the button is pressed, however it is dragged. Yes when left out
	 */
	dragToFace?: boolean
	/** How the player selects: what a box takes, what a double-click adds, the order, which one the card is about, how many at most */
	selection?: SelectionRules
	/** Told whenever what is selected changes */
	selectionChanged?: (ids: readonly number[], client: GameClientApi) => void
	/**
	 * The keys: those of a hero's abilities and spells and of the shop, and what the game says of the actions the keys
	 * and the pointer's buttons do (`keys.actions`: its own, the client's it leaves out or changes). In code: `client.keys`
	 */
	keys?: KeySettings
	/** How the game is played by a controller: by a cursor the left stick moves, or a way of its own. In code: `client.pad` */
	pad?: PadPlay
	/**
	 * The pointer over the view, as a CSS cursor (`'crosshair'`, `'url(sword.png) 4 4, auto'`), from what a click is
	 * about to do and what the pointer is over. The client's when nothing
	 */
	cursor?: (mode: Mode, hovered: EntityView | undefined) => string | undefined
}

/**
 * The shop window's ways (`ViewHud.shop`): each on when left out
 *
 * @beta
 */
export interface ShopWindowOptions {
	/**
	 * Whether the window opens with a row of what suits the hero (items whose `suits` name its callings, the strongest
	 * first) and offers a filter for them
	 */
	recommend?: boolean
	/** Whether the tags marked as filters (`TagDef.filter`) and the callings are offered as chips to narrow the wares by */
	filters?: boolean
	/** Whether typing a letter while the window is open goes into its search (the keys that open and close it still do) */
	typeToSearch?: boolean
	/** How many of what suits the hero the window recommends at most: 8 when left out */
	recommended?: number
}

/**
 * The HUD as the game's view draws it (`GameView.hud`): its parts, its theme, scale and layout, the command card and
 * its buttons, the icons, the resources and status lines, the actions and messages, the selection's stats and words,
 * the minimap, the debug panel, the score, the end of the game, the menu and the settings, and the overlays
 *
 * @beta
 */
export interface ViewHud<R extends string = string, M extends string = string> {
	/**
	 * The HUD's parts as the game has them (see `HudWidgetDef`): its own, each in a place of the HUD's layout
	 * (`HudPlace`) among the client's, by `order`; and the client's own changed by their id (`HudWidget`): another
	 * place or order, shown only `when` the game says, or drawn by the game in their place (a component given the
	 * client's part to wrap, or an element). `client.hud.widgets` adds and takes away parts while the game runs
	 */
	widgets?: HudWidgetDef[]
	/** The HUD's parts left out, by their id (`HudWidget`): `client.hud.hide` hides and shows them while the game runs */
	hide?: string[]
	/**
	 * What the game describes for the HUD of its own (`HudModelSlots`: a slot it declares, read by a part of its own
	 * with `client.ui.slot(name)`), or in the place of a pack's: over `packs`' describers. `client.hud.describe` in code
	 */
	describe?: HudDescribers
	/**
	 * What the top bar says the game is: words, a name with a line under it, or worked out as the game goes (asked
	 * every frame, so cheap). The name of where it is played when left out; `client.hud.setTitle` in code @beta
	 */
	title?: string | HudTitle | null | ((client: GameClientApi) => string | HudTitle | null)
	/** How entities show on the minimap, and what the game draws on it (see `MinimapLook`). `client.minimapPing` marks a spot */
	minimap?: MinimapLook
	/**
	 * The debug panel, where the player may use the debug tools (`debug: true`): whether it is up as the game starts
	 * (its button and its key open it otherwise), and what it leaves out (see `DebugPanelLook`). `client.hud.showDebug`
	 * opens and closes it while the game runs
	 */
	debug?: DebugPanelLook
	/**
	 * The look of the interface while the game is on: a theme by name (`'moonlight'`, or one added with
	 * `registerTheme`), values over the engine's (`classicTheme`: `{ accent: '#7fe07a', radius: '6px' }`), or values worked out from it.
	 * Code changes it while the game runs with `client.theme`. The engine's when left out
	 */
	theme?: ThemeSpec
	/**
	 * How much the HUD is scaled for a screen of a size: it is laid out for 1600 by 900 and scaled to fit, between 0.7
	 * and 1.4, when left out. The player's own size goes over it (`client.hud.setScale`)
	 */
	scale?: number | ((screen: { width: number; height: number }) => number)
	/**
	 * What the player may do with each section of the HUD (its parts by `HudWidget`, its panels by id) and where each
	 * starts: by id, or worked out in code. Everything moves, scales and folds when left out (see `client.layout`)
	 */
	/**
	 * What the player can set, as the game wants it: settings of its own, the client's it leaves out, and what it
	 * changes of them (`GameSettings`). Read and set in code with `client.settings`
	 */
	settings?: GameSettings
	/**
	 * The pause menu, which Esc opens: lines of the game's own, whether the client's are there, whether Esc opens it
	 * (`MenuLook`). In code: `client.menu`. All of it the game's own: the HUD's part `menu` (`hud.widgets`)
	 */
	menu?: MenuLook
	/** The HUD's layout: where its sections sit and how they are sized (`LayoutSpec`) */
	layout?: LayoutSpec
	/** Pictures of abilities, items and heroes for the HUD */
	icons?: IconSet
	/** How the game's resources look, by resource id. A plain chip in a color of the client when left out */
	resources?: Keyed<R, ResourceLook>
	/** Lines of the game's own for the HUD, made from what the game reports (`Rules.report`): the wave, a score */
	status?: (report: Record<string, unknown>) => StatusLine[]
	/** Buttons of the game's own on the HUD, each sending one of its commands, like "Next wave" */
	actions?: ViewAction[]
	/**
	 * Words for the game's own messages, by key, and other words for the engine's (see `engineWords`):
	 * a game with farms says what supply is
	 */
	messages?: string extends M ? Record<string, MessageWords> : KeyedAll<M, MessageWords> & Keyed<keyof EngineMessages, MessageWords>
	/** Where the buttons of the command card go, and their keys, by command. The client's layout for those left out */
	card?: Partial<Record<CardCommand, CardPlace>>
	/**
	 * How many columns and rows the command card has: 4 by 3 when left out. A place on it (`CardPlace.slot`) is counted
	 * along its rows; the client's own places are a 4 by 3 card's, and one a smaller card has no slot for goes to a free
	 * one. A unit's abilities go on its last row. In code: `client.cardSize`
	 */
	cardSize?: CardSize
	/** The places of the HUD's layout where they are not the client's (`HudPlaces`): a taller bottom bar, a wider minimap */
	places?: Partial<HudPlaces>
	/**
	 * How the HUD's console is laid out (`HudConsole`): one console centred at the bottom, as classic RTS games have it, with
	 * no bar across the top or the bottom (`'centered'`, when left out), or the minimap and the card in the corners on a
	 * band across the bottom under a bar across the top (`'corners'`). In code: `client.hud.setConsole`
	 */
	console?: HudConsole
	/**
	 * The faces the HUD's portrait box shows (`HudPortraits`: the selection's sheet, the group's panel, the hero's panel):
	 * the unit itself, live, as a classic RTS has it (`'live'`, when left out): its model playing its idle (its parts,
	 * where its type has no model), framed as its look's `portrait` says, its picture while the model loads or where it
	 * has neither, and a line's speaker talking in its place while the line is said (`DialogLook.portraitIn`); or the unit
	 * type's picture (`'picture'`). In code: `client.hud.setPortraits`
	 */
	portraits?: HudPortraits
	/**
	 * Buttons of the game's own on the command card, for what it is about right now: "Sell", "Load all", a menu of its
	 * own (`opens`, and `menu` on the buttons in it). Asked whenever the card is put together, ten times a second
	 */
	cardButtons?: (context: CardContext) => GameButton[]
	/** The card as the game wants it, from the buttons the client and `cardButtons` made: hide, rename, disable, move them */
	editCard?: (buttons: CommandButton[], context: CardContext) => CommandButton[]
	/**
	 * The end of a game: what it says under Victory or Defeat (the words of a melee game when left out), buttons of the
	 * game's own (Next mission) next to or instead of the client's, or a screen of its own (`mount`)
	 */
	outcome?: OutcomeLook
	/**
	 * How the score is shown (`ScoreLook`): what the end of the game does with it, the menu's line, labels, formats, the
	 * graph's stats. What is counted is the rules' (`RuleSettings.score`); `client.score.look` changes it while the game runs
	 *
	 * @beta
	 */
	score?: ScoreLook
	/**
	 * What floats over the game, as the game draws it: the box of a tooltip, a toast, a dialog, a menu, each a
	 * component or an element of its own (`OverlayLooks`). The kit's where one is left out
	 */
	overlays?: OverlayLooks
	/**
	 * The parts of the HUD nothing is seen through (`HudCover`): what the world would draw behind them is left out, which
	 * makes every frame cheaper for the graphics card by as much of the screen as they take. None when left out
	 *
	 * @beta
	 */
	covers?: readonly HudCover[]
	/**
	 * The sounds of the HUD's menus as they move (UX1), by the names of the game's sounds (`sounds.json`, `client.sounds`),
	 * heard on the `interface` bus: `open` and `close` as the pause menu does, `hover` as the pointer comes onto one of its
	 * buttons or the end of the game's, `press` as one is pressed. What a game's own Solid panel plays with `useUiSound`.
	 * Silent when left out
	 */
	sounds?: UiSounds
	/**
	 * Whether the hero panel lists the hero's summons (`summoned`): small icons with the time they have left, a click
	 * selects one. Shown when left out; `false` for a game that draws them its own way
	 *
	 * @beta
	 */
	summons?: boolean
	/** The stats the selection panel shows of an entity, from the client's lines: others, more, fewer, in another order */
	stats?: (entity: EntityView, lines: StatLine[]) => StatLine[]
	/**
	 * What an entity is doing, in a few words, for the selection panel and the hero panel: worked out in code, over the
	 * HUD's words (`words`). Those where it gives nothing
	 */
	activity?: (entity: EntityView) => string | undefined
	/** The HUD's words the game changes (`HudWords`: what a unit is doing, under the selection), over the client's (`HUD_WORDS`) and the packs' */
	words?: HudWordsChange
	/**
	 * What each kind of event floats over the world, as the HUD draws it (indicators-plan F3): by kind (`damage`, `damageTaken`, `crit`,
	 * `heal`, `miss`, `xp`, `mana`, `bounty`, `levelUp`, `buff`, `deny`, `resource`, `sleep`, a game event's id), a
	 * def or a function of what is floated that decides for each; null, or a kind left out, floats nothing. Nothing
	 * floats where it says nothing: the ready-made defs for every kind are `presetFloats()`. `client.floats` puts up
	 * words in code and changes a kind while the game plays
	 */
	floats?: FloatSet
	/**
	 * Whether and how something of the player's under attack where they are not looking is told (see `Alert`): its
	 * words, sound and colour on the minimap over the client's, or null for no alert. The client's when left out
	 */
	alertFor?: (alert: Alert) => AlertLook | null | undefined
	/** How long alerts keep quiet near the same place, in seconds, and how near that is, in cells: 20 and 20 when left out */
	alertTiming?: { seconds?: number; cells?: number }
	/**
	 * The tooltip of an ability, as the HUD is about to show it (see `AbilityTip`): changed and given back (another
	 * line, other words), or something built for it to show instead, or nothing to show it as it is
	 */
	abilityTip?: (tip: AbilityTip, caster: EntityView, client: GameClientApi) => AbilityTip | Node | void
	/** What a line of chat shows as: other words (a filter), or null for none. As it was said when left out */
	chatFor?: (line: { player: PlayerId; name: string; text: string; to: ChatAudience }) => string | null | undefined
	/** The stats the panel of a hero shows, in order. The ones it has anything of, when left out */
	heroStats?: StatKey[]
	/** The tiers of the shop, in order, with their headings: the game's own tiers of items. The client's when left out */
	shopTiers?: [tier: string, heading: string][]
	/** The shop window's ways (`ShopWindowOptions`): what it recommends, its filters, typing to search. All on when left out @beta */
	shop?: ShopWindowOptions
	/** Every message in the middle of the screen before it shows: other words, or `null` for none */
	onMessage?: (text: string, kind: 'info' | 'error' | 'hint') => string | null | undefined
}

/**
 * How a race looks to the player who plays it (`GameView.races`): nothing of it reaches the simulation
 *
 * @beta
 */
export interface RaceLook {
	/** The HUD's theme while the player plays it: one by name (`registerTheme`), or values over the game's (`ThemeSpec`) */
	theme?: ThemeSpec
	/** The music while the player plays it, tracks in turn, in place of the game's (a map's own goes over it) */
	music?: string[]
	/** Its picture, by an icon's name or a URL: for a part of the game's that shows the race played (`client.raceLook`) */
	icon?: string
	/** Words of its own, over the game's (`ViewHud.messages`) for a player of the race: what builds its supply */
	messages?: Record<string, MessageWords>
}

/**
 * How a game looks and sounds, grouped by what is drawn (units, ground, world, fx, pings, HUD); the client side of a game module
 *
 * @public
 */
export interface GameView<U extends string = string, R extends string = string, M extends string = string> {
	/** The game's files: its folder, the categories of its assets, what is kept between visits and what loads late (`ViewFiles`) */
	files?: ViewFiles
	/** The cinematics: the game's by id, its own lanes, transitions and eases, the screen's frame, who speaks and how, the dialog and its choices (`ViewCinematics`) */
	cinematics?: ViewCinematics
	/** The units: their looks (`looks`), the HUD over them, their ring, outline, ink, blood, deaths and building, the models' materials (`ViewUnits`) */
	units: ViewUnits<U>
	/** The ground: its tiles, patterns, cliffs, colours, borders and layers, and the scenery on it (`ViewGround`) */
	ground?: ViewGround
	/** The world as it is drawn: its camera, light, glow, shadows, fog of war, sky, weather and environments, what is drawn at a distance, the picture, the quality and its limits (`ViewWorld`) */
	world?: ViewWorld
	/** The effects: the game's own by id and in code, what they may cost, how much of them is drawn, the abilities' looks, the marks on the ground (`ViewFx`) */
	fx?: ViewFx
	/** The pings: the kinds a player puts on the map, the wheel they are picked from, the colours of order marks (`ViewPings`) */
	pings?: ViewPings
	/** The HUD: its parts, theme, layout and command card, the icons, resources, status and messages, the selection's stats, the minimap, the score, the end, the menu and the settings (`ViewHud`) */
	hud?: ViewHud<R, M>
	/**
	 * How each race of the game looks to the player who plays it (`RaceLook`, campaign plan RC5), by race id: the HUD's
	 * theme, the music, an icon, words of its own. The client puts on the look of the race of the player it draws for,
	 * as the session says it, and again when it changes (a random race settled)
	 */
	races?: Record<string, RaceLook>
	/**
	 * The languages the game is played in (campaign plan LO1), by id, the first the one it is written in: a table of
	 * words each (`MessagesFile`), or what fetches one as it is chosen (`() => import('./he.json')`). The setting
	 * `language` chooses one, the browser's where the game has it; a key, a message or a name is said in it, in the
	 * first where it has none, as the view and the client have it where neither has. In code: `client.words`
	 */
	languages?: Languages
	/**
	 * What a player can earn in the game (`defineAchievements`, campaign plan SH3): checked on their screen as an
	 * objective changes and as the game ends, kept in their profile in this browser (`browserProfile`), told over the
	 * game as each is earned
	 */
	achievements?: readonly AchievementDef[]
	/**
	 * Renderers of the game's own: something it draws that the client does not, like the road of a tower defense
	 * lit up, or a marker over the unit that holds a flag. Each is made once, from the client's render kit, and is
	 * told every snapshot (`sync`) and drawn every frame (`frame`), after the client's own
	 */
	renderers?: RendererFactory[]
	/**
	 * Phases of the frame of the game's own (`GameFramePhase`), among the client's (`CLIENT_PHASES`): a pass over the
	 * picture after `render` (banners of its own, a minimap of its own), something moved before the `camera` does. Each
	 * is run every frame with the frame (`dt`, `alpha`) and the client; one that throws is skipped from then on, as the
	 * rest of the view that runs in the frame. `client.frame.add` is the same, in code
	 */
	framePhases?: GameFramePhase[]
	/**
	 * The client's own renderers, by name, in the place of which the game draws its own, or nothing (null): units and
	 * buildings (`units`), trees, mines and what stands still (`statics`), the rings under what is selected (`rings`),
	 * the marks on the ground (`marks`), shots (`projectiles`), items on the ground (`groundItems`), blood (`blood`),
	 * damaged looks and hit reactions (`damage`), what burns (`burning`). One in the place of the first four provides its service
	 * (`kit.provide(UNITS, …)`, `STATICS`, `RINGS`, `MARKS`), which the client and the others ask; one taken away leaves
	 * them unasked, and what the game asks of it (`kit.model`, `kit.ring`) says nothing provides it. One that replaces
	 * `groundItems` sets `metadata.itemId` on what it draws, for the pointer to pick the item up
	 */
	replace?: Partial<Record<CoreRenderer, RendererFactory | null>>
	/** The player's hands: the keys, the selection, what a press, a key and a right click do, the commands before they go, the cursor, putting a building down (`ViewInput`) */
	input?: ViewInput
	/**
	 * How the view reacts to the game's own events that come to the screen (see `defineEvent` and its `replicate`):
	 * listeners in code (`viewListener(event, run)`: a sound, the camera, a panel), or by event id, declared (`{
	 * 'mine.exploded': { fx: 'explosion', sound: 'boom' } }`, `EventLook`: an effect where the event says, a sound, a
	 * shake) or in code. Renderers get them too, in `changes.events` (see `isGameEvent`). `boundsChanged` by that id hears
	 * what the view is held in changing (`BoundsChanged`); `client.on` hears any of them from code
	 */
	on?: ViewListeners
	/**
	 * The game's cinematic tracks by name, made on the editor's timeline (its `tracks.json`): played in a cinematic by
	 * `cut.track('name')`
	 *
	 * @deprecated A track is a cinematic of three lanes: put each in `cinematics` as data (`readCinematic`,
	 * `cinematicsFrom`), played by `cut.play(id)` or on its own
	 */
	tracks?: TracksFile
	/** What things sound like, and how each sound is played (`SoundSet`, its `defs`). Silent without */
	sounds?: SoundSet
	/**
	 * How hits feel on the screen (`FeelLook`): the struck flashes and flinches, the attacker and the struck pause a few
	 * frames on a critical strike or a kill, a streak behind a melee swing, a shake and a sound for what is big. On by
	 * default, each piece with its own values or off (`false` all of it), and a hook for the game's own (`on`). View only
	 *
	 * @beta
	 */
	feel?: FeelLook | false
	/**
	 * Told each time the page goes out of sight (its tab behind another) and back: a game played in the page holds
	 * meanwhile, one on a server goes on. In code: `client.onHidden`
	 */
	onHidden?: (hidden: boolean, client: GameClientApi) => void
	/**
	 * What the view opts into, as its rules do (`Rules.packs`): the heroes' (`heroesViewPack()`, the hero's panel,
	 * the heroes' portraits, the shop) or a game's own (`ViewPack`). A game without one computes and draws none of it
	 */
	packs?: ViewPack[]
}

/**
 * What someone who speaks looks like in the dialog box
 *
 * @beta
 */
export interface SpeakerLook {
	/** The speaker's name as shown in the dialog box */
	name: string
	/**
	 * A picture: the address of an image file, or someone's face (`PortraitSpec`): a unit on the map (`{ unit: 'hero' }`),
	 * a unit type for someone not on it (`{ type: 'giant' }`), a model of their own (`{ model: 'herald.glb' }`), talking
	 * as they speak. Their initial on their color when left out
	 */
	portrait?: PortraitRef
	/** CSS color of the name, and of the initial without a portrait */
	color?: string
	/** What they sound like saying a line that has no recording of its own (`GameView.cinematics.voices`): a sound's name */
	voice?: string
}

/**
 * The commands that have a place of their own on the command card
 *
 * @beta
 */
export type CardCommand =
	| 'move'
	| 'stop'
	| 'hold'
	| 'attack'
	| 'attackGround'
	| 'patrol'
	| 'follow'
	| 'repair'
	| 'harvest'
	| 'return'
	| 'build-menu'
	| 'skills-menu'
	| 'upgrade-building'
	| 'revive'
	| 'rally'
	| 'shop'
	| 'unload'
	| 'cancel'

/**
 * What the faces of the HUD's portrait box are (`GameView.hud.portraits`): the unit live, its model on the portraits'
 * stage (`client.portraits`, `UnitLook.portrait`: the default), or the type's picture (`IconSet.portraits`,
 * `IconSet.units`)
 *
 * @beta
 */
export type HudPortraits = 'live' | 'picture'

/**
 * How big the command card is (`GameView.hud.cardSize`)
 *
 * @beta
 */
export interface CardSize {
	/** How many buttons wide the command card is */
	columns: number
	/** How many buttons tall the command card is */
	rows: number
}

/**
 * A place on the command card: 0..11, left to right and top to bottom, and the key that presses it ('' for none)
 *
 * @beta
 */
export interface CardPlace {
	/** The card's place, 0..11, counted left to right and top to bottom */
	slot: number
	/** The key that presses that place; an empty string for none */
	hotkey: string
}

/** What the command card is about, for the game's functions on it */
export interface CardContext {
	/** What the card is about: the first selected, or of the type picked with Tab */
	primary?: EntityView
	selected: EntityView[]
	/** The menu of the card that is open: `root`, `build`, `skills`, or one of the game's */
	menu: string
	mode: Mode
	state: GameState
}

/** A button pressed (`GameView.input.onPress`, `GameButton.onPress`) */
export interface PressContext extends CardContext {
	client: GameClientApi
	/** Whether it was pressed with Shift: queued */
	queue: boolean
}

/** A right-click on the map (`GameView.input.onRightClick`) */
export interface ClickContext {
	point: Vec2
	/** What was clicked on, if anything */
	target?: EntityView
	selected: EntityView[]
	queue: boolean
	client: GameClientApi
}

/** A button of the game's own on the command card (`GameView.hud.cardButtons`) */
export interface GameButton {
	/** Unique among the game's buttons. On the card it is `game:<id>` */
	id: string
	label: string
	description?: string
	icon?: string
	hotkey?: string
	/** 0..11, left to right and top to bottom: whatever was there leaves the card, its key still works. The first free one when left out */
	slot?: number
	/** The menu it is on: `root` when left out, `build`, `skills`, or one of the game's own, opened by a button's `opens` */
	menu?: string
	cost?: Record<string, number>
	/** Greyed out, saying why when pressed */
	refusal?: string
	disabled?: boolean
	/** What pressing it does, in code */
	onPress?: (context: PressContext) => void
	/** What pressing it sends: one of the game's commands */
	command?: ModCommand
	/** Opens a menu of the game's own: the buttons whose `menu` is this */
	opens?: string
	/** Waits for a click on the map, with this hint, and does `onTarget` with what was clicked: a command of the game's that aims */
	target?: {
		hint?: string
		/** Only on a unit: other clicks say so, and keep waiting */
		unit?: boolean
		onTarget: (context: PressContext & { point: Vec2; target?: EntityView }) => void
	}
}

/** How the player selects (`GameView.input.selection`) */
export interface SelectionRules {
	/** Of everything of the player's a box is over, what it selects. The units, or the buildings where there are none, when left out */
	box?: (inside: EntityView[]) => EntityView[]
	/** Whether a double-click on one also selects another of the player's (in view or near): the same type within reach, when left out */
	similar?: (clicked: EntityView, other: EntityView) => boolean
	/** The order of what is selected: heroes first, then the other units, then buildings, by type, when left out */
	order?: (a: EntityView, b: EntityView) => number
	/** Which of the selected the card is about, until Tab picks a type. The first, when left out */
	primary?: (selected: EntityView[]) => EntityView | undefined
	/** At most this many selected. No limit when left out */
	max?: number
	/**
	 * Which of the player's units are its army, for the key that selects all of it (`select.army`): its units that are
	 * not workers (`UnitTypeDef.harvester`) nor inside something, when left out. Asked of the player's units alone
	 */
	army?: (entity: EntityView) => boolean
	/**
	 * Whether the selection is locked as soon as it is made (see `controller.selectionLocked`): whenever it is a hero
	 * alone, say. As the player last set it when left out
	 */
	locked?: (selected: EntityView[]) => boolean
	/**
	 * What a click on nothing the player can select (the ground, a tree, the sky) does to what is selected: `'keep'` it,
	 * or `'clear'` it. Or a function that says, click by click. A click on another unit or building selects that one
	 * either way; a click with Shift (adding to it) and a box that catches nothing keep what is selected. Unless it is
	 * `'clear'`, Esc lets go of what is selected before it opens the menu (`selection.clear`, on no key of its own, does
	 * it too). `'keep'` when left out
	 */
	clickEmpty?: ClickEmpty | ((context: ClickEmptyContext) => ClickEmpty)
}

/**
 * What a click on nothing selectable does to what is selected (`SelectionRules.clickEmpty`)
 *
 * @beta
 */
export type ClickEmpty = 'keep' | 'clear'

/**
 * What `SelectionRules.clickEmpty` is told of a click on nothing selectable
 *
 * @beta
 */
export interface ClickEmptyContext {
	/** What is selected */
	selected: EntityView[]
	/** Where on the ground it was clicked, if on the ground */
	point?: Vec2
	/** The screen's client */
	client: GameClientApi
}

/**
 * The keys of a hero, which are on no button of the card: each is an action the player can put elsewhere
 * (`hero.ability.1`…, `hero.spell.1`…, `hero.shop`). A key is written as the letter it is on a QWERTY keyboard
 *
 * @beta
 */
export interface KeySettings {
	/** Keys of what a hero learns, in the order its type lists them. Their own `hotkey` when left out */
	abilities?: string[]
	/** Keys of the spells a hero brings along, in order */
	spells?: string[]
	/** The key that opens the shop a hero stands at. None when left out */
	shop?: string
	/**
	 * What the keys and the pointer's buttons do, by name (see `client.keys`): actions of the game's own, each with the
	 * keys it comes with and what it does; the client's it leaves out; and what it changes of the client's (other keys,
	 * other words). The player puts any of them on keys of their own
	 */
	actions?: GameActions<GameClientApi>
}

/**
 * Where a part of the HUD goes (`HudWidgetDef.place`). The HUD is laid out by places, each a row or a column its parts
 * stand in by their `order`, put by the HUD's places (`HudPlaces`) where it stands by the bars:
 *
 * - `top-bar-left`, `top-bar-center`, `top-bar-right`: in the bar along the top (the menu, the clock, the resources)
 * - `tray`: the row of buttons under the bar's right end, the first at the right
 * - `side`: down the left under the bar (the heroes, the idle workers)
 * - `bottom-bar-center`, `bottom-bar-right`: on the band along the bottom (what is selected, the card)
 * - `top`, `top-left`, `top-right`, `left`, `right`, `center`, `bottom`, `bottom-left`, `bottom-right`: over the map,
 *   clear of the HUD's own, a column at each
 * - `over-map`: anywhere over the map: the part puts itself (`style`), as the minimap and the messages do
 * - `backdrop`: under the HUD, over the view (the screen's fade)
 * - `overlay`: over all of it, there while the HUD is hidden too (the dialog, the menu, the score)
 *
 * @beta
 */
export type HudPlace =
	| 'top-bar-left'
	| 'top-bar-center'
	| 'top-bar-right'
	| 'tray'
	| 'side'
	| 'bottom-bar-center'
	| 'bottom-bar-right'
	| 'top'
	| 'top-left'
	| 'top-right'
	| 'left'
	| 'right'
	| 'center'
	| 'bottom'
	| 'bottom-left'
	| 'bottom-right'
	| 'over-map'
	| 'backdrop'
	| 'overlay'

/**
 * The places of the HUD's layout, in the order they are drawn (`HudPlace`)
 *
 * @beta
 */
export const HUD_PLACE_NAMES: readonly HudPlace[] = [
	'backdrop',
	'top-bar-left',
	'top-bar-center',
	'top-bar-right',
	'tray',
	'side',
	'bottom-bar-center',
	'bottom-bar-right',
	'top',
	'top-left',
	'top-right',
	'left',
	'right',
	'center',
	'bottom',
	'bottom-left',
	'bottom-right',
	'over-map',
	'overlay'
]

/**
 * A part of the HUD (`GameView.hud.widgets`, `client.hud.widgets.add`): one of the game's own, or one of the client's
 * changed by its id (`HudWidget`), where what is left out is the client's.
 *
 * - `place` and `order`: where it goes (`HudPlace`), and where among the parts there, the least first. The client's
 *   own are at tens (10, 20, 30…) in each place; one of the game's without an order comes after them
 * - `when`: it is drawn only while this says so (read as a signal: what it reads of `client.ui` makes it come and go)
 * - `component` or `mount`: what draws it, a Solid component or an element the game draws into. One of the client's
 *   own drawn by the game is given the client's part to wrap (`HudWidgetProps.children`)
 * - `section`: a section the player moves and scales in the HUD's layout mode (`client.layout`) when left out; drawn
 *   in the flow of its place, a section still (`inline`), or none (`false`)
 * - `style`: CSS for its element: where one `over-map` goes (`top: 40px; left: 30%`), or anything else about it
 *
 * @beta
 */
export interface HudWidgetDef {
	/** A name of its own (`td.waves`), or the client's part it changes (`card`, `clock`) */
	id: string
	/** Where it goes. The client's own part keeps its place where left out; one of the game's must say */
	place?: HudPlace
	/** Sorts the parts of one place: lower first */
	order?: number
	/** Whether the part is shown now; asked as the HUD updates. Always shown when left out */
	when?: (client: HudClient) => boolean
	/** Draws the part as a Solid component, given the client and the part's id (`HudWidgetProps`) */
	component?: (props: HudWidgetProps) => JSX.Element
	/** Puts the part into `element` and keeps it up to date; gives back what takes it away again. Called once it is drawn */
	mount?: PanelMount
	/** Whether the player can move and scale it in layout mode (a section), or it sits `inline` in the flow of its place, or `false` for neither */
	section?: 'inline' | false
	/** CSS for the part's element, such as where an `over-map` part goes (`top: 40px; left: 30%`) */
	style?: string
}

/**
 * Draws into an element of the HUD, with whatever the view likes to draw with. Returns what takes it away again
 *
 * @beta
 */
export type PanelMount = (element: HTMLElement, client: HudClient) => () => void

/**
 * How the HUD's console is laid out (`GameView.hud.console`, `client.hud.setConsole`):
 *
 * - `centered`: the console centred at the bottom, about 1,330 of the HUD's 1,600 pixels (`HudPlaces.consoleWidth`):
 *   three frames standing apart, the minimap with its buttons, what is selected (or the hero's panel), the command
 *   card; the world shows on both sides of it. Over the top three plaques: the menu, the quests and the title on the
 *   left, the clock in a crest in the middle, what the player has and the buttons on the right
 * - `corners`: the minimap in the bottom left corner, the card in the bottom right, what is selected between them, on a
 *   band across the whole bottom, under a bar across the whole top
 *
 * The HUD says which on its element (`data-hud-console`), for a game's styles
 *
 * @beta
 */
export type HudConsole = 'centered' | 'corners'

/**
 * The places of the HUD's layout, by name, in the HUD's pixels (laid out for 1600 by 900, then scaled): what the parts
 * are put by, where they were numbers that supposed the classic RTS bottom bar. A game with a bar of another height, a
 * minimap of another width, says so (`GameView.hud.places`, `client.hud.setPlaces`), and the parts placed by them follow.
 * Each is a CSS variable on the HUD (`--vg-hud-bottom-bar`, …) for a game's own parts too
 */
export interface HudPlaces {
	/** How tall the band along the bottom is, which the minimap, what is selected and the card stand on */
	bottomBar: number
	/** How high its edge is, the line over the parts along the bottom */
	bottomBarEdge: number
	/** How high over the bottom what floats over the map starts: the messages in the middle */
	aboveBottomBar: number
	/** How high over the bottom what sits on the card is: the lock of what is selected */
	aboveCard: number
	/** How wide the minimap's corner is: what sits beside it (the idle workers) starts there */
	minimapWidth: number
	/** How wide the corner of buttons at the top right is, with every one of its buttons shown: the bar of resources and buttons ends there, nearer by each button not shown */
	cornerWidth: number
	/** How wide the console is where it is centred (`HudConsole`): the minimap, what is selected and the card stand in it */
	consoleWidth: number
	/**
	 * How much the command card's frame adds to its keys (52 pixels and the gaps of 5 between them), across and down:
	 * its padding and its border. What stands beside the card in the console is put by it, so a game whose card is
	 * framed thicker says so
	 */
	cardFrame: number
}

/** The sections of the debug panel, in order, each left out by its name (`DebugPanelLook.hide`) */
export const DEBUG_PANEL_SECTIONS = ['speed', 'toggles', 'numbers', 'choices', 'tools', 'console', 'score', 'spawn', 'fx', 'actions', 'tick'] as const
export type DebugPanelSection = (typeof DEBUG_PANEL_SECTIONS)[number]

/**
 * The game's say over the debug panel (`GameView.hud.debug`), which is there where the player may use the debug tools
 * (`launch({ debug: true })`, `GameClient` made with `debug`): hidden until its button (🐞) or its key (Alt+Shift+D) opens it
 */
export interface DebugPanelLook {
	/** Whether the panel is up as the game starts. No when left out */
	open?: boolean
	/**
	 * The sections the panel leaves out, by name (`DEBUG_PANEL_SECTIONS`): `speed`, the switches `toggles`, the
	 * `numbers`, the `choices`, the `tools` Entities, Inspect and Events, the `console`, the `score` window, the `spawn`
	 * tool, the `effects` tool, the `actions` of the scene's own, the `tick`
	 */
	hide?: DebugPanelSection[]
	/**
	 * One switch, number, choice or button the panel leaves out, by its id (the client's own: `fog`, `no-cooldowns`,
	 * `no-mana-costs`, `hour`, `navmesh`, `paths`, `paths-minimap`, `triangles`, `ink`)
	 */
	hideItems?: string[]
}

/**
 * The HUD's places as the client lays them out (`HudPlaces`): the console's (its width where it is centred), and the
 * bottom bar's and the corners' of the classic RTS layout (`HudConsole`)
 */
export const HUD_PLACES: Readonly<HudPlaces> = {
	bottomBar: 170,
	bottomBarEdge: 118,
	aboveBottomBar: 262,
	aboveCard: 240,
	minimapWidth: 218,
	cornerWidth: 230,
	consoleWidth: 1330,
	cardFrame: 25
}

/** The CSS variable a place of the HUD is: `--vg-hud-bottom-bar` for `bottomBar` */
export const hudPlaceVar = (place: keyof HudPlaces): string => `--vg-hud-${place.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`

/**
 * The client's parts of the HUD, by name: each can be hidden (`GameView.hud.hide`, `client.hud.hide`), and moved, shown
 * only when the game says or drawn by the game in its place by a part of the game's of its id (`HudWidgetDef`).
 * Everything the HUD draws is one of them or one of the game's (a test says so)
 *
 * @beta
 */
export const HUD_WIDGETS = [
	'clock',
	'status',
	'resources',
	'allies',
	/** The button that opens the saves, and their window */
	'saves',
	/** The button that starts moving the HUD's parts about, and (`layout`) what is over them while they are moved */
	'layoutButton',
	'layout',
	/** The button on the top bar that opens the debug panel (`debug`), where the player may use the debug tools */
	'debugButton',
	'leave',
	/** The square buttons of the top right corner, each its own: those shown sit next to each other */
	'fullscreen',
	'sound',
	/** Quick cast, on or off: there for a game with abilities to cast */
	'quickCast',
	'legend',
	'stats',
	'heroes',
	'debug',
	'messages',
	'chat',
	'lock',
	'minimap',
	'idle',
	'groups',
	'outcome',
	'objectives',
	/** The rules' timers the player is shown (`world.timers.show`), counted down at the top of the map */
	'timers',
	'selection',
	'card',
	'heroPanel',
	'shop',
	/** The bands the HUD stands on: along the bottom, under its console, and along the top */
	'console',
	/** The line of dialog said to the player: who says it, their portrait, the words */
	'dialog',
	/** A cinematic's choice: the question, its answers and their keys (C3) */
	'choice',
	/** Over the view while a cinematic plays: its black bars, and how to skip it */
	'cinematic',
	/** The screen blacked out, as far as a cinematic or the game left it (`client.fade`) */
	'fade',
	/** The pause menu, which Esc opens (`client.menu`), with its settings and its saves */
	'menu',
	/** The button on the top bar that opens it */
	'menuButton',
	/** The connection to a server, when it dropped: being tried again, or lost (`client.connection`) */
	'connection',
	/** The game paused by the server for everyone: by whom, how long, and Go on (`client.endings.paused()`) */
	'paused',
	'pingWheel',
	/** The score screen (`client.score`): the game's stats of each player by tab, and a graph of them over time */
	'score',
	/** The bar along the top: what is in it is parts of its own (`menuButton`, `title`, `clock`, `resources`...) @beta */
	'topBar',
	/** The button on the top bar that shows and hides the objectives (Quests), in a game that has some @beta */
	'objectivesButton',
	/** What the game is, at the left of the top bar: its name and a line under it (`client.hud.title()`) @beta */
	'title',
	/** The frames a second, and the time to a server and back, on the top bar @beta */
	'perf',
	/** The button on the top bar that opens the line to chat in @beta */
	'chatButton',
	/** The button on the top bar that opens the settings @beta */
	'settingsButton',
	/** The button of the tray under the top bar that opens the list of shortcuts (`legend`) @beta */
	'legendButton',
	/** The buttons beside the minimap: a ping, the ground on it or not, the dots by side, the formation @beta */
	'minimapButtons',
	/** The message log: what was said on the screen and in the chat so far (`client.ui.log()`) @beta */
	'log',
	/** The button on the top bar that opens the log @beta */
	'logButton'
] as const

/**
 * A part of the HUD, which a game hides or puts its own in place of (`GameView.hud`, `client.hud`)
 *
 * @beta
 */
export type HudWidget = (typeof HUD_WIDGETS)[number]

/**
 * What a part's component is given (`HudWidgetDef.component`)
 *
 * @beta
 */
export interface HudWidgetProps {
	/** The client around the HUD: its model, commands and settings */
	client: HudClient
	/** The widget's id */
	widget: string
	/**
	 * The client's own part, where the component draws one of the client's: to wrap or to leave out, drawn where the
	 * component puts it, and only if it does. Nothing for a part of the game's own
	 */
	children?: JSX.Element
}

/**
 * The end of a game, as the game wants it (`GameView.hud.outcome`)
 *
 * @beta
 */
export interface OutcomeLook {
	/** The heading of a won game; the client's own words when left out */
	victory?: string
	/** The heading of a lost game; the client's own words when left out */
	defeat?: string
	/** Buttons of the game's own: Next mission, Back to the campaign */
	buttons?: { label: string; run: (client: HudClient) => void; when?: 'victory' | 'defeat' }[]
	/** Whether the client's buttons (retry, play again, keep watching) are there too. They are, when left out */
	standard?: boolean
	/** A screen of the game's own instead, as a component: in the place of the client's (`OutcomeScreen`), which it can wrap */
	component?: (props: OutcomeProps) => JSX.Element
	/** A screen of the game's own instead: it is given an element over the view, and the outcome */
	mount?: (element: HTMLElement, client: HudClient, outcome: 'victory' | 'defeat') => () => void
}

/**
 * What the screen at the end of a game is given: the game, how it ended, and the way to play it again
 *
 * @beta
 */
export interface OutcomeProps {
	/** The client around the HUD: its model, commands and settings */
	client: HudClient
	/** How the game ended for the player */
	outcome: 'victory' | 'defeat'
	/** The same game again: from its start, or from a save (the rules' last checkpoint) */
	restart: (from?: WorldSave) => void
}

/**
 * A line the game shows on the HUD
 *
 * @beta
 */
export interface StatusLine {
	/** The words of the line */
	text: string
	/** Shown when the pointer is over it */
	title?: string
	/** Something going wrong, like the last lives: drawn to stand out */
	alarm?: boolean
}

/**
 * A button of the game's own on the HUD
 *
 * @beta
 */
export interface ViewAction {
	/** The button's id, unique among the view's actions */
	id: string
	/** The words on the button */
	label: string
	/** Shown when the pointer is over it */
	description?: string
	/** What pressing it sends: one of the game's commands, put together with its `make` */
	command: ModCommand
	/** Whether it can be pressed now, as far as the report says. Always when left out. The simulation decides all the same */
	enabled?: (report: Record<string, unknown>) => boolean
	/** Whether the button is on the HUD at all, as far as the report says: a game with a button for one mission hides it in the others. Always when left out */
	visible?: (report: Record<string, unknown>) => boolean
}

/**
 * How a resource looks in the HUD and on the minimap
 *
 * @beta
 */
export interface ResourceLook {
	/** CSS for the chip shown next to amounts of it: a background (a gradient, or a `url(...)` picture), a size, a shape */
	chip?: string
	/** The color of what holds it on the minimap, like a gold mine or a tree */
	color?: string
	/** How an amount of it is written: `1.2k`, `3 / 10`, a time. The whole number when left out */
	format?: (amount: number) => string
	/** Kept behind the scenes: not shown with what the player has */
	hidden?: boolean
}

/**
 * Every sound a view names: what units, abilities and the game sound like, the ambience, and the voices of its dialog
 *
 * @beta
 */
export function soundsOf(view: GameView): Set<string> {
	const names = new Set<string>()
	const walk = (value: unknown) => {
		if (typeof value === 'string') names.add(value)
		else if (Array.isArray(value)) value.forEach(walk)
		else if (value && typeof value === 'object') Object.values(value).forEach(walk)
	}
	// music streams as it plays: it is not loaded ahead. What says how they load names none
	const { music: _music, hearing: _hearing, preload: _preload, late: _late, ...sounds } = view.sounds ?? ({} as NonNullable<GameView['sounds']>)
	walk(sounds)
	walk(Object.values(view.cinematics?.voices ?? {}))
	for (const speaker of Object.values(view.cinematics?.speakers ?? {})) if (speaker.voice) names.add(speaker.voice)
	return names
}
