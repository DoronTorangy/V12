import type { DayCycle } from '@v12-engine/engine'
import { smoothstep } from '@v12-engine/engine'
import type { Rgb } from '#client/client/render/kit'

/** Hours it takes the light to change at dawn and at dusk, around the hour the rules change */
const TWILIGHT = 1

/** How much of the day's light there is at an hour, 0 at night and 1 by day */
export function daylightAt(day: DayCycle, hour: number): number {
	const dawn = smoothstep(0, 1, (hour - day.dawn + TWILIGHT / 2) / TWILIGHT)
	const dusk = smoothstep(0, 1, (day.dusk + TWILIGHT / 2 - hour) / TWILIGHT)
	return Math.min(dawn, dusk)
}

/**
 * The light of the scene as a game sets it (`GameView.world.lighting`, `client.setLighting`): what it gives is used, over
 * what the time of day makes. Intensities about 0..2, colours 0..1
 *
 * @beta
 */
export interface LightLook {
	/** How bright the light from all around is */
	ambient?: number
	/** The light from all around's colour; the time of day's when left out */
	ambientColor?: Rgb
	/** The colour of the light from below */
	ground?: Rgb
	/** How bright the sun is */
	sun?: number
	/** The colour of the sun's light; the time of day's when left out */
	sunColor?: Rgb
}

/**
 * The light as data, or decided in code from the hour (undefined without a day) and what the game reports: a storm, the boss's lair
 *
 * @beta
 */
export type Lighting = LightLook | ((hour: number | undefined, report: Record<string, unknown>) => LightLook | undefined)

/**
 * The colours of the sky and the mist by the hour (`GameView.world.daylight`), where the map says nothing of them: a game's
 * own, or the client's preset (`DAYLIGHT_COLORS`). A game that gives none keeps its sky and mist as they are at any hour
 *
 * @beta
 */
export interface DaylightLook {
	/** The sky's colour at an hour: what the dome is drawn in, where the map has clouds and no sky of its own */
	sky?: (hour: number, day: DayCycle) => Rgb
	/** The mist's colour at an hour: the mist by distance's and the mist with a place's, where the map gives them none */
	mist?: (hour: number, day: DayCycle) => Rgb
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
	}) as Rgb
}

/**
 * The client's sky by the hour: a clear blue by day, deep blue at night, warm at dawn and dusk
 *
 * @beta
 */
export const skyAtHour = (hour: number, day: DayCycle): Rgb => byHour(hour, day, NIGHT_SKY, DAY_SKY, GLOW_SKY, 0.55)

/**
 * The client's mist by the hour: grey by day, dark blue at night, rosy at dawn and dusk
 *
 * @beta
 */
export const mistAtHour = (hour: number, day: DayCycle): Rgb => byHour(hour, day, NIGHT_MIST, DAY_MIST, GLOW_MIST, 0.4)

/**
 * The client's sky and mist by the hour, as a preset a game takes: `GameView.world.daylight: DAYLIGHT_COLORS`
 *
 * @beta
 */
export const DAYLIGHT_COLORS: DaylightLook = { sky: skyAtHour, mist: mistAtHour }
