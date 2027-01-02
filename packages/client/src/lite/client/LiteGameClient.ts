/**
 * A game shown and played on the renderer of our own (`@v12-engine/render`): the client's `GameClient`
 * (`client/GameClient.ts`) put together again from the same parts, with the world drawn by `LiteWorldView` and no
 * module of Babylon's behind any of it. What a game's code, the HUD and the app's scenes are handed is this object
 * under `GameClient`'s type: the members they read are here by the same names, forwards to the same parts.
 *
 * **The parts that are the client's own, as they are** (nothing of them copied): the session's state (`GameState`),
 * the keys (`Actions`), the words, the files (`Assets`), the saves, the HUD's state (`createUi`) and its side
 * (`ClientHud`: the plates and bars over units, the minimap, the layout, the HUD's events), what is said to the
 * player (`ClientTalk`: the alerts, the pings, the chat, the dialog's queue, the floating words), the sounds
 * (`AudioDirector`), the player's hands (`Hands`) and what hears the keys and the pointer (`InputController`), the
 * pings and their wheel, the pause menu, the score, the connection, the endings, the quality and the settings, the
 * pins, the looks, the theme, the frame's phases (`ClientFrame`, by `lite/world/frame.ts`).
 *
 * **What is the renderer's side here**: the world (`LiteWorldView`), the camera (`lite/camera`), the screen
 * (`ScreenPick` and `CameraMaths` under the client's `groundAt`, `entityAt`, `project`…), the hands' marks on the
 * ground (`input.ts`), the quality's knobs written into `renderer.post.settings` and `renderer.sun`, the frame run
 * inside `renderer.onFrame`, the device lost, the pictures.
 *
 * **What is not on this path yet** is a stand-in that does nothing and says so once in the console (`notYet.ts`),
 * each marked `TODO(lite)` here: the abilities' styles (`SpellFx`: what a cast, a missile and a buff look like), the
 * line around what the pointer is over, the photo mode, the warm-up's pieces, a look set in code.
 *
 * **What a game says for this renderer** beside its view (`liteView(view, { … })`, `LiteViewParts`): its units'
 * looks, what it draws by itself (`renderers`, made from `lite/kit`'s kit), its layers of cells' looks (`layers`,
 * `lite/layers`). The effects, the sky, the weather and the map's effects and decals are `createWorldFx`'s, made
 * with the renderer and put into the world's slots; the debug tools are `LiteDebugTools`.
 */
import {
	COPY_OF,
	createLogRing,
	type DataKind,
	errorFields,
	type ErrorPolicy,
	type EventKey,
	gateChanged,
	type GameSession,
	inShape,
	LocalSession,
	type Logger,
	type LogRing,
	type MapDoodad,
	type MapEnvironment,
	pingKinds,
	reloadGame,
	type Replay,
	type ReplayRecorder,
	cellLayerValues,
	type Rules,
	sceneryChanged,
	type SessionEvent,
	saveWorld,
	siteWords,
	type Snapshot,
	type Vec2,
	type WindGust,
	WorkerSession,
	type WorldSave
} from '@v12-engine/engine'
import type { Terrain } from '@v12-engine/engine'
import type { Antialias } from '#client/client/antialias'
import type { MapPictureLook } from '#client/client/maps/looks'
import type { CinematicPicture, OcclusionQuality, PictureQuality } from '#client/client/picture'
import type { LitePicture } from '../world/picture'
import { speedCommand } from '@v12-engine/engine/debug'
import { createRenderer, type Renderer } from '@v12-engine/render'
import { abilityTip, type AbilityTip } from '#client/client/abilityTip'
import { AchievementTracker, browserProfile } from '#client/client/achievements'
import type { ClipOptions } from '#client/client/Animator'
import { Actions, readLayout } from '#client/client/actions'
import { appBase, Assets, KeptFiles } from '#client/client/assets'
import { startAutosave } from '#client/client/autosave'
import { EaseRegistry } from '#client/client/cinematics/eases'
import type { CellWalker } from '#client/client/cellLayerViews'
import type { GameClientApi } from '#client/client/clientApi'
import { ClientLooks } from '#client/client/clientLooks'
import { type TeamColors, teamColorFn } from '#client/client/colors'
import { lookOfCopy, looksOfCopies, ownLooks } from '#client/client/copyLooks'
import { type ClientStop, type CrashKind, crashReport } from '#client/client/crash'
import { PhaseTimes } from '#client/client/debug/PhaseTimes'
import type { DialogLook, DialogQueue } from '#client/client/dialog'
import type { GameClient, GameClientOptions, PrepareOptions } from '#client/client/GameClient'
import { resolveWarm, WARM_DEFAULTS, type WarmOptions, type WarmResult, type WarmWhat } from '#client/client/warmLook'
import { type EntityView, GameState, type StateChanges } from '#client/client/GameState'
import { AudioDirector } from '#client/client/game/audio'
import { CameraOrders } from '#client/client/game/cameraOrders'
import type { FloatsApi } from '#client/client/game/floatingText'
import type { FxHandle } from '#client/client/fx/types'
import { type ClientFrame, type FrameInfo, handleEvent, type SessionEventHandlers } from '#client/client/game/frame'
import { HudCovers } from '#client/client/hudCovers'
import { FrameBudget } from '#client/client/frameBudget'
import { ClientHud, type HudApi, type UnitHudApi } from '#client/client/game/hud'
import type { CameraFollow } from '#client/client/game/input'
import { MapLook } from '#client/client/game/mapLook'
import { layMapBushes } from '#client/client/cellLayersFile'
import { foliageBurnsOf } from '#client/client/foliageFire'
import { foliageHandle, type FoliageHandleViews } from '#client/client/foliageHandle'
import type { FoliageHandle } from '#client/client/foliageLook'
import { type Pin, type PinAt, type PinOptions, WorldPins } from '#client/client/game/pins'
import { PingWheel } from '#client/client/game/pingWheel'
import { PlayerPings } from '#client/client/game/playerPings'
import { ClientTalk } from '#client/client/game/talk'
import type { ProjectTo } from '#client/client/game/unitHud'
import { actionsOf } from '#client/client/gameActions'
import { ClientPad } from '#client/client/pad/clientPad'
import { listenersOf, viewListener, type ViewListener } from '#client/client/gameEvents'
import { guardView, ViewGuard } from '#client/client/guard'
import { Hands } from '#client/client/hands/hands'
import { hotTarget } from '#client/client/hot'
import { type HudClient, hudClientOf } from '#client/client/hudClient'
import { showLanguage, Words } from '#client/client/language'
import type { HudLayout } from '#client/client/layout'
import { Lifetime } from '#client/client/lifetime'
import type { LightDef, LightHandle, LightsQuality } from '#client/client/lights'
import { type Limits, limitsOf } from '#client/client/limits'
import type { KeyboardLock, PointerLock } from '#client/client/locks'
import { clientLog } from '#client/client/log'
import type { AnimationFileDef, MaterialDef, ModelDef, OutlineLook, UnitLooks } from '#client/client/looks'
import { withRaceWords } from '#client/client/messages'
import type { MapPing } from '#client/client/Minimap'
import type { RouteLine } from '#client/client/debug/PathDebug'
import type { ScreenLine, ScreenRect } from '#client/client/Overlay'
import type { PlayerController } from '#client/client/PlayerController'
import { type PreloadProgress, type PreloadWhat, preloadCounter, preloadTextures } from '#client/client/preloadFiles'
import { FX_AMOUNTS, PRESETS, type QualityKnobs, type QualityPreset, SHADOW_MAPS } from '#client/client/quality'
import { Quality } from '#client/client/qualityClass'
import { FrameCounter } from './frameCounter'
import { litePassTimes } from './passTimes'
import { RaceLooks } from '#client/client/raceLooks'
import { type ClientRuntime, pageRuntime } from '#client/client/runtime'
import { browserSaves } from '#client/client/saves'
import { ClientScore } from '#client/client/score'
import { type ConnectionController, createConnection } from '#client/client/screens/connection'
import { createEndings, type EndingsController } from '#client/client/screens/endings'
import { createPauseMenu, type PauseMenu } from '#client/client/screens/menu'
import { createSaves, type SavesController } from '#client/client/screens/saves'
import { browserSettings, readSettings, Settings } from '#client/client/settings'
import { preloadOf } from '#client/client/sounds'
import type { SoundPlayer } from '#client/client/SoundPlayer'
import { ThemeControl } from '#client/client/theme'
import { createUi, type Ui } from '#client/client/ui'
import { type CardSize, type GameView, type HudWidget, type RaceLook, soundsOf } from '#client/client/view'
import type { Lighting } from '#client/client/Daylight'
import type { FogBrightness } from '#client/client/FogRenderer'
import { ViewTimers } from '#client/client/viewTimers'
import { withDetail, WorldDetail } from '#client/client/WorldDetail'
import type { WindNow } from '#client/client/wind'
import { type BoundsChanged, type CameraPose, RtsCamera, zoomPitch } from '../camera'
import { fireLights } from '../foliage'
import { createWorldFx, FxPings, type FxView, type LiteSkyFactory, type LiteWeatherFactory, type MapFxView, type WorldFx } from '../fx'
import { type LiteLayerFactories, LiteCellLayers, liteWalkers } from '../layers'
import {
	createKitDraw,
	GrowingRings,
	type KitDraw,
	KitPointer,
	type KitView,
	LITE_MARKS,
	LITE_RINGS,
	LITE_UNITS,
	LiteFeatures,
	type LiteRendererFactory,
	type LiteRenderKit,
	LiteServices,
	liteService,
	type LiteUnitsService,
	type Service
} from '../kit'
import type { LiteBones, UnitsView, UnitVisual } from '../units'
import { LiteFirstSeen } from './firstSeen'
import { type LiteWarmHost, liteWarmFx, runLiteWarm } from './warm'
import { type OutlineTarget, UnitOutlines } from '../units/outlines'
import type { LitePicturePasses } from '../world/picturePasses'
import { backdropOf, createLiteWorldView, fogBrightnessOf, type LiteFrame, type LiteWorldView, runFrame } from '../world'
import { LiteDebugTools } from './debugTools'
import { liteDetailCamera } from './detailCamera'
import { LiteClientInput } from './input'
import { polymorphsOfView, unitsOptionsOf, visualOfLook, visualsOf } from './modelUnits'
import type { Portraits } from '#client/client/cinematics/portrait'
import { liteProjectiles } from '../projectiles/Projectiles'
import { GroundItemsView, ItemModels } from '../units/items'
import { playClipMark } from './clipMarks'
import { coreRenderers, type LiteReplace, replacedOf } from './replaced'
import { StructureFx } from './structureFx'
import { shotModelsOf } from '../projectiles/shotLooks'
import { ShotModels } from '../projectiles/shotModels'
import { remainsOf } from '../units/remains'
import { LiteFloatWorld } from '../fx/floatWorld'
import type { SceneryView } from '../scenery/SceneryView'
import { liteGroundMarks } from '../spells/groundMarks'
import { liteSpells } from '../spells/LiteSpells'
import { litePortraits } from '../previews/portraits'
import { notYet, notYetPart } from './notYet'
import { LiteCinematicBridge, type LiteCinematicParts, type LiteScreenPass, type LiteTransitionPass } from '../cinematics'
import type { Cinematic, PlayOptions } from '#client/client/cinematic'
import type { CinematicDef } from '#client/client/cinematics/def'
import type { CinematicPlayer } from '#client/client/cinematics/player'
import type { TransitionRegistry } from '#client/client/cinematics/transitionDefs'
import type { CutInput } from '#client/client/cinematics/waits'
import type { WitherDrawn } from '#client/client/wither'

/** How wide the picture a save keeps is (`SavedGame.picture`): the client's */
const SAVE_PICTURE_WIDTH = 320
/** The frames drawn before a picture of the game is taken: the first are of a world still coming in */
const PICTURE_FRAMES = 6
/**
 * Milliseconds a renderer is waited for at most: a page whose browser never answers for its graphics card says so. A
 * page drawn in software (SwiftShader: the browser specs, the install test) sets `globalThis.v12RendererWait` higher
 * before the game loads: a renderer's setup there takes more than 8 s, a second one beside the first more than 30 s
 */
const rendererWait = (): number => (globalThis as { v12RendererWait?: number }).v12RendererWait ?? 8_000
/** The frames drawn behind the loading screen between two waits for the card's pipelines, and how many such rounds at most */
const WARM_FRAMES = 3
const WARM_ROUNDS = 12

/**
 * What a game's view says for the renderer beside its looks: under `lite` of the `GameView` (`liteView(view, { … })`),
 * laid over what the view says of the same (`GameView.units.looks`, `renderers`, `ground.cellLayers`, `world.weather`'s
 * code, `world.sky`, `replace`)
 *
 * @beta
 */
export interface LiteViewParts {
	/** What each unit type looks like as the renderer draws it (`UnitVisual`), by its id: the view's `units.looks` when left out */
	visuals?: Record<string, UnitVisual | undefined>
	/** What the game draws by itself (`LiteRendererFactory`), after the view's `renderers`: each made from the kit once the world stands */
	renderers?: readonly LiteRendererFactory[]
	/** What each layer of cells is drawn with, by its id (`foliage`, `groundPaint`): over the view's `ground.cellLayers` */
	layers?: Record<string, LiteLayerFactories>
	/**
	 * What the game draws in the place of the client's own, or `null` where it takes one away (`lite/client/replaced.ts`);
	 * over what `GameView.replace` says
	 */
	replace?: LiteReplace
	/** Weather of the game's own in code by kind, over the view's (`GameView.world.weather`): made as its kind falls, told how much of it there is */
	weather?: Record<string, LiteWeatherFactory>
	/** A sky of the game's own in code, in the place of the client's dome: over the view's (`GameView.world.sky`) */
	sky?: LiteSkyFactory
}

/** A game's view with what it says for the renderer beside its looks (`LiteViewParts`) @beta */
export function liteView<V extends GameView<any, any, any>>(view: V, lite: LiteViewParts): V {
	return Object.assign(view, { lite })
}

/**
 * The kit as the client's parts and a game's code read it (`client.renderer.kit`): the eases and timers, the state and
 * the ground, the services by name, what the units' view does to an entity (its place, tint, clips, parts, bones),
 * the looks, the light and the fog, a ring on the ground, the line around what the pointer is over, the effects
 *
 * @beta
 */
export interface ClientKit {
	/** The eases by name, the game's among the client's */
	readonly eases: EaseRegistry
	/** Waits and repeats on the view's clock, ended with the client */
	readonly timers: ViewTimers
	/** What the player sees of the game, as the last snapshots said it */
	readonly state: GameState
	/** The map's ground: its heights, its cells */
	readonly terrain: Terrain
	/** Gives a service by its name, for the renderers that ask for it */
	provide<T>(service: Service<T>, made: T): void
	/** A service by its name: one that is not given throws */
	require<T>(service: Service<T>): T
	/** A service by its name, or none where it is not given */
	optional<T>(service: Service<T>): T | undefined
	/** Where an entity is drawn now, and whether it shows */
	drawn: LiteUnitsService['drawn']
	/** An entity drawn in a colour over its own, or as it is again */
	tint: LiteUnitsService['tint']
	/** How much of an entity shows, from 0 to 1 */
	setAlpha: LiteUnitsService['setAlpha']
	/** An entity not drawn, or drawn again */
	hide: LiteUnitsService['hide']
	/** Takes away the model of a death the game kept */
	letGo: LiteUnitsService['letGo']
	/** Plays a clip of an entity's model by its name, over what the units' view plays: whether it has the clip */
	playClip: LiteUnitsService['playClip']
	/** Lets the units' view choose an entity's clip again */
	releaseClip: LiteUnitsService['releaseClip']
	/** Stops a clip played by hand at once: whether one played */
	stopClip: LiteUnitsService['stopClip']
	/** The clips an entity's model has, by name */
	clipsOf: LiteUnitsService['clipsOf']
	/** Seconds from now to each mark still to come in what an entity plays once */
	marksOf: LiteUnitsService['marksOf']
	/** Seconds an entity's attack clip takes to the blow, where its model marks it */
	swing: LiteUnitsService['swing']
	/** A place on an entity's model by its name (`ModelDef.points`), where it is drawn now */
	point: LiteUnitsService['point']
	/** Breaks something into pieces of what it is made of at a place: whether it did */
	breakApart: LiteUnitsService['breakApart']
	/** A material of an entity's model by its name drawn with another look, or its own again (`null`) */
	setMaterial(id: number, name: string, def: MaterialDef | null): void
	/** The parts of an entity's model by their names, where it is kept in parts: none where merged */
	partsOf(id: number): string[]
	/** A part of an entity's model shown, hidden or tinted, by its name: whether it has one */
	setPart(id: number, name: string, say: Parameters<NonNullable<LiteUnitsService['setPart']>>[2]): boolean
	/** Turns an entity's bones after its clips each frame, the game's own way, until what it gives back is called */
	afterClips: LiteUnitsService['afterClips']
	/** The marks of an entity's clips as they are reached, until what it gives back is called */
	onMark(id: number, listener: (mark: string, clip: string) => void): () => void
	/** Plays a sound by its name, at a place of the map or everywhere */
	sound(name: string, at?: { x: number; z: number }, volume?: number): void
	/** An entity in a colour for so many seconds (a hit): by hand, as the feel's flash */
	flash(id: number, color: readonly [number, number, number], seconds?: number): void
	/** The view shaken as by something heavy at a spot: `strength` about 1 for a big blast */
	shake(x: number, z: number, strength: number): void
	/** The units' looks as the renderer draws them, by type */
	readonly looks: Record<string, unknown>
	/** How light it is now, from 0 at night to 1 at noon */
	daylight(): number
	/** Whether the player sees a place of the map now, under the fog of war */
	sees(x: number, z: number): boolean
	/** Draws the line round every model, or stops */
	setInking(on: boolean): void
	/** Whether the line round every model is drawn */
	readonly inking: boolean
	/** Blood at a place, thrown away from another, where a game's renderer gives the blood's service */
	bleed(at: { x: number; z: number }, look: Record<string, unknown>, from?: { x: number; z: number }): void
	/** A ring on the ground that grows from one size to another and goes */
	ring(x: number, z: number, color: readonly [number, number, number], from: number, to: number): void
	/** The line around what the pointer is over, or none */
	hover(id: number | undefined, look: OutlineLook | undefined): void
	/** The effects: played by name or def, the game's by name, their stats */
	readonly fx: FxView
}

/**
 * The picture's finish as a game's code reads and sets it (`client.picture`): the quality's say, the look and the code
 * over it, what is drawn now and beneath a cinematic's say, the lens of a cinematic, the game's passes, where a grade's
 * file is
 *
 * @beta
 */
export interface ClientPicture {
	/** How much of the picture's finish is drawn, as the quality says */
	quality: PictureQuality
	/** How the shade of what is close together is drawn, as the quality says */
	occlusion: OcclusionQuality
	/** How the edges are smoothed */
	antialias: Antialias
	/** The map's look of the picture: its grade, its bloom, its mist */
	look: MapPictureLook
	/** Lays the game's code's say over the look, until it is taken off */
	adjust: LitePicture['adjust']
	/** The look as it is drawn now, every say laid over the map's */
	readonly now: Readonly<MapPictureLook>
	/** The look beneath a cinematic's say: the map's, with the code's over it */
	readonly beneath: MapPictureLook
	/** A cinematic's say over the picture and its lens, or none */
	cinematic: CinematicPicture | null
	/** Where a grade's file is, by its path (`grades/<name>.3dl`): its own address when left as it is */
	resolve: (path: string) => string
	/** Whether the chain of passes after the view is made: always, on the renderer */
	readonly pipeline: boolean
	/** How many samples a pixel is drawn with: one, the temporal pass smoothing the edges */
	readonly samples: number
	/** Adds a pass of the game's own over the picture (WGSL), drawn once its shader is made */
	addPass: LitePicturePasses['add']
	/** The game's own passes over the picture, in the order they are drawn */
	readonly passes: LitePicturePasses['passes']
}

/** The blood's service, where a game's renderer provides it on this renderer (the client's `BLOOD`: the client draws none here) */
const LITE_BLOOD: Service<{ bleed(at: { x: number; z: number }, look: Record<string, unknown>, from?: { x: number; z: number }): void }> =
	liteService('blood')

/**
 * What the renderer draws of a view: its own say (`GameView.lite`, `liteView`) over the view's (its units' looks as
 * they draw, its renderers, its layers of cells, its weather in code, its sky), the lite parts first where both say
 */
function liteOf(view: GameView): LiteViewParts {
	const own = (view as GameView & { lite?: LiteViewParts }).lite ?? {}
	const coded = Object.entries(view.world?.weather ?? {}).filter((entry): entry is [string, LiteWeatherFactory] => typeof entry[1] === 'function')
	const renderers = [...(view.renderers ?? []), ...(own.renderers ?? [])]
	const layers = view.ground?.cellLayers || own.layers ? { ...view.ground?.cellLayers, ...own.layers } : undefined
	return {
		...own,
		visuals: own.visuals ?? (view.units?.looks as Record<string, UnitVisual | undefined> | undefined),
		...(renderers.length && { renderers }),
		...(layers && { layers }),
		...((coded.length || own.weather) && { weather: { ...Object.fromEntries(coded), ...own.weather } }),
		...((own.sky ?? view.world?.sky) && { sky: own.sky ?? view.world?.sky })
	}
}

/** How long after it starts a game begins to have the models it did not start with (`GameView.files.preload`), and how far apart: milliseconds (the client's) */
const MODELS_BEHIND_AFTER = 3000
const MODELS_BEHIND_APART = 50

/** The models a unit type's look is drawn with on the renderer: its own, its other looks', the simpler one its copies are baked from. None for one of parts */
export function liteModelsOf(visual: UnitVisual | undefined): ModelDef[] {
	if (!visual) return []
	const models = [visual.model, ...Object.values(visual.looks ?? {})]
	if (typeof visual.baked === 'object' && visual.baked.model) models.push(visual.baked.model)
	return models.filter((model): model is ModelDef => !!model)
}

/**
 * Reads models ahead by the units (`UnitsView.prepare`), each once, telling `progress` how many of how many are there
 * as each comes; one that does not load is counted all the same (drawn with its parts). None where no unit is drawn
 */
export async function loadModelsAhead(
	units: Partial<Pick<UnitsView, 'prepare'>> | undefined,
	wanted: readonly ModelDef[],
	progress?: (done: number, total: number) => void
): Promise<void> {
	const models = units?.prepare ? [...new Set(wanted)] : []
	let done = 0
	progress?.(done, models.length)
	await Promise.all(
		models.map((model) =>
			units!.prepare!([model])
				.catch(() => undefined)
				.then(() => progress?.(++done, models.length))
		)
	)
}

/**
 * What a lite client is made with: the client's own options, with a renderer in the engine's place
 *
 * @beta
 */
export type LiteClientOptions = GameClientOptions & {
	/** What draws, made on the canvas with `createRenderer` for the map's size. The client disposes of it */
	renderer: Renderer
	/**
	 * The effects, the sky, the cloud layer, the weather and the map's effects and decals (`createWorldFx`), made on the
	 * renderer before the client is (their pictures are made in a promise): none, and no effect plays
	 */
	worldFx?: WorldFx
}

/** The effect that plays nothing: what `client.fx.play` gives where the client was made without the effects (`LiteClientOptions.worldFx`) */
const NO_FX = { stop() {}, set() {}, move() {}, done: Promise.resolve(), stopped: true, id: 0 }

/**
 * A client for a game on the renderer of our own, with the renderer made on the canvas: what `assembleClient` makes
 * where the app says so (`RuntimeOptions.lite`). What it was handed (the session) is its own from then on
 *
 * @beta
 */
export async function createLiteClient(options: GameClientOptions): Promise<GameClient> {
	const runtime = options.runtime ?? pageRuntime
	const mixer = options.mixer ?? (runtime === pageRuntime ? undefined : await runtime.mixer())
	let renderer: Renderer | undefined
	let worldFx: WorldFx | undefined
	// the client, once it is made: what the effects ask of it (the units, the camera, the sounds) is asked as they play
	let made: LiteGameClient | undefined
	let kept: Awaited<ReturnType<typeof readSettings>> | undefined
	try {
		kept = await readSettings(options.settingsStore ?? runtime.stores.settings ?? browserSettings(runtime.storage))
		if (!('gpu' in navigator)) throw new Error('This browser has no WebGPU, which the game is drawn with')
		const { terrain, environment } = options.session
		// the size of the sun's shadow map is the renderer's for its life: the kept quality's, the highest where none was kept
		const level = (kept?.shadows ?? PRESETS[kept?.quality as QualityPreset]?.shadows ?? 'high') as QualityKnobs['shadows']
		const asked = createRenderer(options.canvas, {
			shadowMapSize: (level === 'off' ? SHADOW_MAPS.high : (SHADOW_MAPS[level] ?? SHADOW_MAPS.high)).size,
			clearColour: backdropOf(environment),
			map: { width: terrain.width, depth: terrain.depth }
		})
		renderer = await Promise.race([
			asked,
			new Promise<never>((_, refuse) => setTimeout(() => refuse(new Error('The graphics card did not answer (WebGPU)')), rendererWait()))
		])
		// the effects, the sky, the weather, the map's effects and decals: made here, bound to the world as it fills its slots
		const assets = options.assets instanceof Assets ? options.assets : new Assets(options.view.files?.assets, options.assets?.base)
		const { view } = options
		worldFx = await createWorldFx({
			renderer,
			canvas: options.canvas,
			terrain,
			defs: view.fx?.defs as WorldFx['fx']['defs'] | undefined,
			url: (path) => assets.textureUrl(path),
			// (the picture of the sky's clouds made in the app's ground worker and kept for it: 60 to 80 ms of the page's
			// thread a cover otherwise, as the sky clears mid-game)
			sky: { clouds: (cover, width, height) => runtime.ground.clouds(cover, width, height) },
			weather: view.world?.weather as never,
			// the game's own weather and sky in code for this renderer; a sky of Babylon's (given a scene) is said once
			ownWeather: liteOf(view).weather,
			ownSky: liteOf(view).sky,
			said: (message) => notYet(made?.log, message),
			decals: () => view.ground?.decals as never,
			regions: () => options.session.regions,
			units: () => made?.world.units as never,
			focus: () => made?.camera.focus,
			amount: () => made?.fxAmount ?? 1,
			decalAmount: () => made?.decalsAmount ?? 1,
			...(view.fx?.pictures && { fx: { sheets: { layers: Math.min(256, view.fx.pictures) } } }),
			host: {
				sound: (name, at, volume) => made?.sounds.play(name, at, volume),
				shake: (x, z, strength) => made?.camera.shake(x, z, strength),
				refused: (message) => notYet(made?.log, message)
			}
		})
		// (which files there are, read by now: the scenery asks which of its models have lighter levels as it is made, and
		// would look for one beside every model it knows nothing of)
		await assets.ready
		if (!(options.assets instanceof Assets)) options = { ...options, assets }
	} catch (error) {
		// (the renderer made and the effects not: the card is freed with it)
		renderer?.dispose()
		options.session.dispose()
		throw error
	}
	const client = (made = new LiteGameClient({
		...options,
		...(mixer && { mixer }),
		renderer,
		worldFx,
		// a player who kept settings before there were presets starts where they were: high
		qualityStart: kept && kept.quality === undefined ? 'high' : undefined,
		qualityKept: kept?.quality !== undefined
	}))
	try {
		await client.settings.ready
	} catch (error) {
		client.dispose()
		throw error
	}
	return client as unknown as GameClient
}

/** A player's colour for the shape of a unit of theirs behind something (`MapSeeThrough.silhouettes`): paler, to be seen on dark leaves */
const paler = (color: readonly number[]): [number, number, number] => [color[0] * 0.82 + 0.18, color[1] * 0.82 + 0.18, color[2] * 0.82 + 0.18]

/**
 * A game shown and played on the renderer of our own: `GameClient` member for member, put together from the same
 * parts with the world drawn by `LiteWorldView`. Made by `createLiteClient`, and handed out under `GameClient`'s type
 *
 * @beta
 */
export class LiteGameClient {
	/** What draws on the canvas */
	readonly lite: Renderer
	/**
	 * What was made the first time on the renderer (its pipelines, the units' models), with what made each, and the
	 * frames over the budget with what was made in them (the client's `client.firstSeen`, `LiteFirstSeen`)
	 */
	readonly firstSeen: LiteFirstSeen
	/** The world as it is drawn (`LiteWorldView`) */
	readonly world: LiteWorldView
	/** The player's seat in the game. Everything the client knows and does goes through it */
	readonly session: GameSession
	/** The game as far as this player knows it */
	readonly state: GameState
	/**
	 * Direct access to the simulation, for the debug tools. Only there when the game runs in the page itself: nothing the
	 * player needs may depend on it
	 */
	readonly debug?: LocalSession
	/** The camera the player looks through */
	readonly camera: RtsCamera
	/** The player's controller: selection, orders and the keys */
	readonly controller: PlayerController
	/**
	 * The player's pings (indicators-plan P1): the kinds there are (`GameView.pings.kinds`), changed while the game
	 * plays, and one sent as the player (`send(kind, point)`) with its audience and cooldown
	 */
	readonly pings: PlayerPings
	/**
	 * The wheel of pings (indicators-plan P2): opened at a spot of the view, aimed, sent or put away; its `state` a
	 * signal what draws it follows, its `look` the game's (`GameView.pings.wheel`)
	 */
	readonly pingWheel: PingWheel
	/** The UI the HUD is drawn with */
	readonly ui: Ui
	/**
	 * What unit types look like, while the game runs (S20): `looks.get(type)`, and `looks.set(type, look)` to change
	 * one (a hero in another armour, a skin picked in the menu), its units drawn again once its models are loaded
	 */
	readonly looks: ClientLooks
	/** The logger the client's own is made under (`client.log`): the page's, a tool's. The client's shared one when left out */
	readonly log!: Logger
	/** The last things said, by the client and, for a game played in the page, by the game itself: for a console to show */
	readonly logs: LogRing = createLogRing()
	/** The parts of the game's view that threw in the frame, and are skipped since (`guard.failed`) */
	readonly guard!: ViewGuard
	/**
	 * What the player sets, kept for the next games: read and set by id (`get`, `set`, `reset`), told of as they change
	 * (`onChange`). The client's own and the game's (`GameView.hud.settings`); the pause menu's settings show them
	 */
	readonly settings: Settings
	/**
	 * What the client says things in (campaign plan LO1): the language the player chose of the game's
	 * (`GameView.languages`, the setting `language`), and the words of a key, a message or a name in it. Signals
	 */
	readonly words: Words
	/** The pause menu, which Esc opens: open, close, its screens, its lines (`PauseMenu`). A game played in this page waits while it is open */
	readonly menu: PauseMenu
	/**
	 * The score as this screen is told it (`RuleSettings.score`): the numbers and the timeline (`state`, `line`, signals),
	 * read by player, team and type, written as the game wants (`format`, `GameView.hud.score`), heard of (`on`); and the
	 * score screen (the HUD's part `score`) opened and closed (`show`, `hide`)
	 */
	readonly score: ClientScore
	/**
	 * The connection to a server, in a game played on one: how it is (`state`, the same as `client.ui.connection()`),
	 * tried again by itself once it drops, back in the same seat; once it is lost, `retry` or `leave`. A game played in
	 * the page is always connected. The HUD's part `connection` draws it
	 */
	readonly connection: ConnectionController
	/**
	 * Giving up and pausing: `canSurrender`, `surrender`; on a server, `pausesLeft`, `canPause`, `pause`, the pause on
	 * now (`paused`) and `resume`. The pause menu's lines and the HUD's part `paused` are drawn from it
	 */
	readonly endings: EndingsController
	/**
	 * How much drawing the game asks of the device: its knobs as they are (`get`), a preset or some knobs set (`set`),
	 * the preset set (`preset`), the device and the preset guessed for it (`device`, `suggested`), and whether the game
	 * keeps missing its frame budget (`slow`, `onSlow`). The knobs are settings, kept with the others. See `Quality`
	 */
	readonly quality: Quality
	/**
	 * What the keys and the pointer's buttons do, by name: the client's actions and the game's (`GameView.input.keys.actions`),
	 * each on the keys it comes with or on the player's own (`bindings`, `bind`, `reset`), kept with the settings. Asked
	 * (`is`, `held`), told (`on`), done in code (`press`); the screen of the keys draws it
	 */
	readonly keys: Actions<GameClientApi>
	/** The game by a controller: its sticks and buttons, where its aim is put, shaking it. See `GameView.input.pad` */
	readonly pad: ClientPad
	/** How the game looks and sounds: the client side of the game module */
	readonly view: GameView
	/**
	 * Where the game's files are found (`Assets`): under the address the shared folders and the game's own
	 * (`GameView.files.assets`) are, the app's base when left out
	 */
	readonly assets: Assets
	/** The game's caps (`GameView.world.limits`), the defaults for what it leaves out: this client's, not the page's */
	readonly limits: Limits
	/** What the app runs with (`ClientRuntime`): where it keeps things in the browser. The page's when left out */
	readonly runtime: ClientRuntime
	/** Elements of the page pinned to the world, over units and spots of the map: see `WorldPins` */
	readonly pins: WorldPins
	/**
	 * The look of the interface while the game runs (see `GameView.hud.theme`): `get` what it is, `set` a theme by name or
	 * values over it, `reset` to the game's, and `onChange` to hear of it. Taken off the page when the game ends
	 */
	readonly theme: ThemeControl
	/**
	 * The game's element on the page, with the canvas and the HUD in it: its theme is put on it, and keys pressed with
	 * the focus elsewhere of the page are not the game's. The canvas's parent when left out
	 */
	readonly root: HTMLElement
	/**
	 * Saving and loading where the game is played (`SaveControls`): the client's saves are made of it (`client.saves`).
	 * None without
	 */
	readonly saves?: SavesController
	/** The frame of the game: the client's phases by name, run inside the renderer's frame */
	readonly frame: ClientFrame
	/**
	 * The recording of this game, where it is played in the page and recorded (`runGame` with `replays` sets it): what a
	 * crash report's replay is
	 */
	recorder?: ReplayRecorder

	/** This object as the parts made for `GameClient` take it: the members they read are here by the same names */
	private readonly self = this as unknown as GameClient
	private readonly canvas: HTMLCanvasElement
	private readonly overlayCanvas: HTMLCanvasElement
	private readonly lookSet: UnitLooks
	private readonly mapLook: MapLook
	private readonly clientHud: ClientHud
	/** What the HUD's opaque parts lie over: the world draws nothing there (`GameView.hud.covers`) */
	private readonly hudCovers: HudCovers
	private readonly input: LiteClientInput
	private readonly talk: ClientTalk
	/** The cinematics' side of the client (`LiteCinematicBridge`): the stage they are played on, what plays them */
	private readonly cinematic: LiteCinematicBridge
	private readonly audio: AudioDirector
	private readonly running: LiteFrame
	private readonly resizeObserver: ResizeObserver
	private readonly viewListeners = new Map<string, Pick<ViewListener, 'run'>[]>()
	private readonly events: SessionEventHandlers
	private readonly life = new Lifetime('the game')
	private readonly eases = new EaseRegistry()
	private readonly viewTimers = new ViewTimers()
	private readonly times = new PhaseTimes()
	private readonly projectTo: ProjectTo = (x, y, z, out) => this.world.projectTo(x, y, z, out)
	private readonly projected = { x: 0, y: 0 }
	private readonly size = { width: 0, height: 0 }
	private stop_: ClientStop | null = null
	private readonly stopListeners = new Set<(stop: ClientStop) => void>()
	private readonly hiddenListeners = new Set<(hidden: boolean) => void>()
	private readonly savedViews = new Map<number, CameraPose>()
	private sizeChanged = false
	private resting = false
	private started = false
	/** Behind the loading screen, frames are drawn for the shaders' sake and the game does not tick (`prepare`) */
	private warming = false
	private freezes = 0
	private paceSet = 1
	private colors: TeamColors = 'game'
	private frames = 0
	private framesASecond = 0
	/** Frames a second, as the last frame went */
	get fps(): number {
		return this.framesASecond
	}
	/** The frames a second and the frame's times at the top of the screen, for who asks for them (the settings `showFps`, `showFrameTimes`) */
	readonly frameCounter: FrameCounter
	private fpsSince = 0
	private fpsFrames = 0
	private deltaMs = 16
	/** The effects, the sky and the weather the client was made with (`createWorldFx`): none, and none is drawn */
	private readonly worldFx?: WorldFx
	/** What the game's own renderers draw with, and the renderers themselves (`lite/kit`) */
	private readonly kitDraw!: KitDraw
	/** The pointer over the kit's pickable copies (`KitCopy.on`), before the game's hands */
	private kitPointer?: KitPointer
	private readonly features!: LiteFeatures
	private readonly growing!: GrowingRings
	/** How buildings look hurt and going up, in effects; none without the world's effects */
	private readonly structureFx?: StructureFx
	/** The lines around units (`lite/units/outlines.ts`): the pointer's, the selection's, a game's own */
	private unitOutlines?: UnitOutlines
	/** A unit's look as it is drawn (the game's visuals, an illusion's likeness): what a ghost is made of */
	private unitVisualOf?: (entity: EntityView) => UnitVisual | undefined
	/** The items on the ground as they are drawn (`lite/units/items.ts`): none where the game draws its own */
	private groundItems?: GroundItemsView
	private shotModels?: ShotModels
	private remainModels?: ShotModels
	/** The effects the rules play (`world.fx`), by their ids: for a stop to find, let go of once over */
	private readonly ruleEffects = new Map<number, FxHandle>()
	/** What the settings ask that the renderer does not do yet, kept so that they read back what was set */
	private readonly asked = { renderScale: 1, maxFps: 0, fxAmount: 1, debrisMost: 0, decalsAmount: 1, blood: true, hitStop: 1, inking: false }

	// ---- the faces of the client's parts: each the members the client's parts read of it, the rest said once

	/**
	 * What the picture's finish takes of the quality (the map's look itself is the world's: `LiteWorldView.picture`), a
	 * cinematic's say over it and the look beneath (`cinematic`, `beneath`: the world's picture's), and a game's own
	 * passes over it (`addPass`, `passes`: WGSL on the renderer's chain, `lite/world/picturePasses.ts`)
	 */
	readonly picture: ClientPicture = ((client: LiteGameClient) =>
		notYetPart<ClientPicture>(undefined, 'client.picture', {
			quality: 'on',
			occlusion: 'high',
			antialias: 'taa',
			// where a grade's file is (`grades/<name>.3dl`): its own address, as a game's code may say otherwise
			resolve: (path: string) => path,
			// the renderer's chain of passes after the view is always made; its anti-aliasing its temporal pass
			pipeline: true,
			samples: 1,
			// the game's look and its code over it every frame (the client's `WorldPicture.look`, `adjust`), the look drawn now
			get look() {
				return client.world.picture.look
			},
			set look(look: MapPictureLook) {
				client.world.picture.look = look as never
			},
			get adjust() {
				return client.world.picture.adjust
			},
			set adjust(adjust: LitePicture['adjust']) {
				client.world.picture.adjust = adjust
			},
			get now() {
				return client.world.picture.now
			},
			get beneath() {
				return client.world.picture.beneath
			},
			get cinematic() {
				return client.world.picture.cinematic
			},
			set cinematic(say: CinematicPicture | null) {
				client.world.picture.cinematic = say
			},
			addPass: (pass, options) => client.world.passes.add(pass, options),
			get passes() {
				return client.world.passes.passes
			}
		}))(this)
	/** The glow past the edges of what is emissive (`LiteGlow`, the world's): its quality the renderer's glow layer's */
	get glow(): LiteWorldView['glow'] {
		return this.world.glow
	}
	/** The lamps: as many as the quality says (`renderer.lamps` is the world's `lights`) */
	readonly lights: { quality: LightsQuality; add(def: LightDef): LightHandle } = ((client: LiteGameClient) =>
		notYetPart<{ quality: LightsQuality; add(def: LightDef): LightHandle }>(undefined, 'client.lights', {
			quality: 'high',
			add: (def: LightDef) => client.world.lights.add(def)
		}))(this)
	/**
	 * The levels of detail (`client.detail`: the client's own `WorldDetail`, by the renderer's camera): the units' level
	 * each, as the game, the map and each look say, by distance, pixels, region and code, the frame's budget of switches,
	 * what is selected or hovered at full, frozen, all at full, its counts; its quality the scenery's, the effects' and
	 * the bushes' too, `relevel` the scenery's
	 */
	readonly detail: WorldDetail
	/**
	 * The frame's budget for the work done in pieces (`client.frameBudget`: the client's own `FrameBudget`): begun
	 * with each frame, the layers' grass laid from its `foliage` work
	 */
	readonly frameBudget = new FrameBudget()
	/**
	 * The layers of cells (`LiteCellLayers`, in the world's `LayersSlot`), as the client's parts read them. A look set in
	 * code (`set`) is the renderer's (`GameView.lite.layers`' kind), or a `foliage` of the client's, drawn by the
	 * renderer's grass with its look; one made for Babylon's scene otherwise is not drawn, said once
	 */
	readonly cellLayers = notYetPart<{
		setDetail(amount: number): void
		set(layer: string, look: LiteLayerFactories | null | undefined): void
		of(layer: string): readonly unknown[]
		looks(layer: string): readonly unknown[]
		watch(listener: (layer: string) => void): () => void
		disturb(layer: string, at: Vec2, strength?: number): void
		readonly drawn: number
		/** The cells of the layers as they are now: what a minimap's layer reads (melee's blight) */
		readonly terrain: Terrain
	}>(undefined, 'client.cellLayers', {
		setDetail: (amount: number) => this.layerViews?.setDetail(amount),
		set: (layer, look) => this.layerViews?.set(layer, look),
		of: (layer: string) => this.layerViews?.of(layer) ?? [],
		looks: (layer: string) => this.layerViews?.looks(layer) ?? [],
		watch: (listener) => this.layerViews?.watch(listener) ?? (() => false),
		disturb: (layer, at, strength) => this.layerViews?.disturb(layer, at, strength),
		// (how many things the layers draw: defined as the client is made, over this)
		drawn: 0
	})
	private layerViews?: LiteCellLayers
	private readonly walkers: CellWalker[] = []
	private readonly walked = new Map<number, Vec2>()
	private readonly walkerAt: Vec2 = { x: 0, z: 0 }
	/** Which things cast the sun's shadow (`LiteSceneShadows`, the world's: the game's say, the map's, the game's code thing by thing) */
	get sceneShadows(): LiteWorldView['sceneShadows'] {
		return this.world.sceneShadows
	}
	/** What is seen through where it hides units (`SeeThrough`, the world's: the game's look, the map's over it) */
	get seeThrough(): LiteWorldView['seeThrough'] {
		return this.world.seeThrough
	}
	/** Babylon's choice of the meshes near the view: none on this renderer, which culls by itself (a stand-in, `enabled`) */
	readonly candidates = notYetPart<{ enabled: boolean }>(undefined, 'client.candidates', { enabled: true })
	/**
	 * The debug tools (`LiteDebugTools`): the switches, numbers and lists of the debug panel that are the game's and
	 * the screen's, the spawn tool, the effect tool, the routes, and the 📊 window's counters from the frame's phases
	 * and `renderer.stats()`
	 */
	readonly debugTools!: LiteDebugTools
	/**
	 * The entities' renderer as the client's parts read it: how high a thing is drawn, the eases, a ring on the ground,
	 * the timers, the effects (`kit.fx`), the line around what the pointer is over (`kit.hover`: `UnitOutlines`).
	 * TODO(lite): clips, the rest of the kit
	 */
	readonly renderer: {
		heightOf(id: number): number
		spanOf(id: number): { bottom: number; top: number }
		kit: ClientKit
	}

	constructor(options: LiteClientOptions) {
		try {
			const { canvas, session, renderer } = options
			this.lite = renderer
			// what is made the first time (a pipeline, a model), and the frames over the budget with it (`client.firstSeen`)
			const firstSeen = (this.firstSeen = new LiteFirstSeen(renderer))
			this.life.onDispose(() => firstSeen.dispose())
			this.root = options.root ?? canvas.parentElement ?? canvas
			const { terrain } = session
			this.canvas = canvas
			this.session = session
			// taken apart the last: the client is given it, and it outlives every part
			this.life.own(session)
			// (after the world: what draws is freed once nothing of the world holds its buffers)
			this.life.onDispose(() => renderer.dispose())
			this.log = (options.log ?? clientLog).child()
			this.log.to(this.logs.sink)
			this.life.onDispose(session.log?.to(this.logs.sink))
			this.debug = options.debug === true ? (session instanceof LocalSession ? session : undefined) : options.debug || undefined
			this.guard = new ViewGuard(this.log)
			const view = ownLooks(options.view)
			this.limits = limitsOf(view?.world?.limits)
			this.runtime = options.runtime ?? pageRuntime
			looksOfCopies(view, session.registry)
			const raced = view.races && withRaceWords(view.hud?.messages, view.races)
			this.view = guardView(raced && raced !== view.hud?.messages ? { ...view, hud: { ...view.hud, messages: raced } } : view, this.guard)
			this.words = new Words({ languages: this.view.languages, messages: () => this.view.hud?.messages, registry: () => this.session.registry })
			this.life.onDispose(this.words.onChange(() => showLanguage(this.root, this.words)))
			for (const listener of listenersOf(this.view.on)) {
				const list = this.viewListeners.get(listener.id) ?? []
				this.viewListeners.set(listener.id, [...list, listener])
			}
			this.lookSet = { ...this.view.units.looks }
			this.detail = new WorldDetail(liteDetailCamera(renderer, canvas, this.size), this.frameBudget)
			const detailOf = () => this.detail
			const bakedOf = () => (this.world?.units as Partial<UnitsView> | undefined)?.baked
			this.assets = options.assets instanceof Assets ? options.assets : new Assets(this.view.files?.assets, options.assets?.base)
			if (this.view.files?.keepFiles && !this.assets.kept) this.assets.kept = new KeptFiles(this.view.files?.keepFiles)
			this.assets.log = this.log
			this.assets.setPack(options.pack)
			this.life.own(this.assets)
			// (the game is stepped by the frames that draw it: a tick's work is not all in one of them)
			if (session instanceof LocalSession) session.spreadTicks = true
			if (options.errorPolicy && session instanceof LocalSession) session.world.errorPolicy ??= options.errorPolicy as ErrorPolicy
			const { saves } = options
			if (saves)
				this.saves = createSaves({
					scenes: [saves.slot],
					registry: () => this.session.registry,
					words: this.words,
					open: saves.open,
					store: saves.store ?? this.runtime.stores.saves ?? browserSaves(this.runtime.storage),
					playing: {
						session: () => this.session,
						scene: saves.slot,
						args: saves.args,
						name: saves.name,
						seconds: () => this.state.tick / this.session.tickRate,
						picture: () => this.snapshotPicture(SAVE_PICTURE_WIDTH)
					},
					log: this.log
				})
			this.ui = this.life.own(createUi())
			this.state = new GameState(session.registry, session.playerId, session.team)
			this.state.apply(session.snapshot())
			if (this.saves && saves?.autosave) {
				const seconds = () => this.state.tick / this.session.tickRate
				this.life.onDispose(startAutosave(this.saves, saves.autosave, seconds, 1000, seconds() > 1))
			}
			if (this.saves?.keepCheckpoints) this.life.onDispose(this.saves.keepCheckpoints())

			const { device } = renderer.card
			const adapter = (device as GPUDevice & { adapterInfo?: { vendor?: string; architecture?: string; device?: string } }).adapterInfo
			const gpu = [adapter?.vendor, adapter?.architecture || adapter?.device].filter(Boolean).join(' · ')
			this.ui.setRenderer({ name: 'WebGPU', gpu: gpu || 'unknown', webgpu: true, only: true })
			this.life.onDispose(() => this.audio?.dispose())
			this.keys = new Actions(actionsOf(this.view))
			this.keys.context = this.self
			readLayout()

			const visuals = liteOf(options.view).visuals
			// the client's own the game takes away or draws in its own way (`GameView.replace`, `.lite.replace`: C16): the
			// units, what stands still, the selection's rings, the marks on the ground left out of the lite client's views
			const taken = replacedOf(this.view, liteOf(options.view).replace)
			const { worldFx } = options
			this.worldFx = worldFx
			// (the weather's sound on the client's sounds)
			if (worldFx) worldFx.weather.falls.sounds = () => this.audio?.sounds
			if (!worldFx) notYet(this.log, 'the effects, the sky and the weather (LiteClientOptions.worldFx): none is drawn')
			const ownLayers = liteOf(options.view).layers
			const unitVisual = visuals && visualsOf(visuals, polymorphsOfView(this.view, visuals))
			this.unitVisualOf = unitVisual
			const world = (this.world = this.life.own(
				createLiteWorldView({
					renderer,
					canvas,
					size: this.size,
					terrain,
					registry: session.registry,
					view: this.view,
					assets: this.assets,
					works: this.runtime.ground,
					state: this.state,
					camera: () => {
						// the game's bounds for the camera, or the part of the map play happens in
						const play = terrain.bounds
						const bounds =
							this.view.world?.camera?.bounds ?? (play && { minX: play.x, minZ: play.z, maxX: play.x + play.width, maxZ: play.z + play.depth })
						// steeper out and flatter in as it zooms, where the game says neither
						const asked = this.view.world?.camera
						const pitch = asked?.pitch === undefined && !asked?.pitchCurve ? { pitchCurve: zoomPitch() } : {}
						return new RtsCamera(canvas, terrain, { ...asked, ...pitch, ...(bounds && { bounds }) }, this.keys)
					},
					fog: () => session.fog(),
					regions: () => session.regions,
					environment: session.environment,
					scenery: {
						modelUrl: (src) => this.assets.modelUrl(src),
						levelsOf: (src) => this.assets.levelsOf(src),
						textureUrl: (path) => this.assets.textureUrl(path)
					},
					// (a look of several models is one look a model: `modelUnits.ts`)
					visualOf: unitVisual,
					// the models' files, how the types are baked and die, their levels, the rally flag and the buffs' ball
					unitsOptions: {
						...unitsOptionsOf({
							view: this.view,
							assets: this.assets,
							canvas,
							selected: (id) => !!this.controller?.selection.includes(id),
							mapDetail: () => session.environment?.detail,
							picker: this.detail
						}),
						onModelBuilt: (src, ms) => firstSeen.model(src, ms),
						// what the dead leave behind (`DeathDef.remains`), read as the scenery reads its files
						remains: (this.remainModels = new ShotModels(renderer, this.assets, true)),
						...(taken.has('units') && { units: false }),
						...(taken.has('statics') && { resources: false }),
						// a clip's marks played on the unit (the blow, a footstep, an effect, a sound), the audio told a swing's
						// blow is its clip's to sound
						onMark: (id, mark, clip) => this.playMark(id, mark, clip),
						claimBlow: (id) => this.audio?.claimBlow(id),
						onStage: (id, stage) => this.structureFx?.stage(id, stage),
						// what the feel of a hit plays outside the units: the camera's shake, the sounds, the words, the effects
						feelHost: {
							shake: (x, z, strength) => this.camera?.shake(x, z, strength),
							sound: (name, at, volume) => this.audio?.sounds.play(name, at, volume),
							float: (def, on) => void this.talk?.floating.show(def, { on: on.id, entity: on, kind: 'feel' }),
							fx: worldFx && ((effect, given) => worldFx.fx.play(effect, given)),
							trails: () => worldFx?.fx.trails,
							hitStop: () => this.asked.hitStop,
							blood: { blood: this.view.units?.blood, bloodFor: this.view.units?.bloodFor },
							bleeds: () => this.asked.blood,
							kit: () => this.renderer?.kit
						}
					},
					fx: worldFx?.slot,
					// the game's layers of cells, by the parts its view gives them for this renderer. TODO(lite): a style's
					// bushes as models (`models`: the scenery keeps its own to itself)
					layers: (context) =>
						// (with the map's bushes laid over them, as the client's world lays them: `layMapBushes`)
						(this.layerViews = new LiteCellLayers(renderer, terrain, layMapBushes(ownLayers as never, session.environment?.bushes) as never, {
							ground: context.paint,
							wind: context.wind,
							play: (sound, at, volume) => this.audio?.sounds.play(sound, at, volume),
							effect: worldFx && ((effect, given) => void worldFx.fx.play(effect as never, given)),
							asset: (path) => `${appBase()}${path}`,
							sees: context.sees,
							log: (message) => this.log.warn('cellLayers', message),
							values: (layer) => {
								const def = session.registry.cellLayers.find((each) => each.id === layer)
								return def && cellLayerValues(def).map((each) => each.value)
							},
							groundPaintEvery: this.limits.groundPaintEvery,
							budget: this.frameBudget,
							// (the bushes' levels by the quality)
							detail: {
								get scale() {
									return detailOf().quality
								}
							},
							tileset: context.tileset,
							groundColors: () => context.ground.groundColors(),
							// the fire over burning grass: its effects, its lights along the front, its crackle, how long each style burns
							fx: worldFx?.fx,
							lights: fireLights(context.lights, () => this.lights.quality as LightsQuality),
							loop: (sound) => this.audio?.sounds.loop(sound, 'effects'),
							burns: (layer, value) => foliageBurnsOf(session.registry, layer, value)
						})),
					environmentParts: worldFx?.parts,
					sounds: () => this.audio?.sounds,
					log: this.log
				})
			))
			this.camera = world.camera
			Object.defineProperty(this.cellLayers, 'drawn', { get: () => this.layerViews?.drawn ?? 0 })
			// the cells of the layers as they are now (`CellLayerViews.terrain`): what a minimap's layer reads (melee's blight)
			Object.defineProperty(this.cellLayers, 'terrain', { get: () => this.layerViews?.terrain ?? terrain })
			// the levels of detail by the quality (`client.detail.quality`: the units' levels, the scenery's, how far the
			// effects are drawn whole, the bushes' levels), as the game and the map say, the hovered and the selected at full
			const detail = this.detail
			let detailQuality = 1
			Object.defineProperty(detail, 'quality', {
				get: () => detailQuality,
				set: (quality: number) => {
					detailQuality = quality
					world.detailQuality = quality
					detail.relevel()
				}
			})
			const relevel = detail.relevel.bind(detail)
			detail.relevel = () => {
				relevel()
				this.world?.doodads?.relevel()
			}
			detail.map = session.environment?.detail
			detail.focus = () => this.camera.focus
			detail.hour = () => this.state.hour ?? 12
			detail.regionsAt = (x, z) => session.regions.filter((region) => inShape(region.shape, { x, z })).map((region) => region.name)
			detail.selected = (target) => !!target.entity && !!this.controller?.selection.includes(target.entity.id)
			detail.hovered = (target) => !!target.entity && this.input?.hoveredId === target.entity.id
			// what the scenery's levels go by beside the distance, as the units' do: the regions the camera is over, the screen
			const doodads = world.doodads
			if (doodads)
				doodads.sense = () => {
					const focus = this.camera.focus
					return {
						regions: detail.regionsAt?.(focus.x, focus.z) ?? [],
						screen: this.size.height || canvas?.clientHeight || canvas?.height || 720,
						hour: this.state.hour ?? 12
					}
				}
			this.life.onDispose(withDetail(detail, this.view.world?.detail))
			this.life.onDispose(() => detail.dispose())
			if (worldFx) worldFx.fx.detailScale = () => detailQuality
			this.frameBudget.set(this.view.world?.frameBudget)
			world.walkers = (alpha) => liteWalkers(this.state, alpha, this.walkers, this.walked, this.walkerAt)
			// those selected, for a see-through of `who: 'selected'` (the hands are made below)
			const noneSelected: ReadonlySet<number> = new Set()
			world.selected = () => this.controller?.selected ?? noneSelected
			world.pointed = () => (this.pointer && world.screen.groundAt(this.pointer.x, this.pointer.y)) ?? undefined
			const units = world.units as Partial<UnitsView> | undefined
			if (units?.outline) {
				// (a doodad lifted onto a copy of its own while it is, an item as it is drawn: by their views)
				const outlines = (this.unitOutlines = new UnitOutlines(renderer, units as UnitsView, {
					doodads: () => world.doodads,
					items: () => this.groundItems
				}))
				this.life.onDispose(() => outlines.dispose())
			}
			const visualOf = (id: number) => {
				// (an enemy gone unseen is still drawn as it fades: its plate stands over its head till then)
				const entity = this.state.get(id) ?? units?.fadingAway?.().find((each) => each.id === id)
				return entity && visuals?.[entity.def.id]
			}
			// what one renderer gives the others and the game, by name: the client's own, the units and the marks
			const services = new LiteServices()
			const inking = () => this.inking
			// (the units taken away: what the game's own provides in their place)
			if (units?.drawn && !taken.has('units')) {
				const view = units as UnitsView
				services.provide(LITE_UNITS, {
					drawn: (id) => view.drawn(id),
					tint: (id, color) => view.tint(id, color as [number, number, number] | null),
					setAlpha: (id, alpha) => view.setAlpha(id, alpha),
					hide: (id, hidden) => view.hide(id, hidden),
					letGo: (id) => view.letGo(id),
					playClip: (id, clip, options) => view.playClip(id, clip, options),
					releaseClip: (id) => view.releaseClip(id),
					stopClip: (id) => view.stopClip(id),
					clipsOf: (id) => view.clipsOf(id),
					marksOf: (id) => view.marksOf(id),
					swing: (id) => view.swing(id),
					point: (id, name) => view.point(id, name),
					outline: (id, style) => view.outline(id, style),
					liftOf: (id) => view.liftOf(id),
					setMaterial: (id, name, def) => view.setMaterial(id, name, def),
					partsOf: (id) => view.partsOf(id),
					setPart: (id, name, say) =>
						view.setPart(id, name, say && { hidden: say.hidden, tint: say.tint && [say.tint[0], say.tint[1], say.tint[2]] }),
					afterClips: (id, turn) => view.afterClips(id, turn),
					breakApart: (at, pieces, options) => view.breakApart(at, pieces, options)
				})
			}
			// (the marks taken away: what the game's own provides in their place, or nothing)
			if (!taken.has('marks')) services.provide(LITE_MARKS, { ring: (x, z, color, from, to) => this.growing.add(x, z, color, from, to) })
			this.renderer = notYetPart(this.log, 'client.renderer', {
				heightOf: (id: number) => {
					const visual = visualOf(id)
					return (visual?.height ?? 2) + (visual?.altitude ?? 0) + (units?.liftOf?.(id) ?? 0)
				},
				spanOf: (id: number) => {
					const visual = visualOf(id)
					return { bottom: visual?.altitude ?? 0, top: (visual?.height ?? 2) + (visual?.altitude ?? 0) }
				},
				setSelection: () => {},
				kit: notYetPart<ClientKit>(this.log, 'client.renderer.kit', {
					eases: this.eases,
					timers: this.viewTimers,
					state: this.state,
					terrain,
					// the services by name (`lite/kit/services.ts`), and the names the game knows that go through them
					provide: <T>(service: Service<T>, made: T) => services.provide(service, made),
					require: <T>(service: Service<T>) => services.require(service),
					optional: <T>(service: Service<T>) => services.optional(service),
					drawn: (id: number) => services.require(LITE_UNITS).drawn(id),
					tint: (id: number, color: readonly [number, number, number] | null) => services.require(LITE_UNITS).tint(id, color),
					setAlpha: (id: number, alpha: number) => services.require(LITE_UNITS).setAlpha(id, alpha),
					hide: (id: number, hidden: boolean) => services.require(LITE_UNITS).hide(id, hidden),
					letGo: (id: number) => services.require(LITE_UNITS).letGo(id),
					playClip: (id: number, clip: string, options?: ClipOptions) => services.require(LITE_UNITS).playClip(id, clip, options),
					releaseClip: (id: number) => services.require(LITE_UNITS).releaseClip(id),
					stopClip: (id: number) => services.require(LITE_UNITS).stopClip(id),
					clipsOf: (id: number) => services.require(LITE_UNITS).clipsOf(id),
					marksOf: (id: number) => services.require(LITE_UNITS).marksOf(id),
					swing: (id: number) => services.require(LITE_UNITS).swing(id),
					breakApart: (...args: Parameters<LiteUnitsService['breakApart']>) => services.require(LITE_UNITS).breakApart(...args),
					// a material over one of an entity's model's, for it alone (`UnitsView.setMaterial`); a model's meshes
					// (`kit.model`): Babylon's, said once by the stand-in
					setMaterial: (id: number, name: string, def: MaterialDef | null) => services.require(LITE_UNITS).setMaterial?.(id, name, def),
					// a part of an entity's model by its name, hidden or recoloured alone (`UnitsView.setPart`)
					partsOf: (id: number) => services.require(LITE_UNITS).partsOf?.(id) ?? [],
					setPart: (id: number, name: string, say: Parameters<NonNullable<LiteUnitsService['setPart']>>[2]) =>
						services.require(LITE_UNITS).setPart?.(id, name, say) ?? false,
					// a game's turns of an entity's bones after its clips (`UnitsView.afterClips`; Babylon's are its model's
					// nodes, `kit.model(id)`, turned after the scene's animations)
					afterClips: (id: number, turn: (bones: LiteBones, dt: number) => void) => services.require(LITE_UNITS).afterClips(id, turn),
					// the marks of an entity's clips as they are reached, until let go of
					onMark: (id: number, listener: (mark: string, clip: string) => void) => this.onMark(id, listener),
					sound: (name: string, at?: { x: number; z: number }, volume?: number) => void this.audio?.sounds.play(name, at, volume),
					point: (id: number, name: string) => services.require(LITE_UNITS).point(id, name),
					// a flash by hand: the entity tinted, and its own colour again after the seconds
					flash: (id: number, color: readonly [number, number, number], seconds = 0.2) => {
						services.require(LITE_UNITS).tint(id, color)
						this.viewTimers.after(seconds, () => services.optional(LITE_UNITS)?.tint(id, null))
					},
					shake: (x: number, z: number, strength: number) => this.camera.shake(x, z, strength),
					// what the game's looks say, as far as a renderer of the game's reads them (the client's `GameLooks`)
					looks: {
						itemLook: (item: string) => this.view.units?.items?.for?.(item) ?? this.view.units?.items?.looks?.[item],
						marks: this.view.fx?.marks ?? {},
						ink: this.view.units?.ink ?? {},
						blood: this.view.units?.blood ?? {},
						// how every type whose look says nothing of it is baked, the game's say as it runs (the units' view's)
						get baked() {
							return bakedOf()
						},
						set baked(baked: boolean | { near?: number; most?: number } | undefined) {
							const units = world.units as Partial<UnitsView> | undefined
							if (units && 'baked' in units) units.baked = baked === true ? {} : baked
						}
					},
					daylight: () => world.daylight.level,
					sees: (x: number, z: number) => world.fogAt(x, z, 'visible'),
					setInking: (on: boolean) => void (this.inking = on),
					get inking() {
						return inking()
					},
					// blood: a game's renderer's where one provides it; the client draws none on this renderer
					bleed: (at: { x: number; z: number }, look: Record<string, unknown>, from?: { x: number; z: number }) => {
						const blood = services.optional(LITE_BLOOD)
						if (blood) blood.bleed(at, look, from)
						else notYet(this.log, 'client.renderer.kit.bleed: no blood is drawn on this renderer (none provides `blood`)')
					},
					// a ring on the ground, growing and fading (a ping's, a spell's): the marks' service
					ring: (x: number, z: number, color: readonly [number, number, number], from: number, to: number) =>
						services.require(LITE_MARKS).ring(x, z, color, from, to),
					hover: (id: number | undefined, look: OutlineLook | undefined) => this.unitOutlines?.hover(id, look),
					// the effects (`lite/fx`: `FxView` in the world's `FxSlot`); a stand-in that plays nothing where the client has none
					fx:
						worldFx?.fx ??
						notYetPart<FxView>(this.log, 'client.fx', {
							play: () => (notYet(this.log, 'client.fx.play: no effect is drawn'), NO_FX as unknown as FxHandle),
							defs: { ...this.view.fx?.defs }
						} as Partial<FxView>)
				})
			})
			// what the game draws by itself (`GameView.lite.renderers`), from the kit: shapes, lamps, effects, rings
			this.growing = new GrowingRings(world.terrainView.rings)
			this.life.onDispose(() => this.growing.dispose())
			// what the looks put on buildings: smoke and fire as they are hurt, dust and sparks as they go up
			if (worldFx && unitVisual) {
				this.structureFx = this.life.own(
					new StructureFx({
						entities: this.state.entities,
						lookOf: unitVisual,
						play: (effect, given) => worldFx.fx.play(effect, given),
						sound: (name, at) => this.audio?.sounds.play(name, at),
						get dropped() {
							return worldFx.fx.dropped
						}
					})
				)
			}
			this.kitDraw = createKitDraw(renderer)
			this.life.onDispose(() => this.kitDraw.dispose())
			// the camera as the game's renderers read it, as it stands this frame (the world's frame placed it before theirs)
			const { maths } = world
			const pointerRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
			const kitPointer = (this.kitPointer = new KitPointer(this.canvas, this.kitDraw, (x, y) => maths.rayTo(x, y, pointerRay)))
			this.life.onDispose(() => kitPointer.dispose())
			const kitView: KitView = {
				get eye() {
					return maths.eye
				},
				get width() {
					return maths.width
				},
				get height() {
					return maths.height
				},
				axes() {
					const m = maths.view
					return {
						right: { x: m[0], y: m[4], z: m[8] },
						up: { x: m[1], y: m[5], z: m[9] },
						forward: { x: m[2], y: m[6], z: m[10] }
					}
				},
				rayTo: (x, y) => maths.rayTo(x, y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }),
				at(x, y, distance) {
					const { direction } = kitView.rayTo(x * maths.width, y * maths.height)
					const { eye } = maths
					return { x: eye.x + direction.x * distance, y: eye.y + direction.y * distance, z: eye.z + direction.z * distance }
				},
				project: (x, y, z) => maths.project(x, y, z)
			}
			const kit: LiteRenderKit = {
				state: this.state,
				terrain,
				draw: this.kitDraw,
				view: kitView,
				lamps: world.lights,
				fx: worldFx?.fx,
				rings: world.terrainView.rings,
				ring: (x, z, colour, from, to) =>
					taken.has('marks') ? services.optional(LITE_MARKS)?.ring(x, z, colour, from, to) : this.growing.add(x, z, colour, from, to),
				drawn: (id) => units?.drawn?.(id),
				visualOf: (entity) => visuals?.[entity.def.id],
				root: this.root,
				eases: this.eases,
				timers: this.viewTimers,
				log: this.log,
				provide: (service, made) => services.provide(service, made),
				require: (service) => services.require(service),
				optional: (service) => services.optional(service)
			}
			// after the game's own (their names in the guard are their places in its list): what attacks send on their
			// way and what abilities look like, which the client draws for every game (`lite/projectiles`, `lite/spells`)
			const shotModels = new ShotModels(renderer, this.assets)
			this.shotModels = shotModels
			this.life.onDispose(() => shotModels.dispose())
			world.reloaders.push((files) => shotModels.reload(files))
			const { remainModels } = this
			if (remainModels) {
				this.life.onDispose(() => remainModels.dispose())
				world.reloaders.push((files) => remainModels.reload(files))
			}
			// the client's own the game can replace or take away (`GameView.replace`, `GameView.lite.replace`)
			const core = coreRenderers(
				this.view,
				liteOf(options.view).replace,
				{
					projectiles: liteProjectiles({
						visualOf: (entity) => visuals && unitVisual?.(entity),
						lookOf: (type) => visuals?.[type],
						point: (id, name) => units?.point?.(id, name),
						// a shot's own model, read as the scenery reads its files
						models: shotModels
					}),
					// the items on the ground, as the game says each looks (`lite/units/items.ts`)
					groundItems: (made) => {
						const itemModels = new ItemModels(renderer, this.assets)
						const items = (this.groundItems = new GroundItemsView({
							...made,
							renderer,
							itemLook: (item) => this.view.units?.items?.for?.(item) ?? this.view.units?.items?.looks?.[item],
							models: itemModels
						}))
						// (a model file changed on disk: the items drawn with it drawn again of the new)
						const reload = async (files: readonly string[]) => items.reloaded(await itemModels.reload(files))
						world.reloaders.push(reload)
						return {
							frame: () => items.frame(),
							dispose: () => {
								items.dispose()
								itemModels.dispose()
								world.reloaders.splice(world.reloaders.indexOf(reload) >>> 0, 1)
								if (this.groundItems === items) this.groundItems = undefined
							}
						}
					}
				},
				this.log
			)
			const drawnBy = [
				...(liteOf(options.view).renderers ?? []),
				...[core.get('projectiles')].filter((make) => !!make),
				liteSpells({ looks: this.view.fx?.abilities?.looks ?? {}, lookFor: this.view.fx?.abilities?.for, styles: this.view.fx?.abilities?.styles }),
				// the marks on the ground for an impact, a level up, an area revealed (`GameView.fx.marks`)
				...(taken.has('marks') ? [] : [liteGroundMarks({ marks: this.view.fx?.marks })]),
				...[...core].filter(([name]) => name !== 'projectiles').map(([, make]) => make)
			]
			this.features = new LiteFeatures(kit, drawnBy, this.guard)
			this.life.onDispose(() => this.features.dispose())
			// (what stands as the game starts: the renderers hear of every entity once)
			this.features.sync({ added: [...this.state.entities.values()], removed: [], events: [], landed: [] } as unknown as StateChanges)
			// the map's bushes as the rules or this screen's code say them anew, laid over the game's layers on this renderer
			this.mapLook = new MapLook(
				world.environment,
				this.cellLayers as never,
				{ ground: { cellLayers: (ownLayers ?? {}) as never } },
				session.environment
			)
			world.daylight.update(this.state.hour, this.state.report)
			this.camera.lookAt(options.lookAt ?? { x: terrain.width / 2, z: terrain.depth / 2 })
			if (options.startView) {
				const camera = session.cameras.find((other) => other.name === options.startView)
				if (camera) this.camera.setPose({ x: camera.x, z: camera.z, distance: camera.distance, yaw: camera.yaw, pitch: camera.pitch })
			}
			this.looks = new ClientLooks(this.lookSet, {
				modelsOf: () => [],
				load: async () => {},
				// a type's look given in code: drawn on the renderer over its visual (`visualOfLook`), every unit of it anew
				redraw: (type) => {
					this.clientHud.forgetType(type)
					const look = this.lookSet[type]
					if (visuals && look) visuals[type] = visualOfLook(look, visuals[type])
					;(world.units as Partial<UnitsView> | undefined)?.redrawLooks?.()
				}
			})
			world.setDoodads(session.doodads as MapDoodad[])
			// a gate opened or shut by the rules: its leaves with it (`SceneryView.openGate`), in a cinematic as in play
			this.viewListeners.set(gateChanged.id, [
				...(this.viewListeners.get(gateChanged.id) ?? []),
				viewListener(gateChanged, ({ name, open }) => world.doodads?.openGate(name, open))
			])
			// the scenery they changed: a house gone in its ruin's place
			this.viewListeners.set(sceneryChanged.id, [
				...(this.viewListeners.get(sceneryChanged.id) ?? []),
				viewListener(sceneryChanged, (change) => world.changeScenery(change))
			])

			// over the view and the bars, under the HUD
			const layer = document.createElement('div')
			Object.assign(layer.style, { pointerEvents: 'none', position: 'absolute', inset: '0', overflow: 'hidden' })
			layer.dataset.pins = ''
			options.overlay.after(layer)
			this.overlayCanvas = options.overlay
			this.life.onDispose(() => {
				this.pins.clear()
				layer.remove()
			})
			this.pins = new WorldPins(
				layer,
				this.state,
				terrain,
				(id) => this.renderer.heightOf(id),
				this.projectTo,
				(x, z) => {
					const fog = this.session.fog()
					return fog.revealed || !!fog.visible[Math.floor(z) * fog.width + Math.floor(x)]
				}
			)
			this.theme = this.life.own(new ThemeControl(this.view.hud?.theme, this.root))
			// what is said to the player: the alerts, the pings' marks (plates of the effects' glow: `FxPings`), the floating
			// words (a float in the world on plates of a stream of its own: `LiteFloatWorld`), the dialog's queue
			this.talk = this.life.own(
				new ClientTalk(this.self, {
					canvas,
					floats: {
						scene: () => renderer as never,
						world: (scene) => new LiteFloatWorld(scene, renderer, () => world.maths.view) as never
					},
					...(worldFx && {
						pingMarks: () => {
							const marks = new FxPings(worldFx.fx.glow, worldFx.fx.sheets, (x, z) => terrain.heightAt(x, z))
							return {
								show: (def, color, x, z, seconds) => marks.show(def, color, x, z, seconds),
								// the marks shown now (as the client's `PingMarks.count`: what the browser tests count)
								get count() {
									return marks.count
								},
								// (half of what a mark is across on the screen: its size by its distance, through the lens)
								screenRadius: () => (0.034 * (this.size.height || canvas.clientHeight)) / (2 * Math.tan(this.camera.view.fov / 2)) / 2,
								frame: (dt) => marks.frame(dt, this.camera.eye),
								dispose: () => marks.clear()
							}
						}
					})
				})
			)
			this.audio = new AudioDirector(
				session,
				this.state,
				this.view.sounds,
				() => ({ x: this.camera.focus.x, z: this.camera.focus.z, yaw: this.camera.yaw }),
				this.assets,
				this.limits,
				this.runtime.storage,
				options.mixer
			)
			this.audio.sounds.log = this.log
			this.audio.sounds.onMix = (muted, levels) => (this.ui.setMuted(muted), this.ui.setLevels(levels))
			this.audio.sounds.onMix(this.audio.sounds.isMuted, this.audio.sounds.levels())
			this.audio.sounds.define(this.view.sounds?.defs)
			this.audio.sounds.setEmitters(session.environment?.sounds)
			if (!options.keepsMusic) {
				const { sounds } = this.audio
				const tracks = session.environment?.music?.length ? session.environment.music : (this.view.sounds?.music ?? [])
				sounds.setMusic(tracks, { crossfade: sounds.musicTracks.length ? sounds.mixer.crossfade : 0 })
			}

			this.controller = new Hands(session, this.state, this.ui, this.view, this.keys, this.self)
			this.frameCounter = this.life.own(new FrameCounter(this.root, renderer, () => this.framesASecond))
			this.debugTools = new LiteDebugTools(
				{
					lite: renderer,
					session,
					state: this.state,
					controller: this.controller,
					view: this.view,
					ui: this.ui,
					debug: this.debug,
					fps: () => this.framesASecond,
					focus: () => this.camera.focus,
					fx: () => worldFx?.fx,
					scenery: () => world.doodads?.stats as never,
					budget: () => this.frameBudget.sample(),
					firstSeen: () => firstSeen.sample(),
					particles: () => worldFx?.fx.draw.stats.particles ?? 0,
					// what the debug views draw with (`debugViews.ts`): the navmesh where the simulation runs here, the
					// very pick a click makes, the fog's texture, what is drawn at which level
					views: {
						canvas,
						nav: this.debug && (() => this.debug!.world.nav),
						pick: (x, y) => {
							const entity = world.screen.entityAt(x, y)
							if (entity) return entity.id
							const doodad = world.screen.hitAt(x, y, ['doodad'])
							if (doodad) return `doodad ${doodad.id}`
							const item = world.screen.itemAt(x, y)
							return item === undefined ? undefined : `item ${item}`
						},
						fog: () => world.fog,
						levels: (visit) => {
							;(world.units as Partial<UnitsView> | undefined)?.levels?.(visit)
							world.doodads?.levels(visit)
						}
					}
				},
				this.times
			)
			this.life.onDispose(() => this.debugTools.dispose())
			this.pings = new PlayerPings(
				{
					send: (point, kind, to) => this.controller.ping(point, kind, to),
					allowed: () => pingKinds(session.registry),
					warn: (message) => this.log.warn('pings', message),
					now: () => performance.now() / 1000
				},
				this.view.pings?.kinds
			)
			this.pingWheel = new PingWheel(this.pings, this.view.pings?.wheel)
			const ownWheel = this.view.pings?.wheel?.render
			if (typeof ownWheel === 'function') {
				const element = document.createElement('div')
				element.dataset.pingWheelLayer = ''
				const removeLayer = this.addLayer(element, { over: 'bars' })
				const unmount = ownWheel(element, this.pingWheel)
				this.life.onDispose(() => {
					unmount()
					removeLayer()
				})
			}
			this.menu = createPauseMenu(this.self)
			this.score = new ClientScore(session.registry, () => this.state.players, this.view.hud?.score)
			this.connection = this.life.own(createConnection(this.self, options.reconnect))
			this.endings = createEndings(this.self)
			// the cinematics' side: the stage they are played on, what plays them, the screen's frame, the transitions
			const client = this
			this.cinematic = new LiteCinematicBridge(this.self, {
				renderer,
				canvas,
				size: this.size,
				camera: this.camera,
				started: () => this.started,
				look: this.mapLook,
				projectTo: this.projectTo,
				eases: this.eases,
				timers: this.viewTimers,
				units: () => this.world.units as Partial<UnitsView> | undefined,
				heightOf: (id) => this.renderer.heightOf(id),
				fx: (name, play) => (this.renderer.kit.fx as { play?: LiteCinematicParts['fx'] }).play?.(name, play),
				sight: this.world.sight,
				notYet: (what) => notYet(this.log, what),
				picture: {
					get cinematic() {
						return client.world.picture.cinematic
					},
					set cinematic(say) {
						client.world.picture.cinematic = say
					},
					get beneath() {
						return client.world.picture.beneath
					},
					finished: () => this.picture.quality !== 'off'
				}
			})
			// the first taken apart: a cinematic playing is over with the game, before anything it reaches is gone
			this.life.onDispose(() => this.cinematic.player.stopAll())
			// how much drawing asks of the device: the client's own `Quality`, its knobs written into the renderer
			const { sun } = renderer
			const passTimes = litePassTimes(renderer)
			this.quality = new Quality(
				this.self,
				{
					engine: { getInfo: () => ({ vendor: adapter?.vendor ?? '', renderer: adapter?.architecture ?? adapter?.device ?? '' }) },
					sun: {
						get shadowEnabled() {
							return sun.shadows
						},
						set shadowEnabled(on: boolean) {
							sun.shadows = on
						}
					},
					// the map's size and its parts, as the quality sets them (`renderer.shadows`: the targets made again)
					shadows: {
						get mapSize() {
							return renderer.shadows.size
						},
						set mapSize(size: number) {
							if (size > 0) renderer.shadows.size = size
						},
						get numCascades() {
							return renderer.shadows.cascades
						},
						set numCascades(count: number) {
							renderer.shadows.cascades = count >= 3 ? 3 : 2
						}
					},
					antialias: options.antialias ?? true,
					start: options.qualityStart,
					kept: options.qualityKept,
					// (the card's passes timed from the first slow stretch to the offer: the renderer's own, `passTimes.ts`)
					passes: () => passTimes
				} as never,
				this.view.world?.quality
			)
			this.wirePicture()
			// (the world's part of the effects' quality, as it is set now)
			this.fxDetail()
			this.input = this.life.own(
				new LiteClientInput(this.self, {
					canvas,
					audio: this.audio,
					hud: () => this.clientHud,
					rings: world.terrainView.rings,
					camera: this.camera,
					draw: this.kitDraw,
					kitCursor: () => this.kitPointer?.cursor,
					heightOf: (type) => visuals?.[type]?.height,
					outline: (id, look) => this.outline(id, look),
					light: (id, colour, strength, seconds) =>
						(units as Partial<UnitsView> | undefined)?.flash?.(id, [colour[0], colour[1], colour[2]], strength, seconds),
					// a building being placed drawn as its own model, seen through: a prop of the units' view (the client's PlacementGhost)
					...(units?.prop && {
						ghostModels: {
							modelOf: (type: string) => visuals?.[type]?.model,
							prop: (model: ModelDef, at: { x: number; z: number }) => (units as UnitsView).prop(model, at),
							tint: (id: number, colour: readonly [number, number, number]) => (units as UnitsView).tint(id, [...colour], 1),
							hide: (id: number, hidden: boolean) => (units as UnitsView).hide(id, hidden)
						}
					}),
					// (the selection's rings a game's own: told the selection and the box's preview, none drawn here)
					...(taken.has('rings') && { ringsOf: () => services.optional(LITE_RINGS) })
				})
			)
			this.clientHud = this.life.own(
				new ClientHud(this.self as never, {
					overlay: options.overlay,
					layer,
					looks: this.lookSet,
					projectTo: this.projectTo,
					eye: () => {
						const [x, y, z] = this.camera.eye
						return { x, y, z }
					},
					...(units?.fadingAway && {
						unseen: { leaving: () => (units as UnitsView).fadingAway(), share: (id: number) => (units as UnitsView).barShareOf(id) }
					}),
					screen: { projectLines: (lines) => this.projectLines(lines) },
					input: this.input,
					talk: this.talk
				})
			)
			this.hudCovers = new HudCovers({
				root: this.root,
				canvas: () => this.canvas.getBoundingClientRect(),
				covers: () => this.view.hud?.covers,
				scale: () => this.clientHud.scale(),
				shown: () => !this.ui.hudHidden() && this.state.outcome === 'playing'
			})
			// the portraits: the selection's face and a speaker's, live on the stage of `lite/previews` (`portraits` below)
			this.resizeObserver = new ResizeObserver(() => this.resizeSoon())
			this.life.onDispose(() => this.resizeObserver.disconnect())
			this.resizeObserver.observe(canvas)
			this.resize()
			const hidden = () => this.hiddenChanged()
			document.addEventListener('visibilitychange', hidden)
			this.life.onDispose(() => document.removeEventListener('visibilitychange', hidden))
			this.settings = new Settings(this.self, this.view.hud?.settings, options.settingsStore, this.view.languages)
			this.settings.applyAll()
			this.life.onDispose(this.quality.listen())
			this.life.onDispose(
				hotTarget({
					game: session.registry.game,
					module: () => session.registry.module,
					rules: (game) => this.takeRules(game),
					view: (view) => this.takeView(view),
					files: (changed) => this.world.reloadFiles(changed)
				})
			)
			this.keys.onChange((kept) => this.settings.set('keys', JSON.stringify(kept)))
			this.life.onDispose(() => renderer.stop())
			const cameraOrders = new CameraOrders(this.camera as never, (name) => this.eases.of(name))
			this.camera.onBoundsChanged = (change) => {
				for (const listener of this.viewListeners.get('boundsChanged') ?? []) listener.run(change, this.self)
			}
			// what the client does with each of the game's events: what is said to the player, and the rest
			this.events = {
				...this.talk.events,
				game: (event) => {
					for (const listener of this.viewListeners.get(event.event) ?? []) listener.run(event.payload, this.self)
				},
				cinematic: (event) => this.cinematic.player.fromRules(event),
				cinematicCue: (event) => this.cinematic.player.cue(event.cue, event.params),
				camera: (event) => cameraOrders.heard(event),
				fx: (event) => this.playRuleEffect(event),
				fxStop: (event) => this.ruleEffects.get(event.id)?.stop(event.fade === undefined ? undefined : { mode: 'fade', fade: event.fade }),
				command: (event) => this.controller.answered(event.seq, !!event.refusal),
				cells: (event) => this.layerViews?.lay(event.layer, event.at, event.over, event.seen),
				ground: (event) => {
					this.world.groundChanged(event.patch)
					this.clientHud.groundChanged(event.patch)
				},
				rustle: (event) => this.layerViews?.disturb(event.layer, event, event.entered ? 1.5 : 1),
				gust: (event) => this.gust(event, event),
				redefined: (event) => {
					if (event.kind === 'units') this.state.retype()
					if (typeof event.values[COPY_OF] === 'string') this.copied(event.kind, event.definition)
				},
				environment: (event) => this.mapLook.replace(event.environment, { over: event.over })
			}
			// the frame: the client's phases, the world's own by `LiteWorldView`, the rest by the parts here
			const { audio, talk, score, ui } = this
			let shownOutcome = 'playing'
			const perf = this.times
			world.times = perf
			this.running = runFrame(
				renderer,
				{
					// (behind the loading screen the frames are the shaders': the game does not tick)
					session: {
						update: (dt) => {
							if (this.warming) return []
							const snapshots = session.update(dt)
							// (a tick still to be told of: its fog is shown with what it did, in the next frame)
							world.fog.waits = session instanceof LocalSession && session.owing
							return snapshots
						},
						get alpha() {
							return session.alpha
						},
						get predicted() {
							return session.predicted
						},
						tickRate: session.tickRate,
						get failure() {
							return session.failure
						}
					},
					state: this.state,
					world,
					camera: this.camera,
					frameTime: this.limits.frameTime,
					measure: () => this.measure(),
					hour: () => this.cinematic.hourDrawn,
					applied: (changes: StateChanges, snapshot: Snapshot) => {
						this.features.sync(changes)
						cameraOrders.told(snapshot.camera)
						for (const shot of changes.landed) audio.landed(shot)
						for (const event of changes.events) {
							audio.hear(event, changes.removed)
							this.structureFx?.hear(event)
							talk.floating.add(event, changes.removed)
							this.cinematic.heard(event)
							handleEvent(this.events, event)
						}
						// the debug tools show what is so, not what was asked: a switch flips once the simulation has done it (a
						// command takes a tick), and whatever else changed it, code or another player, shows too
						this.debugTools.sync()
					},
					settle: () => {
						score.take(this.state.score, this.state.scoreLine)
						if (this.state.outcome !== shownOutcome) {
							shownOutcome = this.state.outcome
							ui.setOutcome(this.state.outcome)
							audio.outcome(this.state.outcome)
						}
						this.controller.prune()
						this.controller.expirePending()
					},
					follow: (frame) => this.input.followCamera(frame.alpha, frame.dt),
					cinematic: (frame) => {
						audio.cinematic = this.cinematic.playing
						this.cinematic.frame(frame.frozen ? 0 : frame.dt)
						this.world.film = this.cinematic.playing
					},
					marks: (frame) => {
						this.input.drawMarks(frame)
						const dt = frame.frozen ? 0 : frame.dt
						this.growing.frame(dt)
						this.structureFx?.frame(dt)
						this.features.frame(frame.alpha, dt)
						// what the pointer is over, asked again as the copies and the camera moved under it
						this.kitPointer?.frame()
						const { seeThrough } = this.world
						const { shaped, beside, settings } = seeThrough
						this.unitOutlines?.shapes(shaped, settings.silhouettes, (id) => paler(this.state.player(this.state.get(id)?.owner ?? 0).color), beside)
						this.unitOutlines?.frame(dt, this.controller.selected, this.view.units?.select, (id) => this.state.get(id))
						// (the last before the picture: a part of the HUD taken away this frame is seen behind in it)
						renderer.covers = this.hudCovers.frame(frame.dt)
					},
					overlay: (frame) => {
						this.clientHud.drawOverlay(frame)
						this.pins.update(frame.alpha, this.size.width, this.size.height)
						this.cinematic.update(frame.alpha, this.size.width, this.size.height)
					},
					hud: (frame) => {
						this.input.refresh()
						this.clientHud.refresh(frame)
						this.afterFrame(frame)
						this.frameCounter.frame(this.deltaMs / 1000)
					},
					failed: (failure) => this.failed(failure),
					frozen: () => this.freezes > 0
				},
				{
					times: perf,
					halted: (error) => {
						this.log.error('client', 'the frame threw, and the game stopped', { error: errorFields(error) })
						this.halt({ report: this.report('frame', 'Something went wrong while the game was drawn', { error, where: 'the frame' }) })
					}
				}
			)
			this.frame = this.running.frame
			// (the controllers read before the rules go on, so that what is pressed is in this frame's orders)
			this.pad = this.life.own(new ClientPad(this.self, canvas, this.root))
			if (options.behind) this.pad.enabled = false
			this.frame.add({ name: 'pad', run: ({ dt }) => this.pad.frame(dt) }, { after: 'measure' })
			this.life.onDispose(() => this.running.dispose())
			for (const phase of this.view.framePhases ?? [])
				this.frame.add(
					{
						name: phase.name,
						run: this.guard.wrap(
							`framePhases (${phase.name})`,
							(frame: FrameInfo) => phase.run(frame, this.self),
							() => undefined
						)
					},
					phase
				)
			// the device lost: WebGPU gives none back, so the game is saved where it stands and the player asked to load again
			void device.lost.then(() => !this.disposed && this.deviceLost())
		} catch (error) {
			this.dispose()
			throw error
		}
	}

	// ---- the quality's knobs on the renderer

	/**
	 * The picture's part of the quality written into `renderer.post.settings` as the knobs are set: the anti-aliasing
	 * (the temporal blend, FXAA; MSAA is not the renderer's, so it is FXAA), the finish on or off (with it off the bloom,
	 * the sharpening and the occlusion are not drawn), the occlusion's size. The look itself is the world's
	 * (`LiteWorldView.picture`: the game's and the map's)
	 */
	private wirePicture(): void {
		const { settings } = this.lite.post
		const asked = { quality: 'on', occlusion: 'high', antialias: 'taa', lights: 'high' }
		const write = () => {
			settings.taa = asked.antialias === 'taa'
			settings.fxaa = asked.antialias !== 'none'
			// the look itself (the bloom, the sharpening, the occlusion, the tone…) is the world's picture's, on or off by these
			this.world.picture.quality(asked.quality !== 'off', asked.occlusion !== 'off')
			// a game's own passes off with the picture, but the essential
			this.world.passes.finished = asked.quality !== 'off'
			settings.occlusionQuality = asked.occlusion === 'low' ? 'low' : 'high'
			this.lite.post.reset()
		}
		const knob = (target: object, name: string, key: keyof typeof asked, more?: () => void) =>
			Object.defineProperty(target, name, {
				get: () => asked[key],
				set: (value: string) => {
					asked[key] = value
					write()
					more?.()
				}
			})
		knob(this.picture, 'quality', 'quality')
		knob(this.picture, 'occlusion', 'occlusion')
		knob(this.picture, 'antialias', 'antialias')
		// the lamps besides the sun and the sky: none lit with the knob off; at `low` none flickers, the game's cap of
		// them lit (`limits.lights`), the nearest to what the camera looks at
		const lamps = this.world.lights
		lamps.most = this.limits.lights
		lamps.target = () => {
			const [x, y, z] = this.lite.camera.target
			return { x, y, z }
		}
		knob(this.lights, 'quality', 'lights', () => (lamps.quality = asked.lights as LightsQuality))
	}

	/** Who is told the marks of an entity's clips (`kit.onMark`), by its id */
	private readonly markListeners = new Map<number, Set<(mark: string, clip: string) => void>>()

	/** What a mark of a clip does on a unit as it is reached (`clipMarks.ts`: the client's `playMark`) */
	private playMark(id: number, name: string, clip: string): void {
		playClipMark(
			{
				listeners: this.markListeners,
				entity: (of) => this.state.get(of),
				lookOf: (entity) => this.unitVisualOf?.(entity),
				audio: this.audio,
				fx: this.worldFx?.fx
			},
			id,
			name,
			clip
		)
	}

	/** Tells `listener` every mark of an entity's clips as it is reached, until what it gives back is called (`kit.onMark`) */
	onMark(id: number, listener: (mark: string, clip: string) => void): () => void {
		let listening = this.markListeners.get(id)
		if (!listening) this.markListeners.set(id, (listening = new Set()))
		listening.add(listener)
		return () => {
			listening.delete(listener)
			if (!listening.size) this.markListeners.delete(id)
		}
	}

	// ---- `GameClient`'s names, as forwards to the parts

	/** The player's team, as the last snapshot says: the rules may move them to another */
	get team(): number {
		return this.state.team
	}

	/** The fog of war with its shroud as it is drawn now, for the minimap @internal */
	get fogDrawn(): LiteWorldView['fogDrawn'] {
		return this.world.fogDrawn
	}

	/** The land that dies as it is drawn now, for the minimap @internal */
	get witherDrawn(): WitherDrawn | undefined {
		return this.world.wither?.drawn
	}

	/** The fog of war as it is drawn (the world's): what the player sees, and how bright the rest is */
	get fog(): LiteWorldView['fog'] {
		return this.world.fog
	}

	/**
	 * The scenery of the map (`MapDoodad`, the world's): drawn from the map, and added to or taken away from in code, for
	 * a wall that falls. A stand-in that says so once where the world draws none
	 */
	get doodads(): SceneryView {
		return this.world.doodads ?? notYetPart<SceneryView>(this.log, 'client.doodads')
	}

	/** What the game is heard through */
	get sounds(): SoundPlayer {
		return this.audio.sounds
	}

	/**
	 * The HUD's layout: every part and panel a section the player moves, scales, folds and locks (Alt+Shift+L), kept for the
	 * next game of the same kind. `get`, `set`, `moveBy`, `lock`, `collapse`, `reset`, `edit` and `onChange` (see `HudLayout`)
	 */
	get layout(): HudLayout {
		return this.clientHud.layout
	}

	/**
	 * The HUD while the game runs (`HudApi`): what the top bar says, the HUD's events, its scale and places, the
	 * minimap's look and layers, the debug panel, parts hidden and shown again (see `HudWidget`), and panels added, each
	 * taken away again by what `add` gives back
	 */
	get hud(): HudApi {
		return this.clientHud
	}

	/**
	 * The HUD over units while the game runs (indicators-plan U2, see `UnitHudDef`): one set for a unit (`null` for none,
	 * `undefined` to take it back), one set for a unit type over its `UnitLook`'s, what a unit has and which plate it shows
	 * now, and the defaults of every def (`look`, changed in place: `client.unitHud.look.within = 60`)
	 */
	get unitHud(): UnitHudApi {
		return this.clientHud.unitHud
	}

	/**
	 * The floating text (indicators-plan F3): words and numbers put up over the world in code
	 * (`client.floats.show('Rally!', { on: id })`), what each kind of event floats (`GameView.hud.floats`) changed while the
	 * game plays, what is up
	 */
	get floats(): FloatsApi {
		return this.talk.floating
	}

	/**
	 * The dialog said to the player (`DialogQueue`): a queue of lines with the first showing in the dialog box, the
	 * rules' lines (`talk`, `world.dialog.say`) and a cinematic's (`cut.say`, the dialog lane) in one, a cinematic's
	 * first while it plays; what was said (`history`), Enter (`next`)
	 */
	get dialog(): DialogQueue {
		return this.talk.dialog
	}

	/** Spots marked on the minimap, see `minimapPing`. The minimap takes them away when they are done */
	get mapPings(): MapPing[] {
		return this.talk.mapPings
	}

	/** What of the player's is under attack where they are not looking, and the last of it (`toLastAlert`) */
	get alerts(): ClientTalk['alerts'] {
		return this.talk.alerts
	}

	/**
	 * The pointer kept in the game, so that it scrolls the view at the screen's edges and does not leave it: when
	 * (`keep`, which the setting `keepPointer` sets), whether it is now (`locked`), `lock` and `release` in code, where it
	 * is (`at`). The pause menu gives it back; losing it otherwise (Esc) opens the menu. See `PointerLock`
	 */
	get pointerLock(): PointerLock {
		return this.input.pointerLock
	}

	/**
	 * The keys the game uses asked of the browser in full screen, so that Esc is the game's (`enabled`, `locked`,
	 * `codes`): where the browser has it. See `KeyboardLock`
	 */
	get keyboardLock(): KeyboardLock {
		return this.input.keyboardLock
	}

	/** The camera stays with what is selected */
	get following(): boolean {
		return this.input.following
	}

	set following(on: boolean) {
		this.input.following = on
	}

	/** The bars of everything in view show: the debug panel's switch */
	get showAllBars(): boolean {
		return this.input.showAllBars
	}

	set showAllBars(on: boolean) {
		this.input.showAllBars = on
	}

	/** The bars of everything in view show for as long as this is set: a key is held for it */
	get peekBars(): boolean {
		return this.input.peekBars
	}

	set peekBars(on: boolean) {
		this.input.peekBars = on
	}

	/** Last known cursor position over the view, in CSS pixels */
	get pointer(): { x: number; y: number } | null {
		return this.input.pointer
	}

	set pointer(at: { x: number; y: number } | null) {
		this.input.pointer = at
	}

	/** The rectangle the player is dragging out over the view, in screen pixels; `null` when there is none */
	get selectionBox(): ScreenRect | null {
		return this.input.selectionBox
	}

	set selectionBox(box: ScreenRect | null) {
		this.input.selectionBox = box
	}

	/** Whether what the pointer is over is outlined, as the game's view says it, or the client's own (`GameView.units.hover`): yes */
	get hoverOutline(): boolean {
		return this.input.hoverOutline
	}

	set hoverOutline(on: boolean) {
		this.input.hoverOutline = on
	}

	/**
	 * Picks the entity under the pointer again each frame rather than only when it could have changed: the pointer
	 * moved, the camera moved, a tick came in. False (the default) keeps the last answer between those
	 */
	get hoverEveryFrame(): boolean {
		return this.input.hoverEveryFrame
	}

	set hoverEveryFrame(on: boolean) {
		this.input.hoverEveryFrame = on
	}

	/** The entity the camera is kept on (`follow`), if any */
	get followedId(): number | undefined {
		return this.input.followedId
	}

	/** Whether the player's hands are off (see `lockInput`) */
	get inputLocked(): boolean {
		return this.input.locked
	}

	/**
	 * The layers of the game, from the bottom in the order they are drawn: `scene` (the 3D view), `bars` (the canvas
	 * of bars, floating words and rings), `world` (elements pinned to the world: `attach`, plates' HTML), then
	 * the HUD and what floats over it, which are the game's element (`root`) children
	 */
	get layers(): { scene: HTMLCanvasElement; bars: HTMLCanvasElement; world: HTMLElement; root: HTMLElement } {
		return { scene: this.canvas, bars: this.overlayCanvas, world: this.pins.layer, root: this.root }
	}

	/** Timers of the screen: what fades, flashes or moves on it. Cleared when the game is disposed (see `ViewTimers`) */
	get timers(): ViewTimers {
		return this.viewTimers
	}

	/**
	 * The wind as it blows this moment (`MapWind`, its gusts worked in): what the grass and the weather move with, for a
	 * game's own effects to move with too
	 */
	get wind(): WindNow {
		return this.world.environment.windNow
	}

	/**
	 * What the map says it looks like now on this screen (`MapEnvironment`): the map's own, as the rules last left it
	 * (`world.setEnvironment`) or `setEnvironment` here, with the game's defaults under it
	 */
	get mapEnvironment(): MapEnvironment {
		return this.mapLook.now
	}

	/**
	 * The effects (`FxView`, the kit's `fx`): the game's by name (`GameView.fx.defs`), played at a place or on an entity,
	 * changed and stopped as they play (`client.fx.play('fire', { on: id })`), defined in code (`client.fx.define`). A
	 * stand-in that plays nothing where the client was made without them
	 */
	get fx(): ClientKit['fx'] {
		return this.renderer.kit.fx
	}

	/** An effect the rules play (`world.fx`): where they said, its knobs, its seed, the same on every screen (`GameClient`'s) */
	private playRuleEffect(event: Extract<SessionEvent, { type: 'fx' }>): void {
		const fx = this.worldFx?.fx
		if (!fx) return notYet(this.log, "the rules' effects (world.fx)")
		const { id, x, y, z, on, point, params, seed, overFog, toward, tx, tz } = event
		const handle = fx.play(event.fx, {
			...(on !== undefined ? { on } : x !== undefined && z !== undefined && { at: y === undefined ? { x, z } : { x, y, z } }),
			point,
			params,
			seed,
			overFog,
			...(toward !== undefined ? { toward } : tx !== undefined && tz !== undefined && { toward: { x: tx, z: tz } })
		})
		this.ruleEffects.set(id, handle)
		void handle.done.then(() => this.ruleEffects.delete(id))
	}

	// ---- the cinematics' side (`lite/cinematics`): the client's own director on this renderer's stage

	/** What plays cinematics (`CinematicPlayer`): the client's own */
	get cinematics(): CinematicPlayer {
		return this.cinematic.player
	}
	/**
	 * The portraits (`lite/previews`: the client's `Portraits` on a stage of side views, the units' models with their
	 * skeletons and clips or a type's parts): made the first time one is asked for
	 */
	get portraits(): Portraits {
		if (this.portraitsMade) return this.portraitsMade
		const { state, session } = this
		const made = litePortraits(this.lite, {
			assets: this.assets,
			resolve: (unit) => {
				if (typeof unit === 'number') return unit
				for (const entity of state.entities.values()) if (entity.state.name === unit && !entity.hidden) return entity.id
				return undefined
			},
			typeOf: (id) => state.get(id)?.state.type,
			colorOf: (id) => {
				const entity = state.get(id)
				return entity && state.player(entity.owner).color
			},
			look: (type) => this.view.units.looks[type],
			kindOf: (type) => (session.registry.units.has(type) ? session.registry.unit(type).kind : undefined)
		})
		this.life.onDispose(() => made.dispose())
		return (this.portraitsMade = made.portraits)
	}
	private portraitsMade?: Portraits
	/** The screen's frame over the picture (`LiteScreenPass`): the bars, a fade, what a cinematic puts on it */
	get screenPass(): LiteScreenPass {
		return this.cinematic.screenPass
	}
	/** The transitions between a cinematic's shots (`LiteTransitionPass`) */
	get transitionPass(): LiteTransitionPass {
		return this.cinematic.transitionPass
	}
	/** The transitions a cinematic may name: the client's own, and the game's that are written in WGSL */
	get transitions(): TransitionRegistry {
		return this.cinematic.transitions
	}

	/** Plays a cinematic to its end, skipped or not: whether it played to the end (`GameClient.play`) */
	play(cinematic: Cinematic | CinematicDef | string, options: PlayOptions = {}): Promise<boolean> {
		return this.cinematic.play(cinematic, options)
	}

	/** Skips the cinematic playing, when it may be */
	skipCinematic(): void {
		this.cinematic.skip()
	}

	/** A key or a click while the player's hands are off, for whatever of the cinematic waits for one */
	cutInput(input: CutInput): void {
		this.cinematic.input(input)
	}

	/** Whether a cinematic is playing: the player's hands are off */
	get inCinematic(): boolean {
		return this.cinematic.playing
	}

	/** Blacks the screen out (`opacity` 1) or brings it back (0) over `seconds`: drawn by the screen's frame, over the view and under the HUD */
	fade(opacity: number, seconds = 1): void {
		this.cinematic.fade(opacity, seconds)
	}

	// ---- the HUD, the pins, the layers

	/**
	 * Keeps an element of the game's own over a unit (`{ entity }`, gone with it, hidden where the player does not see
	 * it) or a place (`{ x, z }`, hidden in the fog with `hideWhenUnseen`), as the view moves. It is put in the world's
	 * layer (see `layers`). Gives back the pin: `move(at)`, `remove()`
	 */
	attach(element: HTMLElement, at: PinAt, options?: PinOptions): Pin {
		return this.pins.pin(element, at, options)
	}

	/**
	 * Puts a canvas or an element of the game's own into the page between two layers (`layers`): over or under the one
	 * named, in the game's element. It takes no input unless it asks (`pointer-events: auto`). Gives back what takes it out
	 */
	addLayer(element: HTMLElement, place: { over?: 'scene' | 'bars' | 'world'; under?: 'bars' | 'world' | 'hud' }): () => void {
		Object.assign(element.style, { position: 'absolute', inset: '0', pointerEvents: element.style.pointerEvents || 'none' })
		const { scene, bars, world } = this.layers
		if (place.over) ({ scene, bars, world })[place.over].after(element)
		else if (place.under === 'hud') world.after(element)
		else ({ bars, world })[place.under ?? 'world'].before(element)
		return () => element.remove()
	}

	private hudClient?: HudClient

	/**
	 * The client as a HUD has it (`HudClient`): what the HUD's parts, and the game's own drawn in them, are given. Its
	 * documented part and nothing else (no renderer, no world); the same object each time
	 */
	forHud(): HudClient {
		return (this.hudClient ??= hudClientOf(this.self))
	}

	/** Draws the minimap on the given canvas from now on. Returns a function that stops it. */
	attachMinimap(canvas: HTMLCanvasElement): () => void {
		return this.clientHud.attachMinimap(canvas)
	}

	/**
	 * Hides the HUD, the bars and what is pinned to the world until what it returns is called; lines of dialog still
	 * show, and so do the parts named (`kept`: the minimap, the objectives). Hides add up, like locks
	 */
	hideHud(kept?: readonly HudWidget[]): () => void {
		return this.clientHud.hideHud(kept)
	}

	/**
	 * The HUD over units as a view says now (`unitHud`, and each type's `UnitLook.unitHud`): what the editor's Unit HUD
	 * panel writes into `hud.json`, drawn at once in the game played there
	 */
	takeHud(view: Pick<GameView, 'units'>): void {
		this.clientHud.takeHud(view)
	}

	/**
	 * Changes how the dialog box looks while the game runs, over what it is (`GameView.cinematics.dialog`): subtitles a player
	 * turned on in the game's settings, a faster typewriter. `null` for the view's look again
	 */
	setDialogLook(look: Partial<DialogLook> | null): void {
		this.clientHud.setDialogLook(look)
	}

	/** Enter, or a click on the dialog box: moves on from the line the player hears (`DialogQueue.next`) */
	skipLine(): void {
		this.talk.dialog.next()
	}

	/**
	 * How many columns and rows the command card has (`GameView.hud.cardSize`): set in code, the card is put together again
	 * on it, the client's places that do not fit going to free slots
	 */
	get cardSize(): CardSize {
		return this.clientHud.cardSize
	}

	set cardSize(size: CardSize) {
		this.clientHud.cardSize = size
	}

	/** Whether a mark by side (yours, an ally's, an enemy's) is drawn under every unit and on the minimap: the setting `sideMarks` */
	get sideMarks(): boolean {
		return this.clientHud.sideMarks
	}

	set sideMarks(on: boolean) {
		this.clientHud.sideMarks = on
	}

	/** Marks a spot of the world, as an order does: a ring on the ground for a moment */
	ping(x: number, z: number, color: readonly [number, number, number] = [1, 0.85, 0.2]): void {
		const name = `ping ${x.toFixed(2)} ${z.toFixed(2)}`
		const { rings } = this.world.terrainView
		if (rings.set(name, { x, z, radius: 1, width: 0.14, color, alpha: 0.9 })) this.viewTimers.after(0.6, () => rings.set(name, null))
	}

	/** Marks a spot on the minimap for a few seconds (3, or `seconds`), in a CSS colour: an attack on the base, an objective */
	minimapPing(x: number, z: number, color = '#ffd23c', seconds?: number): void {
		this.talk.minimapPing(x, z, color, seconds)
	}

	/**
	 * Something of the player's was hit: told, where they are not looking, the way the game's view likes. What the client
	 * does for every hit it is told of; call it from code for one the game decides is an attack too (a spell landing near)
	 */
	alert(id: number): void {
		this.talk.alert(id)
	}

	/** Takes the view to where the last alert was. Whether there was one */
	toLastAlert(): boolean {
		return this.talk.toLastAlert()
	}

	// ---- what the settings set

	/** The picture drawn at a part of the screen's pixels (`PictureSettings.renderScale`: the chain made again at that share) */
	get renderScale(): number {
		return this.asked.renderScale
	}

	set renderScale(scale: number) {
		this.asked.renderScale = Math.min(Math.max(scale, 0.25), 1)
		this.lite.post.settings.renderScale = this.asked.renderScale
	}

	/** The most frames a second (`renderer.maxFps`: a frame in between left out whole, the phases with it); 0, as many as the screen shows */
	get maxFps(): number {
		return this.asked.maxFps
	}

	set maxFps(fps: number) {
		this.asked.maxFps = Number.isFinite(fps) && fps > 0 ? fps : 0
		const capped = this.lite as { maxFps?: number }
		if ('maxFps' in capped) capped.maxFps = this.asked.maxFps
		else if (this.asked.maxFps) notYet(this.log, 'client.maxFps: frames are not left out (a renderer with no maxFps)')
	}

	/** Whether units are inked: a line around each model (`GameView.units.ink`). Not drawn on this renderer yet: said once, read back as set */
	get inking(): boolean {
		return this.asked.inking
	}

	set inking(on: boolean) {
		this.asked.inking = on
		if (on) notYet(this.log, 'client.inking: the line around a model')
	}

	/**
	 * The players' colours (the setting `teamColors`): as the game says (`game`), a set anyone tells apart (`distinct`),
	 * by side (`sides`: you, allies, enemies), or a function of the game's own. Every unit is drawn again in them
	 */
	get teamColors(): TeamColors {
		return this.colors
	}

	set teamColors(colors: TeamColors) {
		if (colors === this.colors) return
		this.colors = colors
		this.state.recolor = teamColorFn(colors)
		this.state.takePlayers()
		;(this.world.units as Partial<UnitsView> | undefined)?.recolor?.()
	}

	/** How many sparks, smoke and weather there are: a part of what the effects say, from 0 to 1 (the setting `effects`) */
	get fxAmount(): number {
		return this.asked.fxAmount
	}

	set fxAmount(amount: number) {
		this.asked.fxAmount = amount
		this.fxDetail()
	}

	/**
	 * What the quality's effects say of the world besides the effects (the client's `Environment.refresh`): the areas of
	 * mist and the clouds' shadows above low, the cloud layer as a volume at high alone
	 */
	private fxDetail(): void {
		const amount = this.asked.fxAmount
		this.world?.environment?.setDetail(amount)
		this.worldFx?.clouds.setDetail(amount >= FX_AMOUNTS.high - 1e-6)
		this.worldFx?.weather.setDetail(amount)
		this.worldFx?.ownSky?.setDetail(amount)
	}

	/** Pieces of what breaks apart, at most (the setting `debris`): the scenery's own by it, what falls of it goes down whole at none */
	get debrisMost(): number {
		return this.asked.debrisMost
	}

	set debrisMost(most: number) {
		this.asked.debrisMost = most
		if (this.world) this.world.debrisMost = most
	}

	/** How much lies on the ground, and how long, from 0 (nothing) to 1 (all the game says): the setting `decals` */
	get decalsAmount(): number {
		return this.asked.decalsAmount
	}

	set decalsAmount(amount: number) {
		this.asked.decalsAmount = amount
	}

	/** Whether units bleed where they are hit and die (`GameView.units.blood`, `UnitLook.blood`): the player's setting `blood` */
	get blood(): boolean {
		return this.asked.blood
	}

	set blood(on: boolean) {
		this.asked.blood = on
	}

	/**
	 * How long the attacker and the struck pause on a critical strike or a kill (`GameView.feel`'s `hitStop`), as a part
	 * of what the game says: 1 all of it, 0 none. The player's setting `hitStop`
	 */
	get hitStop(): number {
		return this.asked.hitStop
	}

	set hitStop(amount: number) {
		this.asked.hitStop = Math.min(Math.max(amount, 0), 1)
	}

	// ---- the camera's views, the map's look, the light

	/** A view of the map saved under a name in the editor (`MapCamera`), as the camera takes it */
	viewNamed(name: string): CameraPose | undefined {
		const camera = this.session.cameras.find((other) => other.name === name)
		return camera && { x: camera.x, z: camera.z, distance: camera.distance, yaw: camera.yaw, pitch: camera.pitch }
	}

	/** Saves where the view is under a number (`camera.save.N`), to come back to (`recallView`) */
	saveView(number: number): void {
		const { x, z, distance, yaw, pitch } = this.camera.pose()
		this.savedViews.set(number, { x, z, distance, yaw, pitch })
	}

	/** Takes the view back to where it was saved under a number (`camera.recall.N`). False when none was */
	recallView(number: number): boolean {
		const pose = this.savedViews.get(number)
		if (pose) this.camera.setPose(pose)
		return !!pose
	}

	/** Looks from a view of the map saved under a name. False when the map has none by that name */
	lookFrom(name: string): boolean {
		const pose = this.viewNamed(name)
		if (pose) this.camera.setPose(pose)
		return !!pose
	}

	/** Keeps the camera on an entity for as long as it is there; `null` lets it go */
	follow(id: number | null, options?: CameraFollow): void {
		this.input.follow(id, options)
	}

	/**
	 * Changes what the map looks like on this screen alone, field by field over what it is: a flash of red sky as the
	 * player's hero falls. What every player is to see is the rules' (`world.setEnvironment`). `over`: seconds to ease
	 * into it over, from what is drawn
	 */
	setEnvironment(change: Partial<MapEnvironment>, options: { over?: number } = {}): void {
		this.mapLook.set(change, options)
	}

	/**
	 * A gust of wind at a place on this screen (`WindGust`): the grass and bushes there bend to it, then stand again. An
	 * explosion's ring blowing outwards as it spreads, or a push one way where it says `around` (a spell, a wing's beat).
	 * What every player who sees the place is to see is the rules' (`gust`), which comes here
	 */
	gust(at: Vec2, gust: WindGust): void {
		this.world.gust(at, gust)
	}

	/** A layer's grass and bushes on this screen (`FoliageHandle`, the client's): none where it is drawn without them */
	foliage(layer: string): FoliageHandle | undefined {
		return this.layerViews && foliageHandle(this.layerViews as unknown as FoliageHandleViews, layer)
	}

	/** The light of the scene from now on, over the day's (see `Lighting`); `null` for the view's own again */
	setLighting(lighting: Lighting | null | undefined): void {
		this.world.daylight.lighting = (lighting ?? this.view.world?.lighting) as never
		this.world.daylight.update(this.state.hour, this.state.report)
	}

	/** How bright the fog of war is drawn from now on: how bright is the rules' where not said, the rest (its edges, its shroud) the view's */
	setFog(brightness: Partial<FogBrightness>): void {
		this.world.setFog({ ...this.view.world?.fog, ...fogBrightnessOf(this.session.registry.settings.fog), ...brightness })
	}

	// ---- the game's events, its rules and view taken anew

	/**
	 * Hears something while the game runs, what `GameView.on` declares: one of the game's own events that come to the
	 * screen (by its key or id), or `boundsChanged`, what the view is held in having changed (`RtsCamera.lock`, `free`,
	 * `bounds`). Returns what stops it
	 */
	on(event: 'boundsChanged', run: (change: BoundsChanged, client: GameClientApi) => void): () => void
	/** One of the game's own events that come to the screen, by its key or id */
	on<T>(event: EventKey<T> | string, run: (payload: T, client: GameClientApi) => void): () => void
	on(event: EventKey<any> | string, run: (payload: any, client: GameClientApi) => void): () => void {
		const id = typeof event === 'string' ? event : event.id
		const listener = { run }
		this.viewListeners.set(id, [...(this.viewListeners.get(id) ?? []), listener])
		return () =>
			this.viewListeners.set(
				id,
				(this.viewListeners.get(id) ?? []).filter((other) => other !== listener)
			)
	}

	/** Presses one of the game's own buttons, see `GameView.hud.actions` */
	runAction(id: string): void {
		const action = this.view.hud?.actions?.find((candidate) => candidate.id === id)
		if (action) this.session.send(action.command)
	}

	/**
	 * Takes a new version of the game's rules while it runs (hot reload, `hotRules`): into the world, when it runs in
	 * the page; a world in a worker is asked to load it again itself (`serveWorld` `reload`). A world elsewhere (a
	 * server) is not reached: a new game takes it
	 */
	takeRules(game: Rules): void {
		const { session } = this
		if (session instanceof WorkerSession) {
			session.takeGame(game)
			session.reloadGame()
			looksOfCopies(this.view, session.registry)
			this.state.retype()
			return
		}
		const world = session instanceof LocalSession ? session.world : undefined
		if (!world) {
			this.log.warn('hot', `${game.id}'s new rules: this game is played elsewhere, a new game takes them`)
			return
		}
		reloadGame(world, game)
		looksOfCopies(this.view, session.registry)
		this.state.retype()
	}

	/** A new version of the game's view (hot reload): its words and pictures. TODO(lite): its looks drawn again, its effects, its cinematics */
	takeView(next: GameView): void {
		const own = ownLooks(next)
		this.view.hud = { ...this.view.hud, icons: own.hud?.icons, messages: own.hud?.messages }
		this.view.units.items = own.units.items
		if (next.hud?.score !== this.view.hud?.score) {
			this.view.hud = { ...this.view.hud, score: next.hud?.score }
			this.score.look = next.hud?.score ?? {}
		}
		looksOfCopies(this.view, this.session.registry)
		// its cinematics, their lanes and transitions: the next one played is the new version's
		if (next.cinematics) this.view.cinematics = { ...this.view.cinematics, ...next.cinematics }
		this.cinematic.takeView(next)
	}

	/** A file of the game's as the editor lays it now (`relayFile`): not taken on this renderer yet, said once */
	takeFile(): void {
		notYet(this.log, "client.takeFile: a file of the game's laid by the editor")
	}

	/**
	 * A copy of a definition made while the game runs (the editor's Copy as new, `world.redefine` with `copyOf`): drawn,
	 * heard and pictured as what it is a copy of, until the game gives it a look of its own
	 */
	copied(kind: DataKind, id: string): void {
		lookOfCopy(this.view, this.session.registry, kind, id)
		if (kind === 'units' && this.view.units.looks[id] && !this.lookSet[id]) this.lookSet[id] = this.view.units.looks[id]
	}

	/**
	 * How fast the game goes for a player who holds its pace (a game played in this page or its worker; the setting
	 * `gameSpeed`): 1 as the rules have it, 0.25 to 4. Undefined where it is not theirs: a server's game goes at the
	 * host's, a replay at its own. While the game is held (the pause menu) it is kept, and put to use as it goes on
	 */
	get pace(): number | undefined {
		return this.session.can.pace === undefined ? undefined : this.paceSet
	}

	set pace(value: number | undefined) {
		const local = this.session.can.pace
		if (!local || value === undefined || !Number.isFinite(value)) return
		this.paceSet = Math.min(4, Math.max(0.25, value))
		if (local.speed !== 0) local.speed = this.paceSet
	}

	/** How fast the game goes, 0 paused: as the simulation says. Set with a debug command, where the player may */
	get speed(): number {
		return this.state.debug?.speed ?? 1
	}

	set speed(value: number) {
		if (this.state.debug) this.session.send(speedCommand.make({ speed: value }))
	}

	/**
	 * The tooltip of an ability of a caster, worked out from its stats now: at its level, or at `level` (the next one,
	 * to show what a point would do). As the game's view has it (`GameView.hud.abilityTip`): the tip, or what it built
	 * instead. Nothing for a caster that is not known
	 */
	abilityTip(caster: number, id: string, level: number, extra?: Parameters<typeof abilityTip>[4]): AbilityTip | Node | undefined {
		const entity = this.state.get(caster)
		if (!entity) return undefined
		const made = abilityTip(this.session.registry, entity, id, level, extra)
		const said = this.words.description('ability', id)
		const tip = { ...made, name: this.words.name('ability', id, made.name), ...(said !== undefined && { text: [said] }) }
		return this.view.hud?.abilityTip?.(tip, entity, this.self) ?? tip
	}

	// ---- between the screen and the world: `ScreenPick` and `CameraMaths`, the last frame's camera

	/** The point of the ground under a screen pixel, or `null` where it hits no ground */
	groundAt(x: number, y: number): Vec2 | null {
		return this.world.screen.groundAt(x, y)
	}

	/**
	 * The point of the ground under a screen pixel, or, where there is no ground under it (past the edge of the land), the
	 * nearest to it at the land's edge: where an order given out there sends to
	 *
	 * @beta
	 */
	groundToward(x: number, y: number): Vec2 {
		return this.world.groundToward(x, y)
	}

	/** The four corners of the view on the ground as map points */
	viewCorners(): Vec2[] {
		return this.world.viewCorners()
	}

	/** The id of the thing at a screen pixel, an entity or a doodad; undefined where there is none */
	itemAt(x: number, y: number): number | undefined {
		return this.world.screen.itemAt(x, y)
	}

	/** The entity under a screen pixel, or `undefined` */
	entityAt(x: number, y: number): EntityView | undefined {
		return this.world.screen.entityAt(x, y)
	}

	/** The screen pixel a world position is at, or `null` where it is off the screen */
	project(x: number, y: number, z: number): { x: number; y: number } | null {
		return this.world.screen.project(x, y, z)
	}

	/** The entities in a screen rectangle the player may select, left to the game's `input.selection.box` when it has one */
	boxCandidates(rect: ScreenRect): EntityView[] {
		const box = this.view.input?.selection?.box
		if (!box) return this.world.screen.boxCandidates(rect)
		return box(this.world.screen.entitiesInRect(rect, (entity) => this.state.mayCommand(entity)))
	}

	/** The entities in a screen rectangle that pass the filter */
	entitiesInRect(rect: ScreenRect, filter: (entity: EntityView) => boolean): EntityView[] {
		return this.world.screen.entitiesInRect(rect, filter)
	}

	/** Lines on the ground as they appear in the view, following the terrain (`ScreenSpace.projectLines`) */
	private projectLines(lines: RouteLine[]): ScreenLine[] {
		const { terrain } = this.session
		const result: ScreenLine[] = []
		for (const line of lines) {
			let points: { x: number; y: number }[] = []
			const flush = (destination: boolean) => {
				if (points.length > 1) result.push({ points, color: line.color, destination })
				points = []
			}
			for (let i = 0; i + 1 < line.points.length; i++) {
				const from = line.points[i]
				const to = line.points[i + 1]
				const steps = Math.max(Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)), 1)
				for (let step = i === 0 ? 0 : 1; step <= steps; step++) {
					const x = from.x + ((to.x - from.x) * step) / steps
					const z = from.z + ((to.z - from.z) * step) / steps
					if (this.projectTo(x, terrain.heightAt(x, z) + 0.1, z, this.projected)) points.push({ ...this.projected })
					else flush(false)
				}
			}
			flush(line.destination)
		}
		return result
	}

	// ---- running

	/** Draws the game, a frame at a time, until it is disposed or stops (`stopped`) */
	start(): void {
		if (this.stop_ || this.disposed) return
		this.started = true
		if (!this.resting) void this.lite.start()
		if (this.modelsBehind.length) void this.loadModelsBehind()
	}

	/**
	 * Puts the game to sleep, its picture and its sounds, for as long as nothing shows it (`wake`): what plays behind a menu,
	 * while the player is on a menu without it. The renderer draws no frame meanwhile
	 */
	rest(): void {
		if (this.resting || this.disposed) return
		this.resting = true
		this.lite.stop()
		this.audio?.sounds.quiet(true)
	}

	/** Whether it is put to sleep (`rest`): it hears no keys then, which are another game's of the page */
	get asleep(): boolean {
		return this.resting
	}

	/**
	 * Quiets the game's sounds while its picture goes on, or lets them be heard again: what plays under a loading screen
	 * that is still up (`runGame` until a game's opening is drawn)
	 */
	hush(on: boolean): void {
		if (!this.disposed && !this.resting) this.audio?.sounds.quiet(on)
	}

	/** Wakes a game put to sleep (`rest`), where it was */
	wake(): void {
		if (!this.resting || this.disposed) return
		this.resting = false
		this.audio?.sounds.quiet(false)
		// (set in another game of the page's meanwhile, a menu behind this one)
		void this.settings.reread()
		this.resizeSoon()
		if (!this.stop_ && this.started) void this.lite.start()
	}

	/** A picture of the game as it is drawn now, `width` pixels wide, as a JPEG data URL: the frame as the renderer finishes it */
	async snapshotPicture(width: number): Promise<string | undefined> {
		for (let waited = 0; (this.state.tick < 1 || this.frames < PICTURE_FRAMES) && waited < 180 && !this.stop_ && !this.disposed; waited++)
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
		if (this.stop_ || this.disposed || !this.lite.running) return undefined
		// (a picture of the game without its HUD: whole, a few frames after it is drawn whole again)
		const whole = this.hudCovers.hold()
		try {
			for (let frame = 0; frame < 4; frame++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
			const shot = await this.lite.screenshot()
			const full = document.createElement('canvas')
			full.width = shot.width
			full.height = shot.height
			full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(shot.pixels), shot.width, shot.height), 0, 0)
			const small = document.createElement('canvas')
			small.width = width
			small.height = Math.round((width * shot.height) / shot.width)
			small.getContext('2d')!.drawImage(full, 0, 0, small.width, small.height)
			return small.toDataURL('image/jpeg', 0.7)
		} catch (error) {
			this.log.warn('client', 'no picture of the game could be taken', { error: errorFields(error) })
			return undefined
		} finally {
			whole()
		}
	}

	/** TODO(lite) A picture of the view drawn anew at a scale: the screen's own picture, whatever the scale asked */
	async capture(): Promise<{ url: string; width: number; height: number }> {
		notYet(this.log, 'client.capture: a picture at 2 or 4 times the view')
		const url = (await this.snapshotPicture(this.canvas.width)) ?? ''
		return { url, width: this.canvas.width, height: this.canvas.height }
	}

	/**
	 * Why the client stopped drawing the game, once it has: a frame that threw, the graphics device lost, the rules
	 * that threw (`GameSession.failure`). Null while it plays. A `GameMount` shows it on its error screen
	 */
	get stopped(): ClientStop | null {
		return this.stop_
	}

	/** Calls back when the client stops (see `stopped`). Returns what stops it */
	onStop(listener: (stop: ClientStop) => void): () => void {
		this.stopListeners.add(listener)
		return () => this.stopListeners.delete(listener)
	}

	/**
	 * Whether the page is out of sight: its tab behind another, its window shut down. The browser draws no frame then,
	 * so a game played in this page holds where it is and goes on when it is seen again; one played on a server goes
	 * on there, and the client catches up as it is seen again
	 */
	get hidden(): boolean {
		return document.hidden
	}

	/**
	 * Calls back each time the page goes out of sight or back (`hidden`): to open the pause menu, to say so to the
	 * others, to quiet the music. `GameView.onHidden` is the same, declared. Returns what stops it
	 */
	onHidden(listener: (hidden: boolean) => void): () => void {
		this.hiddenListeners.add(listener)
		return () => this.hiddenListeners.delete(listener)
	}

	private hiddenChanged(): void {
		const { hidden } = document
		const listeners: ((hidden: boolean) => void)[] = [...this.hiddenListeners]
		if (this.view.onHidden) listeners.unshift((now) => this.view.onHidden!(now, this.self))
		for (const listener of listeners) {
			try {
				listener(hidden)
			} catch (error) {
				this.log.error('client', 'a listener of the page going out of sight threw', { error: errorFields(error) })
			}
		}
	}

	/**
	 * A report of what happened to this game now, with the last things said: for `onCrash`. For a game played in the
	 * page, the world as it stands (where it can still be saved) and its replay so far (where it was recorded), RV79
	 */
	report(kind: CrashKind, message: string, context: { error?: unknown; where?: string } = {}) {
		const { registry } = this.session
		let save: WorldSave | undefined
		if (this.session instanceof LocalSession) {
			try {
				save = saveWorld(this.session.world)
			} catch (error) {
				this.log.warn('client', 'the game could not be saved into its crash report', { error: errorFields(error) })
			}
		}
		let replay: Replay | undefined
		try {
			replay = this.recorder?.stop()
		} catch (error) {
			this.log.warn('client', 'the replay could not be put into the crash report', { error: errorFields(error) })
		}
		return crashReport(kind, message, {
			...context,
			game: { id: registry.game, name: registry.module?.name ?? registry.game, version: registry.module?.version, hash: registry.hash || undefined },
			tick: this.state.tick,
			logs: this.logs.entries(),
			save,
			replay
		})
	}

	private halt(stop: ClientStop): void {
		this.stop_ = stop
		this.lite.stop()
		this.ui.setStopped(stop)
		this.input?.pointerLock.release()
		for (const listener of this.stopListeners) {
			try {
				listener(stop)
			} catch (error) {
				this.log.error('client', 'a listener of the game stopping threw', { error: errorFields(error) })
			}
		}
	}

	/** The device the game is drawn with was lost: the game is saved as it stands, to go on from when the player asks to load again */
	private deviceLost(): void {
		if (this.stop_) return
		this.log.warn('renderer', 'the graphics device was lost')
		let save: WorldSave | undefined
		if (this.session instanceof LocalSession && !this.session.failure) {
			try {
				save = saveWorld(this.session.world)
			} catch (error) {
				this.log.error('client', 'the game could not be saved as the device was lost', { error: errorFields(error) })
			}
		}
		const stopped = (kept?: WorldSave) =>
			this.halt({
				report: this.report('device', 'The graphics device that drew the game stopped. The game is as it was'),
				...(kept && { save: kept })
			})
		const saves = this.session.can.saves
		if (!save && !(this.session instanceof LocalSession) && saves && !this.session.failure) {
			void saves.save().then(stopped, () => stopped())
			return
		}
		stopped(save)
	}

	private failed(failure: { message: string }): void {
		if (!this.session.log) this.log.error('game', failure.message)
		const world = (this.session instanceof LocalSession && this.session.world.failure) || undefined
		const where = world && siteWords(world.where)
		this.halt({ report: { ...this.report('rules', failure.message, { where }), ...(world && { error: world.error, tick: world.tick }) } })
	}

	/**
	 * Takes the player's hands off until what it returns is called: clicks, keys, the camera's keys, edges and wheel
	 * do nothing (Esc still skips a cinematic). For a cinematic, or a tutorial pointing at something. Locks add up: the
	 * hands are back once every one is undone
	 */
	lockInput(): () => void {
		return this.input.lock()
	}

	/** TODO(lite) The world put away against black, for a cinematic with no world */
	hideWorld(): void {
		notYet(this.log, 'client.hideWorld')
	}

	// ---- loading

	/**
	 * Loads files ahead, for a loading screen: with no `what`, the models of the unit types the game starts with (the
	 * rest behind it once it has started, `modelsBehind`; every type but the late ones with `files.preload: 'all'`),
	 * the sounds of what it starts with and the ground's textures; with `what`, the models, sounds and pictures named.
	 * A unit type's models are its look's on the renderer (`lite.visuals`: its own, its other looks', its simpler one),
	 * read by the units (`UnitsView.prepare`); a game whose units are parts has none to load
	 */
	async preload(what?: PreloadWhat, progress?: (progress: PreloadProgress) => void): Promise<void> {
		const count = preloadCounter(progress)
		const work: Promise<unknown>[] = []
		let later: string[] = []
		const visuals = liteOf(this.view).visuals ?? {}
		const units = this.world.units as Partial<Pick<UnitsView, 'prepare'>> | undefined
		if (what) {
			const models = what.models?.flatMap((each) => (typeof each === 'string' ? liteModelsOf(visuals[each]) : [each])) ?? []
			work.push(loadModelsAhead(units, models, count('models')), this.sounds.load(what.sounds ?? [], count('sounds')))
		} else {
			const lateTypes = new Set(this.view.files?.later)
			const types = Object.keys(visuals).filter((type) => visuals[type] && !lateTypes.has(type))
			const { lookedFor, scopedSounds, scopedTypes } = await import('#client/client/lookFiles')
			const unit = lookedFor(this.session.registry)
			const seeds = new Set(this.session.snapshot().entities.map((entity) => entity.type))
			const asked = this.view.files?.preload
			// (a list is all there is to load: nothing comes behind the game)
			const listed = typeof asked === 'object'
			const scope = listed ? new Set(asked) : asked === 'all' || !seeds.size ? undefined : scopedTypes(seeds, unit)
			const said = this.session instanceof LocalSession ? this.view.files?.behind?.(this.session.world.map.name) : undefined
			const cast = said && scopedTypes(said, unit)
			this.modelsBehind = scope && !listed ? types.filter((type) => !scope.has(type) && (!cast || cast.has(type))) : []
			const sounds = preloadOf(soundsOf(this.view), this.view.sounds?.preload ?? (scope && scopedSounds(this.view, scope, unit)))
			later = sounds.later
			count('ground')(0, 1)
			const first = scope ? types.filter((type) => scope.has(type)) : types
			work.push(
				loadModelsAhead(
					units,
					first.flatMap((type) => liteModelsOf(visuals[type])),
					count('models')
				),
				this.shotModels?.prepare(first.flatMap((type) => shotModelsOf(visuals[type]))) ?? Promise.resolve(),
				this.remainModels?.prepare(first.flatMap((type) => remainsOf(visuals[type]))) ?? Promise.resolve(),
				this.sounds.load(sounds.now, count('sounds')),
				this.world.terrainView.texturesReady.then(() => count('ground')(1, 1))
			)
		}
		if (what?.textures?.length)
			work.push(
				preloadTextures(what.textures, count('textures'), (url, error) =>
					this.log.error('assets', `picture ${url} did not load`, { url, error: errorFields(error) })
				)
			)
		await Promise.all(work)
		if (later.length) void this.sounds.loadLater(later)
	}

	/** The unit types whose models come behind the game, as it has started (`GameView.files.preload`) */
	private modelsBehind: string[] = []

	/** The models of the other unit types, one type at a time, with the game on: a unit shown before its model is there is drawn with its parts until it is */
	private async loadModelsBehind(): Promise<void> {
		const { modelsBehind } = this
		this.modelsBehind = []
		const visuals = liteOf(this.view).visuals ?? {}
		// (the first seconds are the player's, and the frames between one and the next too: a model made is a long frame)
		const later = (ms: number) => new Promise((done) => setTimeout(done, ms))
		await later(MODELS_BEHIND_AFTER)
		for (let type = modelsBehind.pop(); type !== undefined && !this.disposed; type = modelsBehind.pop()) {
			await loadModelsAhead(this.world.units as Partial<Pick<UnitsView, 'prepare'>> | undefined, liteModelsOf(visuals[type]))
			await this.shotModels?.prepare(shotModelsOf(visuals[type]))
			await this.remainModels?.prepare(remainsOf(visuals[type]))
			await later(MODELS_BEHIND_APART)
		}
	}

	/**
	 * Gets the first frames ready behind the loading screen, before `start`: the ground's textures, the scenery's models,
	 * their levels and pictures (`LiteWorldView.prepare`), then frames drawn with the game held until the card has made
	 * ready every pipeline of what they draw (`renderer.ready()`: the renderer makes a pipeline off the frame and leaves a
	 * draw out until it is there). A frame may bring in what the one before could not (a chunk merged, a level's file),
	 * so it is asked again until a round of frames adds nothing to wait for. At most `seconds`. Beside those frames, the
	 * warm-up's pieces as the scene, the map and the game say (`GameView.world.warm`, `resolveWarm`: the units' models
	 * up close, the effects asked, the transitions; `lite/client/warm.ts`), the effects held for those frames to draw
	 */
	async prepare(seconds = 10, options: PrepareOptions = {}): Promise<void> {
		const until = performance.now() + seconds * 1000
		const left = () => new Promise<void>((done) => setTimeout(done, Math.max(0, until - performance.now())))
		const frames = async (count: number) => {
			for (let frame = 0; frame < count && performance.now() < until && !this.disposed && !this.stop_; frame++)
				// (a page out of sight is given no frame: the wait for one ends by the clock too, and the warm-up with it)
				await new Promise<void>((resolve) => {
					const timer = setTimeout(resolve, 250)
					requestAnimationFrame(() => (clearTimeout(timer), resolve()))
				})
		}
		// no one sees a frame behind the loading screen: what is made is told, no frame of it is a hitch (`FirstSeen.loading`)
		this.firstSeen.loading = true
		try {
			await Promise.race([this.world.prepare(), left()])
		} catch (error) {
			this.firstSeen.loading = false
			throw error
		}
		if (this.disposed || this.stop_) {
			this.firstSeen.loading = false
			return
		}
		this.camera.update(0)
		this.warming = true
		try {
			await Promise.race([this.lite.start(), left()])
			const warmed = this.warmBehind(options, until)
			let last = -1
			for (let round = 0; round < WARM_ROUNDS && performance.now() < until && !this.disposed && !this.stop_; round++) {
				await frames(WARM_FRAMES)
				await Promise.race([this.lite.ready(), left()])
				// (as much drawn as the round before, with nothing left to make ready: the first view is whole)
				const { draws } = this.lite.stats()
				if (draws === last && draws > 0) break
				last = draws
			}
			await warmed
		} finally {
			this.warming = false
			this.firstSeen.loading = false
			if (!this.started && !this.disposed) this.lite.stop()
		}
	}

	/** Loads the models of unit types while the game runs (`GameClient`'s): nothing to do here, the units read their models as they are drawn */
	async loadUnits(): Promise<void> {}

	/**
	 * Makes ahead what would be made the first time it is drawn (`client.warm`, the client's): the units' models up
	 * close, effects, the transitions (`lite/client/warm.ts`). Resolves with what it did and skipped
	 */
	warm(what: WarmWhat = {}, options: WarmOptions = {}): Promise<WarmResult> {
		const signal = options.signal ? AbortSignal.any([options.signal, this.warmStop.signal]) : this.warmStop.signal
		return runLiteWarm(this.warmHost(), what, { ...options, signal })
	}

	/** What the warm-up behind the loading screen did (`prepare`, `GameView.world.warm`): undefined before it, or where it was off */
	get warmed(): WarmResult | undefined {
		return this.warmedBehind
	}

	private warmedBehind: WarmResult | undefined
	private readonly warmStop = new AbortController()

	/** What the warm-up reads and draws with: this client's renderer, effects, units and transitions */
	private warmHost(): LiteWarmHost {
		const visuals = liteOf(this.view).visuals ?? {}
		const units = this.world.units as Partial<Pick<UnitsView, 'prepare'>> | undefined
		const fx = this.worldFx?.fx
		const renderer = this.lite
		return {
			ready: () => renderer.ready(),
			// the pipelines made so far, and what a piece makes told as the warm-up's (`client.firstSeen`)
			shaders: () => this.firstSeen.sample().shaders.count,
			during: (context, make) => this.firstSeen.during(context, make),
			nextFrame: (ms) =>
				new Promise<void>((resolve) => {
					const timer = setTimeout(resolve, Math.max(ms, 50))
					requestAnimationFrame(() => (clearTimeout(timer), resolve()))
				}),
			fx,
			target: () => {
				const [x, y, z] = renderer.camera.target
				return { x, y, z }
			},
			entities: () => this.state.entities.values(),
			types: () => Object.keys(visuals).filter((type) => visuals[type]),
			modelOf: (type) => {
				const look = visuals[type]
				if (!look) return undefined
				return look.model ?? null
			},
			prepare: units?.prepare && ((models) => units.prepare!(models)),
			transitions: this.cinematic.transitionPass
		}
	}

	/** The warm-up behind the loading screen, as the scene, the map and the game say, in the time `prepare` has left */
	private async warmBehind(options: PrepareOptions, until: number): Promise<void> {
		const look = resolveWarm(this.view.world?.warm, { scene: options.scene, map: this.session.environment }, options.warm)
		if (look === false) return
		const left = Math.max(0, until - performance.now())
		const run = runLiteWarm(
			this.warmHost(),
			look,
			{
				budgetMs: Math.min(look.budgetMs ?? WARM_DEFAULTS.budgetMs, left),
				priority: look.priority,
				onProgress: look.onProgress,
				signal: this.warmStop.signal
			},
			liteWarmFx()
		).then((result) => {
			this.warmedBehind = result
			look.onWarmed?.(result)
			return result
		})
		// in the background: the game starts, the warm-up goes on a piece a frame
		if (look.priority !== 'background') await run
	}

	// ---- the frame's own

	/**
	 * Fits the view to its canvas at the start of the next frame, just before it is drawn: a resize between a frame and
	 * the page being painted would show a cleared canvas for a moment
	 */
	resizeSoon(): void {
		this.sizeChanged = true
	}

	private resize(): void {
		this.size.width = this.canvas.clientWidth
		this.size.height = this.canvas.clientHeight
		this.clientHud.resize(this.size.width, this.size.height)
	}

	/** The start of a frame: the canvas's size read once, the frames a second counted, the quality told how long the last took */
	private measure(): void {
		if (this.sizeChanged) {
			this.sizeChanged = false
			this.resize()
		}
		const now = performance.now()
		this.frames++
		this.fpsFrames++
		if (!this.fpsSince) this.fpsSince = now
		else if (now - this.fpsSince >= 500) {
			this.deltaMs = (now - this.fpsSince) / this.fpsFrames
			this.framesASecond = 1000 / this.deltaMs
			this.fpsFrames = 0
			this.fpsSince = now
		}
		if (!this.warming) this.quality.frame(this.deltaMs / 1000)
		// one budget a frame for the work done in pieces, from here; the levels of detail picked from it (the units' switches)
		this.frameBudget.frame()
		this.detail.frame()
	}

	/** After the phases: the race's look, the achievements, the screen's timers */
	private afterFrame(frame: FrameInfo): void {
		this.viewTimers.update(frame.frozen ? 0 : frame.dt)
		this.followRace()
		this.followAchievements()
	}

	private raceLooks?: RaceLooks

	/**
	 * The look of the race the player plays (`GameView.races`, campaign plan RC5): the race the session says, or
	 * nothing in a game without races or before a random one is settled
	 */
	get raceLook(): RaceLook | undefined {
		const race = this.state.players.get(this.session.playerId)?.race
		return race === undefined ? undefined : this.view.races?.[race]
	}

	/**
	 * The game's achievements followed for the player (`GameView.achievements`, campaign plan SH3): their profile in
	 * this browser, checked as an objective changes and as the game ends. None in a game that gives none
	 */
	get achievements(): AchievementTracker | undefined {
		const defs = this.view.achievements
		if (!defs?.length) return undefined
		return (this.tracker ??= new AchievementTracker(this.session.registry.game, defs, browserProfile(this.runtime.storage)))
	}

	private tracker?: AchievementTracker
	private achievementsSeen = ''

	private followAchievements(): void {
		const tracker = this.achievements
		if (!tracker) return
		const objectives = this.state.me.objectives
		const outcome = this.state.outcome
		const seen = `${outcome}|${objectives.map((objective) => `${objective.id}:${objective.status}`).join(',')}`
		if (seen === this.achievementsSeen) return
		this.achievementsSeen = seen
		const me = this.session.playerId
		const facts = {
			game: this.session.registry.game,
			stat: (id: string) => this.state.score?.values[id]?.[me] ?? 0,
			objective: (id: string) => objectives.find((objective) => objective.id === id)?.status,
			seconds: this.state.tick / this.session.tickRate
		}
		if (outcome === 'victory' || outcome === 'defeat') tracker.gameOver({ ...facts, outcome })
		else tracker.check(facts)
	}

	private followRace(): void {
		const races = this.view.races
		if (!races) return
		this.raceLooks ??= new RaceLooks(races, {
			theme: this.theme,
			music: (tracks) => this.audio?.sounds.setMusic(tracks, { crossfade: 2 }),
			gameMusic: this.view.sounds?.music,
			mapMusic: !!this.session.environment?.music?.length
		})
		this.raceLooks.follow(this.state.players.get(this.session.playerId)?.race)
	}

	/** Freezes the world on the screen until what it gives back is called: the frame gives what moves no time */
	freeze(): () => void {
		this.freezes++
		let gone = false
		return () => {
			if (gone) return
			gone = true
			this.freezes--
		}
	}

	/** Whether the world on the screen is frozen now (`freeze`) */
	get frozen(): boolean {
		return this.freezes > 0
	}

	// ---- TODO(lite) what a game does with a unit's model, an outline, a ghost

	/** Plays a clip on an entity's model (the units' view's, `UnitsView.playClip`): whether it was found and played */
	playClip(id: number, clip: string, options?: ClipOptions): boolean {
		return (this.world.units as Partial<UnitsView> | undefined)?.playClip?.(id, clip, options) ?? false
	}

	/** Lets go of a clip an entity plays over and over (`stopClip` stops one played once too) */
	releaseClip(id: number): void {
		;(this.world.units as Partial<UnitsView> | undefined)?.releaseClip?.(id)
	}

	/** Stops the clip an entity plays on demand, where it is: whether there was one to stop */
	stopClip(id: number): boolean {
		return (this.world.units as Partial<UnitsView> | undefined)?.stopClip?.(id) ?? false
	}

	/**
	 * Lays an animation file (saved from the editor's Animation panel, `animations/<name>.anim.glb`) on a model at run
	 * time, by its file (the client's `applyAnimation`): a clip of the model from now on, named by the file's path, with
	 * `bones` saying which of the model's bones each of the file's is, its marks and loop on a look that says none, every
	 * unit of the model drawn again with it; with `null`, taken off. Settles when they are
	 */
	async applyAnimation(src: string, file: string, how: AnimationFileDef | null = {}): Promise<void> {
		await (this.world.units as Partial<UnitsView> | undefined)?.setAnimation?.(src, file, how)
	}

	/**
	 * A see-through likeness of a unit (the client's `ghost`, `GhostOptions`): its own model, one colour all over (white),
	 * playing a clip of its as it rises from where the unit is and fades away; for the screen alone. A prop of the units'
	 * (`UnitsView.prop`) whose look's materials are see-through (blended, `alpha`), its colour laid whole over it
	 * (`tint`), its share faded (`setAlpha`), raised each frame, eased out as the client's. Settles once it is gone; at
	 * once where the unit is not known, or has no model
	 */
	async ghost(
		id: number,
		options: { clip?: string; seconds?: number; rise?: number; color?: [number, number, number]; alpha?: number; fadeAfter?: number } = {}
	): Promise<void> {
		const entity = this.state.get(id)
		const model = entity && this.unitVisualOf?.(entity)?.model
		const units = this.world?.units as UnitsView | undefined
		if (!entity || !model || !units?.prop) return
		const seconds = options.seconds ?? 3
		const rise = options.rise ?? 3
		const alpha = options.alpha ?? 0.55
		const fadeAfter = options.fadeAfter ?? seconds / 2
		// its own materials see-through, one def over every one (the client's one material in their place)
		const ghostly = { ...model, material: { '*': { alpha: Math.min(Math.max(alpha, 0.01), 0.999), backFaces: false } } }
		const prop = await units.prop(
			ghostly,
			{ x: entity.pos.x, z: entity.pos.z },
			{ facing: entity.facing, scale: entity.scale, clip: options.clip ?? 'idle', loop: true }
		)
		if (!prop) return
		const [r, g, b] = options.color ?? [1, 1, 1]
		units.tint(prop.id, [r, g, b], 1)
		await new Promise<void>((done) => {
			let time = 0
			let ground: number | undefined
			const off = this.lite.onFrame((ms) => {
				time += Math.min(ms, 100) / 1000
				// (where it stood its first frame drawn: its ground)
				ground ??= prop.root.position.y
				const t = Math.min(time / seconds, 1)
				// eased out: quick off the ground, slow as it goes
				prop.root.position.y = ground + rise * (1 - (1 - t) * (1 - t))
				const fading = time <= fadeAfter ? 1 : Math.max(0, 1 - (time - fadeAfter) / Math.max(seconds - fadeAfter, 0.001))
				units.setAlpha(prop.id, Math.max(fading, 0.001))
				if (t < 1 && !this.disposed) return
				off()
				prop.remove()
				done()
			})
		})
	}

	/**
	 * Outlines a thing, a unit or building by its id, a doodad (`{ doodad }`) or an item on the ground (`{ item }`): a line
	 * around its silhouette on the screen, or a glow (`OutlineLook`), until the handle takes it off (`UnitOutlines`). A
	 * handle that does nothing for anything else, or where the units draw no outlines
	 */
	outline(target?: unknown, look?: OutlineLook): { remove(): void; set(look: OutlineLook): void } {
		if (this.unitOutlines && (typeof target === 'number' || (typeof target === 'object' && target && ('doodad' in target || 'item' in target))))
			return this.unitOutlines.outline(target as OutlineTarget, look)
		return { remove() {}, set() {} }
	}

	/** The marks laid on the map's ground (`MapEnvironment.decals`), where the client has the effects */
	get mapDecals(): unknown {
		return this.worldFx?.mapDecals
	}

	/** The effects playing at places of the map (`MapEnvironment.fx`), where the client has the effects */
	get mapFx(): MapFxView | undefined {
		return this.worldFx?.mapFx.effects
	}

	/** TODO(lite) The waterfalls as they are drawn (the client's `waterfalls`): a stand-in with none listed, said once */
	get waterfalls(): { readonly list: readonly unknown[] } {
		return notYetPart(this.log, 'client.waterfalls', { list: [] })
	}

	/** TODO(lite) Draws the scene to look into it, a debug view (the client's `debugView`): said once, nothing changes */
	debugView(): Promise<void> {
		notYet(this.log, 'client.debugView')
		return Promise.resolve()
	}

	// ---- taking it apart

	/**
	 * Runs `run` when the game is put away, before what was made with it: for what a scene started along with it, like
	 * sharing it for watching
	 */
	onDispose(run: () => void): void {
		this.life.onDispose(run)
	}

	/** Whether it was disposed: it draws nothing more, and what it started (a load under way) lets it be */
	get disposed(): boolean {
		return this.life.disposed
	}

	/** Takes everything apart, the last made first; the renderer after the world, the session the last. Safe at any moment */
	dispose(): void {
		this.warmStop.abort()
		this.life.dispose()
	}
}
