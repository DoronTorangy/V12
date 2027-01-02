/**
 * The ground of the Tithefield, by where it lies: each half has a road, a verge, a jungle and a bank of its own. Of the campaign's pictures, each made
 * calm (little contrast) and given its half's colour: what is walked on is light, what is not is deep
 */
import type { LandTile } from '../game/tiles'

type Rgb = [number, number, number]
export interface Ground {
	id: string
	name: string
	/** The campaign's picture it is drawn with (`look/ground.ts`) */
	of: LandTile
	/** How much of the picture's own light and dark is taken out of it, 0 to 1 */
	calm: number
	/** What it is made to be on the whole: near, from far away and on the small map */
	color: Rgb
	/** How many cells its picture is across: the picture's own when left out */
	scale?: number
	/** One goes slower on it: the jungle */
	slow?: true
}
export const LAND = [
	{ id: 'rc.road', name: 'Worn road', of: 'path', calm: 0.5, color: [0.68, 0.55, 0.38], scale: 9 },
	{ id: 'rc.meadow', name: 'Trodden meadow', of: 'meadow', calm: 0.35, color: [0.44, 0.52, 0.22], scale: 10 },
	{ id: 'rc.glade', name: 'Jungle floor', of: 'stubble', calm: 0.4, color: [0.5, 0.54, 0.29], scale: 9, slow: true },
	{ id: 'rc.bank', name: 'Wild bank', of: 'lushGrass', calm: 0.3, color: [0.19, 0.35, 0.17], scale: 7 },
	{ id: 'rc.ashroad', name: 'Ash road', of: 'ash', calm: 0.4, color: [0.63, 0.6, 0.63], scale: 9 },
	{ id: 'rc.dust', name: 'Dead meadow', of: 'ash', calm: 0.3, color: [0.47, 0.45, 0.51], scale: 8 },
	{ id: 'rc.blight', name: 'Blighted floor', of: 'ash', calm: 0.2, color: [0.42, 0.39, 0.45], scale: 7, slow: true },
	{ id: 'rc.husk', name: 'Dead bank', of: 'cinder', calm: 0.3, color: [0.32, 0.3, 0.37], scale: 7 },
	{ id: 'rc.bed', name: 'River bed', of: 'wetSand', calm: 0.3, color: [0.5, 0.48, 0.4], scale: 7 },
	{ id: 'rc.water', name: 'River bed under water', of: 'wetSand', calm: 0.3, color: [0.36, 0.5, 0.5], scale: 7 },
	{ id: 'rc.rim', name: 'Bare rock', of: 'scree', calm: 0.3, color: [0.4, 0.39, 0.42], scale: 8 },
	{ id: 'rc.stones', name: 'River stones', of: 'shingle', calm: 0.35, color: [0.52, 0.54, 0.54], scale: 5 },
	{ id: 'rc.yard', name: 'Yard', of: 'path', calm: 0.72, color: [0.66, 0.58, 0.43], scale: 16 },
	{ id: 'rc.coldyard', name: 'Cold yard', of: 'ash', calm: 0.7, color: [0.52, 0.51, 0.6], scale: 16 },
	{ id: 'rc.flags', name: 'Worn flags', of: 'saltFlags', calm: 0.78, color: [0.69, 0.63, 0.5], scale: 12 },
	{ id: 'rc.coldflags', name: 'Cold flags', of: 'saltFlags', calm: 0.78, color: [0.56, 0.56, 0.66], scale: 12 },
	{ id: 'rc.wreckbed', name: 'The drowned bowl', of: 'seaSand', calm: 0.4, color: [0.36, 0.48, 0.44], scale: 11 },
	{ id: 'rc.kingbed', name: 'The buried bowl', of: 'scree', calm: 0.35, color: [0.33, 0.28, 0.4], scale: 8 }
] as const satisfies readonly Ground[]
export type GroundTile = (typeof LAND)[number]['id']
