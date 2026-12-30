/** The small plants of the ground, by cell (`GameMap.cells.grass`): grass drawn by the client (`look/grass.ts`), which fire takes and feet part */
import { defineCellLayer, presetFoliageStyles } from '@v12-engine/engine'

export const GRASS = 'grass'

/** What grows on a cell, by its value in the layer */
export const STYLE = {
	/** Short, green */
	meadow: 1,
	/** Short, dry */
	dryGrass: 2,
	/** Frozen tufts standing out of the snow */
	snowGrass: 3,
	/** The salt coast's: thin, pale, bent by the wind */
	saltGrass: 4,
	/** A meadow in flower */
	flowers: 5,
	/** The Windhollow's: golden, to one's waist */
	highGrass: 6,
	/** The floor of a wood */
	ferns: 7,
	/** The moth wood's, which glows at night */
	glowPlants: 8,
	/** High grass that is nobody's: as high, and silver green */
	paleGrass: 9,
	/** The war's country: thin, wet, laid over by the wind, hardly a colour in it */
	stormGrass: 10,
	/** The last good grass round the five stones: to the knee, thick, and pale as the first of the year is */
	lastGrass: 11,
	/** The same with cowslips in it */
	lastFlowers: 12,
	/** Where it is kept short round the stones and along their ways: a little greener */
	lastShort: 13,
	/** Under the lamps of the silk street: dark teal and plum, a little old gold in flower */
	duskPlants: 14
} as const

const { meadow, dryGrass, snowGrass } = presetFoliageStyles

export const grassLayer = defineCellLayer({
	id: GRASS,
	name: 'Grass',
	color: [0.4, 0.75, 0.3],
	values: [
		{ value: STYLE.meadow, name: 'Meadow', color: [0.45, 0.72, 0.28], foliage: meadow },
		{ value: STYLE.dryGrass, name: 'Dry grass', color: [0.8, 0.7, 0.4], foliage: dryGrass },
		{ value: STYLE.snowGrass, name: 'Snow grass', color: [0.8, 0.85, 0.85], foliage: snowGrass },
		{ value: STYLE.saltGrass, name: 'Salt grass', color: [0.7, 0.74, 0.5], foliage: dryGrass },
		{ value: STYLE.flowers, name: 'Flower meadow', color: [0.6, 0.75, 0.4], foliage: meadow },
		{ value: STYLE.highGrass, name: 'High golden grass', color: [0.88, 0.72, 0.3], foliage: dryGrass },
		{ value: STYLE.ferns, name: 'Ferns', color: [0.25, 0.5, 0.25], foliage: { flammable: 0.3, burns: 6, regrows: 180 } },
		{ value: STYLE.glowPlants, name: 'Glowing plants', color: [0.4, 0.6, 0.85], foliage: { flammable: 0.1, burns: 4, regrows: 180 } },
		{ value: STYLE.paleGrass, name: 'High pale grass', color: [0.62, 0.72, 0.5], foliage: dryGrass },
		{ value: STYLE.stormGrass, name: 'Storm grass', color: [0.42, 0.43, 0.36], foliage: dryGrass },
		{ value: STYLE.lastGrass, name: 'The last good grass', color: [0.68, 0.74, 0.5], foliage: meadow },
		{ value: STYLE.lastFlowers, name: 'The last good grass, in flower', color: [0.76, 0.76, 0.5], foliage: meadow },
		{ value: STYLE.lastShort, name: 'The last good grass, kept short', color: [0.55, 0.64, 0.4], foliage: meadow },
		{ value: STYLE.duskPlants, name: 'Plants of the silk street', color: [0.12, 0.22, 0.22], foliage: { flammable: 0.3, burns: 4, regrows: 180 } }
	]
})
