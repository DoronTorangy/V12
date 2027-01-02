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
	{ id: 'rc.road', name: 'Worn road', of: 'path', calm: 0.5, color: [0.56, 0.49, 0.37], scale: 9 },
	{ id: 'rc.meadow', name: 'Trodden meadow', of: 'meadow', calm: 0.4, color: [0.315, 0.43, 0.24], scale: 10 },
	{ id: 'rc.glade', name: 'Jungle floor', of: 'meadow', calm: 0.45, color: [0.3, 0.415, 0.235], scale: 9, slow: true },
	{ id: 'rc.trail', name: 'Jungle path', of: 'path', calm: 0.5, color: [0.5, 0.435, 0.32], scale: 8, slow: true },
	{ id: 'rc.track', name: 'Broken flags', of: 'saltFlags', calm: 0.55, color: [0.57, 0.53, 0.43], scale: 10 },
	{ id: 'rc.bank', name: 'Wild bank', of: 'lushGrass', calm: 0.3, color: [0.22, 0.35, 0.2], scale: 7 },
	{ id: 'rc.ashroad', name: 'Ash road', of: 'ash', calm: 0.4, color: [0.56, 0.48, 0.44], scale: 9 },
	{ id: 'rc.dust', name: 'Dead meadow', of: 'poorGrass', calm: 0.4, color: [0.4, 0.37, 0.38], scale: 9 },
	{ id: 'rc.blight', name: 'Blighted floor', of: 'poorGrass', calm: 0.45, color: [0.37, 0.34, 0.39], scale: 8, slow: true },
	{ id: 'rc.ashtrail', name: 'Dead path', of: 'path', calm: 0.55, color: [0.53, 0.44, 0.38], scale: 8, slow: true },
	{ id: 'rc.ashtrack', name: 'Broken cold flags', of: 'saltFlags', calm: 0.55, color: [0.53, 0.49, 0.48], scale: 10 },
	{ id: 'rc.husk', name: 'Dead bank', of: 'cinder', calm: 0.3, color: [0.29, 0.27, 0.32], scale: 7 },
	{ id: 'rc.lava', name: 'Land on fire below', of: 'warmBasalt', calm: 0, color: [0.4, 0.22, 0.16], scale: 8 },
	{ id: 'rc.bed', name: 'River bed', of: 'wetSand', calm: 0.3, color: [0.47, 0.45, 0.35], scale: 7 },
	{ id: 'rc.water', name: 'River bed under water', of: 'wetSand', calm: 0.3, color: [0.24, 0.42, 0.42], scale: 7 },
	{ id: 'rc.rim', name: 'Bare rock', of: 'scree', calm: 0.3, color: [0.4, 0.39, 0.38], scale: 8 },
	{ id: 'rc.stones', name: 'River stones', of: 'shingle', calm: 0.35, color: [0.48, 0.5, 0.47], scale: 5 },
	{ id: 'rc.yard', name: 'Yard', of: 'saltFlags', calm: 0.72, color: [0.4, 0.42, 0.34], scale: 11 },
	{ id: 'rc.coldyard', name: 'Cold yard', of: 'saltFlags', calm: 0.7, color: [0.31, 0.29, 0.37], scale: 11 },
	{ id: 'rc.flags', name: 'Worn flags', of: 'saltFlags', calm: 0.62, color: [0.6, 0.6, 0.54], scale: 15 },
	{ id: 'rc.coldflags', name: 'Cold flags', of: 'saltFlags', calm: 0.62, color: [0.47, 0.46, 0.53], scale: 15 },
	{ id: 'rc.wreckbed', name: 'The drowned bowl', of: 'seaSand', calm: 0.4, color: [0.22, 0.36, 0.38], scale: 11 },
	{ id: 'rc.kingbed', name: 'The buried bowl', of: 'scree', calm: 0.45, color: [0.28, 0.26, 0.38], scale: 8 }
] as const satisfies readonly Ground[]
export type GroundTile = (typeof LAND)[number]['id']
