/**
 * The prologue's skies: one field under seven of them. Spring as it was before anybody wanted it, the grey afternoon of the first
 * fight, and then the years of the long shot, each with a weather of its own: winter, a summer of smoke, an autumn night in the
 * rain; the mud of the last years, and the snow that covers it. The film goes from one to the next as the camera comes round the hill
 * (`weather.ts`); the map (`scripts/maps/prologue.ts`) begins with the first
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { environments } from '../../look/environments'

type Rgb = [number, number, number]
type Season = Pick<MapEnvironment, 'sky' | 'light' | 'fog' | 'wind' | 'weather' | 'horizon' | 'mist'>

/** Where the three peoples come from, as the far land shows it: the mountains, the grass, the coast */
const LAND: NonNullable<NonNullable<MapEnvironment['horizon']>['land']> = [
	{ is: 'mountains', lies: 40 },
	{ is: 'grassland', lies: 120 },
	{ is: 'coast', lies: 225 },
	{ is: 'grassland', lies: 310 }
]
const far = (high: Rgb, low: Rgb, glow: Rgb, cover: number, lit: Rgb, shade: Rgb): NonNullable<MapEnvironment['horizon']> => ({
	sky: { high, low, glow },
	clouds: { cover, lit, shade },
	sea: 1,
	land: LAND
})
/** Mist in the low places, so thick, in a colour */
const low = (density: number, color: Rgb, top = 10.4) => ({ ground: { base: 6.6, top, density, color } })
const dry: NonNullable<MapEnvironment['weather']> = { kind: 'rain', amount: 0 }

export const SEASONS = {
	/** Early on a morning in spring: the sun just up in the east and from the side, long shadows, the low places full of lit haze */
	spring: {
		sky: [0.5, 0.62, 0.8],
		light: {
			ambient: 0.62,
			ambientColor: [0.6, 0.7, 0.96],
			ground: [0.46, 0.46, 0.36],
			sun: 2.1,
			sunColor: [1, 0.82, 0.56],
			sunAround: 96,
			sunUp: 21
		},
		fog: { color: [0.84, 0.76, 0.62], start: 34, end: 300 },
		mist: low(0.018, [0.96, 0.84, 0.66], 10.2),
		wind: { around: 250, strength: 0.45, gusts: 0.5 },
		weather: dry,
		horizon: far([0.24, 0.42, 0.74], [0.86, 0.84, 0.8], [1, 0.84, 0.6], 0.36, [1, 0.94, 0.84], [0.56, 0.62, 0.78])
	},
	/** The same day, later: cloud has come over, and the colour is going out of it */
	grey: {
		sky: [0.5, 0.55, 0.6],
		light: {
			ambient: 0.68,
			ambientColor: [0.7, 0.75, 0.86],
			ground: [0.44, 0.44, 0.4],
			sun: 0.95,
			sunColor: [0.95, 0.93, 0.88],
			sunAround: 205,
			sunUp: 34
		},
		fog: { color: [0.42, 0.46, 0.5], start: 24, end: 220 },
		mist: low(0.022, [0.5, 0.53, 0.56]),
		wind: { around: 250, strength: 0.8, gusts: 0.8 },
		weather: dry,
		horizon: far([0.26, 0.31, 0.38], [0.5, 0.53, 0.56], [0.78, 0.72, 0.62], 1, [0.58, 0.6, 0.62], [0.24, 0.27, 0.32])
	},
	/** Winter: snow driven across, the light flat and blue, the far land gone */
	winter: {
		sky: [0.6, 0.66, 0.74],
		light: {
			ambient: 0.84,
			ambientColor: [0.72, 0.8, 0.98],
			ground: [0.5, 0.52, 0.58],
			sun: 0.8,
			sunColor: [0.86, 0.92, 1],
			sunAround: 160,
			sunUp: 18
		},
		fog: { color: [0.52, 0.58, 0.67], start: 16, end: 150 },
		mist: low(0.05, [0.66, 0.71, 0.79]),
		wind: { around: 290, strength: 1.3, gusts: 1 },
		weather: { kind: 'snow', amount: 1, settle: 1 },
		horizon: far([0.46, 0.52, 0.62], [0.74, 0.78, 0.84], [0.9, 0.93, 1], 1, [0.8, 0.84, 0.9], [0.44, 0.5, 0.6])
	},
	/** Summer: the sun high and hard behind smoke, everything the colour of dust and fire */
	summer: {
		sky: [0.62, 0.5, 0.36],
		light: {
			ambient: 0.7,
			ambientColor: [0.86, 0.72, 0.6],
			ground: [0.5, 0.4, 0.3],
			sun: 1.9,
			sunColor: [1, 0.74, 0.44],
			sunAround: 235,
			sunUp: 46
		},
		fog: { color: [0.62, 0.48, 0.36], start: 16, end: 190 },
		mist: low(0.06, [0.5, 0.36, 0.26], 12),
		wind: { around: 200, strength: 0.7, gusts: 0.9 },
		weather: dry,
		horizon: far([0.42, 0.36, 0.3], [0.78, 0.6, 0.4], [1, 0.7, 0.36], 0.8, [0.9, 0.66, 0.42], [0.34, 0.28, 0.26])
	},
	/** An autumn night, raining: what light there is comes from torches, and from a moon behind the cloud */
	night: {
		sky: [0.16, 0.2, 0.3],
		light: {
			ambient: 1,
			ambientColor: [0.52, 0.62, 0.9],
			ground: [0.34, 0.36, 0.44],
			sun: 1.1,
			sunColor: [0.62, 0.74, 1],
			sunAround: 320,
			sunUp: 40
		},
		fog: { color: [0.17, 0.21, 0.3], start: 14, end: 150 },
		mist: low(0.05, [0.2, 0.24, 0.33]),
		wind: { around: 20, strength: 1, gusts: 0.9 },
		weather: { kind: 'rain', amount: 0.9, opacity: 0.6 },
		horizon: far([0.08, 0.1, 0.16], [0.22, 0.26, 0.36], [0.36, 0.42, 0.54], 1, [0.24, 0.29, 0.38], [0.08, 0.1, 0.15])
	},
	/** The last years: no season to speak of. Wet, the fog close, and late in the day a low sun under the cloud that warms nothing */
	mud: {
		sky: [0.42, 0.43, 0.44],
		light: {
			ambient: 0.82,
			ambientColor: [0.56, 0.66, 0.86],
			ground: [0.4, 0.38, 0.35],
			sun: 2,
			sunColor: [1, 0.78, 0.52],
			sunAround: 8,
			sunUp: 9
		},
		fog: { color: [0.27, 0.29, 0.32], start: 14, end: 130 },
		mist: low(0.014, [0.36, 0.36, 0.37]),
		wind: { around: 105, strength: 0.5, gusts: 0.5 },
		weather: { kind: 'rain', amount: 0.5, opacity: 0.7 },
		horizon: far([0.13, 0.16, 0.2], [0.4, 0.36, 0.32], [1, 0.62, 0.32], 0.95, [0.5, 0.42, 0.35], [0.13, 0.15, 0.19])
	},
	/** Snow on the field, and nobody on it: still, pale, every sound gone */
	snow: {
		sky: [0.62, 0.66, 0.72],
		light: {
			ambient: 0.9,
			ambientColor: [0.72, 0.79, 0.94],
			ground: [0.52, 0.53, 0.58],
			sun: 0.7,
			sunColor: [0.9, 0.93, 1],
			sunAround: 245,
			sunUp: 20
		},
		fog: { color: [0.66, 0.7, 0.77], start: 10, end: 120 },
		mist: low(0.03, [0.76, 0.79, 0.85]),
		wind: { around: 105, strength: 0.15, gusts: 0.1 },
		weather: { kind: 'snow', amount: 0.9, settle: 1, speed: 0.6 },
		horizon: far([0.44, 0.5, 0.58], [0.72, 0.76, 0.82], [0.9, 0.92, 0.98], 1, [0.78, 0.82, 0.88], [0.44, 0.5, 0.58])
	},
	/** Under the grass: no sky. A cold light from where we came, on roots and on what was buried last */
	earth: {
		sky: [0.02, 0.02, 0.02],
		light: {
			ambient: 0.8,
			ambientColor: [0.72, 0.8, 0.98],
			ground: [0.5, 0.44, 0.38],
			sun: 0.55,
			sunColor: [0.9, 0.93, 1],
			sunAround: 168,
			sunUp: 62
		},
		fog: { color: [0.02, 0.02, 0.02], start: 9, end: 40 },
		mist: low(0, [0, 0, 0]),
		wind: { around: 105, strength: 0, gusts: 0 },
		weather: dry,
		horizon: far([0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02], 1, [0.02, 0.02, 0.02], [0.02, 0.02, 0.02])
	},
	/** Far under it: nothing from above any more. What light there is comes up from below, red, and there is more of it the deeper one is */
	deep: {
		sky: [0.03, 0.01, 0.01],
		light: {
			ambient: 1.05,
			ambientColor: [0.3, 0.24, 0.3],
			ground: [1.5, 0.62, 0.36],
			sun: 0.2,
			sunColor: [1, 0.6, 0.4],
			sunAround: 168,
			sunUp: 30
		},
		fog: { color: [0.05, 0.015, 0.012], start: 9, end: 40 },
		mist: low(0, [0, 0, 0]),
		wind: { around: 105, strength: 0, gusts: 0 },
		weather: dry,
		horizon: far([0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [0.02, 0.02, 0.02], 1, [0.02, 0.02, 0.02], [0.02, 0.02, 0.02])
	}
} satisfies Record<string, Season>

export type SeasonName = keyof typeof SEASONS

/** The map's own look: spring, and what no season changes (the stream's water, how the picture is finished, the land past the bounds) */
export const PROLOGUE_LOOK = {
	...environments.windsteads,
	...SEASONS.spring,
	music: ['title'],
	cloudLayer: { height: 46, scale: 42, cover: 0.45, opacity: 0, shadows: 0.3 },
	lamps: { brightness: 1.5, from: 0, full: 0 },
	picture: { ...environments.windsteads.picture, saturation: 1, vignette: 0.16 }
} satisfies MapEnvironment
