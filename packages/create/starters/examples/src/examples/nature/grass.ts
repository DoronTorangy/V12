/**
 * The nature examples' grass and trees, to the rules: a layer of cells of their own (`natureGrass`) whose values are
 * styles of grass (`FoliageStyleDef`: what hides, burns, is crushed and grows back), and a tree that burns. How they
 * look is `./looks.ts`. A layer no map paints costs nothing, so the other categories' examples never pay for it
 */
import { type CellLayerDef, defineCellLayer, type FoliageStyleDef, presetFoliageStyles, type UnitTypeDef } from '@v12-engine/engine'

/** The layer of grass: its id, which the look (`ground.cellLayers`) and the examples' maps name */
export const GRASS = 'natureGrass'

/** The styles of grass, by their value in the layer */
export const STYLE = { meadow: 1, tallGrass: 2, dryGrass: 3, wheat: 4, thicket: 5, reeds: 6, snowGrass: 7, flowers: 8 } as const

/** A style without its `speed`: a style that slows gives every map of the game the ground's speeds to weigh */
const noSlowing = ({ speed: _slows, ...rest }: FoliageStyleDef): FoliageStyleDef => rest

/**
 * The layer: a short meadow, tall grass that hides who stands in it, dry grass that burns fast, wheat crushed
 * underfoot, a thicket of bushes, reeds by the water, grass of the snow, and a meadow in flower. Each grows back a
 * while after it burns or is crushed
 */
export const grassLayer: CellLayerDef = defineCellLayer({
	id: GRASS,
	name: 'Nature grass',
	description: "The nature examples' grass and bushes: they sway, part, hide, burn and grow back",
	color: [0.4, 0.75, 0.3],
	values: [
		{ value: STYLE.meadow, name: 'Meadow', color: [0.45, 0.72, 0.28], foliage: { ...presetFoliageStyles.meadow, regrows: 30, grows: 12 } },
		{ value: STYLE.tallGrass, name: 'Tall grass', color: [0.3, 0.55, 0.2], foliage: { ...presetFoliageStyles.tallGrass, regrows: 30, grows: 15 } },
		// catches from anything and burns out in three seconds, hot: what a fire runs through
		{
			value: STYLE.dryGrass,
			name: 'Dry grass',
			color: [0.8, 0.7, 0.4],
			foliage: { ...presetFoliageStyles.dryGrass, burns: 3, fuel: 2, regrows: 40 }
		},
		{ value: STYLE.wheat, name: 'Wheat', color: [0.9, 0.8, 0.42], foliage: { ...presetFoliageStyles.wheat, regrows: 20, grows: 10 } },
		{ value: STYLE.thicket, name: 'Thicket', color: [0.15, 0.35, 0.12], foliage: noSlowing(presetFoliageStyles.thicket) },
		{ value: STYLE.reeds, name: 'Reeds', color: [0.4, 0.55, 0.3], foliage: noSlowing(presetFoliageStyles.reeds) },
		{ value: STYLE.snowGrass, name: 'Snow grass', color: [0.8, 0.85, 0.85], foliage: presetFoliageStyles.snowGrass },
		{ value: STYLE.flowers, name: 'Flowers', color: [0.8, 0.5, 0.7], foliage: { ...presetFoliageStyles.meadow, regrows: 30, grows: 12 } }
	]
})

/** The nature examples' own unit types: a tree and a dead tree */
export const TREE = 'natureTree'
export const DEAD_TREE = 'natureDeadTree'

/** A tree: scenery that stands in the way, burns for 20 seconds when set alight, and comes down burnt */
export const tree: UnitTypeDef = {
	id: TREE,
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	fellable: true,
	burns: { seconds: 20 }
}

/** A dead tree: grey and bare, it catches as easily and burns quicker */
export const deadTree: UnitTypeDef = { ...tree, id: DEAD_TREE, name: 'Dead tree', burns: { seconds: 8 } }
