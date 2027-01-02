/**
 * The Tithefield's weather, and its light by the hour: a rosy morning, a high warm sun, a golden evening, and a blue night with a moon to see by. Light
 * first falls on whoever fights
 */
import { type MapEnvironment, smoothstep } from '@v12-engine/engine'
import type { LightLook } from '@v12-engine/client'
import { rocks } from '../../look/ground'
import { DAY } from '../numbers'

type Rgb = [number, number, number]
type Light = Required<Pick<LightLook, 'ambient' | 'sun'>> & { ambientColor: Rgb; ground: Rgb; sunColor: Rgb }

// (sun and sky together are cut off at white where they fall on the ground: an hour has a colour only where they stay under it)
const NOON: Light = { ambient: 1.05, ambientColor: [0.84, 0.9, 1], ground: [0.5, 0.48, 0.42], sun: 2.5, sunColor: [1, 0.92, 0.76] }
const MORNING: Light = { ambient: 0.7, ambientColor: [1, 0.84, 0.94], ground: [0.44, 0.38, 0.38], sun: 0.75, sunColor: [1, 0.66, 0.46] }
const EVENING: Light = { ambient: 0.7, ambientColor: [1, 0.75, 0.8], ground: [0.46, 0.36, 0.32], sun: 0.95, sunColor: [1, 0.6, 0.42] }
const DUSK: Light = { ambient: 0.76, ambientColor: [0.76, 0.74, 1], ground: [0.3, 0.29, 0.42], sun: 0.55, sunColor: [0.86, 0.68, 0.76] }
/** Blue, and light enough that nobody on a lane is ever lost: a lantern is a place in it */
const NIGHT: Light = { ambient: 0.86, ambientColor: [0.4, 0.5, 1], ground: [0.16, 0.2, 0.44], sun: 0.95, sunColor: [0.5, 0.58, 1] }

/** The light of each hour: between two of them it goes over from the one into the other. The rules' night is from `DAY.dusk` to `DAY.dawn` */
const HOURS: [hour: number, light: Light][] = [
	[0, NIGHT],
	[DAY.dawn - 0.8, NIGHT],
	[DAY.dawn + 0.8, MORNING],
	[DAY.dawn + 3.5, NOON],
	[DAY.dusk - 4, NOON],
	[DAY.dusk - 1.6, EVENING],
	[DAY.dusk - 0.2, DUSK],
	[DAY.dusk + 1.2, NIGHT],
	[24, NIGHT]
]

/** The light at an hour (`GameView.world.lighting`) */
export function lightAt(hour: number | undefined): LightLook {
	if (hour === undefined) return NOON
	const next = Math.max(
		HOURS.findIndex(([at]) => at > hour),
		1
	)
	const [[from, a], [to, b]] = [HOURS[next - 1], HOURS[next]]
	if (a === b) return a
	const t = smoothstep(0, 1, (hour - from) / (to - from))
	const mix = (x: number, y: number) => x + (y - x) * t
	const blend = (x: Rgb, y: Rgb): Rgb => [mix(x[0], y[0]), mix(x[1], y[1]), mix(x[2], y[2])]
	return {
		ambient: mix(a.ambient, b.ambient),
		ambientColor: blend(a.ambientColor, b.ambientColor),
		ground: blend(a.ground, b.ground),
		sun: mix(a.sun, b.sun),
		sunColor: blend(a.sunColor, b.sunColor)
	}
}

/** How bright land is drawn that nobody of one's own sees, by the hour: the night is dark enough by itself */
export function unseenAt(hour: number): number {
	const night = hour > 12 ? smoothstep(0, 1, (hour - DAY.dusk + 2) / 3) : 1 - smoothstep(0, 1, (hour - DAY.dawn + 0.8) / 2)
	return UNSEEN.day + (UNSEEN.night - UNSEEN.day) * night
}
const UNSEEN = { day: 0.68, night: 0.94 }

/** What changes as night falls, and back (`look/land.ts` eases from one into the other) */
export type Hour = Required<Pick<MapEnvironment, 'sky' | 'fog'>>
// (nobody looks up here: the `sky` is only what lies past the map's edge, on the very widest screens, and is dark as the woods there)
export const DAYLIGHT: Hour = { sky: [0.008, 0.03, 0.014], fog: { color: [0.62, 0.72, 0.8], start: 70, end: 420 } }
export const DARK: Hour = { sky: [0.004, 0.012, 0.014], fog: { color: [0.14, 0.2, 0.34], start: 60, end: 360 } }

export const weather: MapEnvironment = {
	...DAYLIGHT,
	music: ['stones-calm'],
	// past the bounds the land goes on as it is, a little in the shade
	beyond: { color: false, brightness: 0.85 },
	light: { ...NOON, sunAround: 318, sunUp: 52 },
	wind: { around: 70, strength: 0.4, gusts: 0.5 },
	cloudLayer: { height: 46, scale: 60, cover: 0.34, opacity: 0, shadows: 0.14 },
	water: { shallow: [0.27, 0.66, 0.78], deep: [0.07, 0.36, 0.62] },
	lamps: { brightness: 0.5 },
	picture: {
		tone: 'neutral',
		exposure: 1.2,
		contrast: 1,
		saturation: 1.04,
		bloom: 0.22,
		bloomThreshold: 0.95,
		vignette: 0.08,
		occlusion: 0.4,
		night: { saturation: 0.95, contrast: 1.02, bloom: 0.42, bloomThreshold: 0.75, vignette: 0.16 }
	},
	// (neither green nor violet: it is where the banks of both are steep)
	cliff: { ...rocks.basalt, adjust: { tint: [1.55, 1.5, 1.4] } }
}
