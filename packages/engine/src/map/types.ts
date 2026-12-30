/*
 * A map's data as the engine reads it: the ground's layers, who plays, what stands on it, its names, and the constants they go by (design review E8a: `map.ts` in parts)
 */
import type { GameData } from '../gameData'
import type { AreaShape } from '../areas'
import type { PlayerId } from '../entity'
import type { GeneratedWith } from '../generate'
import type { Vec2 } from '../math'
import type { MapDoodadLight, MapEnvironment } from './look'

/**
 * A map: the ground and what stands on it when the game begins, as data. The editor makes them, scenes play them.
 *
 * The ground is kept in layers that are edited apart and put together into a `Terrain`: the height of the land,
 * cliff levels, ramps between levels, water and paint. The layers are what a map file stores, the terrain is
 * derived from them whenever one changes.
 *
 * @public
 */
export interface GameMap {
	/** The map's name, as lists and the editor show it */
	name: string
	/** A line about the map, for lists of maps */
	description: string
	/**
	 * The game the map was made for, by the id of its module (`Rules.id`): a world is not made from it for
	 * another. For any game when left out, like the maps made before maps said
	 */
	game?: string
	/** The map's width in cells */
	width: number
	/** The map's depth in cells */
	depth: number
	/** How much higher a level stands than the one below */
	cliffHeight: number
	/** Height of the land per vertex, row by row, before cliffs and water */
	ground: Float32Array
	/** Cliff level per cell */
	levels: Uint8Array
	/** 1 where a cell is part of a ramp: the levels around it are joined by a slope instead of a cliff */
	ramps: Uint8Array
	/** `WATER_*` per cell */
	water: Uint8Array
	/** Paint per cell: 0 for none, otherwise 1 and up into `tileset` */
	tiles: Uint8Array
	/**
	 * The game's own layers of cells (`CellLayerDef`), by id: where the bushes are. A value per cell, row by row. Left
	 * out, or a layer left out, for none
	 */
	cells?: Record<string, Uint8Array>
	/**
	 * What is kept off each cell by hand, as the editor's pathing brush paints it: `BLOCKS_BUILD` (no building there),
	 * `BLOCKS_WALK` (nothing walks or builds there), 0 for nothing. With what doodads keep off, into `Terrain.blocked`:
	 * no-build zones, invisible walls. Left out for none. While the game runs, a game blocks the way with obstacles
	 * (`world.nav.addObstacle`) and keeps buildings off with the `canPlace` hook
	 */
	pathing?: Uint8Array
	/**
	 * The tiles the paint of `tiles` is, by name: index 1 is the first. The game's own list, as the map is opened with
	 * a game (`adoptTileset`); names the game does not have come after it, kept for the file
	 */
	tileset: string[]
	/** The players who can take part. Neutral and the creeps are always there on top of these */
	players: MapPlayer[]
	/** What stands on the map when the game begins: units, buildings, trees, mines */
	objects: MapObject[]
	/** The creep camps of the map */
	camps: MapCamp[]
	/** Parts of the map the rules watch by name: who walks in and out (see `MapRegion`) */
	regions: MapRegion[]
	/** Spots the rules know by name: where a wave comes in, where a hero waits (see `MapPoint`) */
	points: MapPoint[]
	/** Lines the rules know by name: a road, a patrol route (see `MapPath`) */
	paths: MapPath[]
	/** Scenery, which the rules do not know of but where it blocks (see `MapDoodad`) */
	doodads: MapDoodad[]
	/** Views of the map saved under names (see `MapCamera`) */
	cameras: MapCamera[]
	/** Groups what is placed can be drawn from when the game starts, and tables of what drops (see `MapRandomGroup`) */
	randomGroups?: MapRandomGroup[]
	/** The tables of what dropped things come from, by name (`MapObject.drops`) */
	itemTables?: MapItemTable[]
	/**
	 * The map's own definitions (campaign plan RC8), a `data.json` as the game's has it (`GameData`): laid over the
	 * game's data as a world is made from the map, before its rules are checked. A footman of 200 health on this map
	 * alone. Its rules hash has them, so a save of it is not one of another map with other definitions
	 */
	definitions?: GameData
	/** Its teams, named, and what their players share (see `MapForce`). Teams by number only when left out */
	forces?: MapForce[]
	/** The races a lobby offers its players who have none fixed (`MapPlayer.race`), by id. All of the game's when left out */
	races?: string[]
	/** Who made it */
	author?: string
	/** The map's checks it does not want, by their rules' ids (`MapProblem.rule`): a desert map with no path to its mines */
	silence?: string[]
	/** Who it is for, as lists show it: "2 players", "2 v 2" */
	meantFor?: string
	/**
	 * Whether the whole map starts explored for everyone, the fog over it all the same: its ground, and what stands on it
	 * and belongs to no player (trees, mines, neutral buildings), seen from the first moment. Yes or no over the game's
	 * (`FogSettings.startExplored`); the game's when left out
	 */
	explored?: boolean
	/** What the loading screen says while it loads */
	loading?: string
	/** A picture of it, for lists of maps: a small PNG as a data URL, made from its ground in the editor */
	preview?: string
	/** What the map looks like beyond its ground: its water, light, sky (see `MapEnvironment`) */
	environment?: MapEnvironment
	/** The hour the game starts at, and whether it moves (see `MapDay`) */
	day?: MapDay
	/** How it was made, where a generator made it (`generateMap`): the seed and the options, for the same again or another */
	generated?: GeneratedWith
	/**
	 * The part of the map play happens in, in cells, when it is not all of it: nothing on foot goes outside it, nothing
	 * is built there, the camera keeps to it, and the screen darkens what is beyond. Scenery around the edge
	 */
	bounds?: CellRect
	/**
	 * What the game keeps with the map, for its rules to read: a difficulty, the waves of this level. Plain data,
	 * as in a save. The engine never looks inside
	 */
	data: Record<string, unknown>
	/**
	 * What the map's editor keeps with it of its own (what is hidden or locked, its groups, its views, the instances of
	 * prefabs): saved with the map as plain data, read by no game, world or rule, and taken away for play
	 * (`withoutEditor`). The engine never looks inside: the editor says what it holds
	 */
	editor?: Record<string, unknown>
	/**
	 * What the file held that this reader does not know, as it was: written back when the map is saved, so that a map
	 * from a newer editor loses nothing by passing through an older one
	 */
	extra?: Record<string, unknown>
}

/**
 * A seat for a player of the map: the player's id, name, team and colour with the options for what they start with
 *
 * @beta
 */
export interface MapPlayer {
	/** The player's id, the number units and entities are owned by */
	id: PlayerId
	/** The player's name as lobbies show it */
	name: string
	/** The player's team number; players of the same number are allies */
	team: number
	/** The player's colour as red, green and blue in 0..1 */
	color: [number, number, number]
	/** Where their base goes, for a game that gives everyone a start */
	start?: Vec2
	/** Where their view starts, by the name of a camera of the map (`MapCamera`). Over their start when it has one */
	camera?: string
	/**
	 * Who plays them: a person, the computer, or nobody (an open slot left empty). The game's to say when left out: the
	 * game reads it (`world.map.player(id)`), the engine does nothing with it
	 */
	controller?: 'person' | 'computer' | 'nobody'
	/** What they start with, by resource id, over what the game gives everyone */
	resources?: Record<string, number>
	/**
	 * The race they play, fixed by the map (a campaign's), of the game's races (`Rules.races`), or `random`: not
	 * chosen in a lobby. Left to the lobby, or the game's first, when left out
	 */
	race?: string
	/** What the game's own fields for players were set to (`defineMapField` with `for: 'player'`) */
	data?: Record<string, unknown>
}

/**
 * A team of a map, with a name, and what its players share: for the game to read (`world.map.forces`)
 *
 * @beta
 */
export interface MapForce {
	/** The team, as its players have it (`MapPlayer.team`) */
	team: number
	/** The team's name, shown in lobbies and for the game to read */
	name: string
	/** Its players see what each other sees. Teams always do in this engine: kept for the game to read */
	sharedVision?: boolean
	/** Its players can give orders to each other's units: for the game to read */
	sharedControl?: boolean
}

/**
 * A view of the map saved under a name: what the camera looks at, from how far, which way and how steeply. For
 * cinematics (`cut.camera('gate')`), a player's first view, and code (`client.lookFrom('gate')`). The screen's
 *
 * @beta
 */
export interface MapCamera {
	/** The editor's, see `MapRegion.id` */
	id: number
	/** The camera's name, which cinematics and code find it by */
	name: string
	/** The camera's target on the map's x axis, in cells */
	x: number
	/** The camera's target on the map's z axis, in cells */
	z: number
	/** How far the camera is from what it looks at */
	distance: number
	/** Radians around the vertical axis, 0 looking north, and between the view and the ground */
	yaw: number
	/** The angle between the view and the ground, in radians */
	pitch: number
}

/**
 * Something that stands on the map when the game begins: a unit, a building, a tree, a mine
 *
 * @beta
 */
export interface MapObject {
	/** The object's id on the map, used by the editor */
	id: number
	/** The id of the unit type placed */
	type: string
	/** The player that owns it (`MAP_NEUTRAL` or `MAP_CREEPS` for the neutral and the creeps) */
	owner: PlayerId
	/** Where it stands on the map's x axis, in cells */
	x: number
	/** Where it stands on the map's z axis, in cells */
	z: number
	/** The way it faces in radians, the way entities do (0 is along +z) */
	facing: number
	/** How big it is drawn */
	scale: number
	/** Which of the models of its type it is drawn with, for things that come in kinds like trees. Left out: one picked for it */
	look?: string
	/**
	 * The random group it is drawn from when the game starts (`MapRandomGroup`, by name): `type` is what the editor
	 * shows until then
	 */
	random?: string
	/** The item table it drops from when it dies (`MapItemTable`, by name) */
	drops?: string
	/**
	 * A name of its own, for the rules to find it by (`world.named('gate')`). No two things on a map have the same,
	 * whatever they are
	 */
	name?: string
	/** The health it starts with, as a part of what it can have: 0.5 is half. All of it when left out */
	health?: number
	/** The mana it starts with, as a part of what it can have. What its type starts with when left out */
	mana?: number
	/** For a hero: the level it starts at */
	level?: number
	/** For a hero: what it has learned already, as the level of each ability by id. As far as its level lets it */
	abilities?: Record<string, number>
	/** The items it carries, by the id of each, as far as it has room */
	items?: string[]
	/** For a resource: how much there is of it. What its type holds when left out */
	amount?: number
	/** For a building: it starts as a site that is still to be built */
	underConstruction?: boolean
	/** Seconds until it is gone, for what is not there to stay */
	lifetime?: number
	/**
	 * What it is doing as the game begins, its own orders and no player's, one after the other (campaign plan MS2): a
	 * guard walking a patrol route, a caravan on its road. Nothing but what a unit does by itself when left out
	 */
	orders?: MapObjectOrder[]
	/**
	 * What the game's own fields were set to, by the id of each (see `defineMapField`). The engine does not look
	 * inside: the `mapObject` hook hands it to the game
	 */
	data?: Record<string, unknown>
}

/**
 * An order a unit of the map is given as the game begins (`MapObject.orders`): to go somewhere (`move`), to walk to
 * and fro fighting what it meets (`patrol`), to stand somewhere and fight what comes near, coming back after
 * (`guard`), to stand its ground (`hold`); to a point, or along a path of the map by its name, bend after bend (a
 * patrol along one walks it back and forth)
 *
 * @beta
 */
export interface MapObjectOrder {
	/** What the order is: `move` to a point or along a path, `patrol`, `guard` or `hold` */
	kind: 'move' | 'patrol' | 'guard' | 'hold'
	/** The name of a path of the map it follows, bend after bend */
	path?: string
	/** The point it goes to, or guards */
	point?: Vec2
}

/**
 * A named part of the map, which becomes an area of the world made from it (`AreaDef`): the rules hear who walks in
 * and out (`enteredArea`, `leftArea`) and ask who is in it (`world.areas`), by its name
 *
 * @beta
 */
export interface MapRegion {
	/** The editor's, to tell regions apart while one is renamed. The world knows it by its name */
	id: number
	/** What the rules know it by. No two things on a map have the same, whatever they are */
	name: string
	/** The shape of the region: a circle or a rectangle (`AreaShape`) */
	shape: AreaShape
	/** What it is drawn in, in the editor, to tell it from the others. The editor picks one when left out */
	color?: [number, number, number]
	/** What the game's own fields for regions were set to, see `MapObject.data`: the `mapRegion` hook hands it to the game */
	data?: Record<string, unknown>
	/**
	 * A cinematic the region plays (ED4): for everyone, once, the first time a unit of a player walks in, unless the game
	 * plays it its own way (`play: 'code'`: the region says which, `world.map.regions`, and the game's rules play it)
	 */
	cinematic?: MapRegionCinematic
}

/**
 * The cinematic a region of the map plays (`MapRegion.cinematic`): which, by its id (`GameView.cinematics.defs`), and who
 * plays it: the engine, as a unit of a player first walks in (`'enter'`, when left out), or the game's own code
 * (`'code'`)
 *
 * @beta
 */
export interface MapRegionCinematic {
	/** The cinematic, by its id: the game's (`GameView.cinematics.defs`) */
	id: string
	/** Who plays it: the engine as a unit of a player first walks in (`'enter'`, when left out), or the game's code */
	play?: 'enter' | 'code'
}

/**
 * A named spot of the map, facing a way: `world.map.point('spawn')`
 *
 * @beta
 */
export interface MapPoint {
	/** The editor's, see `MapRegion.id` */
	id: number
	/** What the rules know it by. No two things on a map have the same, whatever they are */
	name: string
	/** Where it stands on the map's x axis, in cells */
	x: number
	/** Where it stands on the map's z axis, in cells */
	z: number
	/** Radians, the way entities face: 0 is along +z */
	facing: number
	/** What it is drawn in, in the editor */
	color?: [number, number, number]
}

/**
 * Scenery: a model on the map that is no entity of the rules, with no health, owner or place in a snapshot. A rock, a
 * fence, a ruined arch, free to lean, float and stretch. What it keeps off the cells under it (`blocks`) the terrain
 * has, for the paths of units and for building
 *
 * @beta
 */
export interface MapDoodad {
	/** The editor's, see `MapRegion.id` */
	id: number
	/** The model, by its path in `models/`: the map's own, the game's, or a shared one */
	model: string
	/** Where it stands on the map's x axis, in cells */
	x: number
	/** Where it stands on the map's z axis, in cells */
	z: number
	/** How high above the ground under it */
	y?: number
	/** Radians: which way it faces, the way entities do (0 is along +z), then how far it leans forward and to the side */
	yaw: number
	/** How far it leans forward in radians; 0 when left out */
	pitch?: number
	/** How far it leans to the side in radians; 0 when left out */
	roll?: number
	/** How much bigger or smaller it is drawn than it was made, across, up and deep */
	scale: [number, number, number]
	/** A colour it is drawn in, over its own */
	tint?: [number, number, number]
	/** What code knows it by (`client.doodads.named`). Doodads are the screen's: the rules never see them */
	name?: string
	/** What it keeps off the cells within `radius` of its middle: building there, or walking and building. Nothing when left out */
	blocks?: 'build' | 'walk'
	/**
	 * A bridge: walked on, over deep water too, at its height (`y`) above the water. Nothing is built on it. Within
	 * `radius` of its middle
	 */
	bridge?: boolean
	/**
	 * A gate: it keeps walking off the cells within `radius` while it is shut, and the rules open and shut it by its
	 * name while the game runs (`setGate`). Shut when the game starts, unless `open`
	 */
	gate?: boolean
	/** Whether the gate starts open; shut when left out */
	open?: boolean
	/** How far around its middle it blocks, in cells */
	radius?: number
	/**
	 * A clip of its model it plays over and over (a windmill's sails, a flag, a chest held open), by its name: none when
	 * left out, or as the game says of its model (`SceneryDef.animation`). It is drawn on its own while it plays
	 */
	animation?: string
	/**
	 * Merged with the scenery near it, to be drawn in one go (`DoodadView`): yes when left out, as far as its model can be.
	 * No keeps it a copy of its model's mesh: for a game's code that reaches for it
	 */
	batch?: boolean
	/**
	 * This one's lights otherwise than its model's (`GameView.ground.scenery`): put out (`on: false`: what shines in its
	 * model, a lit window, is dark then too), another colour, brighter, further. Laid over every light its model gives
	 */
	light?: MapDoodadLight
	/**
	 * How this one is drawn by distance, over its model's (`MapDetail`): pinned to a level by its index (`level`: 0 always at
	 * full), or levels of its own. As its model when left out
	 */
	detail?: MapDoodadDetail
}

/**
 * One way a thing is drawn, and when, as a map says it (`MapDetail.models`, `MapDoodad.detail`): the client's
 * `DetailLevel` without what only code can say. A level applies when any of its conditions holds; of a thing's levels the
 * last that applies is drawn, the first being its full self
 *
 * @beta
 */
export interface MapDetailLevel {
	/** What is drawn: a picture of the model (`impostor`), or nothing (`none`). The model, or `model`, when left out */
	draw?: 'impostor' | 'none'
	/** Another model, by its path in `models/`, in place of the thing's own */
	model?: string
	/** Or a lighter version of the full model made from it: this part of its triangles (0.25) */
	ratio?: number
	/** From this far from the camera, in cells */
	from?: number
	/** Or: once the thing is at most this tall on the screen, in pixels */
	under?: number
	/** Or: while the camera is over a region of the map, by its name; or not over it (`!name`) */
	region?: string
	/**
	 * How its file is loaded: with the model (`eager`), once something comes near wanting it (`lazy`, when left out: within
	 * half again its distance), by code alone (`never`), or as the camera comes over a region of the map, by its name
	 */
	load?: 'eager' | 'lazy' | 'never' | { region: string }
	/**
	 * The level its shadow is drawn at, by index: a lighter one is cheaper, and nobody sees a leaf's shadow. One of nothing
	 * casts none. As the shadows' bias says when left out (`MapDetail.shadowBias`), else the level it is drawn at
	 */
	shadow?: number
}

/**
 * How one doodad is drawn by distance (`MapDoodad.detail`)
 *
 * @beta
 */
export interface MapDoodadDetail {
	/** Always at this level, by its index: 0 at full */
	level?: number
	/** Its own levels, over its model's */
	levels?: MapDetailLevel[]
}

/**
 * How much detail things are drawn with by their distance on a map (`MapEnvironment.detail`), over the game's
 * (`GameView.world.detail`): a forest map drawn lighter. The screen's: the rules never see it
 *
 * @beta
 */
export interface MapDetail {
	/** Every distance a level starts from, times this: under 1 lighter sooner, over 1 later. The game's when left out */
	scale?: number
	/** Past this far from the camera, in cells, no scenery, tree or mine is drawn at all, nor casts a shadow. None when left out */
	cull?: number
	/**
	 * How many cells past the edges of the view what is there is drawn already, so that it is ready (its pictures, its
	 * shaders, its scenery merged) before the camera brings it in: no trees coming in as the view moves, for a little more
	 * drawn off the screen. The game's when left out
	 */
	preload?: number
	/**
	 * How many levels coarser than it is drawn at a thing casts its shadow, where its level does not say (`shadow`): 1
	 * draws a tree's shadow at its next lighter level. The game's when left out
	 */
	shadowBias?: number
	/** The levels of every model that has none said of it, over the game's (`GameView.world.detail.levels`) */
	levels?: MapDetailLevel[]
	/** A model's levels, by its path in `models/`, over its own and the game's */
	models?: Record<string, MapDetailLevel[]>
}

/**
 * A group a placed thing is drawn from when the game starts (random groups, as classic map editors have them): one of these types by
 * weight, or any creep of a level ("a level 3 creep")
 *
 * @beta
 */
export interface MapRandomGroup {
	/** The group's name, which `MapObject.random` names it by */
	name: string
	/** One of these, more likely by its weight */
	choices?: { type: string; weight: number }[]
	/** Or any unit type with a bounty, of this level */
	level?: number
}

/**
 * What something drops when it dies (item tables, as classic map editors have them): one item by weight, or none
 *
 * @beta
 */
export interface MapItemTable {
	/** The table's name, which `MapObject.drops` names it by */
	name: string
	/** The lines of the table, one of which is picked by weight */
	items: MapItemTableEntry[]
	/** How likely it is to drop anything, 0..1. Always when left out */
	chance?: number
}

/**
 * A line of an item table (`MapItemTable.items`): an item by id, or any item of a level, a class, or both (campaign
 * plan GP3: `{ level: 3, weight: 2 }`), its weight shared among those of the game that match
 *
 * @beta
 */
export interface MapItemTableEntry {
	/** The item's id, for a line that names one */
	item?: string
	/** The level of item it stands for, for a line that does not name one */
	level?: number
	/** The class of item it stands for, for a line that does not name one */
	class?: string
	/** How likely this line is among the table's, relative to the others' weights */
	weight: number
}

/**
 * What a doodad keeps off a cell, in `Terrain.blocked`: building, walking too, or building on a bridge one walks on
 *
 * @beta
 */
export const BLOCKS_BUILD = 1
/**
 * The `Terrain.blocked` value for a cell where walking and building are both kept off
 *
 * @beta
 */
export const BLOCKS_WALK = 2
/**
 * The `Terrain.blocked` value for a bridge: walked on, nothing built on it
 *
 * @internal
 */
export const BRIDGE = 3

/**
 * A named line of the map, through points in order, with a width: `world.map.path('road')` (see `Path`)
 *
 * @beta
 */
export interface MapPath {
	/** The editor's, see `MapRegion.id` */
	id: number
	/** What the rules know it by. No two things on a map have the same, whatever they are */
	name: string
	/** The points of the path in order, in cells */
	points: Vec2[]
	/** How wide it is, in cells: what it paints and keeps clear, and what `Path.contains` says is on it */
	width: number
	/** A tile of the game's, by id, that the ground under it is painted with, over the map's own paint */
	paint?: string
	/** Nothing may be built on it: a road the invaders need to get through */
	keepClear?: boolean
	/** What it is drawn in, in the editor */
	color?: [number, number, number]
	/**
	 * A road's or a river's bed under it, carved in the ground and painted each time the terrain is worked out (the
	 * map's own heights stay as they are, so the bed follows the path wherever its points go): `PathProfile`
	 */
	profile?: PathProfile
}

/**
 * The bed a path carves, as a road or a river: its middle as smooth along it as a road is (the land along it averaged
 * over four cells each way), lowered by `depth`, level across `width`, eased into the land over `banks` cells each
 * side; painted with `ground`, and with water in it for a river
 *
 * @beta
 */
export interface PathProfile {
	/** How wide the bed is, in cells: the path's own width when left out */
	width?: number
	/** How far below the land along it the bed is (0, a road; a river's bed with its water), in the heights' units */
	depth?: number
	/** A tile of the game's the bed is painted with, by id (over the path's `paint`) */
	ground?: string
	/** Over how many cells each side the bed is eased into the land: 2 when left out */
	banks?: number
	/** Water in the bed: deep where `depth` is 1 or more, else shallow (a river, a ford) */
	water?: boolean
}

/**
 * The time of day of a map, in a game with days (`Rules.day`). The rules': what is done at night is done by it
 *
 * @beta
 */
export interface MapDay {
	/** The hour the game starts at. The game's when left out */
	start?: number
	/** The hour stays where it starts: always night, always noon */
	still?: boolean
}

/**
 * Creeps that guard a spot
 *
 * @beta
 */
export interface MapCamp {
	/** The map's id for the camp, used by the editor */
	id: number
	/** Where the camp stands on the map's x axis, in cells */
	x: number
	/** Where the camp stands on the map's z axis, in cells */
	z: number
	/** Unit types, the first one stands in the middle */
	units: string[]
	/** A name of its own, for the rules to find it by (`campNamed(world, 'ogres')`), see `MapObject.name` */
	name?: string
	/** What the game's own fields for camps were set to, see `MapObject.data`: the `mapCamp` hook hands it to the game */
	data?: Record<string, unknown>
	/** Seconds after it is cleared that it comes back (see `Camp.respawn`). The game's rule when left out */
	respawn?: number
}

/**
 * The format map files are written in. It goes up when a file of the format before would be read wrongly: a field
 * that changes what it means, or one a reader must not ignore. A step in `MIGRATIONS` then brings older files up to
 * it. A field that is merely new, and can be left out, needs no new format: a reader that does not know it carries
 * it along (`GameMap.extra`, and whatever an object, a player or a camp holds besides what is known)
 *
 * @internal
 */
export const MAP_FORMAT = 3
/**
 * Owner of trees, mines and whatever belongs to nobody
 *
 * @beta
 */
export const MAP_NEUTRAL: PlayerId = 0
/**
 * Owner of the creeps
 *
 * @beta
 */
export const MAP_CREEPS: PlayerId = 90
/**
 * Players a map may have at most, whatever the game: each could be a team of its own, and the fog of war keeps 32
 * teams apart (`MAX_FOG_TEAMS`). How many a game allows is its own (`Rules.maxPlayers`, 8 when it says nothing)
 *
 * @beta
 */
export const MAX_MAP_PLAYERS = 32
/**
 * Players a game allows on a map when it does not say (`Rules.maxPlayers`)
 *
 * @internal
 */
export const DEFAULT_MAX_PLAYERS = 8
/**
 * Highest cliff level
 *
 * @beta
 */
export const MAX_LEVEL = 4
/**
 * Cells a ramp reaches out on either side of where its slope is: long enough to walk up
 *
 * @internal
 */
export const RAMP_REACH = 3

/**
 * The colours players are given by their number, in 0..1; past the end they start again
 *
 * @beta
 */
export const PLAYER_COLORS: [number, number, number][] = [
	[0.16, 0.38, 0.95],
	[0.85, 0.14, 0.12],
	[0.1, 0.72, 0.62],
	[0.55, 0.2, 0.8],
	[0.95, 0.85, 0.15],
	[0.95, 0.55, 0.12],
	[0.25, 0.75, 0.2],
	[0.9, 0.45, 0.7],
	// past eight, as the classic twenty-four go on: each told apart from the eight and from each other
	[0.58, 0.58, 0.6],
	[0.5, 0.75, 0.95],
	[0.06, 0.38, 0.27],
	[0.45, 0.28, 0.1],
	[0.55, 0.05, 0.12],
	[0.05, 0.08, 0.45],
	[0.25, 0.85, 0.85],
	[0.72, 0.6, 0.95],
	[0.92, 0.82, 0.62],
	[0.98, 0.65, 0.5],
	[0.6, 0.95, 0.65],
	[0.82, 0.78, 0.98],
	[0.18, 0.18, 0.2],
	[0.95, 0.95, 0.95],
	[0.05, 0.6, 0.3],
	[0.6, 0.45, 0.2]
]

/**
 * Makes the `MapPlayer` for a player's id, with the default name `Player <id>`, its own team and the colour from `PLAYER_COLORS`
 *
 * @beta
 */
export const playerSlot = (id: number): MapPlayer => ({ id, name: `Player ${id}`, team: id, color: PLAYER_COLORS[(id - 1) % PLAYER_COLORS.length] })

/**
 * The options `createMap` makes a map with
 *
 * @beta
 */
export interface NewMapOptions {
	/** The map's name: `New map` when left out */
	name?: string
	/** The map's width in cells */
	width: number
	/** The map's depth in cells */
	depth: number
	/** Height of the land everywhere */
	height?: number
	/** How many player slots the map has: 2 when left out */
	players?: number
	/** The game it is for, see `GameMap.game` */
	game?: string
	/** The tiles it can be painted with, by name: the game's (`registry.tiles`). None when left out */
	tileset?: string[]
}

/**
 * Flat grass, two players and nothing on it
 *
 * @beta
 */
export function createMap(options: NewMapOptions): GameMap {
	const { width, depth, height = 1, players = 2 } = options
	const cells = width * depth
	return {
		name: options.name ?? 'New map',
		description: '',
		...(options.game !== undefined && { game: options.game }),
		width,
		depth,
		cliffHeight: 3,
		ground: new Float32Array((width + 1) * (depth + 1)).fill(height),
		levels: new Uint8Array(cells),
		ramps: new Uint8Array(cells),
		water: new Uint8Array(cells),
		tiles: new Uint8Array(cells),
		tileset: [...(options.tileset ?? [])],
		players: Array.from({ length: players }, (_, i) => playerSlot(i + 1)),
		objects: [],
		camps: [],
		regions: [],
		points: [],
		paths: [],
		doodads: [],
		cameras: [],
		data: {}
	}
}

/**
 * A rectangle of a map, in cells
 *
 * @beta
 */
export interface CellRect {
	/** The rectangle's first cell on the x axis */
	x: number
	/** The rectangle's first cell on the z axis */
	z: number
	/** How many cells across it is */
	width: number
	/** How many cells down it is */
	depth: number
}

/**
 * The smallest a map can be made, each way: the editor's, and the size a map file is read at
 *
 * @internal
 */
export const MIN_MAP_SIZE = 8
/**
 * The largest, the same for the editor and a map file. 512 until a game needs more (S37 is what makes more cost little)
 *
 * @beta
 */
export const MAX_MAP_SIZE = 512
