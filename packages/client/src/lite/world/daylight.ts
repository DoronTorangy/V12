/**
 * The light of the day on `@v12-engine/render`: the client's `Daylight` (`client/Daylight.ts`) sum for sum, its two
 * Babylon lights two records of numbers. An hour gives how much of the day's light there is (`daylightAt`), which
 * dims and colours the sun and the light from all around between the map's night and its day, with the low sun's glow
 * at dawn and dusk; the game's own light is laid over it (`lighting`), then the picture zones' lean (`setTint`).
 *
 * The renderer's sun and sky take colours with their brightness in them (`writeTo`): Babylon's `diffuse` times
 * `intensity`.
 */
import { type DayCycle, smoothstep } from '@v12-engine/engine'
import type { SkyState, SunState } from '@v12-engine/render'
import type { DaylightLook, LightLook, Lighting } from '#client/client/Daylight'
import type { MapLight } from '#client/client/maps/looks'
import type { Rgb } from '../maths'

/** Hours it takes the light to change at dawn and at dusk, around the hour the rules change */
const TWILIGHT = 1

/** The light of a time of day: how bright and what colour from all around, from below, from the sun */
interface DayLight {
	ambient: number
	ambientColor: Rgb
	ground: Rgb
	sun: number
	sunColor: Rgb
}

const DAY: DayLight = { ambient: 0.6, ambientColor: [1, 1, 1], ground: [0.35, 0.33, 0.3], sun: 1.35, sunColor: [1, 0.96, 0.88] }
/** Moonlight: dimmer and blue, but enough to play by */
const NIGHT: DayLight = { ambient: 0.42, ambientColor: [0.55, 0.62, 0.85], ground: [0.16, 0.17, 0.24], sun: 0.55, sunColor: [0.62, 0.72, 1] }
/** What the low sun adds at dawn and dusk */
const GLOW: Rgb = [1, 0.62, 0.38]

/** How much of the day's light there is at an hour, 0 at night and 1 by day */
export function daylightAt(day: DayCycle, hour: number): number {
	const dawn = smoothstep(0, 1, (hour - day.dawn + TWILIGHT / 2) / TWILIGHT)
	const dusk = smoothstep(0, 1, (day.dusk + TWILIGHT / 2 - hour) / TWILIGHT)
	return Math.min(dawn, dusk)
}

/** The sky and the mist by day, at night, and the glow the low sun gives them */
const DAY_SKY: Rgb = [0.46, 0.64, 0.86]
const NIGHT_SKY: Rgb = [0.05, 0.07, 0.16]
const GLOW_SKY: Rgb = [0.98, 0.56, 0.36]
const DAY_MIST: Rgb = [0.62, 0.66, 0.72]
const NIGHT_MIST: Rgb = [0.1, 0.12, 0.2]
const GLOW_MIST: Rgb = [0.86, 0.62, 0.52]

/** A colour of the day, of the night, and of the glow between, at an hour */
function byHour(hour: number, day: DayCycle, night: Rgb, light: Rgb, glow: Rgb, glowing: number): Rgb {
	const shown = daylightAt(day, hour)
	const low = 1 - Math.abs(shown * 2 - 1)
	return [0, 1, 2].map((i) => {
		const base = night[i] + (light[i] - night[i]) * shown
		return base + (glow[i] - base) * low * glowing
	}) as unknown as Rgb
}

/** The client's sky by the hour: a clear blue by day, deep blue at night, warm at dawn and dusk */
export const skyAtHour = (hour: number, day: DayCycle): Rgb => byHour(hour, day, NIGHT_SKY, DAY_SKY, GLOW_SKY, 0.55)
/** The client's mist by the hour: grey by day, dark blue at night, rosy at dawn and dusk */
export const mistAtHour = (hour: number, day: DayCycle): Rgb => byHour(hour, day, NIGHT_MIST, DAY_MIST, GLOW_MIST, 0.4)
/**
 * The client's sky and mist by the hour, as a preset a game takes (`GameView.world.daylight`)
 *
 * @beta
 */
export const DAYLIGHT_COLORS: DaylightLook = { sky: skyAtHour, mist: mistAtHour }

/** A light as the daylight keeps it: how bright, and its colour without that */
export interface LightNow {
	intensity: number
	colour: [number, number, number]
}

/** Dims and colours the sun and the light from all around with the time of day */
export class LiteDaylight {
	/** Told the hour each time the light is: what follows it besides the lights (the sky and the mist, the environment) */
	onHour?: (hour: number | undefined) => void
	/** How much of the day's light there is now: 1 by day, 0 at night (`daylightAt`); 1 for a game without a day */
	level = 1
	/** The hour it was last told */
	hour: number | undefined
	/** The light the game set, over the day's */
	lighting?: Lighting
	/** The light from all around as it is now, and from below (Babylon's hemispheric light: `diffuse`, `groundColor`) */
	readonly ambient: LightNow & { ground: [number, number, number] } = { intensity: DAY.ambient, colour: [1, 1, 1], ground: [0.35, 0.33, 0.3] }
	/** The sun's light as it is now */
	readonly sun: LightNow = { intensity: DAY.sun, colour: [1, 0.96, 0.88] }
	/** Counts up each time the light changed: what follows it (the renderer's sun and sky) is written again then */
	version = 0

	private shown = -1
	private dayLight: DayLight = DAY
	private nightLight: DayLight = NIGHT
	/** What the low sun lays over the light at dawn and dusk: the client's, the map's (`MapLight.glow`), or none */
	private glowColor: Rgb | null = GLOW
	/** What the light (the sun's, and from all around) is multiplied by: the map's picture zones' lean */
	private tintNow: Rgb = [1, 1, 1]

	constructor(private readonly day: DayCycle | null) {}

	/** The game's day, if it has one: when the sun comes up and goes down */
	get cycle(): DayCycle | null {
		return this.day
	}

	/** The light leaning to a colour, as the picture zones the camera looks into say: white for none */
	setTint(tint: Rgb): void {
		const now = this.tintNow
		if (tint[0] === now[0] && tint[1] === now[1] && tint[2] === now[2]) return
		this.tintNow = tint
		this.shown = -1
	}

	/** The map's light (`MapEnvironment.light`) is its light by day: night still dims it, the game's still wins */
	setMapLight(light: MapLight = {}): void {
		this.dayLight = {
			ambient: light.ambient ?? DAY.ambient,
			ambientColor: light.ambientColor ?? DAY.ambientColor,
			ground: light.ground ?? DAY.ground,
			sun: light.sun ?? DAY.sun,
			sunColor: light.sunColor ?? DAY.sunColor
		}
		this.glowColor = light.glow === false ? null : (light.glow ?? GLOW)
		const night = light.night ?? {}
		this.nightLight = {
			ambient: night.ambient ?? NIGHT.ambient,
			ambientColor: night.ambientColor ?? NIGHT.ambientColor,
			ground: night.ground ?? NIGHT.ground,
			sun: night.sun ?? NIGHT.sun,
			sunColor: night.sunColor ?? NIGHT.sunColor
		}
		this.shown = -1
	}

	/** The light at an hour (none: a game without a day), with what the game reports for a light decided in code */
	update(hour: number | undefined, report: Record<string, unknown> = {}): void {
		this.onHour?.(hour)
		const light = this.day && hour !== undefined ? daylightAt(this.day, hour) : 1
		this.level = light
		this.hour = hour
		const { lighting, ambient, sun } = this
		const look: LightLook | undefined = typeof lighting === 'function' ? lighting(hour, report) : lighting
		// what the game sets may change any time: only the day's own light is worth not setting again
		if (!look && Math.abs(light - this.shown) < 1e-3) return
		this.shown = look ? -1 : light
		this.version++
		// the sun is low and red while it comes and goes
		const glow = 1 - Math.abs(light * 2 - 1)
		const { glowColor } = this
		const mix = (night: Rgb, day: Rgb, target: [number, number, number]) => {
			for (let i = 0; i < 3; i++) {
				target[i] = night[i] + (day[i] - night[i]) * light
				if (glow > 0 && glowColor) target[i] += (glowColor[i] - target[i]) * glow * 0.45
			}
		}
		const day = this.dayLight
		const night = this.nightLight
		ambient.intensity = night.ambient + (day.ambient - night.ambient) * light
		sun.intensity = night.sun + (day.sun - night.sun) * light
		mix(night.ambientColor, day.ambientColor, ambient.colour)
		for (let i = 0; i < 3; i++) ambient.ground[i] = night.ground[i] + (day.ground[i] - night.ground[i]) * light
		mix(night.sunColor, day.sunColor, sun.colour)
		if (look) {
			if (look.ambient !== undefined) ambient.intensity = look.ambient
			if (look.sun !== undefined) sun.intensity = look.sun
			if (look.ambientColor) for (let i = 0; i < 3; i++) ambient.colour[i] = look.ambientColor[i]
			if (look.ground) for (let i = 0; i < 3; i++) ambient.ground[i] = look.ground[i]
			if (look.sunColor) for (let i = 0; i < 3; i++) sun.colour[i] = look.sunColor[i]
		}
		// the picture zones' lean, over whatever the light is
		const [r, g, b] = this.tintNow
		if (r === 1 && g === 1 && b === 1) return
		ambient.colour[0] *= r
		ambient.colour[1] *= g
		ambient.colour[2] *= b
		sun.colour[0] *= r
		sun.colour[1] *= g
		sun.colour[2] *= b
	}

	/**
	 * The light as the renderer takes it: the sun's colour and the sky's with their brightness in them, the light
	 * from below with the sky's (Babylon's hemispheric light multiplies both its colours by its one intensity)
	 */
	writeTo(sun: Pick<SunState, 'colour'>, sky: Pick<SkyState, 'colour' | 'ground'>): void {
		const from = this.sun
		const around = this.ambient
		sun.colour = [from.colour[0] * from.intensity, from.colour[1] * from.intensity, from.colour[2] * from.intensity]
		sky.colour = [around.colour[0] * around.intensity, around.colour[1] * around.intensity, around.colour[2] * around.intensity]
		sky.ground = [around.ground[0] * around.intensity, around.ground[1] * around.intensity, around.ground[2] * around.intensity]
	}
}

export type { DaylightLook, LightLook, Lighting }
