/** The hour, the sky and the weather of each place of the game */
import { deadFx, deadMist } from './stonesDead'
import type { MapEnvironment } from '@v12-engine/engine'
import '@v12-engine/client'
import { rocks } from './ground'
import { type Rgb, type Sea, unseenWater } from './horizon/settings'

/** What every place has: past the bounds the land goes on as it is, in the shade of what is not seen, to the horizon (`horizon/`) */
const always = { beyond: { color: false, brightness: 0.85 } } satisfies MapEnvironment

/**
 * How the picture is finished. Colours are kept as they are painted (`neutral`), the darks are never crushed: a shadow
 * here is a colour, not black
 */
const PICTURE = {
	tone: 'neutral',
	exposure: 1.25,
	contrast: 1.04,
	saturation: 1.12,
	bloom: 0.25,
	bloomThreshold: 0.92,
	vignette: 0.12,
	occlusion: 0.5
} satisfies MapEnvironment['picture']

/** A place's water: its colours by its shores and where it is deep, and how it moves. `horizon/water.ts` draws it in the engine's place */
const water = (shallow: Rgb, deep: Rgb, seas: Sea, falls = true) =>
	({ water: { ...unseenWater, shallow, deep, ...(!falls && { falls: { on: false } }) }, seas }) satisfies Pick<MapEnvironment, 'water' | 'seas'>
/** Grey weather out at sea, a storm's own, and what a river or a mere has of waves */
const HEAVY: Sea = { height: 1.15, length: 21, sharp: 0.85, foam: 0.62, rough: 1, clear: 0.3, crest: [0.2, 0.36, 0.34] }
const CALM: Sea = { height: 0.34, length: 13, sharp: 0.7, foam: 0.3, rough: 0.6, clear: 0.5, crest: [0.2, 0.4, 0.4] }
const INLAND: Sea = { height: 0.06, length: 5, sharp: 0.3, foam: 0.1, rough: 0.34, clear: 0.55, crest: [0.2, 0.34, 0.3] }

/** Mission II's cliffs: chalk as everywhere on this coast, but the quay, which is paved to its edge, stands in the sea on dark mossy blocks */
const quay = { ...rocks.chalk, scale: 4, tiles: { saltFlags: { ...rocks.mossyRock, scale: 4 } } } satisfies MapEnvironment['cliff']

export const environments = {
	/** The opening: dawn over the four countries */
	meeting: {
		...always,
		sky: [0.36, 0.46, 0.62],
		// the shade is the dawn sky's blue and violet: every tree keeps its own colour on its dark side
		light: {
			ambient: 1.05,
			ambientColor: [0.66, 0.72, 0.95],
			ground: [0.52, 0.45, 0.5],
			sun: 1.25,
			sunColor: [1, 0.8, 0.55],
			sunAround: 300,
			sunUp: 24
		},
		fog: { color: [0.8, 0.76, 0.82], start: 12, end: 640 },
		// it lies in the moth wood's hollows, and at the mountains' feet
		mist: {
			areas: [
				{
					id: 9001,
					shape: { kind: 'circle', x: 42, z: 158, radius: 44 },
					base: 4,
					top: 10.5,
					density: 0.3,
					color: [0.66, 0.68, 0.86],
					softness: 26,
					drift: { x: 0.5, z: 0.3 }
				},
				{
					id: 9002,
					shape: { kind: 'circle', x: 142, z: 150, radius: 30 },
					base: 9,
					top: 17,
					density: 0.16,
					color: [0.8, 0.78, 0.86],
					softness: 22,
					drift: { x: 0.4, z: -0.2 }
				}
			]
		},
		wind: { around: 60, strength: 0.4, gusts: 0.5 },
		cloudLayer: { height: 60, scale: 46, cover: 0.4, opacity: 0, shadows: 0.22 },
		// (`sky` is what still water mirrors)
		...water([0.27, 0.42, 0.42], [0.06, 0.16, 0.22], CALM, false),
		horizon: {
			sky: { high: [0.2, 0.38, 0.7], low: [0.84, 0.78, 0.8], glow: [1, 0.74, 0.42] },
			clouds: { cover: 0.52, lit: [1, 0.9, 0.78], shade: [0.46, 0.48, 0.7] },
			sea: 1,
			land: [
				{ is: 'mountains', lies: 45 },
				{ is: 'grassland', lies: 135 },
				{ is: 'coast', lies: 225 },
				{ is: 'mothwood', lies: 315 }
			]
		},
		picture: PICTURE,
		cliff: rocks.snowRock
	},
	/** 1: a cold storm at dawn. Torn cloud, a pale slit of light low in the north-east that rims every roof, mist in the low fields and nowhere else */
	causeway: {
		...always,
		music: ['causeway-calm'],
		sky: [0.3, 0.36, 0.43],
		// (much from the sky and from the wet ground, so that dark armour stands out on dark mud)
		light: {
			ambient: 1.35,
			ambientColor: [0.62, 0.7, 0.86],
			ground: [0.5, 0.55, 0.64],
			sun: 2.7,
			sunColor: [0.84, 0.93, 1],
			sunAround: 52,
			sunUp: 19
		},
		fog: { color: [0.4, 0.46, 0.53], start: 50, end: 420 },
		mist: {
			areas: [
				{
					id: 9101,
					shape: { kind: 'rect', x: 116, z: 128, width: 150, depth: 62 },
					base: 0.8,
					top: 3,
					density: 0.075,
					color: [0.42, 0.49, 0.57],
					softness: 14,
					drift: { x: 0.9, z: 0.2 }
				}
			]
		},
		wind: { around: 250, strength: 0.95, gusts: 0.8 },
		weather: { kind: 'rain', amount: 0.9 },
		...water([0.27, 0.34, 0.34], [0.06, 0.115, 0.135], { ...HEAVY, height: 1.65, length: 23, foam: 0.75, pools: [0.082, 0.096, 0.094] }, false),
		horizon: {
			sky: { high: [0.38, 0.45, 0.52], low: [0.46, 0.53, 0.6], glow: [0.95, 1, 1.02] },
			clouds: { cover: 1.08, lit: [0.42, 0.48, 0.55], shade: [0.045, 0.058, 0.08] },
			sea: 6.2,
			land: [
				{ is: 'sea', lies: 0 },
				{ is: 'moor', lies: 90 },
				{ is: 'moor', lies: 180 },
				{ is: 'moor', lies: 270 }
			]
		},
		picture: { ...PICTURE, contrast: 1.03, saturation: 0.74, vignette: 0.2 },
		cliff: rocks.mossyRock
	},
	/**
	 * The hill of the duel (`cinematics/duel`), between two strokes of lightning: a night storm. The one light there is comes low from the north-east,
	 * behind who fights, and draws the edges of them; the rest is the sky's and the wet ground's, blue and soft. The fog shuts at some forty-five metres,
	 * and stands thickest at the hill's foot, so that its top is an island. The rain is the game's own (`look/horizon/downpour.ts`)
	 */
	duel: {
		...always,
		sky: [0.13, 0.17, 0.235],
		light: {
			ambient: 1.32,
			ambientColor: [0.52, 0.66, 0.92],
			ground: [0.3, 0.35, 0.46],
			sun: 2.3,
			sunColor: [0.72, 0.87, 1],
			sunAround: 45,
			sunUp: 24
		},
		fog: { color: [0.21, 0.246, 0.29], start: 5, end: 48 },
		mist: {
			areas: [
				{
					id: 9301,
					shape: { kind: 'rect', x: 0, z: 0, width: 200, depth: 200 },
					base: 5,
					top: 12.6,
					density: 0.085,
					color: [0.23, 0.265, 0.31],
					softness: 10,
					drift: { x: -0.8, z: -0.5 }
				}
			]
		},
		wind: { around: 235, strength: 1.5, gusts: 0.9 },
		...water([0.1, 0.13, 0.15], [0.03, 0.045, 0.06], CALM, false),
		horizon: {
			sky: { high: [0.092, 0.112, 0.145], low: [0.21, 0.246, 0.29], glow: [0.26, 0.35, 0.46] },
			clouds: { cover: 1.06, lit: [0.25, 0.288, 0.335], shade: [0.06, 0.074, 0.1] },
			land: 'moor'
		},
		picture: { ...PICTURE, exposure: 1.35, contrast: 1.08, saturation: 0.86, vignette: 0.26, bloom: 0.45, bloomThreshold: 0.8 },
		cliff: rocks.mossyRock
	},
	/** 2: winter outside, and in here the leaves are still on: a dim wood, its fog between the trunks, one pale light slanting in from the snow */
	wood: {
		...always,
		music: ['wood-calm'],
		sky: [0.32, 0.35, 0.42],
		light: {
			ambient: 1.5,
			ambientColor: [0.6, 0.64, 0.84],
			ground: [0.34, 0.34, 0.42],
			sun: 2.5,
			sunColor: [0.86, 0.92, 1],
			sunAround: 292,
			sunUp: 26
		},
		fog: { color: [0.36, 0.4, 0.48], start: 40, end: 260 },
		mist: { ground: { base: 1, top: 5, density: 0.05, color: [0.44, 0.48, 0.58] } },
		wind: { around: 100, strength: 0.16, gusts: 0.25 },
		...water([0.17, 0.23, 0.25], [0.04, 0.06, 0.085], { ...INLAND, rough: 0.16, clear: 0.35 }),
		horizon: {
			sky: { high: [0.3, 0.34, 0.42], low: [0.46, 0.5, 0.58], glow: [0.86, 0.9, 1] },
			clouds: { cover: 0.95, lit: [0.52, 0.56, 0.64], shade: [0.2, 0.22, 0.29] },
			surf: 0.05,
			land: [
				{ is: 'mothwood', lies: 0 },
				{ is: 'mothwood', lies: 90 },
				{ is: 'mothwood', lies: 180 },
				{ is: 'moor', lies: 270 }
			]
		},
		lamps: { brightness: 1.4, from: 0, full: 0 },
		picture: { ...PICTURE, contrast: 1.04, saturation: 0.7, vignette: 0.2, bloom: 0.35, bloomThreshold: 0.82 },
		cliff: rocks.mossyRock
	},
	/** 2, once the order is given: a red evening behind the trunks, the first smoke */
	woodDusk: {
		...always,
		music: ['wood-danger'],
		sky: [0.27, 0.24, 0.3],
		light: {
			ambient: 1.45,
			ambientColor: [0.5, 0.52, 0.74],
			ground: [0.3, 0.27, 0.32],
			sun: 1.6,
			sunColor: [1, 0.6, 0.36],
			sunAround: 268,
			sunUp: 14
		},
		fog: { color: [0.27, 0.24, 0.31], start: 26, end: 190 },
		mist: { ground: { base: 1, top: 5.5, density: 0.06, color: [0.34, 0.3, 0.38] } },
		wind: { around: 60, strength: 0.4, gusts: 0.5 },
		...water([0.2, 0.19, 0.2], [0.055, 0.05, 0.06], { ...INLAND, rough: 0.2, clear: 0.35 }),
		horizon: {
			sky: { high: [0.27, 0.24, 0.3], low: [0.33, 0.24, 0.28], glow: [0.56, 0.35, 0.3] },
			clouds: { cover: 0.95, lit: [0.38, 0.29, 0.32], shade: [0.16, 0.14, 0.18] },
			surf: 0.05,
			land: [
				{ is: 'mothwood', lies: 0 },
				{ is: 'mothwood', lies: 90 },
				{ is: 'mothwood', lies: 180 },
				{ is: 'moor', lies: 270 }
			]
		},
		lamps: { brightness: 2, from: 0, full: 0 },
		picture: { ...PICTURE, contrast: 1.1, saturation: 0.8, vignette: 0.22, bloom: 0.4, bloomThreshold: 0.8 },
		cliff: rocks.mossyRock
	},
	/** 2, at its end: night, the wood on fire behind everybody, snow and ash coming down together */
	woodBurning: {
		...always,
		music: ['wood-burns'],
		sky: [0.3, 0.2, 0.18],
		light: {
			ambient: 1.15,
			ambientColor: [0.52, 0.5, 0.64],
			ground: [0.46, 0.28, 0.2],
			sun: 1.9,
			sunColor: [1, 0.5, 0.26],
			sunAround: 62,
			sunUp: 18
		},
		fog: { color: [0.36, 0.23, 0.19], start: 26, end: 200 },
		mist: { ground: { base: 1, top: 6, density: 0.07, color: [0.42, 0.3, 0.27] } },
		wind: { around: 240, strength: 0.6, gusts: 0.7 },
		weather: { kind: 'snow', amount: 0.45, size: 0.5 },
		...water([0.2, 0.15, 0.13], [0.06, 0.045, 0.045], { ...INLAND, rough: 0.24, clear: 0.3 }),
		horizon: {
			sky: { high: [0.16, 0.13, 0.17], low: [0.62, 0.28, 0.15], glow: [1, 0.46, 0.2] },
			clouds: { cover: 1.02, lit: [0.52, 0.27, 0.19], shade: [0.12, 0.09, 0.1] },
			surf: 0.05,
			land: [
				{ is: 'mothwood', lies: 0 },
				{ is: 'mothwood', lies: 90 },
				{ is: 'mothwood', lies: 180 },
				{ is: 'moor', lies: 270 }
			]
		},
		lamps: { brightness: 1.6, from: 0, full: 0 },
		picture: { ...PICTURE, contrast: 1.1, saturation: 0.88, vignette: 0.24, bloom: 0.45, bloomThreshold: 0.78 },
		cliff: rocks.mossyRock
	},
	/** 3: first light of an early spring, the sun just over the river behind everybody: pale gold on silver grass, mist lying in the bowl, and it is the last day of it */
	stones: {
		...always,
		music: ['stones-calm'],
		sky: [0.5, 0.58, 0.68],
		light: {
			ambient: 0.92,
			ambientColor: [0.66, 0.73, 0.95],
			ground: [0.42, 0.42, 0.42],
			sun: 2.5,
			sunColor: [1, 0.86, 0.66],
			sunAround: 74,
			sunUp: 21
		},
		fog: { color: [0.62, 0.66, 0.7], start: 60, end: 520 },
		mist: {
			areas: [
				{
					id: 9301,
					shape: { kind: 'circle', x: 150, z: 128, radius: 60 },
					base: 4,
					top: 5.8,
					density: 0.05,
					color: [0.78, 0.8, 0.82],
					softness: 26,
					drift: { x: 0.35, z: 0.12 }
				},
				{
					id: 9302,
					shape: { kind: 'rect', x: 170, z: 206, width: 190, depth: 26 },
					base: 3.2,
					top: 6,
					density: 0.07,
					color: [0.74, 0.77, 0.82],
					softness: 12,
					drift: { x: 0.6, z: 0 }
				}
			]
		},
		wind: { around: 90, strength: 0.6, gusts: 0.6 },
		cloudLayer: { height: 46, scale: 46, cover: 0.42, opacity: 0, shadows: 0.3 },
		weather: { kind: 'snow', amount: 0 },
		...water([0.3, 0.36, 0.36], [0.09, 0.14, 0.16], INLAND),
		horizon: {
			sky: { high: [0.36, 0.48, 0.64], low: [0.78, 0.78, 0.76], glow: [1, 0.9, 0.7] },
			clouds: { cover: 0.72, lit: [0.94, 0.88, 0.8], shade: [0.42, 0.47, 0.57] },
			surf: 0,
			land: 'moor'
		},
		picture: { ...PICTURE, contrast: 1.08, saturation: 0.8, vignette: 0.16 },
		cliff: rocks.mossyRock
	},
	/** 4: a cold clear morning over a black town: the sun low in the south-west, on the wall's face, and smoke standing up out of the chimneys */
	gallowmere: {
		...always,
		music: ['accord-calm'],
		sky: [0.46, 0.53, 0.62],
		light: {
			ambient: 1.55,
			ambientColor: [0.84, 0.82, 0.86],
			ground: [0.46, 0.43, 0.42],
			sun: 3.9,
			sunColor: [1, 0.8, 0.56],
			sunAround: 318,
			sunUp: 43
		},
		fog: { color: [0.52, 0.56, 0.62], start: 70, end: 420 },
		wind: { around: 70, strength: 0.45, gusts: 0.5 },
		cloudLayer: { height: 46, scale: 46, cover: 0.42, opacity: 0, shadows: 0.28 },
		weather: { kind: 'snow', amount: 0 },
		...water([0.3, 0.36, 0.36], [0.09, 0.14, 0.16], INLAND),
		horizon: {
			sky: { high: [0.32, 0.42, 0.56], low: [0.72, 0.72, 0.72], glow: [1, 0.7, 0.42] },
			clouds: { cover: 0.78, lit: [0.88, 0.83, 0.78], shade: [0.36, 0.41, 0.5] },
			surf: 0,
			land: 'moor'
		},
		picture: { ...PICTURE, exposure: 1.4, contrast: 1.08, saturation: 0.92, vignette: 0.16 },
		cliff: rocks.mossyRock
	},
	/** 3, after the silence: a lid of ash over the field, the sun a pale hole in it, no wind, and what grew comes down as flakes */
	stonesDead: {
		...always,
		music: ['stones-danger'],
		sky: [0.27, 0.28, 0.31],
		light: {
			ambient: 1.38,
			ambientColor: [0.6, 0.63, 0.76],
			ground: [0.3, 0.29, 0.31],
			sun: 2.55,
			sunColor: [0.88, 0.89, 0.94],
			sunAround: 74,
			sunUp: 34
		},
		fog: { color: [0.29, 0.3, 0.33], start: 42, end: 230 },
		mist: {
			areas: deadMist
		},
		fx: deadFx.near,
		wind: { around: 90, strength: 0.05, gusts: 0.05 },
		cloudLayer: { height: 46, scale: 46, cover: 0.42, opacity: 0, shadows: 0 },
		weather: { kind: 'snow', amount: 0.22, size: 0.45, color: [0.42, 0.41, 0.42] },
		...water([0.36, 0.4, 0.43], [0.1, 0.13, 0.16], { ...INLAND, height: 0.05, rough: 0.3, clear: 0.12, foam: 0.3 }),
		horizon: {
			sky: { high: [0.17, 0.18, 0.21], low: [0.4, 0.4, 0.42], glow: [0.66, 0.65, 0.66] },
			clouds: { cover: 1.05, lit: [0.42, 0.42, 0.45], shade: [0.11, 0.115, 0.14] },
			surf: 0,
			land: 'moor'
		},
		picture: { ...PICTURE, contrast: 1.06, saturation: 0.68, vignette: 0.22 },
		cliff: rocks.mossyRock
	},
	/** 3, that night: nobody is left on it. A cold high moon over black ground, and the eyes of those who stand there */
	stonesNight: {
		...always,
		music: ['skarneth'],
		sky: [0.12, 0.14, 0.2],
		light: {
			ambient: 0.8,
			ambientColor: [0.46, 0.55, 0.84],
			ground: [0.2, 0.2, 0.26],
			sun: 1.5,
			sunColor: [0.72, 0.82, 1],
			sunAround: 318,
			sunUp: 38
		},
		fog: { color: [0.1, 0.12, 0.17], start: 30, end: 260 },
		mist: { ground: { base: 3.6, top: 6, density: 0.05, color: [0.17, 0.2, 0.27] } },
		wind: { around: 90, strength: 0.04, gusts: 0 },
		weather: { kind: 'snow', amount: 0.08, size: 0.4, color: [0.4, 0.42, 0.48] },
		...water([0.06, 0.07, 0.09], [0.015, 0.02, 0.03], { ...INLAND, height: 0.02, rough: 0.1, clear: 0.1 }),
		horizon: {
			sky: { high: [0.05, 0.065, 0.11], low: [0.17, 0.2, 0.28], glow: [0.4, 0.48, 0.64] },
			clouds: { cover: 0.85, lit: [0.22, 0.26, 0.36], shade: [0.04, 0.05, 0.075] },
			surf: 0,
			land: 'mountains'
		},
		picture: { ...PICTURE, contrast: 1.1, saturation: 0.72, vignette: 0.28, bloom: 0.4, bloomThreshold: 0.8 },
		cliff: rocks.mossyRock
	},
	/** 1, when it is done: the rain has gone, a red slit of evening under the clouds, the lake very still */
	causewayEvening: {
		...always,
		music: ['causeway-after'],
		sky: [0.27, 0.26, 0.31],
		light: {
			ambient: 0.78,
			ambientColor: [0.52, 0.6, 0.86],
			ground: [0.32, 0.33, 0.4],
			sun: 0.95,
			sunColor: [1, 0.76, 0.62],
			sunAround: 285,
			sunUp: 12
		},
		fog: { color: [0.22, 0.225, 0.27], start: 40, end: 420 },
		mist: { ground: { base: 3.6, top: 5, density: 0.018, color: [0.3, 0.3, 0.36] } },
		wind: { around: 250, strength: 0.15, gusts: 0.15 },
		weather: { kind: 'rain', amount: 0 },
		...water([0.14, 0.16, 0.18], [0.045, 0.055, 0.07], { ...CALM, height: 0.16, foam: 0.12, rough: 0.28, crest: [0.3, 0.24, 0.2] }, false),
		horizon: {
			sky: { high: [0.12, 0.15, 0.21], low: [0.42, 0.32, 0.31], glow: [0.72, 0.4, 0.27] },
			clouds: { cover: 1.02, lit: [0.3, 0.25, 0.28], shade: [0.075, 0.085, 0.125] },
			sea: 6.2,
			land: [
				{ is: 'sea', lies: 0 },
				{ is: 'moor', lies: 90 },
				{ is: 'moor', lies: 180 },
				{ is: 'moor', lies: 270 }
			]
		},
		picture: { ...PICTURE, saturation: 0.8 },
		cliff: rocks.mossyRock
	},
	/** I: the storm goes out with the dawn: a grey-green sea, a bright slit under the clouds, orange lamps */
	drowned: {
		...always,
		music: ['causeway-calm'],
		sky: [0.5, 0.6, 0.62],
		light: {
			ambient: 0.92,
			ambientColor: [0.52, 0.74, 0.86],
			ground: [0.44, 0.46, 0.46],
			sun: 0.62,
			sunColor: [1, 0.82, 0.62],
			sunAround: 285,
			sunUp: 28
		},
		fog: { color: [0.58, 0.67, 0.68], start: 14, end: 420 },
		wind: { around: 100, strength: 0.75, gusts: 0.6 },
		weather: { kind: 'rain', amount: 0.8 },
		...water([0.26, 0.36, 0.34], [0.05, 0.115, 0.135], HEAVY),
		horizon: {
			sky: { high: [0.3, 0.38, 0.44], low: [0.78, 0.8, 0.72], glow: [1, 0.82, 0.56] },
			clouds: { cover: 0.95, lit: [0.8, 0.8, 0.76], shade: [0.36, 0.43, 0.5] },
			sea: 1,
			land: [
				{ is: 'coast', lies: 180 },
				{ is: 'coast', lies: 255 },
				{ is: 'grassland', lies: 20 }
			]
		},
		picture: { ...PICTURE, saturation: 1.04 },
		cliff: rocks.chalk
	},
	/** II: evening gold, going over into the blue of night (`harborNight`) */
	harbor: {
		...always,
		music: ['harbor-calm'],
		sky: [0.86, 0.66, 0.5],
		light: {
			ambient: 0.98,
			ambientColor: [0.68, 0.64, 0.9],
			ground: [0.56, 0.45, 0.46],
			sun: 1.35,
			sunColor: [1, 0.72, 0.42],
			sunAround: 290,
			sunUp: 20
		},
		fog: { color: [0.92, 0.74, 0.62], start: 30, end: 800 },
		wind: { around: 80, strength: 0.3, gusts: 0.3 },
		...water([0.24, 0.38, 0.37], [0.055, 0.12, 0.145], { ...CALM, height: 0.5, foam: 0.42 }),
		horizon: {
			sky: { high: [0.28, 0.36, 0.64], low: [0.96, 0.72, 0.52], glow: [1, 0.66, 0.32] },
			clouds: { cover: 0.35, lit: [1, 0.8, 0.6], shade: [0.62, 0.46, 0.62] },
			sea: 1,
			land: [
				{ is: 'coast', lies: 180 },
				{ is: 'grassland', lies: 0 }
			]
		},
		picture: PICTURE,
		cliff: quay
	},
	/** II, as the sun goes under: rose and violet, the first stars */
	harborDusk: {
		...always,
		music: ['harbor-calm'],
		sky: [0.44, 0.38, 0.56],
		light: {
			ambient: 1,
			ambientColor: [0.6, 0.56, 0.96],
			ground: [0.46, 0.36, 0.5],
			sun: 0.95,
			sunColor: [1, 0.6, 0.5],
			sunAround: 290,
			sunUp: 20
		},
		fog: { color: [0.62, 0.48, 0.64], start: 30, end: 760 },
		wind: { around: 80, strength: 0.28, gusts: 0.3 },
		...water([0.22, 0.33, 0.34], [0.055, 0.1, 0.135], { ...CALM, height: 0.5, foam: 0.42 }),
		horizon: {
			sky: { high: [0.15, 0.2, 0.46], low: [0.8, 0.5, 0.56], glow: [1, 0.5, 0.36] },
			clouds: { cover: 0.32, lit: [0.96, 0.6, 0.6], shade: [0.4, 0.32, 0.56] },
			stars: 0.4,
			sea: 1,
			land: [
				{ is: 'coast', lies: 180 },
				{ is: 'grassland', lies: 0 }
			]
		},
		lamps: { brightness: 1.2, from: 0, full: 0 },
		picture: { ...PICTURE, bloom: 0.32, bloomThreshold: 0.86 },
		cliff: quay
	},
	/** II, once the sun is down: `world.setEnvironment(environments.harborNight, { over: … })` */
	harborNight: {
		...always,
		music: ['harbor-calm'],
		sky: [0.16, 0.24, 0.44],
		light: {
			ambient: 0.98,
			ambientColor: [0.46, 0.58, 0.95],
			ground: [0.3, 0.32, 0.5],
			sun: 0.6,
			sunColor: [0.7, 0.82, 1],
			sunAround: 290,
			sunUp: 34
		},
		fog: { color: [0.26, 0.36, 0.58], start: 30, end: 700 },
		wind: { around: 80, strength: 0.25, gusts: 0.3 },
		...water([0.13, 0.25, 0.32], [0.03, 0.08, 0.14], { ...CALM, height: 0.6, foam: 0.5, crest: [0.12, 0.25, 0.3] }),
		horizon: {
			sky: { high: [0.07, 0.12, 0.3], low: [0.3, 0.42, 0.64], glow: [0.6, 0.72, 0.95] },
			clouds: { cover: 0.3, lit: [0.5, 0.6, 0.82], shade: [0.18, 0.24, 0.42] },
			stars: 1,
			moon: true,
			sea: 1,
			land: [
				{ is: 'coast', lies: 180 },
				{ is: 'grassland', lies: 0 }
			]
		},
		lamps: { brightness: 1.4, from: 0, full: 0 },
		picture: { ...PICTURE, bloom: 0.4, bloomThreshold: 0.8 },
		cliff: quay
	},
	/** III: noon in the high wind, cloud shadows running over yellow grass */
	windsteads: {
		...always,
		music: ['stones-calm'],
		sky: [0.5, 0.7, 0.92],
		light: {
			ambient: 1.05,
			// (hardly blue: on pale ash the shadows would lie like puddles)
			ambientColor: [0.86, 0.87, 0.93],
			ground: [0.58, 0.5, 0.36],
			sun: 1.35,
			sunColor: [1, 0.93, 0.76],
			sunAround: 215,
			sunUp: 52
		},
		fog: { color: [0.8, 0.86, 0.9], start: 40, end: 1100 },
		wind: { around: 90, strength: 0.85, gusts: 0.7 },
		cloudLayer: { height: 46, scale: 42, cover: 0.5, opacity: 0, shadows: 0.46 },
		// a river of the grassland, brown and green from the earth it carries
		...water([0.3, 0.36, 0.27], [0.08, 0.15, 0.15], INLAND),
		horizon: {
			sky: { high: [0.18, 0.42, 0.8], low: [0.76, 0.86, 0.92], glow: [1, 0.95, 0.8] },
			clouds: { cover: 0.55, lit: [1, 0.99, 0.95], shade: [0.6, 0.69, 0.84] },
			surf: 0,
			land: 'grassland'
		},
		picture: PICTURE,
		cliff: rocks.brownStrata
	},
	/** IV: violet night under the trees: dark in mood and clear to see, mist in the hollows, lamps of green and rose */
	mothwood: {
		...always,
		music: ['tithe-calm'],
		sky: [0.3, 0.28, 0.5],
		light: {
			ambient: 1.05,
			ambientColor: [0.58, 0.56, 0.98],
			ground: [0.36, 0.34, 0.56],
			sun: 0.72,
			sunColor: [0.78, 0.86, 1],
			sunAround: 230,
			sunUp: 48
		},
		fog: { color: [0.4, 0.4, 0.68], start: 14, end: 330 },
		mist: { ground: { base: 0, top: 4.5, density: 0.1, color: [0.52, 0.55, 0.82] } },
		wind: { around: 40, strength: 0.18, gusts: 0.3 },
		...water([0.17, 0.26, 0.29], [0.05, 0.075, 0.13], { ...INLAND, rough: 0.2, clear: 0.35 }),
		horizon: {
			sky: { high: [0.13, 0.11, 0.32], low: [0.46, 0.42, 0.72], glow: [0.72, 0.74, 1] },
			clouds: { cover: 0.4, lit: [0.64, 0.6, 0.88], shade: [0.27, 0.24, 0.48] },
			stars: 1,
			moon: true,
			surf: 0.12,
			land: 'mothwood'
		},
		lamps: { brightness: 1.5, from: 0, full: 0 },
		picture: { ...PICTURE, bloom: 0.45, bloomThreshold: 0.75 },
		cliff: rocks.mossyRock
	},
	/** V: snow and ash on the kiln mountains, the furnace's red under the clouds */
	coldmountain: {
		...always,
		music: ['mountain-calm'],
		sky: [0.6, 0.62, 0.74],
		light: {
			ambient: 1,
			ambientColor: [0.68, 0.74, 0.98],
			ground: [0.56, 0.44, 0.46],
			sun: 1.05,
			sunColor: [1, 0.76, 0.58],
			sunAround: 235,
			sunUp: 30
		},
		fog: { color: [0.72, 0.68, 0.76], start: 20, end: 620 },
		wind: { around: 140, strength: 0.5, gusts: 0.6 },
		// (small flakes: one near the lens is as big as a head)
		weather: { kind: 'snow', amount: 0.65, size: 0.5 },
		...water([0.4, 0.54, 0.6], [0.1, 0.2, 0.28], { ...INLAND, rough: 0.28 }),
		horizon: {
			sky: { high: [0.33, 0.35, 0.54], low: [0.82, 0.68, 0.66], glow: [1, 0.55, 0.32] },
			clouds: { cover: 0.7, lit: [0.94, 0.74, 0.66], shade: [0.42, 0.4, 0.56] },
			land: 'mountains'
		},
		picture: { ...PICTURE, bloom: 0.35, bloomThreshold: 0.85 },
		cliff: rocks.snowRock
	}
} satisfies Record<string, MapEnvironment>
