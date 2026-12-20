/**
 * The rules: what there is, its maps, and what happens once a game starts, on the game (`createGame`), the one object
 * the page, the server and the tests take (`src/game.ts` gives it its look). The engine alone
 * (`@v12-engine/engine`), so they all play the same game, and a worker of the page's reads it with nothing of the
 * client (`src/generate.worker.ts`). Start here: a unit type is a `game.unit`
 */
import { createGame, createMap, defineIds, type GameMap, hotGame, type IdOf, presetBlight, presetGenerator, presetTiles } from '@v12-engine/engine'
import { galleryCharacters, galleryMap } from './gallery'
// import { mapsFrom } from '@v12-engine/engine'
// import field from './maps/field.vgmap.json'

/** The ids of the game's unit types, named once: `UNIT.scout` everywhere else */
export const UNIT = defineIds('scout')
/** A unit type of the game: the scout, or one of the shared art's characters (`galleryCharacters`) */
export type Unit = IdOf<typeof UNIT> | (string & {})

/**
 * What the ground can be painted with: the engine's tiles of an RTS (grass, dark grass, dirt, road, sand, rock, snow),
 * which the map editor's Paint offers and the rules read. How each looks is the view's (`ground.tiles` in `src/view.ts`)
 */
const tiles = [...presetTiles]

export const game = createGame({
	// the maps of this game say they are its own by this id: change it, and change theirs (`"game"`) with it
	id: 'gallery',
	name: 'Asset gallery',
	// a view that names what the rules do not have (a look for no unit type) stops the page, saying what was meant
	checkView: 'throw',
	tiles,
	// blight, the engine's ready-made layer of spoiled ground: painted in the map editor, drawn by the client's blightLook
	cellLayers: [presetBlight],
	/**
	 * Its generator of maps: the map editor's File › New map from a generator. The engine's preset (hills, water, ramps,
	 * the paint, the starts, trees and rocks) with the shared art's trees and rocks; a game's own passes go in its list
	 * (`presetGenerator(...).passes`, or a `MapGenerator` of its own: `terrainPass`, `scatterPass`…)
	 */
	generator: presetGenerator({
		trees: ['forest/common_tree_1.glb', 'forest/common_tree_2.glb', 'forest/pine_1.glb', 'forest/pine_2.glb'],
		rocks: ['forest/rock_medium_1.glb', 'forest/rock_medium_2.glb', 'forest/rock_medium_3.glb'],
		treeScale: { scale: 1, vary: 0.2 }
	}),
	// nobody wins or loses yet. `coreVictory` (the last side with something wins) or a system of your own decides it
	victory: null
})

game.unit({
	id: UNIT.scout,
	name: 'Scout',
	kind: 'unit',
	radius: 0.4,
	// no attack yet: give it `attackDamage`, `attackSpeed`, `attackRange` here and an attack in its `attacks`, and it fights
	stats: { health: 100, moveSpeed: 5 },
	sight: 10
})
// each character of the shared art, the player's in the gallery: selected, walked about, playing its clips
for (const character of galleryCharacters())
	game.unit({ id: character.id, name: character.name, kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 10 })

/** A flat field of 32 cells a side, a player with a start in its middle, and a road across it */
function flatField(): GameMap {
	const map = createMap({ name: 'Field', width: 32, depth: 32, players: 1, game: 'gallery', tileset: tiles.map((tile) => tile.id) })
	map.players[0].start = { x: 16, z: 16 }
	// a cell's paint is the place of its tile in the map's tileset, from 1 (0 is none: the ground's own colour)
	const road = map.tileset.indexOf('road') + 1
	for (let z = 20; z < 22; z++) for (let x = 0; x < map.width; x++) map.tiles[z * map.width + x] = road
	return map
}

/**
 * The maps of the game: the gallery of every model of the shared art (`gallery.ts`), and the field, both made here in
 * code; the gallery first, the one a game is on when nothing says which and the one the editor opens first. The map
 * editor (`npm run dev`, then `/?editor`) saves a map into `src/maps/<name>.vgmap.json`. From then on the file is the
 * map: give it here in its place, as the lines above say (`mapsFrom({ './maps/field.vgmap.json': field })`)
 */
game.maps({ gallery: galleryMap(), field: flatField() })

/**
 * What the game does once a world is made from a map, before anyone plays: a scout for each player with a start, at
 * it, and the whole map seen. The page, the server and the editor's Play here each run it with the map
 */
game.onStart((world, { map }) => {
	for (const player of map?.players ?? []) {
		if (player.start) world.spawn(UNIT.scout, player.id, player.start)
		// a gallery is to be seen: the whole map, for good, from the start
		if (map) world.reveal(player.team, { x: map.width / 2, z: map.depth / 2 }, Math.hypot(map.width, map.depth), Infinity, { quiet: true })
	}
})

// saved while it runs (npm run dev): the game and the editor open take the new version, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))
