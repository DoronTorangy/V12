import { type CellLayerDef, defineCellLayer } from './cellLayers'
import { type TileDef, defineTile } from './tiles'

/**
 * Ready-made grounds a game takes or leaves, beside its own: the tiles of an RTS's ground (grass, dark grass, dirt,
 * road, sand, rock, snow), which the client draws with its `TILE_LOOKS`, and the blight a race spoils ground with,
 * which the client draws with its `blightLook`. They say only what there is; what they do is the game's
 */

/**
 * The tiles of an RTS's ground, by the ids the client's `TILE_LOOKS` has looks for: `tiles: presetTiles` in the rules,
 * `tiles: TILE_LOOKS` in the view. A game adds its own beside them, or takes some (`presetTiles.filter(...)`)
 *
 * @beta
 */
export const presetTiles: readonly TileDef[] = [
	defineTile({ id: 'grass', name: 'Grass' }),
	defineTile({ id: 'darkGrass', name: 'Dark grass' }),
	defineTile({ id: 'dirt', name: 'Dirt' }),
	defineTile({ id: 'road', name: 'Road' }),
	defineTile({ id: 'sand', name: 'Sand' }),
	defineTile({ id: 'rock', name: 'Rock' }),
	defineTile({ id: 'snow', name: 'Snow' })
]

/**
 * Blight: ground spoiled, a layer of cells a map's maker paints and the rules spread (`world.setCells('blight', …)`),
 * drawn by the client's `blightLook`. What it does (who builds on it, who heals on it) is the game's: melee's
 * undead in the example
 *
 * @beta
 */
export const presetBlight: CellLayerDef = defineCellLayer({
	id: 'blight',
	name: 'Blight',
	description: 'Spoiled ground: what the game says of it, a race that builds on it, one that heals on it',
	color: [0.45, 0.3, 0.55]
})
