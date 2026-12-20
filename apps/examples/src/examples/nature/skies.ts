/**
 * Skies for the nature examples: the look of the world at any hour of the day, and named looks to cross-fade between.
 * Looks of the map (`MapEnvironment`) as data: given to `client.setEnvironment` they are one screen's, to
 * `world.setEnvironment` every player's. The engine alone, so a map or the rules may take them too
 */
import { exactMath } from '@v12-engine/engine'
import type { MapEnvironment } from '@v12-engine/engine'

type Rgb = [number, number, number]

// ---- the time of day

/** The world at an hour: what the sun, the sky, the light, the mist and the lamps are */
interface HourLook {
	hour: number
	sky: Rgb
	sun: number
	sunColor: Rgb
	ambient: number
	ambientColor: Rgb
	ground: Rgb
	clouds: Rgb
	fog: Rgb
	mist: number
	lamps: number
}

/** The day, hour by hour: night, dawn, morning, noon, afternoon, golden hour, dusk, night. Between two, mixed */
const DAY: HourLook[] = [
	{
		hour: 0,
		sky: [0.03, 0.05, 0.12],
		sun: 0.32,
		sunColor: [0.55, 0.65, 1],
		ambient: 0.22,
		ambientColor: [0.35, 0.42, 0.75],
		ground: [0.08, 0.08, 0.14],
		clouds: [0.2, 0.22, 0.32],
		fog: [0.06, 0.08, 0.16],
		mist: 0.3,
		lamps: 1
	},
	{
		hour: 4.5,
		sky: [0.06, 0.08, 0.18],
		sun: 0.3,
		sunColor: [0.55, 0.65, 1],
		ambient: 0.24,
		ambientColor: [0.38, 0.44, 0.75],
		ground: [0.08, 0.08, 0.14],
		clouds: [0.24, 0.26, 0.36],
		fog: [0.08, 0.1, 0.2],
		mist: 0.35,
		lamps: 1
	},
	{
		hour: 6,
		sky: [0.75, 0.55, 0.55],
		sun: 0.75,
		sunColor: [1, 0.55, 0.35],
		ambient: 0.4,
		ambientColor: [0.75, 0.65, 0.85],
		ground: [0.2, 0.17, 0.18],
		clouds: [1, 0.7, 0.6],
		fog: [0.8, 0.62, 0.6],
		mist: 0.45,
		lamps: 0.6
	},
	{
		hour: 8,
		sky: [0.6, 0.72, 0.88],
		sun: 1.15,
		sunColor: [1, 0.85, 0.68],
		ambient: 0.5,
		ambientColor: [0.85, 0.88, 1],
		ground: [0.3, 0.28, 0.25],
		clouds: [1, 0.95, 0.9],
		fog: [0.75, 0.78, 0.82],
		mist: 0.15,
		lamps: 0
	},
	{
		hour: 12,
		sky: [0.46, 0.66, 0.92],
		sun: 1.45,
		sunColor: [1, 0.97, 0.9],
		ambient: 0.6,
		ambientColor: [0.92, 0.96, 1],
		ground: [0.35, 0.33, 0.3],
		clouds: [1, 1, 1],
		fog: [0.72, 0.8, 0.9],
		mist: 0,
		lamps: 0
	},
	{
		hour: 16,
		sky: [0.5, 0.66, 0.88],
		sun: 1.35,
		sunColor: [1, 0.92, 0.78],
		ambient: 0.55,
		ambientColor: [0.9, 0.92, 1],
		ground: [0.33, 0.3, 0.27],
		clouds: [1, 0.97, 0.92],
		fog: [0.75, 0.78, 0.85],
		mist: 0,
		lamps: 0
	},
	{
		hour: 18,
		sky: [0.85, 0.58, 0.42],
		sun: 1.05,
		sunColor: [1, 0.62, 0.32],
		ambient: 0.42,
		ambientColor: [0.85, 0.65, 0.65],
		ground: [0.25, 0.18, 0.15],
		clouds: [1, 0.68, 0.48],
		fog: [0.85, 0.6, 0.48],
		mist: 0.15,
		lamps: 0.4
	},
	{
		hour: 19.5,
		sky: [0.32, 0.25, 0.42],
		sun: 0.5,
		sunColor: [0.85, 0.45, 0.45],
		ambient: 0.3,
		ambientColor: [0.5, 0.42, 0.7],
		ground: [0.12, 0.1, 0.14],
		clouds: [0.6, 0.42, 0.52],
		fog: [0.3, 0.24, 0.36],
		mist: 0.3,
		lamps: 0.9
	},
	{
		hour: 21,
		sky: [0.05, 0.07, 0.16],
		sun: 0.32,
		sunColor: [0.55, 0.65, 1],
		ambient: 0.22,
		ambientColor: [0.35, 0.42, 0.75],
		ground: [0.08, 0.08, 0.14],
		clouds: [0.2, 0.22, 0.32],
		fog: [0.06, 0.08, 0.16],
		mist: 0.3,
		lamps: 1
	},
	{
		hour: 24,
		sky: [0.03, 0.05, 0.12],
		sun: 0.32,
		sunColor: [0.55, 0.65, 1],
		ambient: 0.22,
		ambientColor: [0.35, 0.42, 0.75],
		ground: [0.08, 0.08, 0.14],
		clouds: [0.2, 0.22, 0.32],
		fog: [0.06, 0.08, 0.16],
		mist: 0.3,
		lamps: 1
	}
]

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** Where the sun (or by night the moon) stands at an hour: degrees round from north, and up from the horizon */
function sunAt(hour: number): { around: number; up: number } {
	const day = (hour - 6) / 12
	if (day >= 0 && day <= 1) return { around: 90 + day * 180, up: Math.max(4, exactMath.sin(day * Math.PI) * 68) }
	// the moon: across the sky the other way, never as high
	const night = (((hour - 18 + 24) % 24) / 12) % 1
	return { around: 90 + night * 180, up: Math.max(12, exactMath.sin(night * Math.PI) * 45) }
}

/** The look of the world at an hour, 0 to 24: the sun's place and colour, the sky, the clouds, the mist and the lamps */
export function lookAtHour(hour: number): Partial<MapEnvironment> {
	const h = ((hour % 24) + 24) % 24
	const next = DAY.findIndex((each) => each.hour > h)
	const a = DAY[Math.max(0, next - 1)]
	const b = DAY[next < 0 ? DAY.length - 1 : next]
	const t = b.hour > a.hour ? (h - a.hour) / (b.hour - a.hour) : 0
	const sun = sunAt(h)
	return {
		sky: mixRgb(a.sky, b.sky, t),
		clouds: { cover: 0.35, color: mixRgb(a.clouds, b.clouds, t) },
		light: {
			sunAround: sun.around,
			sunUp: sun.up,
			sun: mix(a.sun, b.sun, t),
			sunColor: mixRgb(a.sunColor, b.sunColor, t),
			ambient: mix(a.ambient, b.ambient, t),
			ambientColor: mixRgb(a.ambientColor, b.ambientColor, t),
			ground: mixRgb(a.ground, b.ground, t),
			// the glow at dawn and dusk is the table's own
			glow: false
		},
		fog: { start: 50, end: 170, color: mixRgb(a.fog, b.fog, t) },
		mist: { ground: { base: 0, top: 1.8, density: mix(a.mist, b.mist, t), color: mixRgb(a.fog, b.fog, t) } },
		lamps: { brightness: mix(a.lamps, b.lamps, t) }
	}
}

/** How much the lamps are lit at an hour, 0 to 1 */
export const lampsAtHour = (hour: number): number => (lookAtHour(hour).lamps?.brightness as number) ?? 0

/** An hour as a clock shows it */
export const clock = (hour: number): string => {
	const h = ((hour % 24) + 24) % 24
	return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
}

// ---- named looks, to cross-fade between

/** Looks of the world by name: what the looks example picks from. Each says all of what it changes, so any follows any */
export const LOOKS: Record<string, Partial<MapEnvironment>> = {
	'Summer noon': {
		...lookAtHour(12),
		clouds: { cover: 0.3 },
		cloudLayer: { height: 22, cover: 0.3, opacity: 0.5, shadows: 0.4 },
		wind: { around: 100, strength: 0.3, gusts: 0.3 },
		weather: { kind: 'rain', amount: 0 },
		water: { shallow: [0.3, 0.62, 0.6], deep: [0.05, 0.2, 0.3], waves: { strength: 0.6 } }
	},
	'Golden hour': {
		...lookAtHour(17.6),
		light: { ...lookAtHour(17.6).light, sun: 1.35, ambient: 0.55 },
		clouds: { cover: 0.45, color: [1, 0.72, 0.5] },
		cloudLayer: { height: 24, cover: 0.35, opacity: 0.55, shadows: 0.35, color: [1, 0.8, 0.65] },
		wind: { around: 80, strength: 0.2, gusts: 0.2 },
		weather: { kind: 'rain', amount: 0 },
		water: { shallow: [0.5, 0.6, 0.6], deep: [0.12, 0.2, 0.3], waves: { strength: 0.5 } }
	},
	'Blue night': {
		...lookAtHour(0.5),
		clouds: { cover: 0.2, color: [0.25, 0.28, 0.4] },
		cloudLayer: { height: 22, cover: 0.2, opacity: 0.3, shadows: 0.2 },
		wind: { around: 80, strength: 0.15, gusts: 0.2 },
		weather: { kind: 'rain', amount: 0 },
		water: { shallow: [0.12, 0.2, 0.32], deep: [0.02, 0.04, 0.1], waves: { strength: 0.4 } }
	},
	'Grey storm': {
		sky: [0.24, 0.27, 0.32],
		clouds: { cover: 0.95, speed: 2.5, color: [0.4, 0.42, 0.46] },
		cloudLayer: { height: 14, cover: 0.85, opacity: 0.75, shadows: 0.6, scale: 18 },
		light: {
			sunUp: 35,
			sunAround: 200,
			sun: 0.45,
			sunColor: [0.75, 0.82, 1],
			ambient: 0.4,
			ambientColor: [0.6, 0.66, 0.8],
			ground: [0.15, 0.15, 0.17],
			glow: false
		},
		wind: { around: 120, strength: 0.95, gusts: 0.9 },
		weather: { kind: 'rain', amount: 1, splashes: 1, size: 1.2, speed: 1.3 },
		fog: { start: 25, end: 95, color: [0.3, 0.33, 0.38] },
		mist: { ground: { base: 0, top: 2.5, density: 0.4, color: [0.4, 0.43, 0.5] } },
		lamps: { brightness: 0.8 },
		water: { shallow: [0.25, 0.32, 0.34], deep: [0.06, 0.09, 0.12], waves: { strength: 1, length: 2.2, speed: 2 } }
	},
	'Winter morning': {
		sky: [0.78, 0.82, 0.9],
		clouds: { cover: 0.7, color: [0.95, 0.95, 0.98] },
		cloudLayer: { height: 20, cover: 0.5, opacity: 0.45, shadows: 0.3 },
		light: {
			sunUp: 18,
			sunAround: 120,
			sun: 1,
			sunColor: [1, 0.9, 0.8],
			ambient: 0.75,
			ambientColor: [0.85, 0.9, 1],
			ground: [0.5, 0.52, 0.56],
			glow: false
		},
		wind: { around: 60, strength: 0.25, gusts: 0.3 },
		weather: { kind: 'snow', amount: 0.55, settle: 1 },
		fog: { start: 40, end: 140, color: [0.86, 0.88, 0.92] },
		mist: { ground: { base: 0, top: 2, density: 0.3, color: [0.92, 0.93, 0.96] } },
		lamps: { brightness: 0.3 },
		water: { shallow: [0.55, 0.68, 0.72], deep: [0.15, 0.25, 0.32], waves: { strength: 0.25 } }
	},
	'Autumn haze': {
		sky: [0.85, 0.7, 0.52],
		clouds: { cover: 0.5, color: [1, 0.85, 0.7] },
		cloudLayer: { height: 24, cover: 0.3, opacity: 0.4, shadows: 0.25, color: [1, 0.9, 0.75] },
		light: {
			sunUp: 28,
			sunAround: 230,
			sun: 1.15,
			sunColor: [1, 0.75, 0.48],
			ambient: 0.5,
			ambientColor: [0.95, 0.8, 0.65],
			ground: [0.3, 0.22, 0.15],
			glow: false
		},
		wind: { around: 220, strength: 0.35, gusts: 0.5 },
		weather: { kind: 'rain', amount: 0 },
		fog: { start: 25, end: 120, color: [0.85, 0.66, 0.46] },
		mist: { ground: { base: 0, top: 3, density: 0.35, color: [0.9, 0.72, 0.52] } },
		lamps: { brightness: 0.2 },
		water: { shallow: [0.45, 0.48, 0.35], deep: [0.12, 0.15, 0.12], waves: { strength: 0.4 } }
	},
	'Eerie green': {
		sky: [0.2, 0.3, 0.22],
		clouds: { cover: 0.8, color: [0.45, 0.6, 0.45] },
		cloudLayer: { height: 16, cover: 0.6, opacity: 0.6, shadows: 0.5, color: [0.6, 0.8, 0.6] },
		light: {
			sunUp: 30,
			sunAround: 300,
			sun: 0.7,
			sunColor: [0.7, 1, 0.7],
			ambient: 0.4,
			ambientColor: [0.5, 0.8, 0.55],
			ground: [0.1, 0.16, 0.1],
			glow: false
		},
		wind: { around: 0, strength: 0.1, gusts: 0.6 },
		weather: { kind: 'rain', amount: 0 },
		fog: { start: 15, end: 90, color: [0.25, 0.38, 0.26] },
		mist: { ground: { base: 0, top: 3.5, density: 0.6, color: [0.4, 0.6, 0.42] } },
		lamps: { brightness: 1 },
		water: { shallow: [0.22, 0.4, 0.2], deep: [0.04, 0.1, 0.05], waves: { strength: 0.2 } }
	}
}
