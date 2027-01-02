/** The hour and the weather of the client's places (`scripts/maps/menu-centuries.ts`): the field at night and at dawn, the ring before the Door, and the black round one hero */
import type { MapEnvironment } from '@v12-engine/engine'
import { environments } from '../../look/environments'

type Rgb = [number, number, number]
const shut = (high: Rgb, low: Rgb, glow: Rgb): MapEnvironment['horizon'] => ({
	sky: { high, low, glow },
	clouds: { cover: 1, lit: low.map((part) => part * 1.1) as Rgb, shade: high.map((part) => part * 1.1) as Rgb },
	surf: 0,
	land: 'grassland'
})
const PICTURE = {
	...environments.drowned.picture,
	exposure: 1.25,
	contrast: 1.08,
	saturation: 0.84,
	bloom: 0.45,
	bloomThreshold: 0.78,
	vignette: 0.3
} satisfies MapEnvironment['picture']
const base = { ...environments.drowned, music: ['title'], lamps: { brightness: 1.5, from: 0, full: 0 } } satisfies MapEnvironment

export const clientSkies = {
	/** The Tithefield at night, in the rain: what light there is comes from the sky behind the Door, and from two fires */
	night: {
		...base,
		sky: [0.08, 0.1, 0.14],
		light: {
			ambient: 0.6,
			ambientColor: [0.44, 0.54, 0.7],
			ground: [0.16, 0.18, 0.2],
			sun: 0.75,
			sunColor: [0.56, 0.7, 0.95],
			sunAround: 35,
			sunUp: 26
		},
		fog: { color: [0.07, 0.09, 0.12], start: 9, end: 70 },
		mist: { ground: { base: 7.4, top: 9.6, density: 0.08, color: [0.16, 0.2, 0.25] } },
		wind: { around: 105, strength: 0.55, gusts: 0.6 },
		weather: { kind: 'rain', amount: 0.85, opacity: 0.5 },
		horizon: shut([0.05, 0.065, 0.09], [0.13, 0.17, 0.22], [0.26, 0.33, 0.4]),
		picture: PICTURE
	},
	/** The same field as it gets light, the rain over: after a match */
	dawn: {
		...base,
		sky: [0.3, 0.28, 0.3],
		light: {
			ambient: 0.75,
			ambientColor: [0.56, 0.58, 0.7],
			ground: [0.3, 0.27, 0.25],
			sun: 1.5,
			sunColor: [1, 0.76, 0.52],
			sunAround: 205,
			sunUp: 17
		},
		fog: { color: [0.4, 0.35, 0.34], start: 8, end: 74 },
		mist: { ground: { base: 7.4, top: 9.4, density: 0.1, color: [0.5, 0.44, 0.42] } },
		wind: { around: 105, strength: 0.35, gusts: 0.4 },
		weather: { kind: 'snow', amount: 0.15, size: 0.5, speed: 0.4, color: [0.5, 0.45, 0.42] },
		horizon: shut([0.2, 0.2, 0.26], [0.56, 0.44, 0.38], [1, 0.66, 0.4]),
		picture: { ...PICTURE, exposure: 1.1 }
	},
	/** Where the sides meet before a match: the last of a red evening behind the Door, and enough light from before it to know everybody by */
	arena: {
		...base,
		sky: [0.34, 0.24, 0.24],
		light: {
			ambient: 0.85,
			ambientColor: [0.62, 0.6, 0.74],
			ground: [0.34, 0.28, 0.26],
			sun: 1.35,
			sunColor: [1, 0.8, 0.62],
			sunAround: 215,
			sunUp: 34
		},
		fog: { color: [0.42, 0.27, 0.23], start: 16, end: 78 },
		mist: { ground: { base: 6.2, top: 8.2, density: 0.05, color: [0.46, 0.32, 0.3] } },
		wind: { around: 105, strength: 0.5, gusts: 0.5 },
		weather: { kind: 'snow', amount: 0.22, size: 0.45, speed: 0.5, color: [0.9, 0.5, 0.28] },
		horizon: shut([0.2, 0.15, 0.2], [0.62, 0.34, 0.25], [1, 0.52, 0.26]),
		picture: { ...PICTURE, exposure: 1.15, saturation: 0.98, vignette: 0.28 }
	},
	/** Nothing: one hard light from above, and rain falling through it */
	dark: {
		...base,
		sky: [0, 0, 0],
		light: {
			ambient: 0.13,
			ambientColor: [0.5, 0.58, 0.75],
			ground: [0.05, 0.05, 0.06],
			sun: 0.25,
			sunColor: [1, 0.95, 0.87],
			sunAround: 195,
			sunUp: 70
		},
		fog: { color: [0, 0, 0], start: 9, end: 15 },
		mist: { ground: { base: 0, top: 0.1, density: 0, color: [0, 0, 0] } },
		wind: { around: 80, strength: 0.25, gusts: 0.3 },
		weather: { kind: 'rain', amount: 0.3, opacity: 0.35 },
		horizon: shut([0, 0, 0], [0, 0, 0], [0, 0, 0]),
		picture: { ...PICTURE, exposure: 1.2, vignette: 0.2 }
	}
} satisfies Record<string, MapEnvironment>
