/*
 * What a map looks like beyond its ground, as data the engine carries and never reads: light, fog, sky, water, weather, tiles' looks (design review E8a: `map.ts` in parts)
 */
import { environmentChanged } from '#engine/engineEvents'
import { replicateEvent } from '../replication'
import { MAX_TILES } from '../tiles'

/**
 * What a map looks like beyond its ground (design review E8c): the engine carries it (in the map, its file, a save,
 * what players are told as it changes: `world.setEnvironment`) and reads none of it but the map's own tiles, which are
 * paint like the game's. An open interface: the client adds what it draws by (its water, light, sky, fog, weather,
 * lights and the rest), as a game adds its commands (`Commands`)
 *
 * @public
 */
export interface MapEnvironment {
	/** Ground of the map's own to paint with, past the game's tiles (see `MapTile`): the rules' paint, by id */
	tiles?: MapTile[]
}

/**
 * A ground of a map's own, to paint with as a game's tiles are (`MapEnvironment.tiles`): to the rules, paint by its id.
 * An open interface: the client adds its look (its picture, colour, pattern)
 *
 * @beta
 */
export interface MapTile {
	/** Its id in the map's paint (`GameMap.tileset`): none of the game's tiles' */
	id: string
	/** What the editor's palette calls it */
	name: string
}

/**
 * The ids of a map's own tiles (`MapEnvironment.tiles`)
 *
 * @beta
 */
export const mapTileIds = (environment: MapEnvironment | undefined): string[] => (environment?.tiles ?? []).map((tile) => tile.id)

/**
 * The tiles a world from a map is painted with: the game's, then the map's own that are none of them, as many as a map
 * can hold. The order a played ground's paint is in, and its looks
 *
 * @beta
 */
export function playTileset(gameTiles: readonly string[], environment: MapEnvironment | undefined): string[] {
	const own = mapTileIds(environment).filter((id) => !gameTiles.includes(id))
	return [...gameTiles, ...own].slice(0, MAX_TILES)
}

/** The map's light, fog and sky changed (`world.setEnvironment`): to everyone */
export const toldEnvironment = replicateEvent(environmentChanged, 'environment', ({ environment, over }) => ({
	type: 'environment',
	environment: structuredClone(environment),
	...(over && { over })
}))

/**
 * The light a doodad carries (`MapDoodad.light`), over the one its kind of doodad gives: an open interface the client
 * fills in with what a light of the map is (`MapLightSource`, less where it stands and its name)
 *
 * @beta
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface MapDoodadLight {}
