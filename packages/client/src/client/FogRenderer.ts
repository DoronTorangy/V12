import type { FogSettings } from '@v12-engine/engine'
import type { MapEnvironment } from '@v12-engine/engine'

/** Brightness of the three fog states */
const UNEXPLORED = 0.0

const EXPLORED = 0.42

/**
 * The dark over ground never seen (`FogBrightness.shroud`): nothing that stands or glows there is drawn, and ground seen once has lost
 * its colours
 *
 * @beta
 */
export interface FogShroud {
	/** How much of its colours ground seen once, and not now, has lost, 0..1 (0.7) */
	drain?: number
	/** How ragged the edge of what is seen is, 0..1 (0.5): 0 for an even one. How wide it is, `FogBrightness.softness` says */
	ragged?: number
	/**
	 * How bright the murk over ground never seen is at its brightest, 0..1 as the eye sees it (0.1): very dark and slowly on the move, so that
	 * the dark is no hole in the picture. 0 for plain black
	 */
	murk?: number
}

/**
 * How the fog of war is drawn (`GameView.world.fog`): how bright, 0..1, what was seen once and what never was; how soft
 * its edges are and how fast it opens and closes; the dark over what was never seen
 *
 * @beta
 */
export interface FogBrightness {
	/** How bright cells seen once are drawn, 0..1; 0.42 when left out */
	explored?: number
	/** How bright cells never seen are drawn, 0..1; 0 when left out */
	unexplored?: number
	/** How far its edges are softened, in cells, 1 to 6; 1 when left out */
	softness?: number
	/** Seconds it takes to open where something comes into sight; 0.15 when left out */
	open?: number
	/** Seconds it takes to close behind what is no longer seen; 0.15 when left out */
	close?: number
	/**
	 * Ground never seen gives nothing away, as said or as it comes (`true`): nothing glows in it or sticks up out of it (trees and scenery
	 * are drawn once their ground is uncovered), and ground seen once is drained of colour. Left out, the ground is only drawn as dim as
	 * `unexplored` and `explored` say
	 */
	shroud?: FogShroud | boolean
	/** A film (a cinematic with its bars) shows the land as if all of it were seen, and nothing of it after; no when left out */
	liftedInFilms?: boolean
}

/** The fog with its shroud as it is drawn at a moment, for the minimap to draw it alike @internal */
export interface FogDrawn {
	/** How bright each cell is drawn, a byte a cell, row by row from z 0 */
	bytes: Uint8Array
	/** Another number once it looks another way */
	moved: number
	explored: number
	unexplored: number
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
	/** What it fades into at the map's edge: nothing, and it goes on as it is, when left out */
	color?: readonly [number, number, number]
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
export function fogBrightnessOf(rules: Pick<FogSettings, 'explored' | 'mask'> | undefined): Required<Pick<FogBrightness, 'explored' | 'unexplored'>> {
	const explored = rules?.explored === 'nothing' ? UNEXPLORED : EXPLORED
	return { explored, unexplored: rules?.mask === 'dim' ? EXPLORED : UNEXPLORED }
}

/**
 * What the fog draws beyond the bounds of play (`FogBeyond`) of a map's size, bounds and look (`MapEnvironment.beyond`):
 * nothing where it has no bounds. It fades into the colour the map says, else the mist's where it has mist (its ground
 * mist's, its fog's, its sky's: as the mist is coloured), else black; into nothing where the map's colour is `false`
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
		...(look?.color !== false && { color: look?.color ?? mist ?? [0, 0, 0] }),
		...(look?.brightness !== undefined && { brightness: look.brightness }),
		...(look?.fade !== undefined && { fade: look.fade })
	}
}
