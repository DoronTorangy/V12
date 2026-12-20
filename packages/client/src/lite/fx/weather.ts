/**
 * What falls from the sky: rain and snow (the client's `WeatherView`, `client/weather.ts`), on the effects' own
 * systems of particles. It falls about where the camera looks, 36 cells each way, from as high as it falls in its
 * life, the way the wind or the map says, starting upwind; rain in streaks long along its way, snow swinging, each
 * flake a push of its own; splashes where rain meets the ground. The looks and the map's weather over them are the
 * client's own (`falling`, `fallAcross`: copied as they are, their file being Babylon's too).
 *
 * **Its time is Babylon's.** The client never set its weather systems' `updateSpeed`, so they ran at Babylon's
 * default: 0.6 of a second a second. A look's numbers are in those seconds (rain at 28 falls 16.8 cells a second),
 * and `timeScale` keeps them so.
 *
 * It is moved on the processor and drawn with the effects' particles, in their one draw: 4,400 drops of the
 * sandbox's rain are the same loop over arrays as an effect's sparks (measured: the Log). The client moved them on
 * the card where it could; a pass of compute for them was not built here.
 *
 * **In places** (`MapWeather.areas`, up to eight): a system for each, from a box over the part of the place the
 * view's 72 cells reach, as many a second as that part is of the view, splashes where it falls. **What settles**
 * (snow) tints the ground its colour: a paint of the ground's (`GroundPaintSurface`), over the whole map or a mask
 * of the places' cells, soft at their edges. `WeatherPart` is the environment's part that sets it from the map.
 *
 * Its sound (`Falling.sound`, the client's): a loop as loud as it falls in view (its volume times its amount times
 * how much of the view it falls on), another for another, none when it stops, on the player the client hands it
 * (`FxWeather.sounds`).
 */
import { type AreaShape, areaShapeOf, type MapEnvironment, type MapRegion, shapeAsBox } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import type { MapWeather } from '#client/client/maps/looks'
import type { Falling, WeatherLook } from '#client/client/weather'
import type { WindNow } from '#client/client/wind'
import { BLEND, FACING, ParticleSystem } from './particles'
import type { FxView } from './FxView'
import { ParticleRun } from './run'
import type { GroundPaintHandle, GroundPaintMask, GroundPaintSurface } from '../ground'

/** How far from where the camera looks it falls, in cells each way (the client's) */
export const WEATHER_REACH = 36
const MOST_HEIGHT = 26
const REACHED = 0.85
const RAIN_ACROSS = 0.45
const DRIFT_ACROSS = 1.2
const BOX_DEPTH = 4
const SWING = 6
const FADES = [0, 0.08, 0.94, 1]
const SPLASH_SHARE = 0.12
/** The most splashes at once (the client's limit at full quality) */
const MOST_SPLASHES = 400
/** How much a full fall that settles all the way tints the ground */
const SETTLE = 0.6
/** The effects' amount under which there are no splashes */
const SPLASH_EFFECTS = 0.6
/** Places weather falls in, drawn at most at once (`MapWeather.areas`): the rest are left out */
export const WEATHER_AREAS = 8
/** How much more room a system made again as it outgrew its own is given, and how much less a place can need than its system holds */
const ROOM_AHEAD = 1.5
const ROOM_SPARE = 4

/** A place it falls in, as drawn: its footprint (none for everywhere), and how much of the weather's amount falls there */
export interface WeatherPlace {
	shape?: AreaShape
	amount: number
}

/** A rectangle on the ground, from its low corner to its high one */
interface Clip {
	x0: number
	z0: number
	x1: number
	z1: number
}

/** The footprint of a shape as a rectangle: a circle as the square of its area, so it rains as much */
function footprint(given: AreaShape): Clip {
	// a polygon as the box round it
	const shape = shapeAsBox(given)
	const half = shape.kind === 'circle' ? (shape.radius * Math.sqrt(Math.PI)) / 2 : undefined
	const w = half ?? (shape as { width: number }).width / 2
	const d = half ?? (shape as { depth: number }).depth / 2
	return { x0: shape.x - w, z0: shape.z - d, x1: shape.x + w, z1: shape.z + d }
}

/** How much of each cell a place covers, 0 to 1, soft at its edge: what it settles on */
function cover(given: AreaShape, x: number, z: number): number {
	const shape = shapeAsBox(given)
	const edge =
		shape.kind === 'circle'
			? shape.radius - Math.hypot(x - shape.x, z - shape.z)
			: Math.min(shape.width / 2 - Math.abs(x - shape.x), shape.depth / 2 - Math.abs(z - shape.z))
	return Math.min(Math.max(edge + 0.5, 0), 1)
}

/** Where weather in places settles: a cell a byte, how much of the most of the places covers it, by their amounts (the client's `settleMask`, its alpha) */
export function settleMask(places: readonly WeatherPlace[], width: number, depth: number): Uint8Array {
	const pixels = new Uint8Array(width * depth)
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			let most = 0
			for (const place of places) if (place.shape) most = Math.max(most, cover(place.shape, x + 0.5, z + 0.5) * place.amount)
			pixels[z * width + x] = Math.round(most * 255)
		}
	return pixels
}

/** What the weather needs of what is around it, beside the effects */
export interface WeatherHost {
	/** The ground, to tint as what falls settles on it */
	ground?(): GroundPaintSurface | undefined
	/** The map's regions: what weather in places falls over by name */
	regions?(): readonly MapRegion[]
	/** The map's size in cells: what settles in places is a mask of its cells */
	size?(): { width: number; depth: number } | undefined
}

/** What falls in a place: its own particles, from a box over the part of the place the camera sees */
interface Fall {
	place: WeatherPlace
	system: ParticleSystem
	min: [number, number, number]
	max: [number, number, number]
	/** The part of the view it falls over now, and how much of the view that is */
	clip?: Clip
	share: number
	/** Whether it has had its steps before it is shown: taken once it stands where it falls */
	warmed: boolean
}

/** The ready-made weather (the client's `PRESET_WEATHER`) */
export const PRESET_WEATHER: Readonly<Record<'rain' | 'snow', WeatherLook>> = {
	rain: { rate: 4000, speed: 28, lifetime: 1.1, size: [0.05, 0.08], color: [0.75, 0.8, 0.9, 0.5], streaks: true, splashes: 0.5 },
	snow: { rate: 450, speed: 2.6, lifetime: 11, size: [0.3, 0.5], color: [1, 1, 1, 0.9], swing: 0.6, settle: 0.5 }
}

/** A kind's look with what the map's weather says over it (the client's `falling`) */
export function falling(look: WeatherLook, weather: Partial<MapWeather> = {}): Falling {
	const fast = Math.max(weather.speed ?? 1, 0.05)
	const big = Math.max(weather.size ?? 1, 0.05)
	const rgb = weather.color ?? look.color.slice(0, 3)
	return {
		rate: look.rate,
		speed: look.speed * fast,
		lifetime: look.lifetime / fast,
		height: Math.min(look.speed * look.lifetime * REACHED, MOST_HEIGHT),
		size: [look.size[0] * big, look.size[1] * big],
		color: [rgb[0], rgb[1], rgb[2], Math.min(Math.max(weather.opacity ?? look.color[3], 0), 1)],
		streaks: !!look.streaks,
		direction: weather.direction ?? look.direction,
		splashes: Math.min(Math.max(weather.splashes ?? look.splashes ?? 0, 0), 1),
		sound: weather.sound ?? look.sound,
		volume: Math.min(Math.max(weather.volume ?? look.volume ?? 0.6, 0), 1),
		swing: Math.min(Math.max(weather.swing ?? look.swing ?? 0, 0), 1),
		settle: Math.min(Math.max(weather.settle ?? look.settle ?? 0, 0), 1)
	}
}

/** How far it goes across for each cell it falls, and which way: by its own direction, or the wind's (the client's `fallAcross`) */
export function fallAcross(fall: Pick<Falling, 'direction' | 'streaks'>, wind: WindNow): { x: number; z: number } {
	if (fall.direction) {
		const across = Math.tan((Math.min(Math.max(fall.direction.tilt, 0), 80) * Math.PI) / 180)
		const angle = (fall.direction.around * Math.PI) / 180
		return { x: Math.sin(angle) * across, z: -Math.cos(angle) * across }
	}
	if (!wind.blowing) return { x: 0, z: 0 }
	const across = wind.strength * (fall.streaks ? RAIN_ACROSS : DRIFT_ACROSS)
	return { x: wind.x * across, z: wind.z * across }
}

/** A soft round drop, white, its alpha falling off from the middle: full to half way, then to nothing at the edge */
function drawDrop(context: OffscreenCanvasRenderingContext2D, size: number): void {
	const image = context.createImageData(size, size)
	const middle = size / 2
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const r = Math.hypot(x + 0.5 - middle, y + 0.5 - middle) / middle
			const at = (y * size + x) * 4
			image.data[at] = image.data[at + 1] = image.data[at + 2] = 255
			image.data[at + 3] = Math.round(Math.max(0, 1 - r) * 255)
		}
	context.putImageData(image, 0, 0)
}

export class FxWeather {
	private falls: Fall[] = []
	private splash?: ParticleRun
	private fall?: Falling
	private places: WeatherPlace[] = []
	/** What the particles were made for: another, and they are made again */
	private made = ''
	/** What it leaves on the ground: a paint over where it falls, while it settles */
	private settled?: { paint: GroundPaintHandle; surface: GroundPaintSurface; places: string }
	private readonly focus = { x: 0, z: 0 }
	private readonly layer: number
	/** How much of it there is, 0 to 1: the map's weather easing in and out */
	amount = 1
	/** What plays its sound, while there is one (the client's `WeatherHost.sounds`: the client's sounds) */
	sounds?: () => { loop(name: string): { volume(level: number): void; stop(): void } } | undefined
	private loop?: { name: string; player: object; sound: { volume(level: number): void; stop(): void }; volume: number }

	constructor(
		private readonly fx: FxView,
		private readonly host: WeatherHost = {}
	) {
		this.layer = fx.sheets.drawn('weather drop', drawDrop)
	}

	/** How many particles it draws now */
	get drawn(): number {
		let count = this.splash?.count ?? 0
		for (const each of this.falls) count += each.system.count
		return count
	}

	/** How much the ground is tinted by what settles now, 0 to 1: none where nothing does */
	get settling(): number {
		return this.settled && this.fall ? this.fall.settle * this.amount * SETTLE : 0
	}

	/** The weather from now on, as its look and the map say (the client's `WeatherFalls.set`): none takes it away */
	setWeather(weather: MapWeather | undefined, look: WeatherLook | undefined): void {
		const amount = Math.min(Math.max(weather?.amount ?? 0, 0), 1)
		if (!weather || !look || amount <= 0) {
			this.set(undefined)
			return
		}
		this.amount = amount
		this.set(falling(look, weather), this.placesOf(weather), weather.kind)
	}

	/** The places it falls in: its areas that are there, or everywhere */
	private placesOf(weather: MapWeather): WeatherPlace[] {
		if (!weather.areas?.length) return [{ amount: 1 }]
		const regions = this.host.regions?.() ?? []
		const places: WeatherPlace[] = []
		for (const area of weather.areas) {
			if (places.length >= WEATHER_AREAS) break
			const shape = areaShapeOf(area.shape, regions)
			if (shape) places.push({ shape, amount: Math.min(Math.max(area.amount ?? 1, 0), 1) })
		}
		return places
	}

	/** How many there can be at once in a place: as many as fall in the view, or in the place when it is smaller */
	private capacity(fall: Falling, place: WeatherPlace): number {
		const full = fall.rate * fall.lifetime * 1.2
		if (!place.shape) return Math.ceil(full)
		const { x0, z0, x1, z1 } = footprint(place.shape)
		const share = Math.min(((x1 - x0) * (z1 - z0)) / (2 * WEATHER_REACH) ** 2, 1)
		return Math.ceil(full * share * place.amount) + 16
	}

	/**
	 * What falls from now on (`falling(look, map's weather)`), all over or in places, or nothing. Its systems are made
	 * again only for another kind or other places, or where a place needs more room than its system has, or far less:
	 * not for every frame of an easing
	 */
	set(fall: Falling | undefined, places: WeatherPlace[] = [{ amount: 1 }], kind = ''): void {
		const { fx } = this
		this.fall = fall
		if (!fall) {
			this.clearParticles()
			this.places = []
			this.settle()
			this.sound()
			return
		}
		this.places = places
		const made = `${kind}:${fall.streaks}:${places.length}`
		const needs = places.map((place) => this.capacity(fall, place))
		const same = made === this.made
		const fits = (need: number, room: number) => need <= room && need * ROOM_SPARE >= room
		if (!same || this.falls.some((each, i) => !fits(needs[i], each.system.capacity))) {
			const had = same ? this.falls.map((each) => each.system.capacity) : []
			const rooms = needs.map((need, i) => (had[i] === undefined ? need : fits(need, had[i]) ? had[i] : need > had[i] ? Math.ceil(need * ROOM_AHEAD) : need))
			this.clearParticles()
			this.made = made
			this.falls = places.map((place, i) => {
				const system = new ParticleSystem(rooms[i])
				fx.store.own(system)
				const min: [number, number, number] = [-WEATHER_REACH, 0, -WEATHER_REACH]
				const max: [number, number, number] = [WEATHER_REACH, BOX_DEPTH, WEATHER_REACH]
				system.emitter = { type: 'box', min, max }
				return { place, system, min, max, share: place.shape ? 0 : 1, warmed: false }
			})
		} else this.falls.forEach((each, i) => (each.place = places[i]))
		for (const each of this.falls) this.style(each.system, fall)
		this.settle()
		const effects = fx.host.amount?.() ?? 1
		if (fall.splashes > 0 && effects >= SPLASH_EFFECTS) {
			this.splash ??= this.makeSplash()
			this.splash.set({ color: fall.color })
		} else if (this.splash) {
			this.splash.dispose()
			this.splash = undefined
		}
	}

	/** How a fall's particles look: changed in place */
	private style(system: ParticleSystem, fall: Falling): void {
		system.timeScale = 0.6
		system.way1.set([0, -1, 0])
		system.way2.set([0, -1, 0])
		system.layer = this.layer
		system.blend = BLEND.alpha
		if (fall.streaks) {
			system.facing = FACING.stretched
			system.minScaleY = system.maxScaleY = 8
		}
		// near enough the same speed for each, so that each reaches the ground
		system.minPower = fall.speed * 0.9
		system.maxPower = fall.speed * 1.1
		system.minLife = fall.lifetime * 0.95
		system.maxLife = fall.lifetime
		system.minSize = fall.size[0]
		system.maxSize = fall.size[1]
		const [r, g, b, a] = fall.color
		if (fall.streaks) {
			// to nothing over its life
			system.colourTimes = new Float64Array([0, 1])
			system.colours = new Float32Array([r, g, b, a, r, g, b, 0])
		} else {
			// what drifts fades in as it starts (high up, it may be in the view) and out as it ends
			system.colourTimes = Float64Array.from(FADES)
			system.colours = new Float32Array(FADES.flatMap((_, i) => [r, g, b, i === 0 || i === FADES.length - 1 ? 0 : a]))
		}
		if (fall.swing > 0) {
			// side to side: each a push of its own that never changes (the client's noise texture stood still)
			system.nx = system.nz = fall.swing * SWING
			system.noiseOctaves = 2
			system.noisePersistence = 1.4
			system.noiseBrightness = 0.5
			system.noiseStill = true
		}
	}

	/**
	 * What falls tints the ground its colour, the more the more falls, as its settle says: a paint over the whole map,
	 * or over its places (a mask of the map's cells, soft at their edges)
	 */
	private settle(): void {
		const { fall } = this
		const surface = this.host.ground?.()
		const opacity = fall ? fall.settle * this.amount * SETTLE : 0
		const places = JSON.stringify(this.places)
		if (this.settled && (opacity <= 0 || this.settled.surface !== surface || this.settled.places !== places)) {
			this.settled.paint.remove()
			this.settled = undefined
		}
		if (opacity <= 0 || !surface || !fall) return
		const color = [fall.color[0], fall.color[1], fall.color[2]] as const
		if (this.settled) this.settled.paint.change({ color, opacity })
		else this.settled = { surface, places, paint: surface.add({ mask: this.mask(), scale: 1, color, opacity }) }
	}

	/** Where it settles, as a mask over the map: all of it, or its places by their amounts */
	private mask(): GroundPaintMask {
		const size = this.host.size?.()
		if (this.places.every((place) => !place.shape) || !size) return { pixels: new Uint8Array([255]), width: 1, height: 1 }
		return { pixels: settleMask(this.places, size.width, size.depth), width: size.width, height: size.depth }
	}

	/** Splashes where it meets the ground: small drops that jump up and fade, on the ground's height, where it falls in view */
	private makeSplash(): ParticleRun {
		const { fx } = this
		const where = { x: 0, y: 0, z: 0 }
		const [r, g, b, a] = this.fall!.color
		const splash = new ParticleRun(
			{
				shape: {
					type: 'custom',
					world: true,
					position: (out) => {
						this.splashAt(out)
						out.y = fx.host.groundAt(out.x, out.z) + 0.05
					},
					direction: (out) => {
						out.x = -0.6 + Math.random() * 1.2
						out.y = 1 + Math.random()
						out.z = -0.6 + Math.random() * 1.2
					}
				},
				name: 'weather-splash',
				rate: 1,
				capacity: MOST_SPLASHES,
				texture: 'dot',
				speed: [0.6, 1.3],
				gravity: 12,
				lifetime: [0.16, 0.3],
				size: [[0, 0.05, 0.1]],
				color: [
					[0, [r, g, b, Math.min(a * 1.3, 1)], [r, g, b, a]],
					[1, [r, g, b, 0]]
				],
				alpha: 1,
				blend: 'alpha'
			},
			{},
			{ ...fx.particleHost, amount: () => 1, light: () => 1 },
			{ scale: 1, rotation: 0, random: Math.random },
			where
		)
		// (its picture the weather's own drop, as the client's)
		splash.system.layer = this.layer
		return splash
	}

	/** Where a splash is: near where the camera looks, in a place it falls in, the places by how much falls in each */
	private splashAt(out: { x: number; z: number }): void {
		const near = WEATHER_REACH * 0.7
		const { x, z } = this.focus
		let clip: Clip | undefined
		let anywhere = true
		for (const each of this.falls) if (each.place.shape) anywhere = false
		if (!anywhere) {
			let total = 0
			for (const each of this.falls) if (each.clip) total += each.share * each.place.amount
			let pick = Math.random() * total
			for (const each of this.falls) {
				if (!each.clip) continue
				pick -= each.share * each.place.amount
				clip = each.clip
				if (pick <= 0) break
			}
			if (!clip) {
				out.x = x
				out.z = z
				return
			}
			out.x = clip.x0 + Math.random() * (clip.x1 - clip.x0)
			out.z = clip.z0 + Math.random() * (clip.z1 - clip.z0)
			return
		}
		out.x = x + (Math.random() * 2 - 1) * near
		out.z = z + (Math.random() * 2 - 1) * near
	}

	/** How much of the view it falls on now, each place by its amount: 1 all over */
	private wet(): number {
		let wet = 0
		for (const each of this.falls) wet += each.share * each.place.amount
		return Math.min(wet, 1)
	}

	/**
	 * Every frame: it falls about where the camera looks (`focus`, the ground's height there), over what of each place
	 * is in view, the way the wind or the map says, starting upwind
	 */
	frame(dt: number, focus: { x: number; z: number }, ground: number, wind: WindNow): void {
		const { fall, fx } = this
		this.focus.x = focus.x
		this.focus.z = focus.z
		if (!fall || !this.falls.length) {
			this.sound()
			return
		}
		const across = fallAcross(fall, wind)
		// a little spread: rain hardly, what drifts more
		const spread = fall.streaks ? 0.03 : 0.25
		const effects = fx.host.amount?.() ?? 1
		const whole = (2 * WEATHER_REACH) ** 2
		for (const each of this.falls) {
			const { system, min, max } = each
			system.way1[0] = across.x - spread
			system.way1[2] = across.z - spread
			system.way2[0] = across.x + spread
			system.way2[2] = across.z + spread
			let x0 = focus.x - WEATHER_REACH
			let z0 = focus.z - WEATHER_REACH
			let x1 = focus.x + WEATHER_REACH
			let z1 = focus.z + WEATHER_REACH
			const { shape } = each.place
			if (shape) {
				const place = footprint(shape)
				x0 = Math.max(x0, place.x0)
				z0 = Math.max(z0, place.z0)
				x1 = Math.min(x1, place.x1)
				z1 = Math.min(z1, place.z1)
			}
			const inView = x1 > x0 && z1 > z0
			if (inView) {
				const clip = (each.clip ??= { x0, z0, x1, z1 })
				clip.x0 = x0
				clip.z0 = z0
				clip.x1 = x1
				clip.z1 = z1
			} else each.clip = undefined
			each.share = inView ? ((x1 - x0) * (z1 - z0)) / whole : 0
			system.rate = fall.rate * this.amount * effects * each.place.amount * each.share
			if (inView) {
				const x = (x0 + x1) / 2
				const z = (z0 + z1) / 2
				// what falls on its part of the view came from upwind; over all of the view, from above where the camera looks
				system.ex = x - across.x * fall.height
				system.ey = (shape ? fx.host.groundAt(x, z) : ground) + fall.height
				system.ez = z - across.z * fall.height
				min[0] = x0 - x
				min[2] = z0 - z
				max[0] = x1 - x
				max[2] = z1 - z
				if (!each.warmed) {
					// (Babylon's sixty steps of four of its sixtieths-of-0.6 before it is shown: 2.4 of its seconds)
					each.warmed = true
					system.prewarm(60, 0.04)
				}
			}
			system.step(dt * system.timeScale, 0)
		}
		if (this.splash) {
			this.splash.setRate(Math.min(fall.rate * SPLASH_SHARE, MOST_SPLASHES) * fall.splashes * this.amount * this.wet())
			this.splash.frame(dt)
		}
		this.sound()
	}

	/** Its sound, as loud as it falls in view: started, changed or stopped (the client's `WeatherFalls.sound`) */
	private sound(): void {
		const { fall } = this
		const sounds = this.sounds?.()
		const name = fall && this.falls.length ? fall.sound : undefined
		// another sound, or another player (the editor's, heard again)
		if (this.loop && (this.loop.name !== name || this.loop.player !== sounds)) {
			this.loop.sound.stop()
			this.loop = undefined
		}
		if (!name || !sounds) return
		this.loop ??= { name, player: sounds, sound: sounds.loop(name), volume: -1 }
		const volume = fall!.volume * this.amount * this.wet()
		// told only as it changes: it eases there on its own
		if (Math.abs(volume - this.loop.volume) > 0.01) {
			this.loop.volume = volume
			this.loop.sound.volume(volume)
		}
	}

	private clearParticles(): void {
		for (const each of this.falls) this.fx.store.disown(each.system)
		this.falls = []
		this.splash?.dispose()
		this.splash = undefined
		this.made = ''
	}

	dispose(): void {
		this.set(undefined)
		this.loop?.sound.stop()
		this.loop = undefined
	}
}

/**
 * Weather of a game's own in code on this renderer (`GameView.lite.weather`, the client's `WeatherView`): made the first
 * time its kind falls, told how much of it there is as that changes (0 to 1, eased in and out), every frame where the
 * camera looks, the quality's effects, and let go of when another kind falls or none
 *
 * @beta
 */
export interface LiteWeatherView {
	/** How much of it there is now, 0 to 1 */
	set(amount: number): void
	/** Every frame: `dt` seconds on, what the camera looks at, the ground's height there, the wind as it blows */
	frame?(dt: number, focus: { x: number; z: number }, ground: number, wind: WindNow): void
	/** The quality's effects, 0 to 1 (`client.fxAmount`) */
	setDetail?(amount: number): void
	/** Takes away what it made */
	dispose(): void
}

/** What a game's weather in code is made from on this renderer: the renderer, the world's effects @beta */
export type LiteWeatherFactory = (context: { renderer: Renderer; fx: FxView }) => LiteWeatherView

/**
 * The weather of a world: one of the environment's parts (`EnvironmentPart`). What falls is the game's look of the
 * map's kind of weather (`GameView.world.weather`: rain and snow are ready-made, `PRESET_WEATHER`); a kind with no
 * look, or one drawn by a game's own code, falls as nothing here
 */
export class WeatherPart {
	readonly falls: FxWeather
	/** What falls now, where it is a game's own in code (`own`): its kind and its view */
	private part?: { kind: string; view: LiteWeatherView }
	/** The quality's effects, as last told */
	private detail = 1

	constructor(
		private readonly fx: FxView,
		private readonly looks: Readonly<Record<string, WeatherLook | ((...given: never[]) => unknown) | undefined>>,
		host: WeatherHost = {},
		/** The game's own weather in code by kind, on this renderer (`GameView.lite.weather`): over its look of the kind */
		private readonly own: Readonly<Record<string, LiteWeatherFactory | undefined>> = {},
		/** What is said once: a kind whose look is code of Babylon's (`WeatherFactory`, given a scene), with none for this renderer */
		private readonly said?: (message: string) => void
	) {
		this.falls = new FxWeather(fx, host)
	}

	apply(environment: MapEnvironment): void {
		const weather = environment.weather as MapWeather | undefined
		const look = weather && this.looks[weather.kind]
		const amount = Math.min(Math.max(weather?.amount ?? 0, 0), 1)
		// a kind of the game's own in code (the client's `Environment.setWeather`): made once, told how much
		const made = weather && this.own[weather.kind]
		if (made && amount > 0) {
			this.falls.setWeather(undefined, undefined)
			if (this.part?.kind !== weather.kind) {
				this.part?.view.dispose()
				this.part = { kind: weather.kind, view: made({ renderer: this.fx.renderer, fx: this.fx }) }
				this.part.view.setDetail?.(this.detail)
			}
			this.part.view.set(amount)
			return
		}
		this.part?.view.dispose()
		this.part = undefined
		if (typeof look === 'function' && amount > 0 && !this.warned.has(weather!.kind)) {
			this.warned.add(weather!.kind)
			this.said?.(`the weather "${weather!.kind}" of the game's own is code of Babylon's (GameView.world.weather, given a scene): none falls on this renderer, where GameView.lite.weather has none`)
		}
		this.falls.setWeather(weather, typeof look === 'function' ? undefined : look)
	}
	private readonly warned = new Set<string>()

	/** The quality's effects, 0 to 1: told the game's own weather */
	setDetail(amount: number): void {
		this.detail = amount
		this.part?.view.setDetail?.(amount)
	}

	/** A frame of an easing: what falls part of the way there (the rain coming on, one kind fading out for another) */
	ease(environment: MapEnvironment): void {
		this.apply(environment)
	}

	frame(dt: number, focus: { x: number; z: number }, ground: number, wind: WindNow): void {
		this.part?.view.frame?.(dt, focus, ground, wind)
		this.falls.frame(dt, focus, ground, wind)
	}

	dispose(): void {
		this.part?.view.dispose()
		this.part = undefined
		this.falls.dispose()
	}
}
