/**
 * The dev sandbox's grass, to the rules: a layer of its own (`grass`, beside melee's `bush`, which keeps its own
 * concealment pack and the old look for the browser specs that paint it), its five styles, and where they grow on the
 * sandbox's map. Set in the world as it is made (`sandboxWorld`), in the sandbox's worker or in the page, not after the
 * game starts. How it looks is the page's (`sandboxGrassLook.ts`): a worker has no client
 */
import { type CellLayerDef, defineCellLayer, type FoliageStyleDef, presetFoliageStyles, type Vec2, type World } from '@v12-engine/engine'

/** The sandbox's layer of grass */
export const SANDBOX_GRASS = 'grass'

/** The sandbox's styles of grass, by value */
export const GRASS_STYLE = { meadow: 1, tallGrass: 2, dryField: 3, thicket: 4, wheat: 5 } as const

/** The thicket's rules without its `speed`: a style that slows gives the sandbox's every game the ground's speeds to weigh, which it does not have now */
const { speed: _slows, ...thicket } = presetFoliageStyles.thicket

/** A dry field that burns fast: catches from anything, burns out in two seconds, and burns hot */
const dryField: FoliageStyleDef = { ...presetFoliageStyles.dryGrass, burns: 2, fuel: 2 }

/**
 * The layer: a short meadow that burns and grows back, tall grass that hides who stands in it, a dry field that burns
 * fast, a thicket of bushes (models) that hides and burns slowly, and wheat that units crush as they walk through it
 */
export const sandboxGrassLayer: CellLayerDef = defineCellLayer({
	id: SANDBOX_GRASS,
	name: 'Grass',
	description: 'The sandbox’s grass and bushes (the foliage pack): they hide, burn, are cut and grow back',
	color: [0.4, 0.75, 0.3],
	values: [
		{ value: GRASS_STYLE.meadow, name: 'Meadow', color: [0.45, 0.72, 0.28], foliage: presetFoliageStyles.meadow },
		{ value: GRASS_STYLE.tallGrass, name: 'Tall grass', color: [0.3, 0.55, 0.2], foliage: presetFoliageStyles.tallGrass },
		{ value: GRASS_STYLE.dryField, name: 'Dry field', color: [0.8, 0.7, 0.4], foliage: dryField },
		{ value: GRASS_STYLE.thicket, name: 'Thicket', color: [0.15, 0.35, 0.12], foliage: thicket },
		{ value: GRASS_STYLE.wheat, name: 'Wheat', color: [0.9, 0.8, 0.42], foliage: presetFoliageStyles.wheat }
	]
})

/**
 * Where the camera is sent to see the grass (the sandbox's "Go to the meadow"): on the dry field's west side, the
 * meadow and its tall grass in view, south-east of the player's base, away from the bases and from where the browser
 * specs paint the `bush` layer. Set alight from here, the dry field goes up first
 */
export const MEADOW: Vec2 = { x: 94, z: 14 }

/** The tall grass's middle: a unit put there is hidden from those outside it */
export const TALL_GRASS: Vec2 = { x: 83, z: 8 }

/** The dry field, against the forest of the sandbox's south-east corner: its fire lights the trees (`fire.lights`) */
export const DRY_FIELD = { x: 92, z: 8, width: 10, depth: 13 } as const

/**
 * The sandbox's grass set in its world, before the forest is planted (which leaves grass alone): a meadow with tall
 * grass, a field of wheat and two thickets in it, and the dry field beside it. Nothing for a game without the layer
 */
export function plantGrass(world: World): void {
	if (!world.registry.cellLayers.some((def) => def.id === SANDBOX_GRASS)) return
	world.setCells(SANDBOX_GRASS, { kind: 'circle', x: 86, z: 13, radius: 11 }, GRASS_STYLE.meadow)
	world.setCells(SANDBOX_GRASS, { kind: 'rect', x: 76, z: 16, width: 8, depth: 6 }, GRASS_STYLE.wheat)
	world.setCells(SANDBOX_GRASS, { kind: 'circle', ...TALL_GRASS, radius: 4.5 }, GRASS_STYLE.tallGrass)
	world.setCells(SANDBOX_GRASS, { kind: 'rect', ...DRY_FIELD }, GRASS_STYLE.dryField)
	world.setCells(SANDBOX_GRASS, { kind: 'circle', x: 77, z: 9, radius: 2.2 }, GRASS_STYLE.thicket)
	world.setCells(SANDBOX_GRASS, { kind: 'circle', x: 89, z: 21, radius: 2 }, GRASS_STYLE.thicket)
}

/** Whether a cell has grass on it: the forest is not planted there */
export const grassAt = (world: World, x: number, z: number): boolean => !!world.terrain.cells[SANDBOX_GRASS]?.[z * world.terrain.width + x]
