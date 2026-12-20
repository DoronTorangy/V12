import type { MapEnvironment } from '@v12-engine/engine'

/**
 * The Lowmarch's skies (`assets.md` §3): a map's environment by name, which the map editor's Look panel puts on a map
 * (Preset), a map script sets (`editor.look`), and the rules change to (`world.setEnvironment(environments['reach-storm'],
 * { over: 20 })`). The sea is grey-green here; each sets the water's colour
 */

/** The Reach's water: grey-green, the shallows paler */
const REACH_WATER = {
	shallow: [0.42, 0.52, 0.48] as [number, number, number],
	deep: [0.16, 0.24, 0.24] as [number, number, number],
	opacity: 0.85,
	shore: 0.6
}

export const environments: Record<string, MapEnvironment> = {
	/** Dawn on the Reach: low gold sun, ground mist on the flats */
	'reach-dawn': {
		sky: [0.72, 0.66, 0.6],
		clouds: { cover: 0.35, color: [1, 0.86, 0.72] },
		light: { sunUp: 14, sunAround: 95, sunColor: [1, 0.78, 0.55], sun: 0.9, ambient: 0.5, ambientColor: [0.75, 0.75, 0.85] },
		fog: { start: 70, end: 220, color: [0.78, 0.74, 0.7] },
		mist: { ground: { base: 0, top: 1.6, density: 0.3 } },
		wind: { around: 60, strength: 0.3 },
		water: REACH_WATER
	},
	/** Noon on the Reach: a high pale sun, wind off the sea */
	'reach-noon': {
		sky: [0.62, 0.72, 0.8],
		clouds: { cover: 0.3, color: [1, 1, 1] },
		light: { sunUp: 58, sunAround: 160, sunColor: [1, 0.97, 0.9], sun: 1.05, ambient: 0.55 },
		fog: { start: 110, end: 300 },
		wind: { around: 70, strength: 0.5, gusts: 0.3 },
		water: REACH_WATER
	},
	/** The night storm of I.1, and I.6's winter sleet with weather of its own: dark, wind, rain */
	'reach-storm': {
		sky: [0.2, 0.22, 0.26],
		clouds: { cover: 0.95, color: [0.4, 0.42, 0.46] },
		cloudLayer: { height: 18, cover: 0.8, opacity: 0.6, shadows: 0.5 },
		light: { sunUp: 30, sunAround: 200, sun: 0.45, ambient: 0.4, ambientColor: [0.55, 0.6, 0.7] },
		wind: { around: 70, strength: 0.9, gusts: 0.7 },
		weather: { kind: 'rain', amount: 0.9, splashes: 0.6 },
		fog: { start: 35, end: 130, color: [0.25, 0.27, 0.3] },
		water: { ...REACH_WATER, deep: [0.1, 0.15, 0.16], flow: 1.4 }
	},
	/** Evening over the Harrow Hills: warm and long */
	/** Dusk on the Reach: the sun down past the Caul, the sea gone violet, the lanterns' hour (the menus' living scene) */
	'reach-dusk': {
		sky: [0.5, 0.42, 0.46],
		clouds: { cover: 0.45, color: [1, 0.7, 0.55] },
		light: { sunUp: 7, sunAround: 250, sunColor: [1, 0.58, 0.36], sun: 0.85, ambient: 0.45, ambientColor: [0.62, 0.58, 0.78] },
		fog: { start: 60, end: 200, color: [0.52, 0.44, 0.48] },
		mist: { ground: { base: 0, top: 1.2, density: 0.2 } },
		wind: { around: 70, strength: 0.35 },
		water: REACH_WATER
	},
	'hills-evening': {
		sky: [0.62, 0.5, 0.48],
		clouds: { cover: 0.4, color: [1, 0.78, 0.62] },
		light: { sunUp: 10, sunAround: 260, sunColor: [1, 0.64, 0.42], sun: 0.95, ambient: 0.48, ambientColor: [0.78, 0.68, 0.8] },
		fog: { start: 70, end: 240, color: [0.6, 0.5, 0.5] },
		water: REACH_WATER
	},
	/**
	 * The Beacon Tor in its first snow (II.6's moot, `book-two.md` §11): a low cold sun, snow drifting on the wind off the
	 * heights, mist lying in the hollows below the camps, the land past the play area going off into it
	 */
	'tor-snow': {
		sky: [0.64, 0.68, 0.76],
		clouds: { cover: 0.55, color: [0.96, 0.92, 0.9] },
		light: { sunUp: 20, sunAround: 235, sunColor: [1, 0.84, 0.68], sun: 0.95, ambient: 0.55, ambientColor: [0.7, 0.76, 0.92] },
		fog: { start: 90, end: 280, color: [0.72, 0.76, 0.84] },
		mist: { ground: { base: 0, top: 4, density: 0.3, color: [0.84, 0.87, 0.93] } },
		wind: { around: 300, strength: 0.6, gusts: 0.5 },
		weather: { kind: 'snow', amount: 0.3 },
		water: { ...REACH_WATER, shallow: [0.48, 0.58, 0.62], deep: [0.18, 0.26, 0.3] }
	},
	/** Night by the Tor, and I.5's night raid on the Reach: moonlight, the fires the light */
	'tor-night': {
		sky: [0.06, 0.07, 0.12],
		clouds: { cover: 0.3, color: [0.25, 0.27, 0.35] },
		light: { sunUp: 35, sunAround: 220, sunColor: [0.55, 0.62, 0.85], sun: 0.3, ambient: 0.28, ambientColor: [0.35, 0.4, 0.6] },
		fog: { start: 40, end: 150, color: [0.06, 0.07, 0.11] },
		mist: { ground: { base: 0, top: 1.2, density: 0.2 } },
		water: { ...REACH_WATER, shallow: [0.18, 0.22, 0.26], deep: [0.05, 0.08, 0.1] }
	}
}

/** I.6's winter: the storm with sleet, and frost-white light */
export const reachSleet: MapEnvironment = {
	...environments['reach-storm'],
	weather: { kind: 'sleet', amount: 0.8, splashes: 0.3 },
	light: { sunUp: 25, sunAround: 200, sun: 0.4, ambient: 0.45, ambientColor: [0.7, 0.75, 0.85] }
}
environments['reach-sleet'] = reachSleet
