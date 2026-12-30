/**
 * The hour, the sky and the weather of each menu's place: four places of Harrowfell in the war's last years, each under a
 * weather of its own and with one strong colour, its people's. The land is drained and stands in fog; what stands in it is
 * lit a little brighter than the ground, from one side. All play the menu's music and its air
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { environments } from '../look/environments'

const menu = { music: ['title'] } satisfies MapEnvironment

/** How every menu's picture is finished: the colours drained, the darks kept above black, the lamps left to glow */
const PICTURE = {
	...environments.drowned.picture,
	exposure: 1.2,
	contrast: 1.06,
	saturation: 0.86,
	bloom: 0.42,
	bloomThreshold: 0.8,
	vignette: 0.2
} satisfies MapEnvironment['picture']

/** A sky shut with cloud from end to end: its colour overhead and low down, the clouds' lit and shaded sides */
const overcast = (high: [number, number, number], low: [number, number, number], glow: [number, number, number]) =>
	({
		sky: { high, low, glow },
		clouds: {
			cover: 1,
			lit: low.map((part) => part * 1.08) as [number, number, number],
			shade: high.map((part) => part * 1.1) as [number, number, number]
		}
	}) satisfies Partial<MapEnvironment['horizon']>

/** The night over the sea wall: no sun to speak of, a cold light from the cloud, heavy rain, the wind up */
const NIGHT = {
	sky: [0.1, 0.12, 0.15],
	light: {
		ambient: 0.62,
		ambientColor: [0.5, 0.6, 0.72],
		ground: [0.2, 0.22, 0.24],
		sun: 0.4,
		sunColor: [0.62, 0.72, 0.86],
		sunAround: 300,
		sunUp: 38
	},
	fog: { color: [0.07, 0.09, 0.11], start: 4, end: 60 },
	// (thin and dark: seen through a breach in the wall it is the night over the bay, not a pale sheet)
	mist: { ground: { base: 0.6, top: 4.2, density: 0.1, color: [0.1, 0.13, 0.15] } },
	wind: { around: 20, strength: 0.8, gusts: 0.7 },
	weather: { kind: 'rain', amount: 0.85, opacity: 0.6 },
	horizon: { ...overcast([0.04, 0.05, 0.07], [0.08, 0.1, 0.12], [0.16, 0.2, 0.23]), sea: 1, land: [{ is: 'coast', lies: 180 }] },
	lamps: { brightness: 1.6, from: 0, full: 0 },
	picture: { ...PICTURE, exposure: 1.3 }
} satisfies Partial<MapEnvironment>

export const skies = {
	/** The title: the one field of the Red Centuries, in the rain of a late afternoon. Grey, and the ember orange of who stands on it */
	title: {
		...environments.drowned,
		...menu,
		sky: [0.36, 0.39, 0.42],
		// the light low and from the west, behind the left shoulder: every figure has a lit side and a shaded one
		light: {
			ambient: 0.98,
			ambientColor: [0.62, 0.7, 0.8],
			ground: [0.4, 0.39, 0.36],
			sun: 1.05,
			sunColor: [0.92, 0.92, 0.9],
			sunAround: 245,
			sunUp: 24
		},
		fog: { color: [0.45, 0.49, 0.51], start: 7, end: 82 },
		mist: { ground: { base: 7.4, top: 9.6, density: 0.07, color: [0.56, 0.6, 0.62] } },
		wind: { around: 105, strength: 0.6, gusts: 0.6 },
		weather: { kind: 'rain', amount: 0.75 },
		horizon: { ...overcast([0.22, 0.25, 0.29], [0.52, 0.55, 0.55], [0.8, 0.74, 0.62]), land: 'grassland' },
		lamps: { brightness: 1.5, from: 0, full: 0 },
		picture: { ...PICTURE, saturation: 0.78 }
	},
	/** The campaign: the sea wall of Lantern Harbor at night, a storm coming in off the water. What light there is comes from lamps */
	campaign: {
		...environments.drowned,
		...menu,
		...NIGHT
	},
	/** The same wall from the sixth chapter on: the town under it burns, the fog and the cloud have its colour from below */
	campaignLost: {
		...environments.drowned,
		...menu,
		...NIGHT,
		fog: { color: [0.12, 0.08, 0.07], start: 4, end: 60 },
		mist: { ground: { base: 0.6, top: 5, density: 0.12, color: [0.2, 0.11, 0.07] } },
		horizon: { ...overcast([0.05, 0.05, 0.07], [0.16, 0.08, 0.05], [0.5, 0.22, 0.08]), sea: 1, land: [{ is: 'coast', lies: 180 }] }
	},
	/** The settings: a camp of the Windhollow on grass that died standing, in a wind full of dust. Storm yellow on dark hide */
	settings: {
		...environments.windsteads,
		...menu,
		sky: [0.4, 0.4, 0.37],
		// (one low light from the left through a gap in the dust, the rest in shade: things have a lit and a dark side)
		light: {
			ambient: 0.7,
			ambientColor: [0.62, 0.64, 0.66],
			ground: [0.3, 0.28, 0.24],
			sun: 1.8,
			sunColor: [1, 0.92, 0.78],
			sunAround: 35,
			sunUp: 30
		},
		fog: { color: [0.43, 0.42, 0.38], start: 8, end: 70 },
		wind: { around: 250, strength: 0.95, gusts: 0.8 },
		cloudLayer: { height: 46, scale: 42, cover: 0.8, opacity: 0, shadows: 0.3 },
		horizon: { ...overcast([0.3, 0.3, 0.29], [0.55, 0.53, 0.47], [0.78, 0.72, 0.56]), surf: 0, land: 'grassland' },
		lamps: { brightness: 1.3, from: 0, full: 0 },
		picture: { ...PICTURE, saturation: 0.8 }
	},
	/** The films: what is left of a chapel at night, candles before a wall of pictures. Bone and ember in the black */
	films: {
		...environments.drowned,
		...menu,
		sky: [0.12, 0.09, 0.09],
		light: {
			ambient: 0.62,
			ambientColor: [0.56, 0.5, 0.52],
			ground: [0.18, 0.13, 0.12],
			sun: 0.7,
			sunColor: [0.7, 0.72, 0.86],
			sunAround: 215,
			sunUp: 40
		},
		fog: { color: [0.05, 0.035, 0.035], start: 9, end: 50 },
		mist: { ground: { base: 6.6, top: 8, density: 0, color: [0.1, 0.07, 0.07] } },
		wind: { around: 80, strength: 0.25, gusts: 0.3 },
		weather: { kind: 'snow', amount: 0.25, size: 0.5, speed: 0.4, color: [0.5, 0.45, 0.44] },
		horizon: { ...overcast([0.06, 0.05, 0.06], [0.1, 0.07, 0.07], [0.16, 0.09, 0.07]), surf: 0, land: 'grassland' },
		lamps: { brightness: 1.2, from: 0, full: 0 },
		picture: { ...PICTURE, exposure: 1.3, vignette: 0.3 }
	},
	/** The credits: what Ashka's fire left of the moth wood, ash still falling on it. Pale violet on white */
	credits: {
		...environments.mothwood,
		...menu,
		sky: [0.3, 0.29, 0.36],
		light: {
			ambient: 1,
			ambientColor: [0.72, 0.71, 0.78],
			ground: [0.38, 0.37, 0.4],
			sun: 0.85,
			sunColor: [0.92, 0.91, 0.96],
			sunAround: 130,
			sunUp: 34
		},
		fog: { color: [0.25, 0.25, 0.29], start: 8, end: 64 },
		mist: { ground: { base: 6.6, top: 8.6, density: 0.1, color: [0.4, 0.4, 0.45] } },
		wind: { around: 40, strength: 0.2, gusts: 0.3 },
		// ash, as slow as snow and as grey as the sky
		weather: { kind: 'snow', amount: 0.4, size: 0.55, speed: 0.5, color: [0.62, 0.6, 0.64] },
		horizon: { ...overcast([0.17, 0.16, 0.24], [0.44, 0.42, 0.54], [0.7, 0.66, 0.9]), surf: 0, land: 'mothwood' },
		lamps: { brightness: 1.1, from: 0, full: 0 },
		picture: { ...PICTURE, bloom: 0.5, bloomThreshold: 0.74, saturation: 0.8 }
	}
} satisfies Record<string, MapEnvironment>

/** A trophy's place: dark, in mist, lit low from behind one shoulder, so that who stands there has a bright rim and a dark face side */
const trophy = (
	base: MapEnvironment,
	look: {
		sky: [number, number, number]
		fog: [number, number, number]
		sun: [number, number, number]
		air: [number, number, number]
		glow: [number, number, number]
		more?: Partial<MapEnvironment>
	}
) =>
	({
		...base,
		...menu,
		sky: look.sky,
		light: {
			// (the place a stop under who stands in it: that one has lamps of its own)
			ambient: 0.44,
			ambientColor: look.air,
			ground: look.fog.map((part) => part * 1.6) as [number, number, number],
			sun: 0.95,
			sunColor: look.sun,
			sunAround: 150,
			sunUp: 26
		},
		// (far off the land goes into a fog much darker than its colour says: as dark as the sky is drawn over it, so that the land ends without a pale band)
		fog: { color: look.fog.map((part) => part * 0.35) as [number, number, number], start: 6, end: 46 },
		// (no mist lying on the ground: far off it is a pale band where the land ends)
		mist: { ground: { base: 6.6, top: 8.4, density: 0, color: look.fog } },
		horizon: {
			...base.horizon,
			...overcast(
				// (the sky is the fog all the way up, no glow at its rim: the land ends in it without a line)
				look.fog.map((part) => part * 0.9) as [number, number, number],
				look.fog,
				look.fog
			),
			surf: 0,
			land: base.horizon?.land ?? 'grassland'
		},
		lamps: { brightness: 1, from: 0, full: 0 },
		picture: { ...PICTURE, exposure: 1.2, vignette: 0.34 },
		...look.more
	}) satisfies MapEnvironment

/** The places of the trophies (`scripts/maps/menu-trophy.ts`), one for each people, each under its own weather and in its one colour */
export const trophySkies = {
	/** A tide flat in rain, at nightfall: sea green in the grey */
	brinehold: trophy(environments.drowned, {
		sky: [0.13, 0.17, 0.19],
		fog: [0.09, 0.13, 0.14],
		sun: [0.6, 0.86, 0.84],
		air: [0.46, 0.6, 0.64],
		glow: [0.2, 0.3, 0.3],
		more: { weather: { kind: 'rain', amount: 0.8, opacity: 0.55 }, wind: { around: 30, strength: 0.7, gusts: 0.6 } }
	}),
	/** A kiln yard under its own smoke: ember orange out of the dark */
	coldforge: trophy(environments.drowned, {
		sky: [0.14, 0.1, 0.08],
		fog: [0.13, 0.08, 0.06],
		sun: [1, 0.62, 0.34],
		air: [0.6, 0.48, 0.42],
		glow: [0.5, 0.24, 0.1],
		more: {
			weather: { kind: 'snow', amount: 0.25, size: 0.5, speed: 0.5, color: [0.4, 0.36, 0.34] },
			wind: { around: 60, strength: 0.25, gusts: 0.3 }
		}
	}),
	/** A ridge in the wind, dust going over it: storm yellow on the grey */
	windhollow: trophy(environments.windsteads, {
		sky: [0.2, 0.2, 0.18],
		fog: [0.17, 0.165, 0.14],
		sun: [1, 0.88, 0.58],
		air: [0.58, 0.58, 0.56],
		glow: [0.5, 0.45, 0.3],
		more: { wind: { around: 250, strength: 1, gusts: 0.9 } }
	}),
	/** A grove at night, lamps in it: pale gold in the violet dark */
	mothveil: trophy(environments.mothwood, {
		sky: [0.1, 0.09, 0.15],
		fog: [0.08, 0.07, 0.12],
		sun: [0.74, 0.68, 1],
		air: [0.5, 0.48, 0.64],
		glow: [0.3, 0.26, 0.44],
		// (its leaves and silks are bright of themselves: the whole picture a little down)
		more: { wind: { around: 40, strength: 0.2, gusts: 0.3 }, picture: { ...PICTURE, exposure: 0.95, vignette: 0.42 } }
	}),
	/** Dead ground: nothing grows, ash falls, what light there is comes from under it */
	dreadmourn: trophy(environments.drowned, {
		sky: [0.1, 0.07, 0.07],
		fog: [0.1, 0.06, 0.05],
		sun: [1, 0.5, 0.3],
		air: [0.5, 0.42, 0.4],
		glow: [0.4, 0.14, 0.08],
		more: {
			weather: { kind: 'snow', amount: 0.35, size: 0.55, speed: 0.45, color: [0.5, 0.46, 0.46] },
			wind: { around: 100, strength: 0.3, gusts: 0.4 }
		}
	})
} satisfies Record<string, MapEnvironment>
