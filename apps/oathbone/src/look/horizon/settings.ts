/** What a place's environment says of its sky and of the land past its map's edge (`MapEnvironment.horizon`) */
import type { WaterLook } from '@v12-engine/client'
import '@v12-engine/engine'

/** Red, green and blue, 0..1 */
export type Rgb = [number, number, number]

/** What a country is like where it goes on to the horizon */
export type FarLand = 'sea' | 'moor' | 'coast' | 'grassland' | 'wood' | 'mothwood' | 'mountains'

export interface Horizon {
	/** The sky's colours: overhead, at the horizon, and round the sun where it is low */
	sky: { high: Rgb; low: Rgb; glow: Rgb }
	/** The clouds: how much of the sky they cover (0..1), their lit side and their shaded side */
	clouds: { cover: number; lit: Rgb; shade: Rgb }
	/** How strong the shafts of light are where one looks towards the sun: 0.35 when left out */
	shafts?: number
	/** How much of the stars is seen, 0..1: none when left out */
	stars?: number
	/** What stands where the light comes from is the moon */
	moon?: boolean
	/** How high the sea stands past the map, by the map's own heights: no sea when left out */
	sea?: number
	/** How strong the surf is that rolls in to its shores, 0..1: 0.7 when left out. Rivers have none */
	surf?: number
	/**
	 * What lies past the edge. One word for all round, or each country with where it lies: degrees from the top of the
	 * play camera's screen, clockwise (90 is to its right)
	 */
	land: FarLand | { is: FarLand; lies: number }[]
}

/** How a place's water moves and looks (`seaShader.ts`): every number eases with its environment */
export interface Sea {
	/** The open sea's waves from trough to crest, in cells: 0.25 is a calm, 2 a storm */
	height?: number
	/** From one crest to the next of its longest waves, in cells */
	length?: number
	/** How sharp its crests are, 0..1 */
	sharp?: number
	/** How much of it is white: born on the crests, drawn out by the wind, 0..1 */
	foam?: number
	/** How rough its small waves are, 0 (a mirror) to 1.5 */
	rough?: number
	/** How far one sees into it, 0..1 */
	clear?: number
	/** What light through a crest is like */
	crest?: Rgb
	/** How fast it goes: 1 as water does where a cell is a metre */
	speed?: number
	/** What its pools and ditches are like, where no sea reaches them: a marsh's black. As the rest when left out */
	pools?: Rgb
	/** How dead it is, 0..1: black, thick and slow, with no sky in it. Where the land has died it is so by itself */
	dead?: number
}

/** The sea where a place says nothing of it */
export const SEA: Required<Omit<Sea, 'pools'>> = {
	height: 0.4,
	length: 15,
	sharp: 0.75,
	foam: 0.35,
	rough: 0.7,
	clear: 0.5,
	crest: [0.2, 0.46, 0.44],
	speed: 1,
	dead: 0
}

declare module '@v12-engine/engine' {
	interface MapEnvironment {
		/** The game's own sky and far land (`look/horizon`): a clear day over grassland when left out */
		horizon?: Horizon
		/** How its water moves (`Sea`), besides its colours (`water.shallow`, `.deep`) */
		seas?: Sea
	}
}

export const CLEAR_DAY: Horizon = {
	sky: { high: [0.2, 0.42, 0.78], low: [0.72, 0.83, 0.92], glow: [1, 0.93, 0.78] },
	clouds: { cover: 0.45, lit: [1, 0.98, 0.94], shade: [0.62, 0.7, 0.84] },
	land: 'grassland'
}

/** What an environment says of the engine's water for this one to be seen in its place */
export const unseenWater: Pick<WaterLook, 'opacity' | 'shore' | 'waves'> = { opacity: 0, shore: 1000, waves: { on: false } }
