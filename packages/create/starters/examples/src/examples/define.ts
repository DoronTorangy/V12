/**
 * What an example is, on the rules' side: its place in the list, its words, its map and what it starts on it. The engine
 * alone (`@v12-engine/engine`), so the page, the server, a worker and the tests read it with nothing of the client. How
 * an example looks and the controls beside it are its category's `looks.ts` (`ExampleLook`, `src/shell/look.ts`),
 * fetched with the game's look
 */
import { createMap, exactMath, type Game, type GameMap, type GameStart, type MapEnvironment, presetTiles } from '@v12-engine/engine'

/** The categories of the list, in its order: an example names one by its id */
export const CATEGORIES = [
	{ id: 'mechanics', title: 'Core mechanics', summary: 'Selection, orders, paths, combat, sight and fog: what every game here is made of' },
	{ id: 'abilities', title: 'Abilities', summary: "The engine's own abilities and effects, each cast on something to see what it does" },
	{ id: 'moba', title: 'Like a MOBA', summary: 'Heroes, skillshots, lanes, a shop and items, as a classic MOBA has them' },
	{ id: 'rts', title: 'Like an RTS', summary: 'Bases, workers, building and training, armies and heroes, as a classic RTS has them' },
	{ id: 'fx', title: 'Effects', summary: 'Every effect the client draws: missiles, impacts, auras, beams, fields and more' },
	{ id: 'custom-fx', title: 'Your own effects', summary: 'Effects made in code: particles, meshes, shaders and lights of your own' },
	{ id: 'animation', title: 'Animation', summary: "Models' clips: walking, attacking, blending, timed to what happens" },
	{ id: 'custom-animation', title: 'Your own animation', summary: 'Moves made in code: poses, springs, tweens and bones driven by hand' },
	{ id: 'destruction', title: 'Destruction', summary: 'Buildings, trees, rocks and grass broken apart, split into pieces that fall' },
	{ id: 'construction', title: 'Construction', summary: 'Buildings rising as they are built, stage by stage' },
	{ id: 'nature', title: 'Nature and weather', summary: 'Trees, grass, water and waterfalls, clouds, mist, rain and snow, the time of day, fire' },
	{ id: 'post', title: 'Post-processing', summary: 'The picture after it is drawn: bloom, colour, depth of field, outlines and more' },
	{ id: 'dynamic-map', title: 'A changing map', summary: 'Ground raised, dug, painted and made while the game runs' },
	{ id: 'cinematics', title: 'Cinematics', summary: 'Cameras, timelines, letterboxing and scenes played in the game' },
	{ id: 'dialogs', title: 'Dialogue', summary: 'Characters talking, choices, portraits and messages' },
	{ id: 'gui', title: 'Interfaces', summary: "The HUD's parts, and interfaces of your own in Solid and plain HTML" },
	{ id: 'showcase', title: 'Showcase', summary: 'Larger scenes that put many parts together' },
	{ id: 'performance', title: 'Performance', summary: 'Thousands of units, crowds, and what the engine keeps fast' }
] as const

/** A category's id */
export type CategoryId = (typeof CATEGORIES)[number]['id']

/**
 * An example on the rules' side: what the list shows of it, and the world it plays. Its scene's id is its `id`, so the
 * page's address opens it straight (`/?fx-fireball`)
 */
export interface ExampleDef {
	/** Its id, unique among them all, starting with its category's (`fx-fireball`): the scene's id and the address */
	id: string
	/** Which category it is listed under */
	category: CategoryId
	/** Its name in the list */
	title: string
	/** One or two sentences: what it shows, and what to do to see it */
	summary: string
	/** Words the list's search finds it by besides its name and summary */
	tags?: readonly string[]
	/** The map it plays: a flat field of 48 cells a side with one player when left out (`exampleField`) */
	map?: () => GameMap | Promise<GameMap>
	/** What it puts in the world once it is made, before anyone plays: units, buildings, scenery, a timer */
	start?: GameStart
	/** A look of the world over the map's own: sky, light, mist, weather. One of the view's by name, or given whole */
	environment?: string | MapEnvironment
	/** Whether the player sees the whole map, no fog of war: yes when left out */
	reveal?: boolean
	/** The files of the rules' side that make it, shown in the list's Source (paths in `src/`) */
	source?: readonly string[]
}

/** What a category's `index.ts` gives: its examples, and what it adds to the game's rules (units, abilities, commands) */
export interface ExampleCategory {
	examples: readonly ExampleDef[]
	/** Registers what its examples need on the game: called once, as the rules are put together (`src/rules.ts`) */
	rules?: (game: Game) => void
}

/** The ids of the tiles, the engine's of an RTS (grass, dark grass, dirt, road, sand, rock, snow) */
export const tiles = [...presetTiles]

/**
 * A field to play an example on: flat, of `size` cells a side, `players` players with a start each (the first in the
 * middle, the others round it), painted grass. What an example plays when it says no map
 */
export function exampleField(options: { name?: string; size?: number; players?: number; tile?: string } = {}): GameMap {
	const { name = 'Field', size = 48, players = 1, tile = 'grass' } = options
	const map = createMap({ name, width: size, depth: size, players, game: 'examples', tileset: tiles.map((each) => each.id) })
	const paint = map.tileset.indexOf(tile) + 1
	if (paint > 0) map.tiles.fill(paint)
	map.players.forEach((player, index) => {
		const angle = (index / Math.max(1, players)) * Math.PI * 2
		const away = index === 0 ? 0 : size / 3
		player.start = { x: size / 2 + exactMath.cos(angle) * away, z: size / 2 + exactMath.sin(angle) * away }
	})
	return map
}
