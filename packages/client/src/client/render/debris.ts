import type { ShapeKind } from '#client/client/looks'
import type { Rgb } from '#client/client/render/kit'
import { fracture } from '../fracture'

/**
 * Debris: what breaks apart on the screen, its pieces flying and tumbling with physics (Havok) and settling on the
 * ground. Only the screen's: physics does not come out the same on every machine, so it never decides anything in
 * the game. Whatever is hit there, who stands where, is the simulation's, with its radii and its navmesh
 */

/**
 * A kind of piece something breaks into: its shape, its size, its colour, and how many of it
 *
 * @beta
 */
export interface DebrisPiece {
	/** The shape of the piece, a `ShapeKind` (a box, a ball, ...) */
	shape: ShapeKind
	/** Width, height and depth */
	size: [number, number, number]
	/** The colour of the piece, 0 to 1 per channel */
	color: Rgb
	/** 1 when left out */
	count?: number
}

/** A piece on its way: where it starts, how fast it goes and turns */
export interface Flying {
	piece: DebrisPiece
	at: { x: number; y: number; z: number }
	velocity: { x: number; y: number; z: number }
	spin: { x: number; y: number; z: number }
}

/** Pieces at most, of every burst together, as the quality has it when nothing says: the oldest go first */
export const MOST_PIECES = 240

export { fracture }
