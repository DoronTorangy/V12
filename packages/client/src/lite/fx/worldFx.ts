/**
 * The effects, the sky and the weather of a world, made for `LiteWorldView`'s slots: the effects' view (`FxSlot`),
 * and the parts of the map's look with a view of their own (`EnvironmentPart`s): the sky's dome, the cloud layer,
 * the weather, the map's effects and its decals. Made before the world (the effects' pictures are made in a
 * promise) and bound to it when the world fills its slot: the wind, the fog of war, the light of the hour, the
 * ground's paints and the waterfalls' mist are the world's.
 *
 *   const drawn = await createWorldFx({ renderer, canvas, terrain, defs, weather })
 *   const world = createLiteWorldView({ ..., fx: drawn.slot, environmentParts: drawn.parts })
 */
import type { CellRect, MapEnvironment, MapRegion, Terrain, Vec2 } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import type { FxDef, FxHandle, FxPlay } from '#client/client/fx/types'
import type { DecalLook } from '#client/client/mapDecals'
import type { WeatherLook } from '#client/client/weather'
import type { GroundView } from '../ground'
import { CloudLayerView, type SkyOptions, SkyView } from '../sky'
import type { EnvironmentPart } from '../world/environment'
import type { FxSlot, LiteWorldContext } from '../world/LiteWorldView'
import { type FxModelCopy, FxView, type FxViewHost, type FxViewOptions } from './FxView'
import { MapDecals, MapDecalsPart } from './mapDecals'
import { MapFxPart } from './mapFx'
import { type LiteWeatherFactory, WeatherPart } from './weather'

/** What draws the entities, as the effects ask of it (`UnitsView` has each) */
export interface FxUnits {
	drawn?(id: number): { x: number; y: number; z: number; visible: boolean } | undefined
	point?(id: number, name: string): { x: number; y: number; z: number } | undefined
	marksOf?(id: number): Readonly<Record<string, number>> | undefined
	/** A model on a skeleton of its own, for an effect's model part (`UnitsView.prop`) */
	prop?(model: { src: string; scale: number }, at: { x: number; z: number }): Promise<FxModelCopy | undefined>
}

export interface WorldFxOptions {
	renderer: Renderer
	canvas: HTMLCanvasElement
	terrain: Terrain
	/** The game's effects by name (`GameView.fx.defs`) */
	defs?: Readonly<Record<string, FxDef>>
	/** The address of a file of the game's: a picture under `textures/` */
	url?: (path: string) => string
	/** The weather of the game, by kind (`GameView.world.weather`): nothing falls of a kind not here */
	weather?: Readonly<Record<string, WeatherLook | ((...given: never[]) => unknown)>>
	/** The game's decal looks (`GameView.ground.decals`) */
	decals?: () => Readonly<Record<string, DecalLook>> | undefined
	/** The map's regions, as they are now */
	regions?: () => readonly MapRegion[]
	/** What draws the entities, once there is: where an effect on one is, its points and its marks */
	units?: () => FxUnits | undefined
	/** Where the camera looks on the ground */
	focus?: () => Vec2 | undefined
	/** How many of what an effect says there are, and how much lies on the ground: the quality's (1 when left out) */
	amount?: () => number
	decalAmount?: () => number
	/** What of the host the caller has that the world has not: sounds, the camera's shake, a flash, what was refused */
	host?: Partial<FxViewHost>
	sky?: SkyOptions | false
	/** The game's own weather in code by kind, on this renderer (`GameView.lite.weather`) */
	ownWeather?: Readonly<Record<string, LiteWeatherFactory | undefined>>
	/** The game's own sky in code, in the place of the sky's dome (`GameView.lite.sky`) */
	ownSky?: LiteSkyFactory
	/** What is said once: what of the game's is not drawn here */
	said?: (message: string) => void
	fx?: FxViewOptions
}

/**
 * A sky of a game's own in code on this renderer, in the place of the client's dome (`GameView.lite.sky`, the client's
 * `SkyView`): told what the map says of the sky as it changes (each frame while it is eased into), and every frame
 *
 * @beta
 */
export interface LiteSkyView {
	/** What the map says of the sky now */
	set(environment: MapEnvironment): void
	/** Every frame: `dt` seconds of it (0 while the game is frozen) */
	frame?(dt: number): void
	/** The ground or its water changed, in the cells given or anywhere: for a sky that draws the land or the water too */
	groundChanged?(area?: CellRect): void
	/** How much detail the quality's effects allow, 0 to 1: told before the first frame and as the setting changes */
	setDetail?(amount: number): void
	/** Takes the sky's batches and materials away */
	dispose(): void
}

/** What a game's own sky is made from on this renderer @beta */
export type LiteSkyFactory = (context: {
	renderer: Renderer
	/** The ground under it: its heights at the map's edge are where a sky with a far land of its own begins */
	terrain: Terrain
}) => LiteSkyView

/**
 * A game's own sky as one of the environment's parts (in the place of the dome): told the map's look as it is put on and
 * every frame of an easing, and the frames
 *
 * @internal
 */
export function ownSkyPart(make: LiteSkyFactory, renderer: Renderer, terrain: Terrain): EnvironmentPart & { setDetail(amount: number): void } {
	const sky = make({ renderer, terrain })
	return {
		setDetail: (amount) => sky.setDetail?.(amount),
		apply: (environment) => sky.set(environment),
		ease: (environment) => sky.set(environment),
		frame: (dt) => sky.frame?.(dt),
		groundChanged: (area) => sky.groundChanged?.(area),
		dispose: () => sky.dispose()
	}
}

/**
 * The effects, the sky and the weather of a world, made by `createWorldFx`: each part, and what the world is given of
 * them (`parts`, `slot`)
 *
 * @beta
 */
export interface WorldFx {
	/** The world's effects */
	readonly fx: FxView
	/** The sky's dome: none where `WorldFxOptions.sky` is false */
	readonly sky?: SkyView
	/** The game's own sky, where it has one (`WorldFxOptions.ownSky`) */
	readonly ownSky?: { setDetail(amount: number): void }
	/** The cloud layer over the map */
	readonly clouds: CloudLayerView
	/** What falls from the sky: rain and snow */
	readonly weather: WeatherPart
	/** The effects playing at places of the map (`MapEnvironment.fx`), on `fx` */
	readonly mapFx: MapFxPart
	/** The marks laid on the ground of the map (`MapEnvironment.decals`) */
	readonly mapDecals: MapDecals
	/** `LiteWorldOptions.environmentParts` */
	readonly parts: readonly EnvironmentPart[]
	/** `LiteWorldOptions.fx` */
	readonly slot: (context: LiteWorldContext) => FxSlot & { play(effect: string | FxDef, options?: FxPlay): FxHandle }
}

/**
 * Makes a world's effects, sky, clouds, weather, map effects and decals, before the world: bound to it when it fills
 * its slot (`WorldFx.slot`)
 *
 * @beta
 */
export async function createWorldFx(options: WorldFxOptions): Promise<WorldFx> {
	const { renderer, canvas, terrain } = options
	/** The world, once it has filled its slot */
	let world: LiteWorldContext | undefined
	const size = () => ({ width: terrain.width, depth: terrain.depth })
	const fx = await FxView.create(
		renderer,
		{
			groundAt: (x, z) => terrain.heightAt(x, z),
			url: options.url,
			wind: () => world?.wind.now ?? CALM,
			light: () => world?.daylight.level ?? 1,
			amount: options.amount,
			decals: options.decalAmount,
			entity: (id) => options.units?.()?.drawn?.(id),
			point: (id, name) => options.units?.()?.point?.(id, name),
			marks: (id) => options.units?.()?.marksOf?.(id),
			model: (src) => options.units?.()?.prop?.({ src, scale: 1 }, { x: 0, z: 0 }) ?? Promise.resolve(undefined),
			// TODO(units): the triangles of an entity's model in the world (`surface`), for particles let go from its
			// surface: the units' view keeps none on the processor (a `surfaceOf(id)` of its own is what is asked of it)
			sees: (x, z) => world?.sees(x, z) ?? true,
			focus: options.focus,
			...options.host
		},
		{ canvas, ...options.fx }
	)
	if (options.defs) fx.defs = options.defs
	// (the game's own sky in the place of the dome, where it gives one)
	const sky = options.sky === false || options.ownSky ? undefined : new SkyView(renderer, options.sky)
	const skyPart = options.ownSky && ownSkyPart(options.ownSky, renderer, terrain)
	const clouds = new CloudLayerView(renderer, { size, canvas, regions: options.regions })
	const weather = new WeatherPart(
		fx,
		options.weather ?? {},
		{ ground: () => world?.paint, regions: options.regions, size },
		options.ownWeather,
		options.said
	)
	const hour = {
		get level() {
			return world?.daylight.level ?? 1
		},
		get hour() {
			return world?.daylight.hour
		}
	}
	const mapFx = new MapFxPart(
		() => fx,
		(x, z) => terrain.heightAt(x, z),
		hour
	)
	const mapDecals = new MapDecals(renderer, fx.sheets, (x, z) => terrain.heightAt(x, z), options.decals)
	return {
		fx,
		sky,
		ownSky: skyPart,
		clouds,
		weather,
		mapFx,
		mapDecals,
		parts: [...(sky ? [sky] : []), ...(skyPart ? [skyPart] : []), clouds, weather, mapFx, new MapDecalsPart(mapDecals)],
		slot(context) {
			world = context
			// the mist at the waterfalls' feet plays on the world's effects
			const ground: Partial<Pick<GroundView, 'waterfalls'>> = context.ground
			if (ground.waterfalls) ground.waterfalls.host.fx = () => fx
			return {
				frame: (dt) => fx.update(dt),
				play: (effect, given) => fx.play(effect, given),
				dispose: () => fx.dispose()
			}
		}
	}
}

const CALM = { x: 0, z: 0, strength: 0, blowing: false }
