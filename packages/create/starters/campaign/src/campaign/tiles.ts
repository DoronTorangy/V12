import { presetTiles } from '@v12-engine/engine'

/**
 * What the ground is painted with: the engine's tiles of an RTS (grass, dark grass, dirt, road, sand, rock, snow),
 * drawn with the client's `TILE_LOOKS`. A tile of the game's own goes beside them: `defineTile({ id, name })` here,
 * its look in the view
 */
export const tiles = [...presetTiles]
