/**
 * The rules: what there is, its maps, and what happens once a game starts, on the game (`createGame`), the one object
 * the page, the server and the tests take (`src/game.ts` gives it its look). The engine alone
 * (`@v12-engine/engine`), so they all play the same game, and a worker of the page's reads it with nothing of the
 * client (`src/generate.worker.ts`). Start here: a unit type is a `game.unit`
 */
import {
	createGame,
	createMap,
	defineCommand,
	defineIds,
	type GameMap,
	hotGame,
	type IdOf,
	oneOf,
	type PlayerId,
	presetGenerator,
	presetTiles,
	type Vec2,
	type World
} from '@v12-engine/engine'
// import { mapsFrom } from '@v12-engine/engine'
// import field from './maps/field.vgmap.json'

/** The ids of the game's unit types, named once: `UNIT.scout` everywhere else */
export const UNIT = defineIds('scout', 'footman')
export type Unit = IdOf<typeof UNIT>

/**
 * What the ground can be painted with: the engine's tiles of an RTS (grass, dark grass, dirt, road, sand, rock, snow),
 * which the map editor's Paint offers and the rules read (`world.registry.tile('road')`). How each looks is the view's
 * (`ground.tiles` in `src/view.ts`). A game's own goes beside them (`defineTile({ id: 'lava', name: 'Lava' })`), its look
 * there; a map keeps its paint by these names, so their order can change
 */
const tiles = [...presetTiles]

/*
 * Heroes, items and their shop, when the game wants them: the engine has a set of each to take whole or in part
 * (`useDefaults` round what `createGame` is given), each a choice of its own, all of it turned off by leaving it out:
 *
 *   import { defaultCallingSet, defaultHeroSpellSet, defaultItemSet, heroesPack, useDefaults } from '@v12-engine/engine'
 *   export const game = createGame(
 *     useDefaults({ id: 'test-game', name: 'Test game', units: [], packs: [heroesPack()], resources: [{ id: 'gold', name: 'Gold' }], currency: 'gold' }, [defaultItemSet, defaultHeroSpellSet(), defaultCallingSet()], {
 *       items: { except: ['bloodreaver'] },    // the item tree but some, or { only: [...] }, { with: [...my own] }, { change: {...} }
 *       heroSpells: { only: ['flash', 'barrier'] }
 *     })
 *   )
 *
 * - the items (`defaultItemSet`, priced in gold): about fifty in a build tree, with their tags (the shop's search and filters,
 *   `Rules.tags`) and the callings they suit; a unit sells them with `sells`, and `settings: { shop: { undo: 10 } }`
 *   says how long a purchase can be taken back
 * - the hero spells (`defaultHeroSpellSet()`): Flash, Barrier and the rest, two a hero (`hero.spells`, keys D and F)
 * - the callings (`defaultCallingSet()`): what a hero is good at (`hero.callings: { vanguard: 3 }`), which the shop
 *   suggests by; a hero's innate passive is `hero.innate`
 * - the heroes pack (`heroesPack({ assistTime, shutdownGold, buybackCost, ... })`): heroes' levels, assists, kill streaks
 *   and buyback, each a rule of its own to change or turn off
 *
 * How their attacks look (several clips in turn, `UnitLook.attacks`) and how hits feel (`GameView.feel`) are the view's:
 * `src/view.ts`
 */
export const game = createGame({
	// the maps of this game say they are its own by this id: change it, and change theirs (`"game"`) with it
	id: 'test-game',
	name: 'Test game',
	// a view that names what the rules do not have (a look for no unit type) stops the page, saying what was meant
	checkView: 'throw',
	tiles,
	/**
	 * Its generator of maps: the map editor's File › New map from a generator. The engine's preset (hills, water, ramps,
	 * the paint, the starts, trees and rocks) with the shared art's trees and rocks; a game's own passes go in its list
	 * (`presetGenerator(...).passes`, or a `MapGenerator` of its own: `terrainPass`, `scatterPass`…)
	 */
	generator: presetGenerator({
		trees: ['forest/common_tree_1.glb', 'forest/common_tree_2.glb', 'forest/common_tree_5.glb', 'forest/pine_1.glb', 'forest/pine_3.glb'],
		rocks: ['forest/rock_medium_1.glb', 'forest/rock_medium_2.glb', 'forest/rock_medium_3.glb'],
		// the forest's trees are near 4 high as they are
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

game.unit({
	id: UNIT.footman,
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 480, attackDamage: 12, attackSpeed: 1.25, attackRange: 0.5, armor: 10, moveSpeed: 4.05 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
})

/**
 * The maps of the game. There is one, made here in code: a flat field of 32 cells a side, a player with a start in its
 * middle, and a road across it.
 * The map editor (`npm run dev`, then `/?editor`) opens it, and Save writes it into `src/maps/field.vgmap.json`. From
 * then on the file is the map: give it here in its place, as the lines below say, and `flatField` can go
 */
function flatField(): GameMap {
	const map = createMap({ name: 'Field', width: 32, depth: 32, players: 1, game: 'test-game', tileset: tiles.map((tile) => tile.id) })
	map.players[0].start = { x: 16, z: 16 }
	// a cell's paint is the place of its tile in the map's tileset, from 1 (0 is none: the ground's own colour)
	const road = map.tileset.indexOf('road') + 1
	for (let z = 20; z < 22; z++) for (let x = 0; x < map.width; x++) map.tiles[z * map.width + x] = road
	return map
}

// the maps by name, the first the one a game is on when nothing says which (and the one a map editor opens first). The
// maps the game ships: a save of a game on one of them keeps only what changed of its ground
// once the editor has saved the field: game.maps(mapsFrom({ './maps/field.vgmap.json': field }))
/**
 * A wider field for an army: what the 100 footmen scene (`src/main.ts`) plays, to see how a crowd of units with a
 * model is drawn up close and far (copies of one mesh beyond 25 cells or off the screen, a skeleton each near and in
 * view)
 */
function armyField(): GameMap {
	const map = createMap({ name: 'Footmen', width: 64, depth: 64, players: 1, game: 'test-game', tileset: tiles.map((tile) => tile.id) })
	map.players[0].start = { x: 32, z: 32 }
	return map
}

game.maps({ field: flatField(), footmen: armyField() })

/** The army sizes the footmen scene switches between (`armyCommand`) */
export const ARMY_SIZES = ['100', '1000'] as const

/** Footmen of a player in a square of ranks round a point, 1.5 apart: 100 is 10 by 10, 1000 is 32 by 32 (24 in the last rank) */
function layArmy(world: World, owner: PlayerId, at: Vec2, count: number): void {
	const side = Math.ceil(Math.sqrt(count))
	const from = -((side - 1) * 1.5) / 2
	for (let i = 0; i < count; i++) {
		const row = Math.floor(i / side)
		const column = i % side
		world.spawn(UNIT.footman, { at: { x: at.x + from + column * 1.5, z: at.z + from + row * 1.5 }, owner })
	}
}

/**
 * The footmen scene's army made again at another size: the sender's footmen taken away, and as many as asked laid out
 * round the middle of the field (`src/armyToggle.ts` sends it). Only on the army field
 */
export const armyCommand = defineCommand('test.army', { count: oneOf(...ARMY_SIZES) }, (world, player, { count }) => {
	if (world.map?.name !== 'Footmen') return
	for (const each of [...world.entities.values()])
		if (each.alive && each.owner === player && each.def.id === UNIT.footman) world.kill(each, undefined, false, 'removed')
	layArmy(world, player, { x: world.terrain.width / 2, z: world.terrain.depth / 2 }, Number(count))
})
game.command(armyCommand)

/**
 * What the game does once a world is made from a map, before anyone plays: a scout for each player with a start, at
 * it. The page, the server and the editor's Play here each run it with the map
 */
game.onStart((world, { map }) => {
	for (const player of map?.players ?? []) {
		if (!player.start) continue
		if (map?.name !== 'Footmen') {
			world.spawn(UNIT.scout, { at: player.start, owner: player.id })
			continue
		}
		// the army field: 100 footmen in ranks of ten round the start (1000 with the scene's button, `armyCommand`)
		layArmy(world, player.id, player.start, 100)
	}
})

// saved while it runs (npm run dev): the game and the editor open take the new version, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))
