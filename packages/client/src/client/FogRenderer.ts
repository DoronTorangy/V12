import type { FogSettings } from '@v12-engine/engine'
import type { MapEnvironment } from '@v12-engine/engine'

/** Brightness of the three fog states */
const UNEXPLORED = 0.0

const EXPLORED = 0.42

/**
 * How bright the fog of war is drawn, 0..1: what was seen once, and what never was
 *
 * @beta
 */
export interface FogBrightness {
	/** How bright cells seen once are drawn, 0..1; 0.42 when left out */
	explored?: number
	/** How bright cells never seen are drawn, 0..1; 0 when left out */
	unexplored?: number
}

/**
 * What lies beyond the part of the map play happens in (`GameMap.bounds`), as the fog draws it (`FogRenderer.setBeyond`):
 * as dim as explored ground, seen or not, and fading from there towards the map's edges into a colour, black or the
 * mist's (`beyondOf`)
 *
 * @beta
 */
export interface FogBeyond {
	/** The part of the map play happens in, in cells */
	bounds: { x: number; z: number; width: number; depth: number }
	/** The map's size in cells: where the fade ends */
	width: number
	/** The map's depth in cells, along z: where the fade ends */
	depth: number
	/** What it fades into at the map's edge */
	color: readonly [number, number, number]
	/** How bright it is drawn where it starts, 0..1: as explored ground (0.42) when left out */
	brightness?: number
	/**
	 * How many cells before the map's edge the fade starts: all the way from the bounds when left out (or longer than the
	 * margin), so that it darkens slowly across it
	 */
	fade?: number
}

/**
 * The fog's brightness as the rules have it (`FogSettings`): explored ground as black as never seen where nothing is kept
 * (`explored: 'nothing'`), never seen as dim as explored (`mask: 'dim'`); the client's own else. A game's view
 * (`GameView.world.fog`) is laid over it
 *
 * @beta
 */
export function fogBrightnessOf(rules: Pick<FogSettings, 'explored' | 'mask'> | undefined): Required<FogBrightness> {
	const explored = rules?.explored === 'nothing' ? UNEXPLORED : EXPLORED
	return { explored, unexplored: rules?.mask === 'dim' ? EXPLORED : UNEXPLORED }
}

/**
 * What the fog draws beyond the bounds of play (`FogBeyond`) of a map's size, bounds and look (`MapEnvironment.beyond`):
 * nothing where it has no bounds. It fades into the colour the map says, else the mist's where it has mist (its ground
 * mist's, its fog's, its sky's: as the mist is coloured), else black
 *
 * @beta
 */
export function beyondOf(
	terrain: { width: number; depth: number; bounds?: FogBeyond['bounds'] },
	environment: MapEnvironment | undefined
): FogBeyond | undefined {
	const { bounds, width, depth } = terrain
	if (!bounds) return undefined
	const look = environment?.beyond
	const mist = environment?.mist && (environment.mist.ground?.color ?? environment.fog?.color ?? environment.sky)
	return {
		bounds,
		width,
		depth,
		color: look?.color ?? mist ?? [0, 0, 0],
		...(look?.brightness !== undefined && { brightness: look.brightness }),
		...(look?.fade !== undefined && { fade: look.fade })
	}
}
