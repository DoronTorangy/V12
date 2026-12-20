/**
 * The two skies of the Paladin's arena: the overcast dusk it is fought in, mist in the hollows, and the clear day that
 * breaks over it for a few seconds as he rises (Guardian Protector, `./feats.ts`). What one has the other says too,
 * so that easing from one to the other changes all of it
 */
import type { MapEnvironment } from '@v12-engine/engine'

/** Overcast dusk: a warm sun low over the party's shoulder, a clouded sky, a little ground mist, a cool grade */
export const DUSK: Partial<MapEnvironment> = {
	sky: [0.42, 0.4, 0.46],
	light: { sunUp: 28, sunAround: 25, sunColor: [1, 0.76, 0.55], sun: 1.25, ambient: 0.62, ambientColor: [0.7, 0.7, 0.85] },
	clouds: { cover: 0.75, color: [0.75, 0.68, 0.7] },
	fog: { start: 60, end: 190, color: [0.5, 0.48, 0.55] },
	mist: { ground: { base: 0, top: 1.4, density: 0.14, color: [0.72, 0.72, 0.8] } },
	wind: { around: 210, strength: 0.45, gusts: 0.5 },
	picture: {
		tone: 'aces',
		exposure: 1.12,
		contrast: 1.1,
		saturation: 0.92,
		tint: [0.92, 0.95, 1.06],
		tintAmount: 0.35,
		bloom: 0.45,
		bloomThreshold: 0.7,
		vignette: 0.35,
		sharpen: 0.2,
		occlusion: 0.6
	}
}

/** Clear day, as the Paladin rises: high bright sun, no cloud to speak of, the mist burnt off, a warm grade */
export const DAY: Partial<MapEnvironment> = {
	sky: [0.55, 0.72, 0.95],
	light: { sunUp: 58, sunAround: 25, sunColor: [1, 0.96, 0.86], sun: 1.35, ambient: 0.62, ambientColor: [0.82, 0.86, 0.95] },
	clouds: { cover: 0.12, color: [1, 1, 1] },
	fog: { start: 90, end: 260, color: [0.72, 0.8, 0.92] },
	mist: { ground: { base: 0, top: 0.4, density: 0, color: [0.9, 0.9, 0.95] } },
	wind: { around: 210, strength: 0.25, gusts: 0.2 },
	picture: {
		tone: 'aces',
		exposure: 1.15,
		contrast: 1.05,
		saturation: 1.1,
		tint: [1.08, 1.02, 0.92],
		tintAmount: 0.3,
		bloom: 0.9,
		bloomThreshold: 0.55,
		vignette: 0.15,
		sharpen: 0.2,
		occlusion: 0.6
	}
}

/** The skies by name, as the rules ask for them (`paladinSky`) */
export const SKIES = { dusk: DUSK, day: DAY } as const
export type SkyName = keyof typeof SKIES
