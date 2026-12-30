/** What grows and lies on the four countries, and how: the models' names, how large, how often of its kind, how much room each takes */

import { type Leaves } from '../../../src/look/trees'

export interface Plant {
	/** Its model's path in `models/`, without `.glb` */
	model: string
	/** How often it is the one picked of its kind: 1 when left out */
	weight?: number
	/** How much larger or smaller than made, from and to */
	scale?: [number, number]
	/** How far round its middle nothing walks, at a scale of 1: walked through when left out */
	blocks?: number
	/** How much room it keeps from others with room of their own, at a scale of 1: none when left out */
	room?: number
	/** The steepest ground it stands on (its rise across a cell): 0.9 when left out */
	steepest?: number
	/** How far it leans over, at most, in radians */
	leans?: number
	/** How far it is sunk into the ground, in cells */
	sunk?: number
	/** Its colours multiplied */
	tint?: [number, number, number]
	/** Its colours changed as its land does it, by name (`look/trees.ts`): for what can be felled, in place of `tint` */
	leaves?: Leaves
	/** Can be felled, where a base reaches: its look as the rules' `tree` is the same model's (`look/trees.ts`) */
	fellable?: boolean
}

const numbered = (model: string, numbers: number[], plant: Omit<Plant, 'model'>): Plant[] =>
	numbers.map((n) => ({ model: `${model}_${n}`, ...plant }))

const tree = { blocks: 0.24, room: 0.62, fellable: true }
const small = { steepest: 1.1 }

const pines = numbered('wilds/pine', [1, 2, 3, 4], { ...tree, scale: [1.2, 2] })
const firs = numbered('wilds/fir', [1, 2, 3, 4], { ...tree, scale: [1.3, 2.2], steepest: 1.2 })
const oaks = numbered('wilds/oak', [1, 2, 3, 4], { ...tree, scale: [1.4, 2.1] })
const autumnOaks = numbered('wilds/oak_autumn', [1, 2, 3], { ...tree, scale: [1.4, 2.1] })
const autumnPines = numbered('wilds/pine_autumn', [1, 2, 3], { ...tree, scale: [1.2, 1.9] })
const snowyPines = numbered('wilds/pine_snowy', [1, 2, 3], { ...tree, scale: [1.2, 2.1], steepest: 1.2 })
/** The moth wood's own (`art/mothwood.py`): crowns of three near hues on bark of dark plum, the rose one the rarest */
const mothTrees: Plant[] = [
	...numbered('moth/oak_dusk', [1, 2, 3, 4], { ...tree, scale: [1.6, 2.7], weight: 3 }),
	...numbered('moth/oak_heather', [1, 2, 3, 4], { ...tree, scale: [1.5, 2.5], weight: 2 }),
	...numbered('moth/oak_mallow', [1, 2, 3, 4], { ...tree, scale: [1.4, 2.2], weight: 0.7 }),
	...numbered('moth/bare_tree', [1, 2, 3, 4], { ...tree, scale: [1.4, 2.2], weight: 1 })
]
const mothBushes = numbered('moth/bush', [1, 2, 3], { scale: [0.9, 1.6], room: 0.6 })
const bareTrees = numbered('wilds/bare_tree', [1, 2, 3, 4], { ...tree, scale: [1.2, 1.8] })
const bareSnowy = numbered('wilds/bare_tree_snowy', [1, 2], { ...tree, scale: [1.2, 1.8] })
const deadTrees = numbered('forest/dead_tree', [1, 2, 3, 4, 5], { ...tree, scale: [0.8, 1.2], room: 0.9 })

const bushes = numbered('wilds/bush', [1, 2, 3], { scale: [0.9, 1.6], room: 0.6 })
const autumnBushes = numbered('wilds/bush_autumn', [1, 2], { scale: [0.9, 1.6], room: 0.6 })
const flowerBushes: Plant[] = [
	{ model: 'wilds/bush_flowers', scale: [0.9, 1.5], room: 0.6 },
	{ model: 'wilds/bush_berries', scale: [0.9, 1.4], room: 0.6 }
]
const snowyBush: Plant = { model: 'wilds/bush_snowy_1', scale: [0.8, 1.4], room: 0.6 }
const ferns = numbered('wilds/fern', [1, 2], { scale: [0.9, 1.9], ...small })
const flowers = numbered('wilds/flowers', [1, 2, 3], { scale: [0.8, 1.4], ...small })
const tufts = numbered('wilds/grass', [1, 2, 3], { scale: [0.9, 1.6], ...small })
const dryTufts = numbered('wilds/grass_dry', [1, 2, 3], { scale: [1.1, 2], ...small })
const reeds = numbered('wilds/reeds', [1, 2], { scale: [0.8, 1.3] })
const mushrooms = numbered('wilds/mushrooms', [1, 2], { scale: [0.8, 1.6], ...small })
const branches = numbered('wilds/branch', [1, 2, 3], { scale: [0.8, 1.3] })
const logs = numbered('wilds/log', [1, 2, 3], { scale: [0.9, 1.4], room: 1.1, blocks: 0.6, steepest: 0.5 })
const stumps = numbered('wilds/stump', [1, 2], { scale: [0.8, 1.2], room: 0.8, blocks: 0.5 })
const giantMushroom: Plant = { model: 'wilds/mushroom_giant', scale: [0.8, 2], room: 0.7, blocks: 0.3 }
const bigFerns: Plant[] = [
	{ model: 'forest/plant_1_big', scale: [0.8, 1.5], ...small },
	{ model: 'forest/fern_1', scale: [0.9, 1.7], ...small },
	{ model: 'forest/plant_7_big', scale: [0.9, 1.5], ...small }
]

const rocks = numbered('forest/rock_medium', [1, 2, 3], { scale: [0.6, 1.7], room: 0.8, blocks: 0.62, steepest: 2, sunk: 0.15, leans: 0.25 })
const boulders = numbered('forest/rock_medium', [1, 2, 3], { scale: [1.8, 3.4], room: 0.9, blocks: 0.68, steepest: 3, sunk: 0.4, leans: 0.35 })
const pebbles = [
	...numbered('forest/pebble_round', [1, 2, 3, 4, 5], { scale: [1, 3], steepest: 1.5 }),
	...numbered('forest/pebble_square', [1, 2, 3, 4], { scale: [1, 3], steepest: 1.5 })
]

/** The same plants, all as often of their kind as `weight` says together, in a tint or steeper */
const some = (weight: number, plants: Plant[], change: Partial<Plant> = {}): Plant[] =>
	plants.map((plant) => ({ ...plant, ...change, weight: ((plant.weight ?? 1) * weight) / plants.length }))

const PALE: [number, number, number] = [1.12, 1.08, 1]
/** Rained on for years, with hardly a colour left */
const DRAINED: [number, number, number] = [0.74, 0.74, 0.78]

/** A wood: its trees, what stands at its edge where they thin out, and what grows and lies under them */
export interface Wood {
	/** Trees a cell where it is thickest: 0.22 is crowns that touch */
	density: number
	trees: Plant[]
	edge: Plant[]
	floor: Plant[]
}

export const woods = {
	/** Behind the salt coast: pines in the wind, thorn and reed */
	shore: {
		density: 0.16,
		trees: [...some(3, pines), ...some(1, oaks)],
		edge: [...some(3, bushes), ...some(2, dryTufts), ...some(1, tufts)],
		floor: [...some(3, ferns), ...some(2, tufts), ...some(1, branches), ...some(0.6, rocks)]
	},
	/** The green wood of the lowlands */
	green: {
		density: 0.2,
		trees: [...some(5, oaks), ...some(1.5, pines)],
		edge: [...some(3, bushes), ...some(1.5, flowerBushes), ...some(1.5, flowers)],
		floor: [...some(4, ferns), ...some(1.5, mushrooms), ...some(1.5, tufts), ...some(1, branches), ...some(0.5, logs), ...some(0.4, stumps)]
	},
	/** The high grass' copses, turned */
	gold: {
		density: 0.17,
		trees: [...some(5, autumnOaks), ...some(2, autumnPines)],
		edge: [...some(3, autumnBushes), ...some(3, dryTufts)],
		floor: [...some(3, dryTufts), ...some(1, autumnBushes), ...some(1, branches), ...some(0.5, logs), ...some(0.5, rocks)]
	},
	/** The moth wood: old, crooked, blue under its leaves */
	moth: {
		density: 0.18,
		trees: mothTrees,
		edge: [...some(2, mothBushes), ...some(2, bigFerns), ...some(1.2, [giantMushroom])],
		floor: [...some(4, bigFerns), ...some(3, ferns), ...some(2, mushrooms), ...some(1, [giantMushroom]), ...some(0.6, logs), ...some(0.5, stumps)]
	},
	/** The mountain's foot: firs, dark */
	fir: {
		density: 0.2,
		trees: [...some(5, firs), ...some(1, pines)],
		edge: [...some(2, bushes), ...some(2, rocks), ...some(1, ferns)],
		floor: [...some(2, ferns), ...some(1.5, rocks), ...some(1, branches), ...some(0.6, logs), ...some(0.5, stumps)]
	},
	/** Higher up, under snow */
	snow: {
		density: 0.16,
		trees: [...some(5, snowyPines), ...some(1, bareSnowy)],
		edge: [...some(2, [snowyBush]), ...some(2, rocks), ...some(1, bareSnowy)],
		floor: [
			...some(2, [snowyBush]),
			...some(2, rocks),
			...some(0.5, [
				{ model: 'wilds/log_snowy', scale: [0.9, 1.3], room: 1.1, blocks: 0.6 },
				{ model: 'wilds/stump_snowy', scale: [0.8, 1.2], room: 0.8, blocks: 0.5 }
			])
		]
	},
	/** The war's country: bare trees and what has come down from them, and not a stone */
	dead: {
		density: 0.1,
		trees: [...some(4, bareTrees, { tint: DRAINED }), ...some(1, deadTrees, { tint: DRAINED })],
		edge: [...some(2, stumps, { tint: DRAINED }), ...some(3, dryTufts, { tint: DRAINED })],
		floor: [
			...some(3, branches, { tint: DRAINED }),
			...some(1, stumps, { tint: DRAINED }),
			...some(0.6, logs, { tint: DRAINED }),
			...some(2, dryTufts, { tint: DRAINED })
		]
	},
	/** Where the kilns' ash has fallen: dead, sooted */
	burnt: {
		density: 0.1,
		trees: [...some(4, bareTrees, { leaves: 'soot' }), ...some(1, deadTrees, { leaves: 'soot' })],
		edge: [...some(2, rocks, { leaves: 'soot' }), ...some(1, stumps, { leaves: 'soot' })],
		floor: [
			...some(2, branches, { leaves: 'soot' }),
			...some(2, rocks, { leaves: 'soot' }),
			...some(1, stumps, { leaves: 'soot' }),
			...some(1, dryTufts, { tint: [0.8, 0.75, 0.75] })
		]
	}
} satisfies Record<string, Wood>
export type WoodKind = keyof typeof woods

/** Small things and rocks strewn over open ground (`scatter`) */
export const covers = {
	/** On a sea shore, dry */
	beach: [
		...some(3, pebbles, { tint: PALE }),
		...some(1, rocks, { tint: PALE, scale: [0.4, 1] }),
		...some(1, branches, { tint: [1.5, 1.45, 1.4] }),
		...some(1, dryTufts)
	],
	/** At the water's edge of a river or a pond */
	bank: [...some(5, reeds), ...some(2, rocks, { scale: [0.4, 1] }), ...some(2, pebbles), ...some(1, ferns)],
	meadow: [...some(4, flowers), ...some(3, tufts), ...some(0.7, bushes), ...some(0.5, flowerBushes), ...some(0.5, rocks)],
	highGrass: [...some(6, dryTufts), ...some(1, flowers), ...some(0.7, autumnBushes), ...some(0.7, rocks, { tint: PALE })],
	/** In the open of the moth wood */
	petals: [...some(3, bigFerns), ...some(3, mushrooms), ...some(1.2, [giantMushroom]), ...some(1, flowers, { tint: [0.72, 0.74, 1] })],
	stones: [...some(3, rocks), ...some(4, pebbles), ...some(1, dryTufts)],
	snowfield: [...some(3, rocks), ...some(2, pebbles), ...some(1, [snowyBush])],
	cinders: [...some(3, rocks, { leaves: 'soot' }), ...some(3, pebbles, { leaves: 'soot' }), ...some(1, branches, { leaves: 'soot' })],
	/** Great rocks: few of them */
	boulders: some(1, boulders),
	paleBoulders: some(1, boulders, { tint: PALE }),
	darkBoulders: some(1, boulders, { leaves: 'soot' })
} satisfies Record<string, Plant[]>
export type CoverKind = keyof typeof covers
