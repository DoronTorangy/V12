/**
 * The world as it is drawn on `@v12-engine/render`, without a game: the client's `WorldView`
 * (`client/world/WorldView.ts`) with its surface, made in its order from a map and a game's view on a renderer of the
 * caller's. Its light (`LiteDaylight` into `renderer.sun` and `renderer.sky`), the lamps, the camera driving
 * `renderer.camera`, the fog of war (`FogField` into `renderer.fogOfWar`), the ground and the water (`GroundView`), the
 * map's look beyond its ground (`LiteEnvironment`), the units (`UnitsView`), the scenery (`SceneryView`), and what is
 * asked of the screen with no renderer: the camera's maths for the frame, a pick index the views feed, the picks.
 *
 * The caller owns the frame (`frame.ts` runs it inside `renderer.onFrame`): `daylight.update(hour)`, `frameLight(dt)`,
 * the camera's `update`, then `frame(dt, alpha)`; the renderer draws after. `dispose` takes every part apart in the
 * reverse order of their making; the renderer is the caller's to stop and free.
 *
 * What the client's world has that is not here is a **slot**: an interface a view takes when it lands, given in the
 * options, with nothing done where none is given. Each is marked `TODO(slot)`:
 * - the layers of cells (the grass and the bushes: `LayersSlot`, the client's `CellLayerViews` over `lite/foliage`);
 * - the effects (`FxSlot`: the client's `FxSystem` over `lite/fx`), and with them the map's effects and decals, the
 *   weather and the sky's dome, which are parts of the environment (`EnvironmentPart`);
 * - the glow, what is seen through, the picture's look by the map (`renderer.post.settings`), the levels of detail's
 *   own object (`WorldDetail`: the hovered thing at its full detail, the hour's and the regions' levels), the
 *   frame's budget.
 *
 * What the client's world had and this has no need of: the scene and its plugins (the frame's terms are the
 * renderer's), `ViewCandidates` and `ViewRest` (the renderer culls for each pass and keeps a still cascade), the fog
 * attached to each material (it is in every kind's shader).
 */
import {
	type CellRect,
	type FogState,
	type Logger,
	type MapDoodad,
	type MapEnvironment,
	type MapRegion,
	playTileset,
	type Registry,
	type SceneryChange,
	type Terrain,
	type Vec2,
	type WindGust
} from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import type { Assets } from '#client/client/assets'
import type { CellStanding, CellWalker } from '#client/client/cellLayerViews'
import { PhaseTimes } from '#client/client/debug/PhaseTimes'
import type { EntityView, GameState, StateChanges } from '#client/client/GameState'
import { cliffShapeOver } from '#client/client/groundCliffShape'
import { layMapTiles } from '#client/client/groundColors'
import type { GroundWorks } from '#client/client/groundWorks'
import type { ChangedFiles } from '#client/client/hot'
import { Lifetime } from '#client/client/lifetime'
import { limitsOf } from '#client/client/limits'
import type { LightDef, LightHandle } from '#client/client/lights'
import { clientLog } from '#client/client/log'
import type { MapShadows } from '#client/client/maps/looks'
import { LiteSceneShadows } from './shadows'
import { sceneryLightsOf } from './sceneryLights'
import type { GameView } from '#client/client/view'
import type { SceneWind, WindNow } from '#client/client/wind'
import { CameraMaths, farthestGround, groundCornerTo, type RtsCamera, ShadowFit, viewCornersTo } from '../camera'
import { groundLooks, type GroundPaintSurface, GroundView, withMapCliff } from '../ground'
import { PickIndex, ScreenPick } from '../picking'
import { FallingScenery } from '../scenery/falls'
import { type SceneryAssets, type SceneryModelLook, type SceneryOptions, SceneryView } from '../scenery'
import { type UnitsOptions, UnitsView, type UnitVisual } from '../units'
import { SEE_HOLE_FLOATS, SeeThrough } from '../units/seeThrough'
import { lightness } from '../units/team'
import { LiteDaylight } from './daylight'
import { type EnvironmentPart, LiteEnvironment } from './environment'
import type { FogBrightness, FogDrawn } from '#client/client/FogRenderer'
import { beyondOf, beyondShapeOf, fogBrightnessOf, FogField } from './FogField'
import { LiteGlow } from './glow'
import { LampHalos } from './halos'
import { nightOf, WorldLamps } from './lamps'
import { LitePicture } from './picture'
import { LitePicturePasses } from './picturePasses'
import { BuildingPicks, type DrawnBoxOf, SceneryPicks } from './picks'
import { seeThroughHost } from './seeThrough'
import { type ClearedGrass, type StandingTree, WorldSight } from './sight'
import { WitherView } from './WitherView'

/** Nobody walks about: the layers of cells of a world without a game */
/** How much of its colours ground seen once has lost under a shroud, where the view does not say (`FogShroud.drain`) */
const DRAIN = 0.7
/** How bright the murk over ground never seen is, where the view does not say (`FogShroud.murk`) */
const MURK = 0.1
/** Scenery that blocks farther about it than this, in cells, hides its own middle from who looks at it */
const WHOLE = 1
/** Seconds between two looks at which houses there are */
const WHOLE_EVERY = 0.3
const NOBODY: readonly CellWalker[] = []
/** Nothing selected: a world without a game's controller */
const NONE_SELECTED: ReadonlySet<number> = new Set()
/** How far under the lowest ground the sun's shadows are taken to fall (the client's `FLOOR_SLACK`) */
const FLOOR_SLACK = 2

/** A look of a part of the world as data: a game's code given the part itself (`WorldLayer`) waits for the part */
/** How much the day's light changes in a frame before it is taken as a jump (the client's picture's `LIGHT_JUMP`) */
const LIGHT_JUMP = 0.05

const dataOf = <T>(layer: T): Exclude<T, (...given: never[]) => unknown> | undefined =>
	typeof layer === 'function' ? undefined : (layer as Exclude<T, (...given: never[]) => unknown>)

/** What draws the entities of the state: units, buildings (`lite/units`: `UnitsView` is one) */
export interface UnitsSlot {
	/** A snapshot came in: what it added, removed and said happened */
	sync(changes: StateChanges): void
	/** A frame: every unit placed between the last two snapshots (`alpha`), `dt` seconds on */
	frame(alpha: number, dt: number): void
	/** The box an entity is drawn in now, in the world: what a pick tests it by */
	boxOf?: DrawnBoxOf
	groundChanged?(area?: CellRect): void
	/** Model files changed on disk: what is drawn with them drawn again */
	reloadModels?(models: readonly string[]): void | Promise<void>
	/** Whether a film has the camera */
	film?: boolean
	/** How much light falls on what faces the sun, 1 a colour as it is painted: told as the hour or the map changes it */
	landLight?: number
	dispose(): void
}

/** TODO(slot) The game's layers of cells, drawn by the parts its view gives them (the client's `CellLayerViews`) */
export interface LayersSlot {
	/** Whether no layer draws anything: nothing is told of the frame then */
	readonly empty: boolean
	/** The cells of an area, or of all the map, laid again: the ground changed there */
	layArea(area: CellRect | 'all'): void
	/** Some cells laid again: what blocks came or went over them */
	layCells(cells: readonly number[]): void
	/** What stands on the ground came and went: the grass keeps off under the buildings among it */
	standing(added: readonly CellStanding[], removed: readonly CellStanding[]): void
	frame(dt: number, focus: Vec2, walkers: () => readonly CellWalker[], wind: WindNow, cleared?: readonly ClearedGrass[]): void
	dispose(): void
}

/** TODO(slot) The effects of the world (the client's `FxSystem`): what plays at a place, each frame moved on */
export interface FxSlot {
	frame(dt: number, alpha: number): void
	groundChanged?(area?: CellRect): void
	dispose(): void
}

/** What a slot's view is made from: the world as far as it stands when the slot is filled, and what the views share */
export interface LiteWorldContext {
	readonly renderer: Renderer
	readonly terrain: Terrain
	readonly registry: Registry
	readonly state: GameState
	readonly assets: Assets
	/** The ground, to lay paint into, and its colours as drawn */
	readonly ground: GroundView
	readonly paint: GroundPaintSurface
	/** The wind, one for every layer so their waves line up */
	readonly wind: SceneWind
	readonly lights: WorldLamps
	readonly daylight: LiteDaylight
	/** Whether the player sees a point now, or saw it once, through the fog of war */
	sees(x: number, z: number): boolean
	explored(x: number, z: number): boolean
	/** The ids of the tiles the ground is painted with, as last drawn */
	tileset(): readonly string[]
	readonly log: Logger
}

/** What a `LiteWorldView` is made of and goes by */
export interface LiteWorldOptions {
	/** The renderer everything of the world is drawn by: the caller's, made with the map's size (`RendererOptions.map`) */
	renderer: Renderer
	/** The canvas the renderer draws on: what a point of the screen is measured on */
	canvas: HTMLCanvasElement
	/**
	 * The canvas's size on the page where the caller keeps it (0 until it knows): asked of the page in the middle of a
	 * frame, everything that changed on it since would be styled and laid out for the answer
	 */
	size?: { readonly width: number; readonly height: number }
	/** The ground the world stands on */
	terrain: Terrain
	registry: Registry
	/** How it all looks: the game's say on the ground and the world (`GameView.ground`, `GameView.world`), read as data */
	view: Pick<GameView, 'ground' | 'world'>
	/** The files the world draws with */
	assets: Assets
	/** Where the ground's textures are made and kept (`ClientRuntime.ground`) */
	works: GroundWorks
	/** The entities to draw: a player's view of a session */
	state: GameState
	/** The camera: a game's with its keys and bounds, the editor's. The world has it drive the renderer's */
	camera: () => RtsCamera
	/** The fog of war as it is now; all revealed where there is no war */
	fog: () => FogState
	/** The regions of the map as they are now */
	regions: () => readonly MapRegion[]
	/** What the map says it looks like (`MapEnvironment`) */
	environment?: MapEnvironment
	/** The tiles the map is painted with, by id: the game's and the map's own when left out */
	tileset?: readonly string[]
	/** The models' files of the scenery, where the world draws scenery: none, no scenery */
	scenery?: SceneryAssets
	/** What a unit or a building looks like on the renderer (`lite/units`): none, no units drawn */
	visualOf?: (entity: EntityView) => UnitVisual | undefined
	/** What the units are made with beside their looks (`UnitsOptions`): the models' files, how they are baked, how they die, their levels */
	unitsOptions?: Partial<Omit<UnitsOptions, 'ground' | 'state' | 'visualOf' | 'picks'>>
	/** A units' view of the caller's own, in the place of `UnitsView` */
	units?: (context: LiteWorldContext) => UnitsSlot
	/** TODO(slot) The layers of cells */
	layers?: (context: LiteWorldContext) => LayersSlot
	/** TODO(slot) The effects */
	fx?: (context: LiteWorldContext) => FxSlot
	/** TODO(slot) What of the map's look is drawn by views of its own: the sky, the weather, the map's effects and decals */
	environmentParts?: readonly EnvironmentPart[]
	/** The game's own lights, once: what it adds, and what takes them away again (`GameView.world.lights` as code) */
	lights?: (lights: WorldLamps) => void | (() => void)
	/** What is heard, once there is: told of each frame */
	sounds?: () => { frame(): void } | undefined
	log?: Logger
}

/** How bright a light is, whatever its colour */
const lightOf = (colour: ArrayLike<number>): number => lightness(colour[0], colour[1], colour[2])

/**
 * The world as it is drawn on this renderer, without a game: the client's `WorldView` with its surface, its parts made
 * in its order from a map and a game's view (see the top of this file)
 *
 * @beta
 */
export class LiteWorldView {
	/** The renderer everything of the world is drawn by: the caller's */
	readonly renderer: Renderer
	/** The camera, the one `LiteWorldOptions.camera` made: it drives `renderer.camera` */
	readonly camera: RtsCamera
	/** The ground the world stands on, the one given in the options */
	readonly terrain: Terrain
	/** The registry of the game's types, which the entities drawn are looked up in */
	readonly registry: Registry
	/** How the ground and the world look, as the game says (`GameView`) */
	readonly view: Pick<GameView, 'ground' | 'world'>
	/** The files the world draws with: models, textures, sounds */
	readonly assets: Assets
	/** The entities drawn, as the caller keeps them */
	readonly state: GameState
	/** The light of the day: told the hour by the caller (a game's clock, the editor's preview) */
	readonly daylight: LiteDaylight
	/** The sun's shadows drawn as far as the camera sees ground */
	readonly shadowFit = new ShadowFit()
	/** The lights besides the sun and the sky: lamps, torches, runes */
	readonly lights: WorldLamps
	/** What is made to shine glowing past its edges: the renderer's layer, by the game's and the map's look and the hour */
	readonly glow: LiteGlow
	/** What stands between the camera and the units the game says is seen through, dithered while it does */
	readonly seeThrough = new SeeThrough()
	/** The picture's look (`renderer.post.settings`): the game's, the map's over it, the zones looked into, by the hour */
	readonly picture: LitePicture
	/** A game's own passes over the picture (`GameView.world.passes`, `client.picture.addPass`): WGSL on the renderer's chain */
	readonly passes: LitePicturePasses
	/** Which things cast the sun's shadow: the game's say, the map's over it, the game's code thing by thing (`client.sceneShadows`) */
	readonly sceneShadows: LiteSceneShadows
	/** Those selected now, for a see-through of `who: 'selected'`: the caller's (a game's controller), none until said */
	selected: () => ReadonlySet<number> = () => NONE_SELECTED
	/** The ground under the pointer, where it is over the world: who has the pointer says */
	pointed: () => { x: number; z: number } | undefined = () => undefined
	/** A film has the camera (`film`) */
	private filming = false
	/** The fog of war: every kind of material reads it; what it hides is hidden by each view */
	readonly fog: FogField
	/** The scenery whose houses and rocks the fog takes whole, as last gone through (`SceneryView.version`) */
	private wholeOf = -1
	/** Seconds since */
	private wholeSince = 0
	private readonly stopsLooks: boolean
	/** How it is drawn, as last said (`setFog`) */
	private fogLook: FogBrightness = {}
	/** The land that dies, where the game says a layer of its cells is that (`GameView.world.wither`) */
	readonly wither?: WitherView
	/** Draws the ground: the tiles, cliffs, borders and water */
	readonly terrainView: GroundView
	/** What the map says it looks like beyond its ground */
	readonly environment: LiteEnvironment
	/** Draws the entities of the state, where the world was given their looks */
	readonly units?: UnitsSlot
	/** The scenery of the map, which is no entity; none where the world was given no models' files */
	readonly doodads?: SceneryView
	/** What else reads models' files, to read them anew once they changed on disk (`reloadFiles`): the shots', the items' */
	readonly reloaders: ((models: readonly string[]) => unknown)[] = []
	/** TODO(slot) */
	readonly layers?: LayersSlot
	/** TODO(slot) */
	readonly fx?: FxSlot
	/** The camera's matrices for the frame, without the renderer's jitter: every point projected and every ray */
	readonly maths = new CameraMaths()
	/** What a ray can hit, written by the views' data: the scenery, the buildings */
	readonly picks = new PickIndex()
	/** What stands in a cinematic's way, asked and taken out before a shot (`Stage.sight`) */
	readonly sight: WorldSight
	/** What is under a point of the view, what a box of it holds (`ScreenSpace`'s rules) */
	readonly screen: ScreenPick<EntityView>
	/** Who walks about on the ground, as the layers of cells ask: a game's units; nobody in a world without a game */
	walkers: (alpha: number) => readonly CellWalker[] = () => NOBODY
	/** Where the parts of the world's frame are timed: idle until it is turned on */
	times = new PhaseTimes()

	private readonly canvas: HTMLCanvasElement
	private readonly size: LiteWorldOptions['size']
	private readonly groundOf: { environment?: MapEnvironment; tileset?: readonly string[] }
	private readonly sounds?: () => { frame(): void } | undefined
	private readonly life: Lifetime
	private readonly sceneryPicks?: SceneryPicks
	private readonly buildingPicks?: BuildingPicks
	private tileset: readonly string[] = []
	/** Cells under doodads that block and came or went since the last frame: the layers laid again there at the next */
	private blocksPending: number[] = []
	/** What the map says of its shadows, over the game's (`MapShadows.distance`, `fade`): how far they are drawn */
	private shadowLook: MapShadows = {}
	private lit = -1
	private readonly corners: Vec2[] = []

	constructor(options: LiteWorldOptions) {
		const { renderer, canvas, terrain, registry, view, assets, state, environment } = options
		const log = options.log ?? clientLog
		this.renderer = renderer
		this.canvas = canvas
		this.size = options.size
		this.groundOf = { environment, tileset: options.tileset }
		this.terrain = terrain
		this.registry = registry
		this.view = view
		this.assets = assets
		this.state = state
		this.sounds = options.sounds
		this.life = new Lifetime('the world', log)
		const sceneShadows = (this.sceneShadows = new LiteSceneShadows(renderer.casters))
		this.own(() => sceneShadows.dispose())
		// what is made before something fails is taken apart again
		try {
			// 1. the scene and its options: the renderer is the caller's, made with its clear colour; the frame's terms
			// (the fog of war among them) are the renderer's, in every kind's shader
			renderer.world.fogOfWar = true
			this.own(() => (renderer.world.fogOfWar = false))

			// 2. the light: the day's (into the renderer's sun and sky each time it changes), the lamps, the shadows'
			// reach (the renderer has three cascades, kept while nothing moved in them)
			this.daylight = new LiteDaylight(registry.day)
			this.measure(terrain)
			this.lights = new WorldLamps(renderer.lamps, new LampHalos(renderer))
			this.own(() => this.lights.dispose())
			// 4. the game's own: its lights, once; its light over the day's
			if (options.lights) this.own(options.lights(this.lights))
			this.shadowLook = { ...dataOf(view.world?.shadows) }
			this.sceneShadows.look = { ...dataOf(view.world?.shadows) }
			this.daylight.lighting = view.world?.lighting
			// the glow and what is seen through, as the game says: its glow as data, or a function handed the world's glow
			// once (the client's `withGlow`), what it gives back called as the world goes
			const glow = (this.glow = new LiteGlow(renderer))
			glow.look = { ...dataOf(view.world?.glow) }
			const ownGlow = view.world?.glow
			if (typeof ownGlow === 'function') {
				const undo = ownGlow(glow as never)
				if (typeof undo === 'function') this.own(undo)
			}
			const see = view.world?.seeThrough
			this.seeThrough.look = see === false ? { on: false } : dataOf(see) && { ...dataOf(see) }

			// 5. the camera, which the renderer's follows from here on
			const camera = (this.camera = options.camera())
			this.own(() => camera.dispose())
			camera.drive(renderer.camera)
			this.placed()
			// 6. the picture finished after the view (`WorldPicture`): the game's look and the map's into
			// `renderer.post.settings`, a cinematic's over them
			const picture = (this.picture = new LitePicture(renderer.post.settings))
			this.picture.look = { ...dataOf(view.world?.picture) }
			// the game's function over the picture (the client's `withPicture`): handed the lite picture once, its look and
			// its `adjust` the game's to set; what it gives back is called as the world goes
			const ownPicture = view.world?.picture
			if (typeof ownPicture === 'function') {
				const undo = ownPicture(picture as never)
				if (typeof undo === 'function') this.own(undo)
			}
			// how far a unit or a spot is from the camera: a cinematic's depth of field on it (the client's), a unit at
			// six tenths of its height as it is drawn
			picture.distanceTo = (at) => {
				const eye = renderer.camera.position
				const where = 'entity' in at ? state.get(at.entity)?.pos : at
				if (!where) return undefined
				const box = 'entity' in at ? this.units?.boxOf?.(at.entity) : undefined
				const y = box ? box.min[1] + (box.max[1] - box.min[1]) * 0.6 : terrain.heightAt(where.x, where.z)
				return Math.hypot(eye[0] - where.x, eye[1] - y, eye[2] - where.z)
			}
			// the game's own passes over it, each in its place once ready (they go with the world)
			const passes = (this.passes = new LitePicturePasses(renderer.post))
			passes.addDefs(view.world?.passes)
			this.own(() => passes.dispose())

			// 7. the fog of war
			const fog = (this.fog = new FogField(options.fog, renderer.fogOfWar))
			this.own(() => fog.dispose())
			this.stopsLooks = !!registry.settings.fog?.sightStops
			this.setFog({ ...fogBrightnessOf(registry.settings.fog), ...view.world?.fog })
			// 8. the ground
			const terrainView = (this.terrainView = new GroundView(
				renderer,
				terrain,
				this.groundLooks(environment, options.tileset),
				options.works,
				this.groundLoad()
			))
			terrainView.log = log
			this.own(() => terrainView.dispose())
			// (beyond the bounds of play: the fog's, dim and fading into the dark or the mist, not the ground's)
			terrainView.darkensBeyond = false
			// (and the land that dies: every kind reads its field through the renderer's world)
			if (view.world?.wither) {
				this.wither = new WitherView(
					view.world.wither,
					terrain,
					renderer.witherField,
					() => this.tileset,
					() => this.doodads
				)
				this.own(() => (renderer.world.wither = undefined))
			}

			// 9. what the map says it looks like: its mist, sun, light, water, clouds' shadows and lights
			this.environment = new LiteEnvironment(renderer, this.daylight, terrainView, {
				defaults: view.world?.environment,
				daylight: view.world?.daylight,
				regions: options.regions,
				heightAt: (x, z) => terrain.heightAt(x, z),
				size: () => ({ width: terrain.width, depth: terrain.depth }),
				// (the game's cap on the areas of mist drawn at once)
				mistAreas: limitsOf(view.world?.limits).mistAreas,
				lamps: this.lights,
				beyond: (look) => {
					const beyond = beyondOf(terrain, look)
					fog.setBeyond(beyond)
					renderer.world.beyond = beyondShapeOf(beyond)
				},
				shadows: (map) => {
					this.shadowLook = { ...dataOf(view.world?.shadows), ...map }
					this.sceneShadows.map = map
				},
				detail: (map) => {
					if (this.detailLook.map === map) return
					this.detailLook.map = map
					this.doodads?.relevel()
				},
				// (the map's glow and see-through, over the game's)
				parts: [this.glow, { apply: (look) => (this.seeThrough.map = look.seeThrough) }, ...(options.environmentParts ?? [])]
			})
			this.own(() => this.environment.dispose())

			const context: LiteWorldContext = {
				renderer,
				terrain,
				registry,
				state,
				assets,
				ground: terrainView,
				paint: terrainView.paint,
				wind: this.environment.wind,
				lights: this.lights,
				daylight: this.daylight,
				sees: (x, z) => this.fogAt(x, z, 'visible'),
				explored: (x, z) => this.fogAt(x, z, 'explored'),
				tileset: () => this.tileset,
				log
			}
			// 11. the entities (the rings on the ground are the ground's: `terrainView.rings`)
			// the see-through's holes (its `cutout` style), bound by what the units and the scenery draw with them cut through
			const holes = renderer.uniforms(new Float32Array(SEE_HOLE_FLOATS))
			this.own(() => holes.dispose())
			const units = (this.units = options.units
				? options.units(context)
				: options.visualOf &&
					new UnitsView(renderer, {
						wind: () => this.environment.windNow,
						lamps: this.lights,
						holes: holes.resource,
						surfaces: view.world?.surfaces,
						...options.unitsOptions,
						ground: terrain,
						state,
						visualOf: options.visualOf,
						picks: this.picks,
						unknown: (entity) => !!this.fogLook.shroud && this.unknown(entity)
					}))
			if (units) {
				this.own(() => units.dispose())
				const { boxOf } = units
				if (boxOf) {
					const buildings = (this.buildingPicks = new BuildingPicks(this.picks, (id) => boxOf.call(units, id)))
					this.own(() => buildings.dispose())
					for (const entity of state.entities.values()) buildings.add(entity)
				}
				// what glows by the hour, and what is seen through, where the units' view is the library's own
				if (units instanceof UnitsView) {
					this.glow.told.push(units)
					this.seeThrough.attach(
						seeThroughHost(
							renderer,
							state,
							terrain,
							units,
							() => this.selected(),
							() => this.doodads,
							holes,
							{ away: () => (this.filming ? undefined : this.camera.distance), pointer: () => (this.filming ? undefined : this.pointed()) }
						)
					)
					this.seeThrough.sync({ added: [...state.entities.values()], removed: [] })
					this.own(() => this.seeThrough.dispose())
				}
			}
			// TODO(slot): the effects
			this.fx = options.fx?.(context)
			this.own(() => this.fx?.dispose())

			// 13. the scenery of the map, which is no entity; 14. its levels of detail, as the game and the map say
			this.detailLook = { map: environment?.detail, game: dataOf(view.world?.detail) as NonNullable<SceneryOptions['detail']>['game'] }
			if (options.scenery) {
				const shadows = { ...dataOf(view.world?.shadows), ...environment?.shadows }
				const doodads = (this.doodads = new SceneryView(renderer, terrain, {
					assets: options.scenery,
					batching: dataOf(view.world?.sceneryBatching),
					// (a level drawn as a baked crowd is the units': the scenery's levels are files, pictures and nothing)
					scenery: (model) => view.ground?.scenery?.[model] as SceneryModelLook | undefined,
					glow: (model) => view.ground?.scenery?.[model]?.glow,
					// the lights it gives, among the world's lamps
					lights: { lamps: this.lights, of: sceneryLightsOf(view) },
					detail: this.detailLook,
					shadows: { small: shadows.small, near: shadows.near, smallFade: shadows.smallFade },
					wind: this.environment.wind,
					holes: holes.resource,
					surfaces: view.world?.surfaces,
					drain: view.world?.wither?.drain,
					log
				}))
				this.own(() => doodads.dispose())
				this.own(() => this.falls?.dispose())
				// a doodad playing a clip drawn on a skeleton of its own, a prop of the units' view (`SceneryView.play`)
				if (units instanceof UnitsView)
					doodads.props = { prop: (model, at, how) => units.prop(model, at, how), seeThrough: (id, share, hole) => units.seeThrough(id, share, hole) }
				// the game's batching in code: given the view, as the client's `DoodadView` (`batching`, `batches`, `recheck`)
				const batching = view.world?.sceneryBatching
				if (typeof batching === 'function') this.own(batching(doodads as never) ?? undefined)
				this.glow.told.push(doodads)
				const picks = (this.sceneryPicks = new SceneryPicks(this.picks, doodads, terrain))
				this.own(() => picks.dispose())
			}
			// 15. TODO(slot): the game's layers of cells, under the fog as the rest
			this.layers = options.layers?.(context)
			this.own(() => this.layers?.dispose())

			// what is under the pointer, by the client's rules on what the views wrote
			const boxOf = units?.boxOf && ((id: number) => units.boxOf!(id))
			this.sight = new WorldSight(terrain, this.picks, this.seeThrough, () => this.standingTrees(state))
			this.screen = new ScreenPick<EntityView>(this.picks, this.maths, terrain, {
				entities: () => state.entities.values(),
				get: (id) => state.entities.get(id),
				items: () => state.items,
				mayCommand: (entity) => state.mayCommand(entity),
				unknown: (entity) => this.unknown(entity),
				seenThrough: (id) => this.seeThrough.through(id),
				...(units instanceof UnitsView && {
					meshHit: (id, ray, slack, out) => units.meshHit(id, ray, slack, out),
					meshReach: (id) => units.meshReach(id)
				}),
				spanOf: (id) => {
					const box = boxOf?.(id)
					const entity = state.entities.get(id)
					if (!box || !entity) return { bottom: 0, top: (entity?.def.radius ?? 0.5) * 2 }
					const ground = terrain.heightAt(entity.pos.x, entity.pos.z)
					return { bottom: box.min[1] - ground, top: box.max[1] - ground }
				},
				drawnBox: (id) => {
					const box = boxOf?.(id)
					return box && { min: { x: box.min[0], y: box.min[1], z: box.min[2] }, max: { x: box.max[0], y: box.max[1], z: box.max[2] } }
				},
				middleOf: (id) => {
					const box = boxOf?.(id)
					const entity = state.entities.get(id)
					if (!box || !entity) return entity?.def.radius ?? 0.5
					return (box.min[1] + box.max[1]) / 2 - terrain.heightAt(entity.pos.x, entity.pos.z)
				}
			})

			// 16. the map's look, over the game's
			this.environment.apply(environment)
			this.daylight.update(state.hour, state.report)
			this.frameLight(0)
		} catch (error) {
			this.dispose()
			throw error
		}
	}

	/** The levels of detail the scenery reads: the map's over the game's, the one object for as long as the view lives */
	private detailLook: NonNullable<SceneryOptions['detail']> = {}

	/**
	 * The quality's multiplier on every level's distance (`client.detail.quality`: low 0.5, medium 0.75, high 1): the
	 * scenery levelled again by it
	 */
	get detailQuality(): number {
		return this.detailLook.quality ?? 1
	}

	set detailQuality(quality: number) {
		if (this.detailLook.quality === quality) return
		this.detailLook.quality = quality
		this.doodads?.relevel()
	}

	/** Keeps what takes a part apart, for `dispose`: nothing, where a part has nothing to undo */
	private own(step: (() => void) | undefined | void): void {
		this.life.onDispose(step)
	}

	/**
	 * What the ground is drawn with: the game's tiles, then the map's own, in the order its world is painted with, and the
	 * game's borders with the map's over them. For `terrainView.setLooks`, as the map's looks change
	 */
	groundLooks(
		environment: MapEnvironment | undefined,
		tileset: readonly string[] = playTileset(this.registry.tileIds, environment)
	): ReturnType<typeof groundLooks> {
		this.tileset = tileset
		const { view } = this
		return groundLooks(this.registry, {
			looks: layMapTiles(view.ground?.tiles, environment),
			tileset,
			assets: this.assets,
			patterns: view.ground?.patterns,
			cliff: withMapCliff(view.ground?.cliff, environment),
			cliffs: environment?.cliff?.tiles,
			ground: view.ground?.ground,
			natural: view.ground?.colors,
			textureSize: view.ground?.textureSize,
			relief: view.ground?.relief,
			borders: view.ground?.borders,
			steep: view.ground?.steep,
			tint: view.ground?.tint,
			cliffShape: cliffShapeOver(view.ground?.cliffShape, environment?.cliff?.shape),
			cliffStyles: view.ground?.cliffStyles,
			cliffLooks: environment?.cliff?.looks,
			transitions: [...(view.ground?.transitions ?? []), ...(environment?.transitions ?? [])]
		})
	}

	/** The tiles whose textures are loaded painted or not (`GameView.ground.load`), by their index in the paint: nothing for all of them */
	private groundLoad(): number[] | undefined {
		const load = this.view.ground?.load ?? 'all'
		return load === 'all' ? undefined : load.map((id) => this.tileset.indexOf(id) + 1).filter((tile) => tile > 0)
	}

	/** The scenery of the map as it is now: what is not in `doodads` goes, what is new or changed comes */
	setDoodads(doodads: readonly MapDoodad[]): void {
		this.doodads?.set(this.wither ? this.wither.stand(doodads) : doodads)
	}

	/**
	 * The scenery changed by the rules while the game runs (`sceneryChanged`): what goes comes down as it says
	 * (`FallingScenery`), what comes stands there at once
	 */
	changeScenery(change: SceneryChange): void {
		const { doodads, wither } = this
		if (!doodads) return
		const goes = (id: number) => {
			const had = doodads.get(id)
			const model = had && doodads.modelOf(had.model)
			if (had && model && change.falls) {
				this.falls ??= new FallingScenery(this.renderer, this.terrain)
				if (this.debrisMost !== undefined) this.falls.most = this.debrisMost * 2
				this.falls.fall(had, model, change.falls)
			}
			const dead = wither?.take(id)
			if (dead !== undefined) doodads.remove(dead)
		}
		for (const id of change.remove ?? []) {
			goes(id)
			doodads.remove(id)
		}
		for (const doodad of change.put ?? []) {
			goes(doodad.id)
			const drawn = wither ? wither.put(doodad) : [doodad]
			if (!drawn.some(({ id }) => id === doodad.id)) doodads.remove(doodad.id)
			for (const each of drawn) doodads.add(each)
		}
	}

	/** What comes down of the scenery, made the first time something does */
	private falls?: FallingScenery
	/** Pieces of debris at most, by the quality (`GameClientApi.debrisMost`): the scenery's own number when nothing says. 0 and nothing breaks */
	debrisMost?: number

	/** Resolves once what the world draws with is there: the ground's textures, the scenery's models and pictures */
	async prepare(): Promise<void> {
		await Promise.all([this.terrainView.texturesReady, this.doodads?.prepare()])
		this.sceneryPicks?.sync()
	}

	/**
	 * Model and texture files changed on disk (`hotFiles`): the addresses of them are new (`Assets.changed`), what is
	 * drawn with the models drawn again, and the ground drawn again from its textures where one changed
	 */
	async reloadFiles(changed: ChangedFiles, ground: { environment?: MapEnvironment; tileset?: readonly string[] } = this.groundOf): Promise<void> {
		for (const path of changed.models) this.assets.changed('models', path)
		for (const path of changed.textures) this.assets.changed('textures', path)
		// the units', the scenery's, the shots' and the items' models read anew, and what is drawn with them drawn again
		if (changed.models.length)
			await Promise.all([
				this.units?.reloadModels?.(changed.models),
				this.doodads?.reload(changed.models),
				...this.reloaders.map((reload) => reload(changed.models))
			])
		if (changed.textures.length) this.terrainView.setLooks(this.groundLooks(ground.environment, ground.tileset))
	}

	/** Whether a point is seen now, or was seen once, as the fog of war says */
	fogAt(x: number, z: number, what: 'visible' | 'explored'): boolean {
		return this.fog.at(x, z, what)
	}

	/** The ground under a point of the view, or where there is none (past the edge of the land) the nearest to it at the edge */
	groundToward(x: number, y: number): Vec2 {
		const ground = this.screen.groundAt(x, y)
		if (ground) return ground
		const { maths, terrain } = this
		const { focus } = this.camera
		const ray = maths.rayTo(x, y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } })
		const reach = Math.hypot(terrain.width, terrain.depth)
		const at = groundCornerTo(ray.origin, ray.direction, terrain.heightAt(focus.x, focus.z), focus, reach, { x: 0, z: 0 })
		at.x = Math.min(Math.max(at.x, 0), terrain.width)
		at.z = Math.min(Math.max(at.z, 0), terrain.depth)
		return at
	}

	/** Where the corners of the view meet the ground, clockwise from the top left */
	viewCorners(): Vec2[] {
		return viewCornersTo(this.maths, this.camera.focus, this.terrain, [])
	}

	/**
	 * Puts where a point of the world is in the view (CSS pixels of the canvas) into `out`. False, and `out` left alone,
	 * when it is behind the camera. What draws something over the view where a point of the world is: a pin, a label
	 */
	projectTo(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
		return this.maths.projectTo(x, y, z, out)
	}

	/** A snapshot's changes (`StateChanges`): the units' view, the buildings a pick finds, the grass under what stands */
	sync(changes: StateChanges): void {
		this.units?.sync(changes)
		this.buildingPicks?.sync(changes)
		if (changes.added.length || changes.removed.length) this.seeThrough.sync(changes)
		this.standing(changes)
	}

	/** How bright the day was the frame before: a jump more than `LIGHT_JUMP` starts the temporal blend over */
	private lastLevel?: number

	/** What a snapshot added and removed of the entities: the layers of cells keep off the ground under the buildings among them */
	standing(changes: { readonly added: readonly CellStanding[]; readonly removed: readonly CellStanding[] }): void {
		if (changes.added.length || changes.removed.length) this.layers?.standing(changes.added, changes.removed)
	}

	/**
	 * The lights at the hour the daylight was last told, before the camera moves for the frame: the lamps as dark as it
	 * is, and the sun and the sky into the renderer's where the day's light changed
	 */
	frameLight(dt: number): void {
		const { daylight, renderer } = this
		// the light jumped (an hour set: the photo mode's, the editor's, a cinematic's cut): the temporal blend starts over,
		// or the frames after it show the old light under the new for a second (the client's B51); not as the day goes by
		if (this.lastLevel !== undefined && Math.abs(daylight.level - this.lastLevel) > LIGHT_JUMP) renderer.post.reset()
		this.lastLevel = daylight.level
		this.lights.frame(dt, daylight.level, daylight.hour)
		this.glow.frame(daylight.level)
		if (this.lit === daylight.version) return
		this.lit = daylight.version
		daylight.writeTo(renderer.sun, renderer.sky)
		if (this.units) this.units.landLight = lightOf(renderer.sun.colour) + lightOf(renderer.sky.colour)
		// the water's highlights take the lights' brightness, white (Babylon's `specular` times `intensity`)
		const { waterLight } = this.terrainView
		waterLight.sun[0] = waterLight.sun[1] = waterLight.sun[2] = daylight.sun.intensity
		waterLight.sky[0] = waterLight.sky[1] = waterLight.sky[2] = daylight.ambient.intensity
	}

	/** The picture's look at the hour, the map's as it is and the zones the camera looks into (after the environment's frame) */
	framePicture(): void {
		const map = this.environment.current
		this.picture.frame(map.picture, this.environment.zones.looks, nightOf(this.daylight.level, map.lamps), {
			daylight: this.daylight.level,
			hour: this.daylight.hour
		})
		if (this.passes.passes.length) this.passes.frame()
	}

	/**
	 * The ground was reshaped: drawn again where it changed (`area`, in cells) or all over, and what stands on it there
	 * with it: the layers of cells, the scenery, the entities, the map's lights, and how low the shadows fall
	 */
	groundChanged(area?: CellRect): void {
		this.terrainView.update(area)
		this.layers?.layArea(area ?? 'all')
		this.measure(this.terrain)
		this.environment.groundChanged(area)
		this.wither?.measure(area)
		this.doodads?.groundChanged(area)
		this.sceneryPicks?.groundChanged(area)
		this.units?.groundChanged?.(area)
		this.buildingPicks?.groundChanged()
		this.fx?.groundChanged?.(area)
	}

	/** What the sun's shadows fall to and how far one reaches: the lowest ground less a little, the map from end to end;
	 * the renderer's map as big as this one (its fog of war's and cloud mask's textures made again where it is another) */
	private measure(terrain: Terrain): void {
		this.renderer.map = { width: terrain.width, depth: terrain.depth }
		let bottom = Infinity
		for (let z = 0; z <= terrain.depth; z += 4) for (let x = 0; x <= terrain.width; x += 4) bottom = Math.min(bottom, terrain.heightAt(x, z))
		this.renderer.casters.floor = (Number.isFinite(bottom) ? bottom : 0) - FLOOR_SLACK
		this.renderer.casters.longest = Math.hypot(terrain.width, terrain.depth)
	}

	/**
	 * A gust of wind at a place on this world alone (`WindGust`): its grass and bushes blown. What the editor's preview
	 * gusts with, where no game is played
	 */
	gust(at: Vec2, gust: WindGust): void {
		if (!(gust.radius > 0) || !Number.isFinite(gust.radius)) throw new Error(`world.gust: a radius over 0 (not ${gust.radius})`)
		if (!(gust.strength >= 0) || !Number.isFinite(gust.strength)) throw new Error(`world.gust: a strength of 0 or more (not ${gust.strength})`)
		this.environment.wind.gust(at, gust)
	}

	/**
	 * The camera stands where it does: its matrices worked out for every point and ray asked until the next, and its
	 * tilt and its view without perspective handed to the renderer's. Once a frame (`frame` does), and by whoever
	 * places the camera by hand between two frames and asks the screen something after
	 */
	placed(): void {
		const { canvas, camera, renderer, size } = this
		const { view } = camera
		renderer.camera.roll = view.roll
		renderer.camera.ortho = view.ortho
		// (points of the screen are CSS pixels; the picture's shape is its drawing pixels', as the renderer's)
		this.maths.update(
			view,
			size?.width || canvas.clientWidth || 1,
			size?.height || canvas.clientHeight || 1,
			canvas.height ? canvas.width / canvas.height : 1
		)
	}

	/**
	 * A frame of the world, once the camera stands where it does for it: the camera's maths, the sun's shadows as far
	 * as the camera sees ground, the ground, the scenery, the layers of cells, the sounds, the map's look, the fog, the
	 * entities and the effects, and what a pick finds. The renderer draws after
	 *
	 * @param alpha how far between the previous and the current simulation tick the frame is: 1 where nothing ticks
	 */
	frame(dt: number, alpha: number): void {
		const { camera, terrain, times, renderer } = this
		// TODO(slot): the frame's budget for the work done in pieces (`kit.budget.frame()`)
		let t = times.stamp()
		this.placed()
		const farthest = farthestGround(viewCornersTo(this.maths, camera.focus, terrain, this.corners), this.maths.eye, terrain)
		const fit = this.shadowFit
		fit.fit(farthest, dt, {
			reach: { distance: this.shadowLook.distance ?? 0, fade: this.shadowLook.fade ?? 12 },
			fogStart: this.environment.hazeStart,
			cameraFar: camera.view.far
		})
		renderer.sun.shadowDistance = fit.distance
		renderer.world.shadowFade = fit.fadeWidth
		t = times.lap('shadows', t, 'world')
		this.terrainView.frame(dt)
		t = times.lap('ground', t, 'world')
		this.environment.overview = camera.overview
		// TODO(slot): the levels of detail's own frame (`detail.overview`, `detail.frame`)
		t = times.lap('detail', t, 'world')
		this.doodads?.frame(dt)
		this.falls?.frame(dt)
		t = times.lap('doodads', t, 'world')
		const { layers } = this
		if (layers) {
			if (this.blocksPending.length) {
				layers.layCells(this.blocksPending)
				this.blocksPending = []
			}
			if (!layers.empty) layers.frame(dt, camera.focus, () => this.walkers(alpha), this.environment.windNow, this.sight.grass)
		}
		t = times.lap('layers', t, 'world')
		this.sounds?.()?.frame()
		t = times.lap('sounds', t, 'world')
		this.environment.frame(camera.focus, terrain.heightAt(camera.focus.x, camera.focus.z), dt)
		this.framePicture()
		t = times.lap('environment', t, 'world')
		this.takeWhole(dt)
		this.fog.update(dt)
		if (this.renderer.world.fogMurk) this.renderer.world.fogMurk.time += dt
		if (this.wither) {
			this.wither.frame(dt, this.daylight.level, camera.focus)
			this.renderer.world.wither = this.wither.shows ? this.wither.state : undefined
		}
		t = times.lap('fog', t, 'world')
		this.units?.frame(alpha, dt)
		this.fx?.frame(dt, alpha)
		t = times.lap('entities', t, 'world')
		// what a pick finds: the scenery as it came and went, the buildings where they are drawn now
		this.sceneryPicks?.sync()
		this.buildingPicks?.frame()
		t = times.lap('picks', t, 'world')
		// what stands in the way of the units to see, faded as it comes and goes
		this.seeThrough.frame(dt)
		times.lap('seeThrough', t, 'world')
	}

	/** The game's trees and mines as they are drawn, for a cinematic's looks past them (`sight`) */
	private *standingTrees(state: GameState): Iterable<StandingTree> {
		for (const entity of state.entities.values()) {
			if (!entity.isResource || entity.hidden) continue
			const box = this.units?.boxOf?.(entity.id)
			if (!box) continue
			const { min, max } = box
			yield {
				id: entity.id,
				x: (min[0] + max[0]) / 2,
				z: (min[2] + max[2]) / 2,
				radius: (max[0] - min[0] + max[2] - min[2]) / 4,
				base: min[1],
				top: max[1]
			}
		}
	}

	/** How the fog of war is drawn from now on: how bright, how soft its edges are, the dark over what was never seen */
	setFog(look: FogBrightness): void {
		this.fogLook = look
		this.fog.setBrightness(look)
		const shroud = look.shroud ? { drain: DRAIN, murk: MURK, ...(typeof look.shroud === 'object' && look.shroud) } : undefined
		// (nothing sticks up out of the dark: what stands on land never seen comes up as it opens)
		const { explored, unexplored } = this.fog.brightness
		this.renderer.world.fogDrain = shroud && { drain: shroud.drain, brightness: explored }
		this.renderer.world.fogMurk = shroud && { brightness: shroud.murk, time: this.renderer.world.fogMurk?.time ?? 0 }
		this.renderer.world.fogHides = shroud ? unexplored + Math.max(explored - unexplored, 0) * 0.12 : undefined
	}

	/** Houses and great rocks are seen whole (`FogField.setWhole`), where the rules have looks stop at them: gone through again as scenery comes and goes */
	private takeWhole(dt: number): void {
		const { doodads } = this
		this.wholeSince += dt
		// (a town on fire changes every frame, and a map has thousands of things: a few times a second is soon enough)
		if (!doodads || this.wholeOf === doodads.version || !this.stopsLooks || (this.wholeOf >= 0 && this.wholeSince < WHOLE_EVERY)) return
		this.wholeOf = doodads.version
		this.wholeSince = 0
		this.fog.setWhole(
			doodads.all.filter(({ radius, blocks }) => !!radius && radius > WHOLE && blocks === 'walk') as (MapDoodad & { radius: number })[]
		)
	}

	/** Whether the player knows nothing yet of what stands there (`FogSettings.startKnown`): its ground was never seen */
	private unknown(entity: EntityView): boolean {
		return !entity.isUnit && !entity.inSight && !this.fogAt(entity.pos.x, entity.pos.z, 'explored')
	}

	/** The fog as it is drawn now, for the map's picture to be the same: nothing where there is no shroud, or it is lifted */
	get fogDrawn(): FogDrawn | undefined {
		const { fog } = this
		return this.fogLook.shroud && !fog.lifted ? { bytes: fog.bytes, moved: fog.moved, ...fog.brightness } : undefined
	}

	/**
	 * A film is on, or over: the land shown as if all of it were seen for as long, where the view asks for it
	 * (`FogBrightness.liftedInFilms`). What the player knows is not touched
	 */
	set film(on: boolean) {
		this.filming = on
		this.fog.lifted = on && !!this.fogLook.liftedInFilms
		if (this.units) this.units.film = on
	}

	/** Cells under a doodad that blocks, put down or taken away: the layers laid again under it, once a frame */
	blocksChanged(area: CellRect): void {
		const { width, depth } = this.terrain
		for (let z = Math.max(0, area.z); z < Math.min(depth, area.z + area.depth); z++)
			for (let x = Math.max(0, area.x); x < Math.min(width, area.x + area.width); x++) this.blocksPending.push(z * width + x)
	}

	/**
	 * Takes every part apart in the reverse order of their making. Safe halfway through being made, and twice: every
	 * step is taken whatever the one before it did. The renderer is the caller's to stop and free after
	 */
	dispose(): void {
		this.life.dispose()
	}
}

/**
 * Shows a map on a renderer: the world as a game's client draws it (`LiteWorldView`), for the caller to draw its own over
 *
 * @beta
 */
export function createLiteWorldView(options: LiteWorldOptions): LiteWorldView {
	return new LiteWorldView(options)
}

export type { LightDef, LightHandle }
