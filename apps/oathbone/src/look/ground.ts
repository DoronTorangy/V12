/** How the ground looks: a painted picture for each tile (`public/textures/ground`, by `art/ground.py`), and the rock of the cliffs */
import type { GameView, MapCliff, TileLook } from '@v12-engine/client'
import type { LandTile } from '../game/tiles'

type Colour = [number, number, number]

/** A tile painted with its picture, its height beside it: `scale` cells across, its borders ragged by `blendDepth` */
const painted = (id: LandTile, color: Colour, scale: number, blendDepth: number, turn = 0): TileLook => ({
	color,
	texture: `ground/${id}.jpg`,
	height: `ground/${id}_h.jpg`,
	scale,
	blendDepth,
	turn
})

/** Loose ground runs into its neighbour, stones stand over it, laid stone and timber end in a line */
const SOFT = 0.6
const RAGGED = 0.3
const HARD = 0.08

const tiles: Record<LandTile, TileLook> = {
	seaSand: painted('seaSand', [0.76, 0.68, 0.52], 7, SOFT),
	wetSand: painted('wetSand', [0.53, 0.46, 0.35], 6, SOFT),
	shingle: painted('shingle', [0.56, 0.56, 0.53], 4, RAGGED),
	tidalMud: painted('tidalMud', [0.4, 0.37, 0.29], 6, SOFT),
	saltFlags: painted('saltFlags', [0.69, 0.67, 0.61], 6, HARD),
	planks: painted('planks', [0.49, 0.42, 0.34], 4, HARD),
	meadow: painted('meadow', [0.38, 0.52, 0.2], 7, RAGGED, 25),
	lushGrass: painted('lushGrass', [0.3, 0.48, 0.2], 5, RAGGED),
	goldGrass: painted('goldGrass', [0.84, 0.7, 0.32], 5, RAGGED),
	path: painted('path', [0.49, 0.38, 0.27], 6, RAGGED, 15),
	forestFloor: painted('forestFloor', [0.3, 0.25, 0.2], 5, RAGGED),
	moss: painted('moss', [0.25, 0.4, 0.22], 6, RAGGED, 40),
	nightSoil: painted('nightSoil', [0.28, 0.24, 0.37], 6, RAGGED),
	snow: painted('snow', [0.82, 0.87, 0.92], 7, SOFT),
	troddenSnow: painted('troddenSnow', [0.76, 0.8, 0.85], 6, SOFT),
	snowPatches: painted('snowPatches', [0.57, 0.6, 0.64], 6, RAGGED),
	ice: painted('ice', [0.3, 0.51, 0.63], 7, HARD),
	ash: painted('ash', [0.54, 0.52, 0.53], 7, SOFT),
	cinder: painted('cinder', [0.26, 0.24, 0.28], 5, RAGGED),
	warmBasalt: painted('warmBasalt', [0.26, 0.19, 0.2], 6, RAGGED),
	scree: painted('scree', [0.41, 0.4, 0.39], 6, RAGGED),
	deadLand: painted('deadLand', [0.19, 0.17, 0.17], 11, RAGGED, 20),
	deadAsh: painted('deadAsh', [0.33, 0.31, 0.31], 10, RAGGED, 50),
	// (`art/ground_worn.py`; the furrows run up the map, as the strips do)
	stubble: painted('stubble', [0.44, 0.41, 0.33], 5, RAGGED),
	plough: painted('plough', [0.26, 0.23, 0.19], 5, RAGGED),
	poorGrass: painted('poorGrass', [0.28, 0.27, 0.23], 7, RAGGED, 25),
	wetFlags: painted('wetFlags', [0.29, 0.31, 0.32], 6, HARD),
	mudWay: painted('mudWay', [0.26, 0.23, 0.2], 6, RAGGED, 15),
	fenMud: painted('fenMud', [0.23, 0.23, 0.22], 7, SOFT, 25),
	wetPlanks: painted('wetPlanks', [0.25, 0.23, 0.21], 4, HARD),
	dullSnow: { ...painted('snow', [0.45, 0.52, 0.62], 7, SOFT), adjust: { tint: [0.55, 0.6, 0.68] } },
	// (white on black mud is a speckle that hides who stands on it: hence the contrast)
	dullPatches: { ...painted('snowPatches', [0.32, 0.36, 0.42], 6, RAGGED), adjust: { tint: [0.56, 0.6, 0.66], contrast: -0.5 } }
}

/** Each tile's colour, by its place in the rules' list: what a map's cells hold */
export const tileColours: readonly Colour[] = Object.keys(tiles).map((id) => tiles[id as LandTile].color as Colour)

/** The rocks a map's cliffs and steep slopes can be of (`environments.ts`): each country's own */
export const rocks = {
	chalk: { texture: 'ground/chalk.jpg', color: [0.69, 0.7, 0.68], scale: 7, shape: { style: 'eroded' } },
	brownStrata: { texture: 'ground/brownStrata.jpg', color: [0.59, 0.43, 0.3], scale: 6, shape: { style: 'strata' } },
	basalt: { texture: 'ground/basalt.jpg', color: [0.25, 0.24, 0.28], scale: 6, shape: { style: 'columns' } },
	mossyRock: { texture: 'ground/mossyRock.jpg', color: [0.37, 0.4, 0.32], scale: 6, shape: { style: 'boulders' } },
	snowRock: { texture: 'ground/snowRock.jpg', color: [0.46, 0.49, 0.55], scale: 7, shape: { style: 'rough' } }
} satisfies Record<string, MapCliff>

export const ground: NonNullable<GameView['ground']> = {
	tiles,
	cliff: { color: rocks.brownStrata.color as Colour, texture: rocks.brownStrata.texture, scale: rocks.brownStrata.scale },
	cliffShape: { round: true },
	textureSize: 1024,
	// beside what a map is painted with, what the rules paint while it is played: a fall (`game/lib/fall.ts`), a turning
	// stone's land (`game/lib/land.ts`), the slush under the Cold Mountain (`game/missions/coldmountain/heat.ts`)
	load: ['cinder', 'ash', 'snowPatches', 'scree', 'path', 'seaSand', 'shingle', 'warmBasalt', 'goldGrass', 'meadow', 'nightSoil', 'moss'],
	relief: 1,
	// a bank of one cell is already a wall: a tile's picture would run down it in streaks (sand and turf hold to some 40°)
	steep: [42, 52],
	// a map is painted by the cell: here its borders run in bends and tatters, and no cell is seen
	borders: { wander: 1, ragged: 0.55, round: true },
	// drier here and greener there, over some thirty cells: what hides that a picture repeats
	tint: { amount: 0.55, size: 30, low: [0.86, 0.84, 0.8], high: [1.06, 1.05, 0.98] }
}
