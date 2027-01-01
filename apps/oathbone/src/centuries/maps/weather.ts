/** The Tithefield's day and its night: a low cold sun in torn cloud over wet fields, then a high moon. Light first falls on whoever fights */
import type { MapEnvironment } from '@v12-engine/engine'
import '@v12-engine/client'
import { rocks } from '../../look/ground'
import { type Horizon, type Sea, unseenWater } from '../../look/horizon/settings'

/** What the river has of waves: hardly any, and it is more mud than water */
const RIVER: Sea = { height: 0.3, length: 9, sharp: 0.1, foam: 0, rough: 0.35, clear: 0.3, crest: [0.12, 0.2, 0.19], pools: [0.06, 0.1, 0.1] }

/** What changes as night falls, and back (`look/land.ts` eases from one into the other; the light itself goes by the hour) */
export type Hour = Required<Pick<MapEnvironment, 'sky' | 'fog'>> & { horizon: Horizon }
export const DAYLIGHT: Hour = {
	sky: [0.46, 0.53, 0.6],
	fog: { color: [0.5, 0.54, 0.58], start: 46, end: 260 },
	horizon: {
		sky: { high: [0.32, 0.41, 0.53], low: [0.72, 0.72, 0.7], glow: [1, 0.78, 0.52] },
		clouds: { cover: 0.8, lit: [0.88, 0.84, 0.78], shade: [0.36, 0.41, 0.49] },
		surf: 0,
		land: 'moor'
	}
}
export const NIGHT: Hour = {
	sky: [0.13, 0.17, 0.27],
	fog: { color: [0.1, 0.13, 0.2], start: 40, end: 220 },
	horizon: {
		sky: { high: [0.05, 0.07, 0.13], low: [0.17, 0.21, 0.31], glow: [0.44, 0.53, 0.72] },
		clouds: { cover: 0.7, lit: [0.25, 0.3, 0.42], shade: [0.05, 0.06, 0.1] },
		stars: 0.6,
		moon: true,
		surf: 0,
		land: 'moor'
	}
}

export const weather: MapEnvironment = {
	...DAYLIGHT,
	music: ['stones-calm'],
	// past the bounds the land goes on as it is, a little in the shade
	beyond: { color: false, brightness: 0.85 },
	light: {
		ambient: 1.45,
		ambientColor: [0.78, 0.81, 0.92],
		ground: [0.45, 0.43, 0.42],
		sun: 3.5,
		sunColor: [1, 0.85, 0.64],
		sunAround: 318,
		sunUp: 44,
		glow: [1, 0.56, 0.36],
		// (dark enough that a lantern is a place, and nobody on a lane is ever lost)
		night: { ambient: 0.78, ambientColor: [0.36, 0.5, 1], ground: [0.14, 0.18, 0.34], sun: 1.5, sunColor: [0.4, 0.6, 1] }
	},
	wind: { around: 70, strength: 0.5, gusts: 0.6 },
	cloudLayer: { height: 46, scale: 46, cover: 0.42, opacity: 0, shadows: 0.22 },
	water: { ...unseenWater, shallow: [0.13, 0.18, 0.18], deep: [0.05, 0.08, 0.09] },
	seas: RIVER,
	lamps: { brightness: 1.3 },
	picture: {
		tone: 'neutral',
		exposure: 1.35,
		contrast: 1.08,
		saturation: 0.94,
		bloom: 0.28,
		bloomThreshold: 0.9,
		vignette: 0.14,
		occlusion: 0.5,
		night: { saturation: 0.86, contrast: 1.06, bloom: 0.45, bloomThreshold: 0.75, vignette: 0.24 }
	},
	cliff: { ...rocks.mossyRock, adjust: { tint: [0.74, 0.66, 0.7] } }
}
