import {
	footprintOf,
	type MapCamp,
	type MapDoodad,
	type MapThing,
	type MapPath,
	type MapPoint,
	type MapRegion,
	type MapObject,
	type Vec2,
	type MapEraseKind
} from '@v12-engine/engine'
import type { MapDecal, MapFx, MapLightSource } from '@v12-engine/client'

/*
 * What the map editor's operations are said with: the brushes and their options, what is selected and copied, how a
 * map is kept fair. `MapEditor.ts` gives them all again, for whoever reads them from there
 */

/**
 * What a stroke over the map does
 *
 * @beta
 */
export type BrushTool =
	| 'raise'
	| 'lower'
	| 'smooth'
	| 'flatten'
	| 'setHeight'
	| 'noise'
	| 'terrace'
	| 'erode'
	| 'cliffUp'
	| 'cliffDown'
	| 'ramp'
	| 'unramp'
	| 'deepWater'
	| 'shallowWater'
	| 'dry'
	| 'paint'
	| 'fill'
	| 'flood'
	| 'cells'
	| 'pathing'
	| 'scatter'
	| 'erase'

/**
 * What the erase brush takes away: everything under it (doodads too), the things and camps and no doodad (`things`),
 * doodads alone, camps alone, or one kind of thing (`MapEditorDef.erase`, `DEFAULT_ERASE`)
 *
 * @beta
 */
export type EraseKind = 'everything' | 'things' | 'doodads' | 'camps' | (string & {})

/**
 * What the erase brush can take besides everything and camps, when a game does not say (`MapEditorDef.erase`)
 *
 * @beta
 */
export const DEFAULT_ERASE: MapEraseKind[] = [
	{ id: 'units', name: 'Units', takes: (def) => def.kind === 'unit' },
	{ id: 'buildings', name: 'Buildings', takes: (def) => def.kind === 'building' },
	{ id: 'resources', name: 'Resources', takes: (def) => def.kind === 'resource' },
	{ id: 'trees', name: 'Trees', takes: (def) => def.kind === 'resource' && footprintOf(def).w === 1 && footprintOf(def).d === 1 }
]

/** Where the paint brush paints, as the ground is there: how steep, in degrees, and how high. Anywhere when left out */
export interface PaintWhere {
	minSlope?: number
	maxSlope?: number
	minHeight?: number
	maxHeight?: number
}

export interface BrushOptions {
	/** In world units */
	radius: number
	/** Models the `scatter` brush puts down as doodads instead of a unit type, one picked for every one */
	doodads?: string[]
	/** How fast heights change, in units per second. For scattering, how thick it grows, 0..1 */
	strength: number
	/** What `paint` paints with: the index of a tile, 1 and up (see `GameMap.tileset`) */
	tile: number
	/** The game's layer of cells the `cells` brush paints (`CellLayerDef.id`), and the value it puts there: 0 takes it away */
	cellLayer?: string
	cellValue?: number
	/** What the `pathing` brush keeps off the cells under it (`GameMap.pathing`): `BLOCKS_BUILD`, `BLOCKS_WALK`, or 0 for nothing */
	pathing?: number
	/** The unit type the `scatter` brush puts down: trees, rocks */
	scatter: string
	/** Kinds of it the `scatter` brush puts down, one picked for every one. None: the game picks */
	looks: string[]
	/** How much bigger or smaller what is scattered gets, at most: 0.3 is up to a third */
	variance: number
	/** Round, or square: what of the ground under it the brush takes. Round when left out */
	shape?: 'round' | 'square'
	/**
	 * How soft its edge is, 0..1: 0 works as hard at the edge as in the middle, 1 fades out from the middle all the
	 * way to the edge. 1 when left out
	 */
	softness?: number
	/** The height `setHeight` brings the land to */
	height?: number
	/** How far apart the steps of `terrace` are, in height. 1 when left out */
	step?: number
	/**
	 * The steepest the land stands after `erode`, in height a cell: what is steeper slides down to its foot. 0.5 when
	 * left out
	 */
	talus?: number
	/** What `erase` takes away. Everything when left out */
	erase?: EraseKind
	/** Where `paint` paints: only where the ground is so steep and so high */
	where?: PaintWhere
	/**
	 * A stroke of a brush that draws on the ground (`brushClears`) clears what stands in its way as it goes: the
	 * scenery under the brush (trees, doodads that are no bridge or gate) taken away, and the cells of `clearCells`
	 * under it set to nothing, in the same step as the brush's own. Off when left out
	 */
	clears?: boolean
	/**
	 * The layers of cells a stroke that `clears` sets to nothing under it, by id: the editor gives its layers of grass
	 * and bushes (`EditorFoliageStyles.isFoliage`). The layer the cells brush paints is never one of them. None when left out
	 */
	clearCells?: string[]
}

/** What a placed object starts as, beyond where it stands and whose it is: the properties of `MapObject` the engine knows */
export type ObjectProperties = Pick<
	MapObject,
	'health' | 'mana' | 'level' | 'abilities' | 'items' | 'amount' | 'underConstruction' | 'lifetime' | 'orders'
>
/**
 * A property of a placed object that the engine knows, such as its health or its orders
 *
 * @beta
 */
export type ObjectProperty = keyof ObjectProperties

/**
 * Colours regions are drawn in, one after the other, to tell them apart
 *
 * @beta
 */
export const REGION_COLORS: [number, number, number][] = [
	[0.3, 0.75, 1],
	[1, 0.55, 0.2],
	[0.55, 1, 0.35],
	[1, 0.35, 0.6],
	[0.75, 0.5, 1],
	[1, 0.9, 0.3]
]

/**
 * Something on the map that can have a name, by its id: an object, a camp, a region, a point, a path, a doodad, or a
 * thing of a kind of the game's own (`thing`, with the kind's name)
 *
 * @beta
 */
export type Named =
	| { object: number }
	| { camp: number }
	| { region: number }
	| { point: number }
	| { path: number }
	| { doodad: number }
	| { light: number }
	| { effect: number }
	| { decal: number }
	| { sound: number }
	| { waterfall: number }
	| { mistArea: number }
	| { weatherArea: number }
	| { cloudPatch: number }
	| { pictureZone: number }
	| { thing: number; kind: string }

/**
 * A kind of thing of a game's own, as far as the map's editor knows it: the name its things are kept under in the map's
 * data (`GameMap.data[id]`, a list of `MapThing`), and what one is called in the history ("Put down a clearing")
 */
export interface MapKind {
	id: string
	/** What one is called: `Clearing` */
	name: string
	/** What several are called. The name with an s, when left out */
	plural?: string
	/** What the Hierarchy and the search call one. Its name, or the kind's with its id, when left out */
	label?: (thing: MapThing) => string
}

/**
 * What several of a kind are called: as it says, or its name with an s
 *
 * @beta
 */
export const kindPlural = (kind: MapKind): string => kind.plural ?? `${kind.name}s`

/** Where an object stands, which way it faces and how big it is */
export type ObjectPose = Pick<MapObject, 'id' | 'x' | 'z' | 'facing' | 'scale'>

/**
 * How a map is kept fair to every side while it is made: what a brush does and what is put down is done again
 * mirrored across the middle along x, or along z, or both, or turned around the middle by a half or a quarter turn
 */
export type Symmetry = 'none' | 'x' | 'z' | 'both' | 'half' | 'quarter'

/** A place and the way something faces there */
export interface Facing extends Vec2 {
	facing: number
}

/**
 * What was copied of a map, to be put down again elsewhere on it or on another map (`MapEditor.copy`, `paste`):
 * plain data, as the clipboard holds it, around the middle of what was copied
 */
export interface MapClip {
	kind: 'v12-clip'
	objects: MapObject[]
	camps: MapCamp[]
	regions: MapRegion[]
	points: MapPoint[]
	paths: MapPath[]
	doodads: MapDoodad[]
	/** The map's lights. Left out by a copy made before there were any */
	lights?: MapLightSource[]
	/** The map's effects. Left out by a copy made before there were any */
	fx?: MapFx[]
	/** The map's decals. Left out by a copy made before there were any */
	decals?: MapDecal[]
	/** Things of the game's own kinds, by kind. Left out by a copy made before there were any */
	things?: Record<string, MapThing[]>
}

/**
 * Things put in a line or spread evenly between the first and the last, along x or z
 *
 * @beta
 */
export type Arrangement = 'alignX' | 'alignZ' | 'spreadX' | 'spreadZ'

/**
 * What the selection is spread along (`spreadAlong`): the line from its first thing to its last, or a circle round
 * its middle
 *
 * @beta
 */
export type SpreadShape = 'line' | 'circle'

/** A change to many things at once, around a point: moved by so much, turned by so much, made so much bigger */
export interface Around {
	dx?: number
	dz?: number
	/** Radians, the way facings turn: a quarter takes what was ahead (+z) to the right (+x) */
	turn?: number
	scale?: number
}

/** What new land is made like (`MapEditor.generate`) */
export interface GenerateOptions {
	seed: number
	/** How high the hills are, and how wide, in cells */
	hillHeight?: number
	hillScale?: number
	/** How many plateaus rise from them */
	plateaus?: number
}

/**
 * How the things of a kind are written: put down as a copy (a place moved to where it goes), changed, taken away. The
 * editor's own kinds each by its methods, which check and record what they do; a game's kind as its things
 *
 * @beta
 */
export interface CollectionWriter {
	/** Puts down a copy of one where `place` takes its places, a name of its own where the copied one's is taken: its new id, or nothing where it did not fit */
	add(copied: { id: number }, place: <T extends Vec2>(at: T) => T): number | undefined
	/** Changes one, as a part of a step */
	set(id: number, change: object): void
	/** Takes some away, as a part of a step */
	remove(ids: Iterable<number>): void
}

/**
 * A copy given a name of its own where the copied one's is taken (`gate` is `gate-2`): what a writer puts down
 *
 * @beta
 */
export type Namer = <T extends { name?: string }>(item: T) => T
