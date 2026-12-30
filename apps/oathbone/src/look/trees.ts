/**
 * The trees that can be felled (the rules' `tree`), drawn as the very models of the scenery's woods: a map says which by
 * the look of each (`MapObject.look`, given by `scripts/maps/lib`), so that nobody can tell the one kind from the other
 */
import type { ModelDef, UnitVisual } from '@v12-engine/client'

type Colour = [number, number, number]

/** What a land does to the colours of its trees, by name: 1 at most, where the scenery's tints end */
export const LEAVES = {
	/** Where the kilns' ash has fallen */
	soot: [0.52, 0.48, 0.52],
	/** The uncharted wood: leaves that should have fallen months ago, gone grey on the bough */
	wan: [0.74, 0.6, 0.55]
} satisfies Record<string, Colour>
export type Leaves = keyof typeof LEAVES

const numbered = (model: string, count: number) => Array.from({ length: count }, (_, i) => `${model}_${i + 1}`)

/** The models that are felled, by their paths in `models/` */
const TREES = [
	...numbered('wilds/pine', 4),
	...numbered('wilds/fir', 4),
	...numbered('wilds/oak', 4),
	...numbered('wilds/oak_autumn', 3),
	...numbered('wilds/pine_autumn', 3),
	...numbered('wilds/pine_snowy', 3),
	...numbered('wilds/bare_tree', 4),
	...numbered('wilds/bare_tree_snowy', 2),
	...numbered('forest/dead_tree', 5),
	...numbered('harrowfell/tree_old', 3),
	...numbered('harrowfell/tree_old_dead', 2),
	...['oak_dusk', 'oak_heather', 'oak_mallow', 'bare_tree'].flatMap((model) => numbered(`moth/${model}`, 4))
]

/** The name of a tree's look: its model's, and its leaves' where a land has changed them */
export const treeLook = (model: string, leaves?: Leaves): string => `${model.replace('/', '-')}${leaves ? `-${leaves}` : ''}`

const looks: Record<string, ModelDef> = Object.fromEntries(
	TREES.flatMap((model) =>
		[undefined, ...(Object.keys(LEAVES) as Leaves[])].map((leaves): [string, ModelDef] => [
			treeLook(model, leaves),
			{ src: `${model}.glb`, scale: 1, fileColours: true, ...(leaves && { tint: LEAVES[leaves] }) }
		])
	)
)

/** As tall as most of them, for what is drawn over one; `mix` is for a tree put down by hand with no look of its own */
export const tree: UnitVisual = {
	height: 7,
	looks,
	mix: ['wilds-oak_1', 'wilds-oak_2', 'wilds-pine_1', 'wilds-pine_2'],
	// (while its model comes: a trunk)
	shapes: [{ shape: 'cylinder', size: [0.4, 3, 0.4], offset: [0, 1.5, 0], color: [0.3, 0.2, 0.13] }]
}
