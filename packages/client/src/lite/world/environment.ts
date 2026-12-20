/**
 * What a map looks like beyond its ground (`MapEnvironment`), put on the renderer's world: the client's `Environment`
 * (`client/Environment.ts`) as far as it is the frame's terms. Its mist by distance is the world's haze, its mist with
 * a place the world's mist (the areas by the map's regions, their wisps drifting), its cloud layer's shadows the
 * world's clouds (their picture written into `renderer.cloudPicture`, their patches into `cloudMask`), its sun's place
 * the sun's direction, its light the daylight's day and night, its water the ground's, its lights the world's lamps;
 * the wind blows here for whoever sways by it, and the picture zones the camera looks into lean the haze and the light.
 *
 * What it does not draw itself is a **part** (`EnvironmentPart`) told the same things: the sky's dome and the cloud
 * layer's plane or volume (`lite/sky`), the weather, the map's effects and decals (`lite/fx`). The caller gives them.
 *
 * The colour behind everything (`backdrop`: the map's sky) is the renderer's clear colour, which is given when the
 * renderer is made (`backdropOf`); the ground is told it for its water's mirror.
 *
 * A look eased into over seconds (`apply(map, { over })`, the rules' `setEnvironment`): as the client's, from what is
 * drawn now, each frame part of the way (`blendLook`: the client's `blendEnvironment` with the lite picture's blend):
 * the colours, the mist, the wind, the light, and the parts that ease (`EnvironmentPart.ease`: the rain coming on, the
 * sky's colours); the slow things (the water, the cloud layer) gone over at once half way, the rest (the map's lights,
 * its effects and marks) at once.
 */
import { type AreaShape, areaShapeOf, type CellRect, type MapEnvironment, type MapRegion, shapeAsBox, smoothstep, type Vec2 } from '@v12-engine/engine'
import type { MistArea, Renderer } from '@v12-engine/render'
import { layered } from '#client/client/groundTextures'
import type { MapCloudLayer, MapFog, MapLight, MapMist, MapShadows } from '#client/client/maps/looks'
import { blendLook } from '#client/client/blendLook'
import { blendPicture } from './picture'
import { PictureZones } from '#client/client/pictureZones'
import { FX_AMOUNTS } from '#client/client/quality'
import { SceneWind, type WindNow } from '#client/client/wind'
import type { GroundView } from '../ground'
import { CLOUD_VOLUME, cloudVolumePicture } from '../sky/cloudNoise'
import type { Rgb } from '../maths'
import type { DaylightLook, LiteDaylight } from './daylight'
import { MapLamps, type WorldLamps } from './lamps'

/** Behind everything, when the map does not say */
const SKY: Rgb = [0.02, 0.02, 0.03]
/** A sky with clouds and no colour of its own (the client's `CLEAR_SKY`) */
const CLEAR_SKY: Rgb = [0.46, 0.64, 0.86]
/** Mist when the map has no sky of its own to take the colour of */
const MIST: Rgb = [0.62, 0.66, 0.72]
/** How far the hour moves before the sky and the mist are coloured again: a few times an hour */
const HOUR_STEP = 0.05
/**
 * Where the sun is when the map does not say: degrees around from north
 *
 * @beta
 */
export const SUN_AROUND = 54
/**
 * Where the sun is when the map does not say: degrees up from the horizon
 *
 * @beta
 */
export const SUN_UP = 56

/** The way the sun's light goes, from where the map puts it (`MapLight.sunAround`, `sunUp`) */
export function sunDirection(light: MapLight = {}): [number, number, number] {
	const around = ((light.sunAround ?? SUN_AROUND) * Math.PI) / 180
	const up = ((light.sunUp ?? SUN_UP) * Math.PI) / 180
	// towards the sun, then the other way
	const x = -Math.sin(around) * Math.cos(up)
	const y = -Math.sin(up)
	const z = Math.cos(around) * Math.cos(up)
	const length = Math.hypot(x, y, z) || 1
	return [x / length, y / length, z / length]
}

/**
 * The colour behind everything a map's look asks for at first (no hour's): the renderer's `clearColour`
 *
 * @beta
 */
export function backdropOf(map: MapEnvironment | undefined, defaults?: MapEnvironment): Rgb {
	const environment = { ...defaults, ...map }
	return environment.sky ?? (environment.clouds ? CLEAR_SKY : SKY)
}

// ---- the mist with a place (`client/mist.ts`: `SceneMist.set`, its frame)

/** Areas of mist drawn at most, at once (`MapMist.areas`): the renderer's */
const MIST_AREAS = 8
/** How many cells a second mist drifts with a wind of strength 1, where it has no drift of its own */
const MIST_WIND_DRIFT = 3
const AREA_TOP = 3
const AREA_SOFTNESS = 1

/** An area of mist as the renderer takes it, with the drift it says (none: the wind's) */
type DriftingArea = MistArea & { offset: [number, number]; drift?: { x: number; z: number } }

function mistAreas(mist: MapMist | undefined, regions: readonly MapRegion[], colour: Rgb, most = MIST_AREAS): DriftingArea[] {
	const out: DriftingArea[] = []
	for (const area of mist?.areas ?? []) {
		if (out.length >= Math.min(most, MIST_AREAS)) break
		const given = areaShapeOf(area.shape, regions)
		if (!given) continue
		// the middle, and the half size (a circle: its radius); a polygon as the box round it
		const shape = shapeAsBox(given)
		const base = area.base ?? 0
		out.push({
			x: shape.x,
			z: shape.z,
			...(shape.kind === 'circle' ? { radius: shape.radius } : { halfWidth: shape.width / 2, halfDepth: shape.depth / 2 }),
			base,
			top: Math.max(area.top ?? base + AREA_TOP, base + 0.01),
			density: area.density,
			colour: area.color ?? mist?.ground?.color ?? colour,
			softness: area.softness ?? AREA_SOFTNESS,
			offset: [0, 0],
			drift: area.drift,
			wisps: !!area.drift
		})
	}
	return out
}

// ---- the cloud layer's picture and patches (`client/cloudLayer.ts`)

/**
 * The cloud layer's defaults: how high, how big a cloud, how much is cloud, how much it shows, how soft a patch's edge
 *
 * @beta
 */
export const CLOUD_LAYER = { height: 20, scale: 24, cover: 0.5, opacity: 0.6, softness: 4 }
/** How many clouds across one picture of them goes, before it repeats */
const ACROSS = 4
/** How big the picture of clouds is, a side: the renderer's `cloudPicture` */
const PICTURE = 256
/** How many cells a second a wind of strength 1 drifts it, where it says nothing of its own drift */
const CLOUD_WIND_DRIFT = 4

/**
 * The picture of a cloud layer: white, its alpha where there is cloud, as much as `cover` says, repeating without a
 * seam (`ACROSS` clouds across). Soft at the edges of each cloud
 */
export function cloudPicture(cover: number, size = PICTURE, seed = 41): Uint8Array {
	const big = layered(seed, [ACROSS, ACROSS * 2, ACROSS * 4])
	const fine = layered(seed + 7, [ACROSS * 8, ACROSS * 16])
	const edge = 0.92 - Math.min(Math.max(cover, 0), 1) * 0.7
	const pixels = new Uint8Array(size * size * 4)
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const u = x / size
			const v = y / size
			const shape = big(u, v) * 0.78 + fine(u, v) * 0.22
			const at = (y * size + x) * 4
			pixels[at] = pixels[at + 1] = pixels[at + 2] = 255
			pixels[at + 3] = Math.round(smoothstep(edge - 0.06, edge + 0.14, shape) * 255)
		}
	return pixels
}

/** How much of each cell the patches cover, 0 to 1, soft by their softness: where the layer is */
export function patchMask(
	patches: readonly { shape: AreaShape; cover: number; softness: number }[],
	width: number,
	depth: number,
	layerCover: number
): Uint8Array {
	const pixels = new Uint8Array(width * depth * 4)
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			let most = 0
			for (const { shape: given, cover, softness } of patches) {
				// a polygon as the box round it
				const shape = shapeAsBox(given)
				const px = x + 0.5
				const pz = z + 0.5
				const edge =
					shape.kind === 'circle'
						? shape.radius - Math.hypot(px - shape.x, pz - shape.z)
						: Math.min(shape.width / 2 - Math.abs(px - shape.x), shape.depth / 2 - Math.abs(pz - shape.z))
				const inside = softness > 0 ? smoothstep(0, softness, edge) : edge >= 0 ? 1 : 0
				// a patch's own cover over the layer's: more or less of it is cloud there
				most = Math.max(most, inside * Math.min(cover / Math.max(layerCover, 0.01), 1))
			}
			const at = (z * width + x) * 4
			pixels[at] = pixels[at + 1] = pixels[at + 2] = 255
			pixels[at + 3] = Math.round(most * 255)
		}
	return pixels
}

/**
 * What of a map's look is drawn by a view of its own, told what the environment is: the sky's dome, the weather, the
 * map's effects and its decals, the cloud layer's plane. Each member where it has something to do
 */
export interface EnvironmentPart {
	/** The map's look as it is now (the game's defaults under it), and the colour behind everything */
	apply?(environment: MapEnvironment, backdrop: Rgb): void
	/**
	 * A frame of an easing into a look (`apply` with `over`): the look part of the way there (`environment`), where it
	 * goes (`to`) and how far along (0 to 1). A part with it is told every frame and given `to` whole at the end (what
	 * falls coming on, the sky's colours); one without is given `to` at once as the easing starts
	 */
	ease?(environment: MapEnvironment, to: MapEnvironment, t: number, backdrop: Rgb): void
	/** The colour behind everything changed with nothing else (the hour's sky) */
	backdrop?(colour: Rgb): void
	/** Every frame: `dt` seconds on, what the camera looks at and the ground's height there, the wind as it blows */
	frame?(dt: number, focus: Vec2, ground: number, wind: WindNow): void
	groundChanged?(area?: CellRect): void
	dispose?(): void
}

/** What of the game's view and of the world the environment goes by */
export interface EnvironmentLooks {
	/** What every map of the game looks like where it does not say (`GameView.world.environment`) */
	defaults?: MapEnvironment
	/** The map's regions, as they are now: what mist in places and cloud patches lie over by name */
	regions?: () => readonly MapRegion[]
	heightAt?: (x: number, z: number) => number
	/** The map's size in cells */
	size: () => { width: number; depth: number }
	/** How many areas of mist are drawn at once, the map's first (the game's `limits.mistAreas`): the renderer's 8 at most, and when left out */
	mistAreas?: number
	/** The sky's and the mist's colours by the hour, where the map says nothing of them (`GameView.world.daylight`) */
	daylight?: DaylightLook
	/** The world's lamps: what lights the map's own (`MapEnvironment.lights`) */
	lamps?: WorldLamps
	/** What lies beyond the bounds of play, told the map's look as it is applied (`MapEnvironment.beyond`) */
	beyond?: (environment: MapEnvironment) => void
	/** Which things cast the sun's shadow and how far it is drawn, as the map says (`MapEnvironment.shadows`) */
	shadows?: (shadows: MapShadows | undefined) => void
	/** The levels of detail, as the map says (`MapEnvironment.detail`) */
	detail?: (detail: MapEnvironment['detail']) => void
	/** The colour behind everything changed (the map's sky, the hour's): the renderer's clear colour, once it can change */
	backdrop?: (colour: Rgb) => void
	parts?: readonly EnvironmentPart[]
}

export class LiteEnvironment {
	/** The wind, which the grass, the weather, the mist and the clouds move with */
	readonly wind = new SceneWind()
	/** The lights standing on the map (`MapEnvironment.lights`), where the world has lamps */
	readonly mapLights?: MapLamps
	/** The map's picture zones, as the camera looks into them: their mist by distance and their lean of the light */
	readonly zones = new PictureZones()
	/** The colour behind everything, as last drawn */
	backdrop: Rgb = SKY

	private now: MapEnvironment = {}
	/** What is drawn now: the map's look, or part of the way to it while it is eased into */
	private shown: MapEnvironment = {}
	private drawn = false
	/** Easing into a look: from what was drawn, to what the map says now, how far along, whether the slow parts went over */
	private easing?: { from: MapEnvironment; to: MapEnvironment; over: number; done: number; swapped: boolean }
	private hour?: number
	private coloured?: number
	private fogColor: Rgb = MIST
	private fogNow: MapFog | undefined
	private fogAway = 0
	private areas: DriftingArea[] = []
	/** The cloud layer as it shadows: how far it drifted, the seconds gone for its swing, what its picture was made for */
	private layer?: MapCloudLayer
	private readonly drifted: [number, number] = [0, 0]
	private readonly cloudAt: [number, number] = [0, 0]
	private cloudTime = 0
	private pictureKey = ''
	private maskKey = ''

	constructor(
		private readonly renderer: Pick<Renderer, 'world' | 'sun' | 'cloudPicture' | 'cloudMask'>,
		private readonly daylight: LiteDaylight,
		private readonly ground: (Pick<GroundView, 'setWater' | 'backdrop'> & Partial<Pick<GroundView, 'waterfalls'>>) | undefined,
		private readonly looks: EnvironmentLooks
	) {
		if (looks.lamps) this.mapLights = new MapLamps(looks.lamps, (x, z) => looks.heightAt?.(x, z) ?? 0)
		// the sky and the mist follow the hour, where the game says how
		if (looks.daylight) daylight.onHour = (hour) => this.setHour(hour)
	}

	/** What the map looks like now, over the game's defaults: as it was applied last */
	get current(): MapEnvironment {
		return this.now
	}

	/** Puts the map's look on the world, over the game's (`GameView.world.environment`); what both leave out is the client's */
	apply(map: MapEnvironment = {}, options: { over?: number } = {}): void {
		const environment: MapEnvironment = { ...this.looks.defaults, ...map }
		this.now = environment
		this.mapLights?.set(environment.lights)
		if (this.looks.lamps) this.looks.lamps.lamps = environment.lamps
		this.looks.beyond?.(environment)
		this.looks.shadows?.(environment.shadows)
		this.looks.detail?.(environment.detail)
		// the map's picture zones where they lie now: each as much as it is looked into
		this.zones.set(environment.pictureZones, this.looks.regions?.() ?? [])
		// eased into, from what is drawn now, over the seconds the rules said (`world.setEnvironment(change, { over })`)
		const over = options.over ?? 0
		if (over > 0 && this.drawn) {
			this.easing = { from: this.shown, to: environment, over, done: 0, swapped: false }
			// (what does not ease, at once: the map's effects and marks)
			for (const part of this.looks.parts ?? []) if (!part.ease) part.apply?.(environment, this.backdrop)
			return
		}
		this.easing = undefined
		this.draw(environment)
		this.drawSlow(environment)
		for (const part of this.looks.parts ?? []) part.apply?.(environment, this.backdrop)
	}

	/**
	 * The quality's effects (`client.fxAmount`), as the client's `Environment.refresh` takes them: above low, the areas
	 * of mist and the clouds' shadows are drawn; at low the ground's mist alone, no shadow of the clouds
	 */
	setDetail(amount: number): void {
		const detailed = amount > FX_AMOUNTS.low + 1e-6
		if (detailed === this.detailed) return
		this.detailed = detailed
		if (!this.drawn) return
		this.draw(this.shown)
		this.setClouds(this.layer)
	}
	private detailed = true

	/** Whether it is easing into a new look now (`apply` with `over`) */
	get easingNow(): boolean {
		return !!this.easing
	}

	/** An easing goes on: part of the way there this frame, the slow parts at half way, all of it at the end */
	private ease(dt: number): void {
		const { easing } = this
		if (!easing) return
		easing.done += dt / easing.over
		const parts = this.looks.parts ?? []
		if (easing.done >= 1) {
			this.easing = undefined
			this.draw(easing.to)
			if (!easing.swapped) this.drawSlow(easing.to)
			for (const part of parts) if (part.ease) part.apply?.(easing.to, this.backdrop)
			return
		}
		const between = blendLook(easing.from, easing.to, easing.done, blendPicture)
		this.draw(between)
		for (const part of parts) part.ease?.(between, easing.to, easing.done, this.backdrop)
		if (!easing.swapped && easing.done >= 0.5) {
			easing.swapped = true
			this.drawSlow(easing.to)
		}
	}

	/** The sky's and the mist's colours at the hour, as the game's daylight look says: none where it says nothing */
	private hourly(): { sky?: Rgb; mist?: Rgb } {
		const { daylight } = this.looks
		const day = this.daylight.cycle
		if (!daylight || !day || this.hour === undefined) return {}
		this.coloured = this.hour
		return { sky: daylight.sky?.(this.hour, day), mist: daylight.mist?.(this.hour, day) }
	}

	/** The hour moved on: the sky and the mist are coloured again, a few times an hour of the game's day */
	setHour(hour: number | undefined): void {
		this.hour = hour
		if (hour === undefined || !this.drawn) return
		if (this.coloured !== undefined && Math.abs(hour - this.coloured) < HOUR_STEP) return
		this.draw(this.shown)
	}

	/**
	 * How many cells farther the view is than where the map is looked at from (`RtsCamera.overview`): the mist by
	 * distance moves away by as much, so that a view from far has the map in it rather than the mist. 0 for a game's
	 */
	set overview(cells: number) {
		if (cells === this.fogAway) return
		this.fogAway = cells
		this.drawHaze()
	}

	/** Where the mist by distance starts now, in cells from the camera: 0 where there is none (what the shadows reach to) */
	get hazeStart(): number {
		return this.fogNow ? this.fogNow.start + this.fogAway : 0
	}

	/** What is quick to change: the colour behind everything, the mist, the wind, the light */
	private draw(environment: MapEnvironment): void {
		this.shown = environment
		this.drawn = true
		// a sky with clouds paints its colour behind everything too, a clear blue when it says none
		const hourly = this.hourly()
		const sky = environment.sky ?? (environment.clouds ? (hourly.sky ?? CLEAR_SKY) : undefined)
		const backdrop = sky ?? SKY
		if (backdrop[0] !== this.backdrop[0] || backdrop[1] !== this.backdrop[1] || backdrop[2] !== this.backdrop[2]) {
			this.looks.backdrop?.(backdrop)
			for (const part of this.looks.parts ?? []) part.backdrop?.(backdrop)
		}
		this.backdrop = backdrop
		if (this.ground) this.ground.backdrop = backdrop
		this.fogColor = hourly.mist ?? sky ?? MIST
		this.drawZoned()
		// the mist with a place takes the colour of the mist by distance where it says none, else the hour's, else the sky's
		const colour = environment.fog?.color ?? hourly.mist ?? sky ?? MIST
		const ground = environment.mist?.ground
		const before = this.areas
		// (none at low effects: the ground's mist alone, as the client's `SceneMist.setDetail`)
		this.areas = this.detailed ? mistAreas(environment.mist, this.looks.regions?.() ?? [], colour, this.looks.mistAreas) : []
		// (coloured again by the hour: the wisps stay where they had drifted to)
		for (let i = 0; i < this.areas.length && i < before.length; i++) this.areas[i].offset = before[i].offset
		this.renderer.world.mist =
			ground || this.areas.length
				? {
						ground: ground && { base: ground.base, top: ground.top, density: ground.density, colour: ground.color ?? colour },
						areas: this.areas
					}
				: undefined
		this.wind.set(environment.wind)
		this.renderer.sun.direction = sunDirection(environment.light)
		this.daylight.setMapLight(environment.light)
	}

	/** The mist by distance (the zones' over the map's) and the zones' lean of the light */
	private drawZoned(): void {
		this.fogNow = this.zones.fog(this.shown.fog, this.fogColor as [number, number, number])
		this.drawHaze()
		this.daylight.setTint(this.zones.tint())
	}

	private drawHaze(): void {
		const fog = this.fogNow
		this.renderer.world.haze = fog
			? { start: fog.start + this.fogAway, end: Math.max(fog.end, fog.start + 1) + this.fogAway, colour: fog.color ?? this.fogColor }
			: undefined
	}

	/** What is slow to change: the water, the cloud layer's picture and patches */
	private drawSlow(environment: MapEnvironment): void {
		this.ground?.setWater(environment.water)
		this.ground?.waterfalls?.setPlaced(environment.waterfalls)
		this.setClouds(environment.cloudLayer)
	}

	/**
	 * The cloud layer's picture, made again for another cover, its patches as a mask over the map, and its shadows by
	 * them. The picture and the mask are there for a layer that throws no shadow too: its plane or its volume
	 * (`lite/sky`) is drawn from the same two, where the frame says they drifted to (`world.clouds`, its strength 0)
	 */
	private setClouds(layer: MapCloudLayer | undefined): void {
		this.layer = layer
		const { renderer } = this
		if (!layer) {
			renderer.world.clouds = undefined
			return
		}
		const opacity = Math.min(Math.max(layer.opacity ?? CLOUD_LAYER.opacity, 0), 1)
		// (a volume's picture has its opacity in it already: how thick its clouds are)
		// (no shadows of it at low effects: the client's `cloudShadowsOf(scene).setDetail`)
		const strength = this.detailed ? Math.min(Math.max(layer.shadows ?? 0, 0), 1) * (layer.volumetric ? 1 : opacity) : 0
		const cover = layer.cover ?? CLOUD_LAYER.cover
		const scale = layer.scale ?? CLOUD_LAYER.scale
		const thickness = layer.thickness ?? CLOUD_VOLUME.thickness
		// a volumetric layer's picture is its clouds seen from above, at any quality
		const pictureKey = layer.volumetric ? `volume:${cover}:${thickness}:${scale}:${opacity}` : `flat:${cover}`
		if (pictureKey !== this.pictureKey) {
			this.pictureKey = pictureKey
			renderer.cloudPicture.write(layer.volumetric ? cloudVolumePicture(cover, thickness, scale, PICTURE, opacity) : cloudPicture(cover))
			renderer.cloudPicture.mips()
		}
		const { width, depth } = this.looks.size()
		const regions = this.looks.regions?.() ?? []
		const patches = (layer.patches ?? []).flatMap((patch) => {
			const shape = areaShapeOf(patch.shape, regions)
			return shape ? [{ shape, cover: patch.cover ?? cover, softness: patch.softness ?? CLOUD_LAYER.softness }] : []
		})
		const masked = patches.length > 0 || !!layer.patches?.length
		const maskKey = masked ? JSON.stringify([patches, width, depth, cover]) : ''
		if (masked && maskKey !== this.maskKey) renderer.cloudMask.write(patchMask(patches, width, depth, cover))
		this.maskKey = maskKey
		renderer.world.clouds = { drift: this.cloudAt, repeat: scale * ACROSS, strength, masked }
		this.placeClouds()
	}

	/** Where the clouds' shadows are: as far as the layer drifted, and its swing on top */
	private placeClouds(): void {
		const { layer } = this
		if (!layer) return
		const swing = layer.swing && layer.swing.seconds > 0 ? Math.sin((this.cloudTime / layer.swing.seconds) * Math.PI * 2) * layer.swing.amount : 0
		const drift = layer.drift ?? { x: 1, z: 0 }
		const length = Math.hypot(drift.x, drift.z) || 1
		this.cloudAt[0] = this.drifted[0] + (drift.x / length) * swing
		this.cloudAt[1] = this.drifted[1] + (drift.z / length) * swing
	}

	/** How far the cloud layer has drifted, in cells */
	get cloudOffset(): { x: number; z: number } {
		return { x: this.drifted[0], z: this.drifted[1] }
	}

	/**
	 * Every frame: the picture zones as the camera looks into them, the wind, the mist's wisps and the clouds drifting
	 * on, and the parts. `dt` is the seconds the world moves on by (0 while the game is frozen)
	 */
	frame(focus: Vec2, ground: number, dt: number): void {
		this.ease(dt)
		if (this.zones.frame(focus) && this.drawn) this.drawZoned()
		this.wind.frame(dt)
		const wind = this.wind.now
		for (const area of this.areas) {
			const { drift } = area
			area.offset[0] += (drift ? drift.x : wind.blowing ? wind.x * wind.strength * MIST_WIND_DRIFT : 0) * dt
			area.offset[1] += (drift ? drift.z : wind.blowing ? wind.z * wind.strength * MIST_WIND_DRIFT : 0) * dt
			area.wisps = !!drift || wind.blowing
		}
		const { layer } = this
		if (layer) {
			this.cloudTime += dt
			const drift = layer.drift ?? (wind.blowing ? { x: wind.x * wind.strength * CLOUD_WIND_DRIFT, z: wind.z * wind.strength * CLOUD_WIND_DRIFT } : { x: 0, z: 0 })
			this.drifted[0] += drift.x * dt
			this.drifted[1] += drift.z * dt
			this.placeClouds()
		}
		for (const part of this.looks.parts ?? []) part.frame?.(dt, focus, ground, wind)
	}

	/** The wind as it blows now (`MapWind`, gusts and all) */
	get windNow(): WindNow {
		return this.wind.now
	}

	groundChanged(area?: CellRect): void {
		this.mapLights?.groundChanged(area)
		for (const part of this.looks.parts ?? []) part.groundChanged?.(area)
	}

	dispose(): void {
		this.mapLights?.dispose()
		for (const part of this.looks.parts ?? []) part.dispose?.()
		if (this.daylight.onHour) this.daylight.onHour = undefined
	}
}
