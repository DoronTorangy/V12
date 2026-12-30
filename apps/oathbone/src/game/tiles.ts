/** What the ground of the game's maps is painted with: each a picture of its own (`look/ground.ts`, made by `art/ground.py`) */
import { defineTile } from '@v12-engine/engine'

export const tiles = [
	// the salt coast
	defineTile({ id: 'seaSand', name: 'Sea sand' }),
	defineTile({ id: 'wetSand', name: 'Wet sand' }),
	defineTile({ id: 'shingle', name: 'Shingle' }),
	defineTile({ id: 'tidalMud', name: 'Tidal mud', speed: 0.85 }),
	defineTile({ id: 'saltFlags', name: 'Salt-worn flagstones', speed: 1.1 }),
	defineTile({ id: 'planks', name: 'Planks', speed: 1.1 }),
	// the high grass
	defineTile({ id: 'meadow', name: 'Meadow' }),
	defineTile({ id: 'lushGrass', name: 'Lush grass' }),
	defineTile({ id: 'goldGrass', name: 'Golden grass' }),
	defineTile({ id: 'path', name: 'Trodden path', speed: 1.1 }),
	// the moth wood
	defineTile({ id: 'forestFloor', name: 'Forest floor' }),
	defineTile({ id: 'moss', name: 'Moss' }),
	defineTile({ id: 'nightSoil', name: 'Night soil and petals' }),
	// the kiln mountains
	defineTile({ id: 'snow', name: 'Snow', speed: 0.9 }),
	defineTile({ id: 'troddenSnow', name: 'Trodden snow' }),
	defineTile({ id: 'snowPatches', name: 'Snow over stone' }),
	defineTile({ id: 'ice', name: 'Ice' }),
	defineTile({ id: 'ash', name: 'Ash', speed: 0.95 }),
	defineTile({ id: 'cinder', name: 'Cinder' }),
	defineTile({ id: 'warmBasalt', name: 'Warm basalt' }),
	defineTile({ id: 'scree', name: 'Scree', speed: 0.9 }),
	// where the Withering is: what it turns the land to, and what is left once nothing feeds it (`lib/withering.ts`)
	defineTile({ id: 'deadLand', name: 'Dead land' }),
	defineTile({ id: 'deadAsh', name: 'Ash of dead land' }),
	// the war's own country: what is worked there, rained on, with no colour left in it
	defineTile({ id: 'stubble', name: 'Wet stubble' }),
	defineTile({ id: 'plough', name: 'Ploughed land', speed: 0.9 }),
	defineTile({ id: 'poorGrass', name: 'Poor grass' }),
	defineTile({ id: 'wetFlags', name: 'Wet flagstones' }),
	defineTile({ id: 'mudWay', name: 'Way of mud' }),
	defineTile({ id: 'fenMud', name: 'Fen mud' }),
	defineTile({ id: 'wetPlanks', name: 'Wet planks' }),
	// snow under a low sky, which has lain long: blue grey, so that a fire on it is seen
	defineTile({ id: 'dullSnow', name: 'Old snow', speed: 0.9 }),
	defineTile({ id: 'dullPatches', name: 'Old snow over earth' })
]

export type LandTile =
	| 'seaSand'
	| 'wetSand'
	| 'shingle'
	| 'tidalMud'
	| 'saltFlags'
	| 'planks'
	| 'meadow'
	| 'lushGrass'
	| 'goldGrass'
	| 'path'
	| 'forestFloor'
	| 'moss'
	| 'nightSoil'
	| 'snow'
	| 'troddenSnow'
	| 'snowPatches'
	| 'ice'
	| 'ash'
	| 'cinder'
	| 'warmBasalt'
	| 'scree'
	| 'deadLand'
	| 'deadAsh'
	| 'stubble'
	| 'plough'
	| 'poorGrass'
	| 'wetFlags'
	| 'mudWay'
	| 'fenMud'
	| 'wetPlanks'
	| 'dullSnow'
	| 'dullPatches'
