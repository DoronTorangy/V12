/**
 * What the editor can show over the map of what the rules make of it: where one can walk and build, the levels of
 * cliffs, the layers of cells, the styles of grass, what happened to the grass and the patches that hide, the grid, the triangles of everything drawn, the level of detail each thing is drawn at, the room buildings take, how far camps notice, and names
 */
export type ViewOverlay =
	| 'walkable'
	| 'buildable'
	| 'slow'
	| 'levels'
	| 'cells'
	| 'styles'
	| 'grassState'
	| 'hiding'
	| 'grid' | 'triangles' | 'detail' | 'footprints' | 'camps' | 'names'

/** The overlays and their keys, with Shift */
export const VIEW_OVERLAYS: { overlay: ViewOverlay; label: string; key: string; hint: string }[] = [
	{
		overlay: 'walkable',
		label: 'Where one walks',
		key: 'P',
		hint: 'Red where nothing on foot goes: deep water, cliffs too steep, what blocks, what is built'
	},
	{ overlay: 'buildable', label: 'Where one builds', key: 'B', hint: 'Green where a building can go' },
	{
		overlay: 'slow',
		label: 'Slow ground',
		key: 'K',
		hint: "Violet where the ground slows what walks (a tile's or a layer of cells' speed), the slower the darker; yellow where it speeds"
	},
	{ overlay: 'levels', label: 'Cliff levels', key: 'L', hint: 'Each level of the cliffs in a colour of its own' },
	{
		overlay: 'cells',
		label: 'Layers of cells',
		key: 'Y',
		hint: "The game's layers of cells (bushes...), each in its colour. The one being painted is shown anyway"
	},
	{
		overlay: 'styles',
		label: 'Grass styles',
		key: 'J',
		hint: "The styles of the layers of grass and bushes, each in its colour: the game's and the map's own (the Terrain panel's Styles)"
	},
	{
		overlay: 'grassState',
		label: 'Grass state',
		key: 'U',
		hint: 'What happened to the grass, as the rules have it: burning orange, burnt black, cut yellow, flattened brown, growing back light green. Of the game played here as it plays'
	},
	{
		overlay: 'hiding',
		label: 'Hiding patches',
		key: 'H',
		hint: 'Each patch of grass that hides who stands in it outlined in a colour of its own: the cells of a style that hides, whole or growing back, that touch. Of the game played here as it plays'
	},
	{ overlay: 'grid', label: 'Grid', key: 'G', hint: 'Lines between the cells' },
	{
		overlay: 'triangles',
		label: 'Triangles',
		key: 'T',
		hint: 'The edges of every triangle drawn: the ground, the water, units, buildings, trees and doodads'
	},
	{
		overlay: 'detail',
		label: 'Detail levels',
		key: 'V',
		hint: 'What is drawn at which level of detail: at full green, lighter yellow then orange, a picture blue, a red ring where nothing is'
	},
	{ overlay: 'footprints', label: 'Footprints', key: 'F', hint: 'The cells each building and mine takes' },
	{ overlay: 'camps', label: 'Camps notice', key: 'C', hint: 'How far the creeps of each camp notice who comes near' },
	{ overlay: 'names', label: 'Names', key: 'N', hint: 'The names of what the rules know by name' }
]
