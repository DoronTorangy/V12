/**
 * What the ground of a map can be painted with, named by the game: grass, road, sand. A cell holds the index of its
 * paint: 0 for none, left to the slope and the height, and 1 and up for the game's tiles in the order it gives them
 * (`Rules.tiles`). The rules read and paint by name (`registry.tile('road')`); what each looks like is the
 * view's (`GameView.ground.tiles`).
 *
 * A map file says the name of each index it was painted with (`GameMap.tileset`), so that a map keeps its paint when
 * the game adds tiles or puts them in another order: it is brought in line with the game's list by name
 *
 * @beta
 */
export interface TileDef {
	/** Shared by every game, like other ids */
	id: string
	/** What the editor's palette calls it */
	name: string
	/**
	 * How fast one on foot goes over it, as a multiplier of its speed: mud at 0.5, a road at 1.2. 1 when left out. What
	 * flies or sails is not slowed; the game's own `moveSpeed` rule keeps the last word (`groundSpeedAt`)
	 */
	speed?: number
}

/**
 * Typed help for writing a tile
 *
 * @beta
 */
export const defineTile = (def: TileDef): TileDef => def

/**
 * The most tiles a game can have: a cell holds its tile in a byte, and 0 is none
 *
 * @beta
 */
export const MAX_TILES = 255

/**
 * The tiles every map was painted with before maps said which: the client's list as it was then, by index. A map
 * file of format 1 means these
 *
 * @internal
 */
export const LEGACY_TILESET: readonly string[] = ['grass', 'darkGrass', 'dirt', 'road', 'sand', 'rock', 'snow']

/**
 * The index of each tile of `from` in `to`, by name: what turns paint made with one list into paint of the other.
 * A name `to` does not have is 0, no paint
 *
 * @internal
 */
export function tileRemap(from: readonly string[], to: readonly string[]): Uint8Array {
	const table = new Uint8Array(from.length + 1)
	from.forEach((id, i) => (table[i + 1] = to.indexOf(id) + 1))
	return table
}
