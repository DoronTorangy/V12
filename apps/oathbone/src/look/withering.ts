/**
 * How the Withering looks (`game/lib/withering.ts` is what it is): the engine's `world.wither` over the rules' layer of cells, in this
 * game's grounds and trees. The front is a net of black veins with a low fire in their edges, the living ground dying yellow in its
 * meshes; behind it everything is black, bare and under a mist that lies there and nowhere else. A scar is ash, without the fire
 */
import type { WitherLook } from '@v12-engine/client'
import { deadOf, fedOf, WITHERING } from '../game/lib/withering'
import known from './scenery.json'

/** What dies to nothing: all that is small and green, in flower or a mushroom. Reeds and dry grass stand, bleached */
const numbered = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}_${i + 1}`)
const GONE = [
	...[...numbered('fern', 2), ...numbered('grass', 3), ...numbered('flowers', 3), ...numbered('mushrooms', 2), 'bush_flowers', 'bush_berries'].map(
		(name) => `wilds/${name}`
	),
	...['fern_1', 'plant_1_big', 'plant_7_big', 'plant_1', 'plant_7', 'flower_redA', 'flower_yellowA'].map((name) => `forest/${name}`),
	// (what is laid on the land flat is of the land that was)
	...['mud_1', 'ash_1', 'blood_1', 'puddle_1', 'puddle_2', 'wheel_tracks_1'].map((name) => `harrowfell/${name}`),
	...[...numbered('fern', 2), ...numbered('flowers', 4), ...numbered('lilies', 2), ...numbered('glow_mushroom', 3), ...numbered('glow_plant', 3)].map(
		(name) => `harrowfell/${name}`
	)
]
/** Trees with no boughs under their leaves have dead ones of their own (`scenery.json`) */
const DEAD = Object.entries(known as Record<string, { dead?: string }>).flatMap(([name, { dead }]) =>
	dead ? [[`${name}.glb`, dead.endsWith('.glb') ? dead : `${dead}.glb`] as const] : []
)
const SCENERY: Record<string, string | false> = Object.fromEntries([
	...DEAD,
	...GONE.flatMap((name) => [`${name}.glb`, name].map((path) => [path, false as const] as const))
])

/**
 * What stands on dead land goes the way of its stuff, and none of it stays light: wood dark and wet, straw black and matted, iron
 * rusty, stone grey still but the grey of a wet day. Under a name of `surfaces.ts` for what says what it is made of, by its path for the rest
 */
const WET = { light: [0.86, 0.77, 0.7], much: 0.62 } as const
const MATTED = { light: [0.4, 0.35, 0.3], much: 0.7 } as const
const RUST = { light: [0.68, 0.42, 0.29], much: 0.9 } as const
const DULL = { light: [0.8, 0.8, 0.85], much: 0.85 } as const
const STAINED = { light: [0.92, 0.85, 0.82], much: 0.6 } as const
/** Earth dug up here is a little lighter than the dead ground, and as brown */
const HEAPED = { light: [0.66, 0.57, 0.52], much: 0.55 } as const
const OLD_BONE = { light: [0.62, 0.56, 0.47], much: 0.6 } as const
const under = (names: readonly string[], drain: { light: readonly [number, number, number]; much: number }) =>
	Object.fromEntries(names.map((name) => [name, { light: [...drain.light] as [number, number, number], much: drain.much }]))
const ROTTEN = {
	...under(['wood', 'board', 'end', 'bark'], WET),
	...under(['thatch', 'felt', 'hide'], MATTED),
	...under(['iron'], RUST),
	...under(['stone', 'masonry', 'brick', 'plaster', 'reef', 'slag'], DULL),
	// (slates are dark already)
	...under(['shingles'], { light: [0.76, 0.76, 0.8], much: 0.8 }),
	...under(['weave', 'silk'], STAINED),
	...under(['bone', 'horn'], OLD_BONE),
	...under(
		['wilds/branch_*', 'wilds/stump_*', 'wilds/log_*', 'harrowfell/timber_wagon.glb', 'harrowfell/stray_cart_*', 'harrowfell/siege_wreck_*'],
		WET
	),
	...under(
		['harrowfell/mooring_post_*', 'harrowfell/rowboat*', 'harrowfell/arrows_*', 'harrowfell/refugee_camp_*', 'harrowfell/hide_frame.glb'],
		WET
	),
	...under(['forest/rock_*', 'forest/pebble_*', 'harrowfell/pot_*', 'harrowfell/slag_heap_*'], DULL),
	...under(['earth', 'harrowfell/grave_*', 'harrowfell/burial_mound_*'], HEAPED),
	...under(['harrowfell/hay_*'], MATTED),
	...under(['harrowfell/banner_*', 'harrowfell/yurt_*', 'harrowfell/prayer_flags.glb', 'harrowfell/dead_*'], STAINED),
	...under(['harrowfell/bones_*', 'harrowfell/old_bones_*', 'harrowfell/antlers.glb'], OLD_BONE)
}

export const withering: WitherLook = {
	layer: WITHERING,
	// (slow to begin: a broad band of land that only yellows and greys, before the first of it is black)
	dead: (value) => deadOf(value) * (0.45 + 0.55 * deadOf(value)),
	fed: fedOf,
	ground: 'deadLand',
	scar: 'deadAsh',
	scenery: SCENERY,
	mood: 0.22,
	drain: { light: [0.66, 0.63, 0.65], much: 0.82, of: ROTTEN },
	leaf: [0.66, 0.56, 0.34],
	edge: { color: [0.92, 0.47, 0.22], much: 0.72 },
	mist: { height: 1.6, density: 0.2, color: [0.2, 0.215, 0.24], wisp: 8, drift: 0.4 }
}
