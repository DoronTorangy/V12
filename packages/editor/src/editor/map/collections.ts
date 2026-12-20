import {
	type AreaRef,
	type AreaShape,
	campFields,
	footprintOf,
	type GameMap,
	type MapCamp,
	type MapDoodad,
	type MapFieldDef,
	type MapObject,
	type MapPath,
	type MapPoint,
	type MapRegion,
	type MapThing,
	mapThings,
	objectFields,
	regionFields,
	type Registry,
	shapeReach,
	type Vec2
} from '@v12-engine/engine'
import type { OutlineGroup } from '../options'
import { fine } from './helpers'
import { kindPlural, type MapKind, type Named } from './types'
import { placedList } from './placedLists'
import type {
	MapCloudPatch,
	MapDecal,
	MapFx,
	MapEmitter,
	MapLightSource,
	MapMistArea,
	MapPictureZone,
	MapWaterfall,
	MapWeatherArea
} from '@v12-engine/client'

/*
 * The kinds of thing on the map as one registry (design review D2): the editor's own (objects, camps, regions, points,
 * paths, doodads, and the lights, effects and decals standing on the map) and the game's (`MapKind`, a collection each), every
 * one a `MapCollection` that says where its things are kept in the map, what they are called, where each stands and
 * which row of the Hierarchy it is under. What touches everything on the map (the selection, the names, the box,
 * framing, what a paste made) goes over `MapCollections.all()` instead of naming the kinds itself, so that a kind of the
 * game's own gets what the editor's own get, and a kind added to the editor is added here once.
 *
 * A thing is still said to be of a kind the way `Named` says it (`{ object: 12 }`, `{ thing: 3, kind: 'spawn' }`):
 * `kindOf`, `idOf` and `named` go between that and a collection's id, and are the one place that knows the keys
 */

/**
 * A kind of thing on the map, by the name of its collection: the editor's own by the map's own field (`objects`,
 * `lights`), a kind of the game's own by its id (`kind:spawner`)
 *
 * @beta
 */
export type CollectionId = BuiltInCollectionId | `kind:${string}`

/**
 * A kind of thing on the map that is the editor's own
 *
 * @beta
 */
export type BuiltInCollectionId =
	| 'objects'
	| 'camps'
	| 'regions'
	| 'points'
	| 'paths'
	| 'doodads'
	| 'lights'
	| 'fx'
	| 'decals'
	| 'sounds'
	| 'waterfalls'
	| 'mistAreas'
	| 'weatherAreas'
	| 'cloudPatches'
	| 'pictureZones'

/**
 * The editor's own kinds, each with the key a `Named` names one of its things by (`{ object: 12 }`), in the order they
 * are listed, copied and counted
 */
const BUILT_IN_KEYS = {
	objects: 'object',
	camps: 'camp',
	regions: 'region',
	points: 'point',
	paths: 'path',
	doodads: 'doodad',
	lights: 'light',
	fx: 'effect',
	decals: 'decal',
	sounds: 'sound',
	waterfalls: 'waterfall',
	mistAreas: 'mistArea',
	weatherAreas: 'weatherArea',
	cloudPatches: 'cloudPatch',
	pictureZones: 'pictureZone'
} as const satisfies Record<BuiltInCollectionId, string>

/**
 * The editor's own kinds, in the order they are listed, copied and counted
 *
 * @internal
 */
export const BUILT_IN_COLLECTIONS = Object.keys(BUILT_IN_KEYS) as readonly BuiltInCollectionId[]

/** The editor's own kind a `Named` key names: `object` → `objects` */
const KEY_COLLECTIONS: Record<string, BuiltInCollectionId | undefined> = Object.fromEntries(
	Object.entries(BUILT_IN_KEYS).map(([id, key]) => [key, id as BuiltInCollectionId])
)

/**
 * The key a `Named` names one of the editor's own kind's things by, and a log's line says it with: `object` for `objects`
 *
 * @internal
 */
export const namedKey = (kind: BuiltInCollectionId): string => BUILT_IN_KEYS[kind]

/**
 * The editor's own kind a `Named` key names (`object` → `objects`), or nothing for a key that is none
 *
 * @internal
 */
export const collectionOfKey = (key: string): BuiltInCollectionId | undefined => KEY_COLLECTIONS[key]

/**
 * The collection of a kind of the game's own, by the kind's id
 *
 * @internal
 */
export const kindCollection = (kind: string): CollectionId => `kind:${kind}`

/**
 * The kind of the game's own a collection is of, or nothing for one of the editor's own
 *
 * @internal
 */
export const thingKindOf = (id: CollectionId): string | undefined => (id.startsWith('kind:') ? id.slice('kind:'.length) : undefined)

/**
 * The collection of what a target names
 *
 * @beta
 */
export function kindOf(target: Named): CollectionId {
	if ('thing' in target) return kindCollection(target.kind)
	const kind = KEY_COLLECTIONS[Object.keys(target)[0]]
	if (!kind) throw new Error(`Nothing on the map is named ${JSON.stringify(target)}`)
	return kind
}

/**
 * The id of what a target names, among its kind
 *
 * @beta
 */
export function idOf(target: Named): number {
	if ('thing' in target) return target.thing
	return Object.values(target)[0] as number
}

/**
 * The id of what a target names, where it is of a kind: nothing for a target of another
 *
 * @internal
 */
export const idIn = (target: Named | null | undefined, kind: CollectionId): number | undefined =>
	target && kindOf(target) === kind ? idOf(target) : undefined

/**
 * A target for a thing of a collection, by its id
 *
 * @beta
 */
export function named(kind: CollectionId, id: number): Named {
	const of = thingKindOf(kind)
	if (of !== undefined) return { thing: id, kind: of }
	return { [BUILT_IN_KEYS[kind as BuiltInCollectionId]]: id } as Named
}

/**
 * Whether two say the same thing of the map
 *
 * @internal
 */
export const sameTarget = (a: Named, b: Named): boolean => kindOf(a) === kindOf(b) && idOf(a) === idOf(b)

/**
 * A kind of thing on the map, as the editor's features see every kind: where its things are kept in the map, what
 * they are called, where each stands, and which row of the Hierarchy it is under. The editor's own kinds and the
 * game's (`MapKind`) are all this, so a feature that touches everything on the map goes over the registry
 * (`MapCollections.all()`) and knows no kind by name
 *
 * @beta
 */
export interface MapCollection<T extends { id: number } = { id: number }> {
	/** The id of the kind of thing the collection keeps, such as `objects` or `lights` */
	readonly id: CollectionId
	/** What one is called and what several are: "light", "lights"; a kind of the game's own as it says ("Clearing") */
	readonly words: { one: string; many: string }
	/** The rows of the Hierarchy its things are listed under: one for most, three for the objects (units, buildings, resources) */
	readonly groups: readonly OutlineGroup[]
	/** Whether every one of them has a name, which is what the rules know it by and cannot be taken away: a region, a point, a path */
	readonly alwaysNamed?: boolean
	/**
	 * Whether each stands at one place, moved by its place alone: what is lined up, spread and faced together. Not a
	 * region (a shape) nor a path (a line of points)
	 */
	readonly stands?: boolean
	/** Whether a copy of one is made where the map's symmetry mirrors it (`mirrorSelection`): objects, camps, points, doodads */
	readonly mirrored?: boolean
	/** Its things, as the map keeps them */
	list(map: GameMap): readonly T[]
	/** Where one stands: its place, a region's middle, a path's first point. Nothing for a path with no points */
	placeOf(item: T): Vec2 | undefined
	/** Every place of one, where it has more than one: a path's points. Its one place when left out */
	placesOf?(item: T): readonly Vec2[]
	/** How far around its place a view takes in to show it: a region's size, a camp's ring. A cell when left out */
	reach?(item: T): number
	/**
	 * How far one covers the ground around its place, for the ground a prefab takes with it (`copyGround`): a building
	 * its footprint's half, a region its size. Half a cell when left out
	 */
	extent?(item: T): number
	/** Its name, where it has one */
	nameOf(item: T): string | undefined
	/**
	 * What one is called where it has no name, in the search and the Hierarchy: `Footman 12`, `Camp 3`, `pine 4`, a
	 * kind of the game's own as it says (`MapKind.label`). Left out by what is not listed so
	 */
	title?(item: T): string
	/** Words more the search finds one by: an object's type, a camp's units */
	searchWords?(item: T): string
	/** What the Hierarchy calls one: its name, or what it is; an object with its type and whose it is (`owner`) */
	listed(item: T, owner: (player: number) => string): string
	/** The row of the Hierarchy one is under (`groups`) */
	groupOf(item: T): OutlineGroup
	/**
	 * The game's own fields of one (`defineMapField`), kept in its `data`: an object's by its type, a camp's, a
	 * region's. None where the game reads it whole (a point, a path) or it has fields of its own (a kind of the game's)
	 */
	fields?(item: T): readonly MapFieldDef[]
	/**
	 * What of one changes as it is moved, turned or sized (`Moving`): its place or places, which way it faces, its size
	 * and shape. The change only, to be written as the collection's things are
	 */
	moved(item: T, moving: Moving): Partial<T>
	/** Which way one faces, where it faces a way at all: a camp faces none */
	facingOf?(item: T): number | undefined
	/** What of one changes as it is turned to face a way */
	faced?(item: T, facing: number): Partial<T>
	/** What of one changes as it is made bigger or smaller by a factor, where it has a size of its own */
	sized?(item: T, factor: number): Partial<T>
	/** How big one is, where it has a size of its own: what a prefab's size is read from */
	sizeOf?(item: T): number
	/**
	 * How high over the ground its name is written on the map, where it has one, by how tall what is drawn of a type is
	 * (`heightOf`): over a unit, on the ground in a region's middle. Left out by what has no name written over it (a
	 * doodad, a light, an effect)
	 */
	labelHeight?(item: T, heightOf: (type: string) => number): number
}

/** What a decal's look is called where it has no name: its id, or a picture's file without its folder and kind */
const decalTitle = (look: string): string => look.slice(look.lastIndexOf('/') + 1).replace(/\.(png|jpe?g|webp)$/i, '')

/** A place moved, as only its place: what a thing's `moved` gives of where it stands */
const placed = (at: Vec2, moving: Moving): Vec2 => {
	const { x, z } = moving.place(at)
	return { x, z }
}

/** A light's way turned with the rest: a spot's cone turns, a light that shines all round has none */
function turnedWay(way: [number, number, number] | undefined, turn: number): [number, number, number] | undefined {
	if (!way || !turn) return undefined
	const cos = Math.cos(turn)
	const sin = Math.sin(turn)
	return [way[0] * cos + way[2] * sin, way[1], -way[0] * sin + way[2] * cos]
}

/** A region's shape moved: a circle grows round its middle; a rectangle stays along the map, and a quarter turn swaps its sides */
function movedShape(shape: AreaShape, moving: Moving): AreaShape {
	const at = placed(shape, moving)
	if (shape.kind === 'circle') return { kind: 'circle', ...at, radius: moving.size(shape.radius * moving.scale) }
	// a polygon: its corners turned and sized round its middle, as the things moved with it
	if (shape.kind === 'polygon') {
		const cos = Math.cos(moving.turn)
		const sin = Math.sin(moving.turn)
		return {
			kind: 'polygon',
			...at,
			points: shape.points.map((p) => ({ x: (p.x * cos + p.z * sin) * moving.scale, z: (-p.x * sin + p.z * cos) * moving.scale }))
		}
	}
	// more across than along: the rectangle has turned on its side
	const sideways = Math.abs(Math.sin(moving.turn)) > Math.abs(Math.cos(moving.turn))
	const width = moving.size((sideways ? shape.depth : shape.width) * moving.scale)
	const depth = moving.size((sideways ? shape.width : shape.depth) * moving.scale)
	return { kind: 'rect', ...at, width, depth }
}

/**
 * Something by kind of thing on the map: the ids a selection holds of each, what a paste made of each, the things
 * themselves. A kind with nothing may be left out
 *
 * @beta
 */
export type ByCollection<T> = { [kind in CollectionId]?: T }

/**
 * The ids of what is selected, by kind: what is copied, arranged, moved and taken away
 *
 * @beta
 */
export type SelectionIds = ByCollection<Iterable<number>>

/**
 * What a drag holds as it began: each thing as it was then (a copy), with its kind, to be moved from by how far the
 * drag has gone since (`transformMarkers`)
 *
 * @beta
 */
export type MarkerPoses = { kind: CollectionId; item: { id: number } }[]

/**
 * How a drag, a turn or a copy put down elsewhere moves what it holds: where each place goes, which way what faced
 * a way faces then, and what a size becomes. A collection says what of one of its things that changes (`moved`)
 *
 * @beta
 */
export interface Moving {
	/** Where a place goes */
	place(at: Vec2): Vec2
	/** How far it turns, in radians, the way facings turn: a quarter takes what was ahead (+z) to the right (+x) */
	readonly turn: number
	/** How much bigger it gets */
	readonly scale: number
	/** Which way what faced so faces after the turn */
	facing(facing: number): number
	/** A size or a length as it is kept after the change: rounded to the map's grain for a copy, as it is for a drag */
	size(value: number): number
}

/** How a region reaches from its middle: its radius, or half its longer side */
const regionReach = (region: MapRegion): number =>
	region.shape.kind === 'circle'
		? region.shape.radius
		: region.shape.kind === 'rect'
			? Math.max(region.shape.width, region.shape.depth) / 2
			: shapeReach(region.shape)

/**
 * The editor's own kinds as collections, in their order. The objects' rows of the Hierarchy and how far a building
 * covers go by what the game says a type is: without a game, every object is a unit
 */
export function builtInCollections(registry?: Registry): readonly MapCollection[] {
	const defOf = (object: MapObject) => (registry?.units.has(object.type) ? registry.unit(object.type) : undefined)
	/** What a unit type is called: any of a kind (`@tower`), or what the map calls one the game has not */
	const typeTitle = (type: string) =>
		type.startsWith('@') ? `any ${type.slice(1)}` : registry?.units.has(type) ? registry.unit(type).name : `Unknown type "${type}"`
	const objects: MapCollection<MapObject> = {
		id: 'objects',
		words: { one: 'object', many: 'objects' },
		groups: ['units', 'buildings', 'resources'],
		stands: true,
		mirrored: true,
		list: (map) => map.objects,
		placeOf: (object) => object,
		nameOf: (object) => object.name,
		title: (object) => `${defOf(object)?.name ?? object.type} ${object.id}`,
		searchWords: (object) => object.type,
		listed: (object, owner) => `${object.name ? `${object.name}: ` : ''}${typeTitle(object.type)} · ${owner(object.owner)}`,
		groupOf: (object) => {
			const kind = defOf(object)?.kind
			return kind === 'building' ? 'buildings' : kind === 'resource' ? 'resources' : 'units'
		},
		fields: (object) => (registry ? objectFields(registry, object.type) : []),
		labelHeight: (object, heightOf) => heightOf(object.type) * object.scale + 0.6,
		extent: (object) => {
			const def = defOf(object)
			const fp = def && def.kind !== 'unit' ? footprintOf(def) : { w: 1, d: 1 }
			return Math.max(fp.w, fp.d) / 2
		},
		moved: (object, moving) => ({ ...placed(object, moving), facing: moving.facing(object.facing), scale: moving.size(object.scale * moving.scale) }),
		facingOf: (object) => object.facing,
		faced: (_, facing) => ({ facing: fine(facing) }),
		// a unit is a quarter of its size at the least and four times at the most
		sized: (object, factor) => ({ scale: fine(Math.min(Math.max(object.scale * factor, 0.25), 4)) }),
		sizeOf: (object) => object.scale
	}
	const camps: MapCollection<MapCamp> = {
		id: 'camps',
		words: { one: 'camp', many: 'camps' },
		groups: ['camps'],
		stands: true,
		mirrored: true,
		list: (map) => map.camps,
		placeOf: (camp) => camp,
		reach: () => 3,
		extent: () => 1,
		nameOf: (camp) => camp.name,
		title: (camp) => `Camp ${camp.id}`,
		searchWords: (camp) => camp.units.join(' '),
		listed: (camp) => camp.name ?? `${camp.units.length} creeps`,
		groupOf: () => 'camps',
		fields: () => (registry ? campFields(registry) : []),
		labelHeight: (camp, heightOf) => heightOf(camp.units[0]) + 0.6,
		moved: (camp, moving) => placed(camp, moving)
	}
	const regions: MapCollection<MapRegion> = {
		id: 'regions',
		words: { one: 'region', many: 'regions' },
		groups: ['regions'],
		alwaysNamed: true,
		list: (map) => map.regions,
		placeOf: (region) => region.shape,
		reach: regionReach,
		extent: regionReach,
		nameOf: (region) => region.name,
		listed: (region) => region.name,
		groupOf: () => 'regions',
		fields: () => (registry ? regionFields(registry) : []),
		// in the middle of the region, on the ground
		labelHeight: () => 0.3,
		moved: (region, moving) => ({ shape: movedShape(region.shape, moving) })
	}
	const points: MapCollection<MapPoint> = {
		id: 'points',
		words: { one: 'point', many: 'points' },
		groups: ['points'],
		stands: true,
		mirrored: true,
		alwaysNamed: true,
		list: (map) => map.points,
		placeOf: (point) => point,
		nameOf: (point) => point.name,
		listed: (point) => point.name,
		groupOf: () => 'points',
		labelHeight: () => 0.9,
		moved: (point, moving) => ({ ...placed(point, moving), facing: moving.facing(point.facing) }),
		facingOf: (point) => point.facing,
		faced: (_, facing) => ({ facing: fine(facing) })
	}
	const paths: MapCollection<MapPath> = {
		id: 'paths',
		words: { one: 'path', many: 'paths' },
		groups: ['paths'],
		alwaysNamed: true,
		list: (map) => map.paths,
		placeOf: (path) => path.points[0],
		placesOf: (path) => path.points,
		nameOf: (path) => path.name,
		listed: (path) => path.name,
		groupOf: () => 'paths',
		// at its start
		labelHeight: () => 0.6,
		moved: (path, moving) => ({ points: path.points.map((point) => placed(point, moving)) })
	}
	const doodads: MapCollection<MapDoodad> = {
		id: 'doodads',
		words: { one: 'doodad', many: 'doodads' },
		groups: ['doodads'],
		stands: true,
		mirrored: true,
		list: (map) => map.doodads,
		placeOf: (doodad) => doodad,
		nameOf: (doodad) => doodad.name,
		listed: (doodad) => doodad.name ?? doodad.model.slice(doodad.model.lastIndexOf('/') + 1).replace(/\.glb$/i, ''),
		title: (doodad) => `${doodad.model.slice(doodad.model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')} ${doodad.id}`,
		groupOf: () => 'doodads',
		moved: (doodad, moving) => ({
			...placed(doodad, moving),
			yaw: moving.facing(doodad.yaw),
			scale: doodad.scale.map((s) => moving.size(s * moving.scale)) as [number, number, number],
			...(doodad.radius !== undefined && { radius: moving.size(doodad.radius * moving.scale) })
		}),
		facingOf: (doodad) => doodad.yaw,
		faced: (_, facing) => ({ yaw: fine(facing) }),
		sized: (doodad, factor) => ({ scale: doodad.scale.map((s) => s * factor) as [number, number, number] }),
		sizeOf: (doodad) => doodad.scale[0]
	}
	// the lights and the effects stand on the map but are kept in its look (`MapEnvironment`)
	const lights: MapCollection<MapLightSource> = {
		id: 'lights',
		words: { one: 'light', many: 'lights' },
		groups: ['lights'],
		stands: true,
		list: (map) => placedList('lights').read(map),
		placeOf: (light) => light,
		nameOf: (light) => light.name,
		listed: (light) => light.name ?? `Light ${light.id}`,
		groupOf: () => 'lights',
		// a light moves, and a spot's cone turns with the rest
		moved: (light, moving) => {
			const direction = turnedWay(light.direction, moving.turn)
			return { ...placed(light, moving), ...(direction && { direction }) }
		}
	}
	const effects: MapCollection<MapFx> = {
		id: 'fx',
		words: { one: 'effect', many: 'effects' },
		groups: ['fx'],
		stands: true,
		list: (map) => placedList('fx').read(map),
		placeOf: (effect) => effect,
		nameOf: (effect) => effect.name,
		listed: (effect) => effect.name ?? `${effect.fx} ${effect.id}`,
		groupOf: () => 'fx',
		// an effect moves, and what goes one way of it turns with the rest
		moved: (effect, moving) => ({ ...placed(effect, moving), ...(moving.turn && { turn: moving.facing(effect.turn ?? 0) }) })
	}
	// the marks laid on the ground, in the look too: each stands at its place, turned and sized as a doodad is
	const decals: MapCollection<MapDecal> = {
		id: 'decals',
		words: { one: 'decal', many: 'decals' },
		groups: ['decals'],
		stands: true,
		mirrored: true,
		list: (map) => placedList('decals').read(map),
		placeOf: (decal) => decal,
		reach: (decal) => Math.max((decal.size ?? 2) / 2, 1),
		extent: (decal) => (decal.size ?? 2) / 2,
		nameOf: (decal) => decal.name,
		listed: (decal) => decal.name ?? `${decalTitle(decal.look)} ${decal.id}`,
		title: (decal) => `${decalTitle(decal.look)} ${decal.id}`,
		searchWords: (decal) => decal.look,
		groupOf: () => 'decals',
		moved: (decal, moving) => ({
			...placed(decal, moving),
			...((decal.facing !== undefined || moving.turn) && { facing: moving.facing(decal.facing ?? 0) }),
			...(decal.size !== undefined && moving.scale !== 1 && { size: moving.size(decal.size * moving.scale) })
		}),
		facingOf: (decal) => decal.facing ?? 0,
		faced: (_, facing) => ({ facing: fine(facing) }),
		sized: (decal, factor) => ({ size: fine(Math.max((decal.size ?? 2) * factor, 0.05)) }),
		sizeOf: (decal) => decal.size ?? 2
	}
	// the sounds that keep playing at places, and the places of the mist, the weather and the cloud layer, in the look too
	const sounds: MapCollection<MapEmitter> = {
		id: 'sounds',
		words: { one: 'sound', many: 'sounds' },
		groups: ['sounds'],
		stands: true,
		list: (map) => placedList('sounds').read(map),
		placeOf: (sound) => sound,
		reach: (sound) => sound.reach,
		nameOf: (sound) => sound.name,
		listed: (sound) => sound.name ?? `${sound.sound} ${sound.id}`,
		title: (sound) => `${sound.sound} ${sound.id}`,
		searchWords: (sound) => sound.sound,
		groupOf: () => 'sounds',
		moved: (sound, moving) => placed(sound, moving)
	}
	// the waterfalls put down by hand, in the look too: each stands at its lip, faces the way it falls, as wide as it says
	const waterfalls: MapCollection<MapWaterfall> = {
		id: 'waterfalls',
		words: { one: 'waterfall', many: 'waterfalls' },
		groups: ['waterfalls'],
		stands: true,
		mirrored: true,
		list: (map) => placedList('waterfalls').read(map),
		placeOf: (fall) => fall,
		reach: (fall) => Math.max((fall.width ?? 2) / 2, 1),
		nameOf: (fall) => fall.name,
		listed: (fall) => fall.name ?? `Waterfall ${fall.id}`,
		title: (fall) => `Waterfall ${fall.id}`,
		searchWords: () => 'waterfall falls cascade water',
		groupOf: () => 'waterfalls',
		moved: (fall, moving) => ({ ...placed(fall, moving), ...(moving.turn && { facing: moving.facing(fall.facing) }) }),
		facingOf: (fall) => fall.facing,
		faced: (_, facing) => ({ facing: fine(facing) }),
		sized: (fall, factor) => ({ width: fine(Math.max((fall.width ?? 2) * factor, 0.25)) }),
		sizeOf: (fall) => fall.width ?? 2
	}
	const mistAreas = areaCollection<MapMistArea>('mistAreas', { one: 'mist area', many: 'mist areas' }, 'mist', 'Mist')
	const weatherAreas = areaCollection<MapWeatherArea>('weatherAreas', { one: 'weather area', many: 'weather areas' }, 'weather', 'Weather')
	const cloudPatches = areaCollection<MapCloudPatch>('cloudPatches', { one: 'cloud patch', many: 'cloud patches' }, 'clouds', 'Clouds')
	const pictureZones = areaCollection<MapPictureZone>('pictureZones', { one: 'picture zone', many: 'picture zones' }, 'picture', 'Picture zone')
	return [
		objects,
		camps,
		regions,
		points,
		paths,
		doodads,
		lights,
		effects,
		decals,
		sounds,
		waterfalls,
		mistAreas,
		weatherAreas,
		cloudPatches,
		pictureZones
	]
}

/**
 * A place of the look as a collection (the mist's, the weather's, the cloud layer's, the picture's zones): a shape of its own, which moves
 * and is sized as a region's does, or a region by name, which moves with the region and stands nowhere of its own
 */
function areaCollection<T extends { id: number; name?: string; shape: AreaRef }>(
	id: 'mistAreas' | 'weatherAreas' | 'cloudPatches' | 'pictureZones',
	words: { one: string; many: string },
	group: OutlineGroup,
	called: string
): MapCollection<T> {
	const own = (area: T): AreaShape | undefined => ('region' in area.shape ? undefined : area.shape)
	return {
		id,
		words,
		groups: [group],
		list: (map) => placedList(id).read(map) as readonly T[],
		placeOf: (area) => own(area),
		reach: (area) => {
			const shape = own(area)
			return shape ? (shape.kind === 'circle' ? shape.radius : shape.kind === 'rect' ? Math.max(shape.width, shape.depth) / 2 : shapeReach(shape)) : 1
		},
		nameOf: (area) => area.name,
		listed: (area) => area.name ?? ('region' in area.shape ? `${called} over ${area.shape.region}` : `${called} ${area.id}`),
		title: (area) => `${called} ${area.id}`,
		groupOf: () => group,
		moved: (area, moving) => {
			const shape = own(area)
			return shape ? ({ shape: movedShape(shape, moving) } as Partial<T>) : {}
		}
	}
}

/** A kind of the game's own as a collection: its things are in the map's data under its id, its row of the Hierarchy is its id */
export function thingCollection(kind: MapKind): MapCollection<MapThing> {
	return {
		id: kindCollection(kind.id),
		words: { one: kind.name, many: kindPlural(kind) },
		groups: [kind.id],
		stands: true,
		list: (map) => mapThings(map, kind.id),
		placeOf: (thing) => thing,
		nameOf: (thing) => thing.name,
		title: (thing) => kind.label?.(thing) ?? thing.name ?? `${kind.name} ${thing.id}`,
		listed: (thing) => kind.label?.(thing) ?? thing.name ?? `${kind.name} ${thing.id}`,
		groupOf: () => kind.id,
		labelHeight: () => 0.9,
		// a thing of the game's own is a place and a way it faces: it moves and turns, and has no size of its own
		moved: (thing, moving) => ({
			...placed(thing, moving),
			...((thing.facing !== undefined || moving.turn) && { facing: moving.facing(thing.facing ?? 0) })
		}),
		facingOf: (thing) => thing.facing ?? 0,
		faced: (_, facing) => ({ facing: fine(facing) })
	}
}

/** The editor's own kinds without a game: what their things' places, shapes and moves are, which need no game to know */
const SHAPES = new Map<CollectionId, MapCollection>(builtInCollections().map((collection) => [collection.id, collection]))

/**
 * A kind's collection where there is no game to ask (a prefab's copy turned in a file): its things' places, shapes,
 * moves and turns, which are the same in every game. A kind of the game's own is called by its id
 *
 * @internal
 */
export function collectionShape(kind: CollectionId): MapCollection {
	const builtIn = SHAPES.get(kind)
	if (builtIn) return builtIn
	const of = thingKindOf(kind) ?? kind
	return thingCollection({ id: of, name: of })
}

/**
 * The kinds of thing on a map, as one registry (`editor.collections`): the editor's own and then the game's, as the
 * editor is told them (`MapEditor.kinds`). What touches everything on the map goes over `all()`; what is handed a
 * target goes to its collection (`of`) or straight to the thing (`item`, `placeOf`)
 *
 * @beta
 */
export class MapCollections {
	private readonly builtIn: readonly MapCollection[]
	private readonly builtInById: Map<CollectionId, MapCollection>
	/** The game's kinds' collections, one a kind for as long as the kind is the same */
	private readonly ofKinds = new WeakMap<MapKind, MapCollection<MapThing>>()
	/**
	 * The editor's own kinds' things by id, by kind, made again when the list is another or longer (OD1: a find among
	 * 14k trees for each object of each step of a drag). The game's kinds' lists are made anew each time they are asked
	 * for, so they are searched
	 */
	private readonly indexes = new Map<CollectionId, { list: readonly { id: number }[]; length: number; ids: Map<number, { id: number }> }>()

	constructor(
		registry: Registry,
		/** The kinds of the game's own, as they are now */
		private readonly kinds: () => readonly MapKind[]
	) {
		this.builtIn = builtInCollections(registry)
		this.builtInById = new Map(this.builtIn.map((collection) => [collection.id, collection]))
	}

	/** Every collection: the editor's own kinds, then the game's in the order the editor was told them */
	all(): MapCollection[] {
		return [...this.builtIn, ...this.kinds().map((kind) => this.ofKind(kind))]
	}

	private ofKind(kind: MapKind): MapCollection<MapThing> {
		let collection = this.ofKinds.get(kind)
		if (!collection) this.ofKinds.set(kind, (collection = thingCollection(kind)))
		return collection
	}

	/**
	 * The collection by id. A kind of the game's own the editor was not told of is one too: its things are in the map
	 * all the same, and are called by the kind's id
	 */
	get(id: CollectionId): MapCollection {
		const builtIn = this.builtInById.get(id)
		if (builtIn) return builtIn
		const of = thingKindOf(id)
		if (of === undefined) throw new Error(`There is no kind of thing ${id} on the map`)
		return this.ofKind(this.kinds().find((kind) => kind.id === of) ?? { id: of, name: of })
	}

	/** The collection of what a target names */
	of(target: Named): MapCollection {
		return this.get(kindOf(target))
	}

	/** A thing of a collection by its id, as the map has it now */
	find<T extends { id: number }>(map: GameMap, collection: MapCollection<T>, id: number): T | undefined {
		const list = collection.list(map)
		if (!this.builtInById.has(collection.id)) return list.find((item) => item.id === id)
		let index = this.indexes.get(collection.id)
		if (!index || index.list !== list || index.length !== list.length) {
			index = { list, length: list.length, ids: new Map(list.map((item) => [item.id, item])) }
			this.indexes.set(collection.id, index)
		}
		const found = index.ids.get(id)
		return found?.id === id ? (found as T) : undefined
	}

	/** The thing a target names, as the map has it now */
	item(map: GameMap, target: Named): { id: number } | undefined {
		return this.find(map, this.of(target), idOf(target))
	}

	/** Where the thing a target names stands */
	placeOf(map: GameMap, target: Named): Vec2 | undefined {
		const collection = this.of(target)
		const item = this.find(map, collection, idOf(target))
		return item && collection.placeOf(item)
	}
}

// ---- what files keep by kind

/**
 * Something kept by kind in a file (a prefab's copy, an instance's parts in the map's data): the editor's own kinds
 * under their collection's id, and the game's kinds' under `things`, by the kind's id. Files keep this shape; the
 * editor reads and writes them by collection (`keptOf`, `keepIn`, `keptEntries`)
 *
 * @beta
 */
export type KeptByKind<T> = { [kind in BuiltInCollectionId]?: T } & {
	/** The things of the game's own kinds, by the kind's id */
	things?: Record<string, T>
}

/**
 * What a file keeps of a collection, if anything
 *
 * @beta
 */
export function keptOf<T>(kept: KeptByKind<T>, kind: CollectionId): T | undefined {
	const of = thingKindOf(kind)
	return of === undefined ? kept[kind as BuiltInCollectionId] : kept.things?.[of]
}

/**
 * Keeps something of a collection in what a file keeps: nothing takes it out
 *
 * @internal
 */
export function keepIn<T>(kept: KeptByKind<T>, kind: CollectionId, value: T | undefined): void {
	const of = thingKindOf(kind)
	if (of === undefined) {
		if (value === undefined) delete kept[kind as BuiltInCollectionId]
		else kept[kind as BuiltInCollectionId] = value
		return
	}
	if (value !== undefined) (kept.things ??= {})[of] = value
	else if (kept.things) {
		delete kept.things[of]
		if (!Object.keys(kept.things).length) delete kept.things
	}
}

/**
 * Everything a file keeps, by collection: the editor's own kinds in their order, then the game's
 *
 * @internal
 */
export function keptEntries<T>(kept: KeptByKind<T>): [CollectionId, T][] {
	const out: [CollectionId, T][] = []
	for (const kind of BUILT_IN_COLLECTIONS) {
		const of = kept[kind]
		if (of !== undefined) out.push([kind, of])
	}
	for (const [kind, of] of Object.entries(kept.things ?? {})) out.push([kindCollection(kind), of])
	return out
}

/**
 * The entries of something by collection, the editor's own kinds first in their order, then the game's as they come
 *
 * @internal
 */
export function byCollectionEntries<T>(by: ByCollection<T>): [CollectionId, T][] {
	const out: [CollectionId, T][] = []
	for (const kind of BUILT_IN_COLLECTIONS) {
		const of = by[kind]
		if (of !== undefined) out.push([kind, of])
	}
	for (const [kind, of] of Object.entries(by) as [CollectionId, T][]) if (thingKindOf(kind) !== undefined && of !== undefined) out.push([kind, of])
	return out
}
