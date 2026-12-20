import { footprintOf, type UnitTypeDef } from './defs'
import type { GameMap, MapCamp, MapObject, MapPlayer, MapRegion } from './map'
import type { GameMeasure } from './mapMeasure'
import type { Vec2 } from './math'
import type { Registry } from './registry'

/**
 * A thing on a map, by its kind and id: what a problem is about, which the editor selects. `thing` is one of a kind of
 * the game's own (`MapThing`), with the kind's name
 *
 * @beta
 */
export type MapTarget =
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
	| { player: number }
	| { thing: number; kind: string }

/**
 * A thing of a kind of a game's own on a map: something the game's editor puts down for its rules to read (a spawner,
 * a waypoint, ground kept clear), where the engine's own kinds (objects, camps, regions, points, paths, doodads) do
 * not say it. Kept with the map under the kind's name (`GameMap.data[kind]`, a list of them), which the engine never
 * looks inside: the rules read them (`world.map.things(kind)`, `mapThings`)
 *
 * @beta
 */
export interface MapThing {
	/** Its own among the things of its kind */
	id: number
	/** Where the thing stands on the map's x axis, in cells */
	x: number
	/** Where the thing stands on the map's z axis, in cells */
	z: number
	/** The way it faces, in radians. 0 when left out */
	facing?: number
	/** A name of its own, to find it by: no two things of a map have the same, whatever they are */
	name?: string
	/** The game's own fields of it, by their ids: what was set, without what is at its default */
	data?: Record<string, unknown>
}

/**
 * The things of a kind of a game's own on a map (`MapThing`), as the map keeps them: none for a kind it has nothing
 * of. What is kept under that name and is no thing (no id, no place) is left out, so that a file changed by hand breaks
 * no rule that reads it
 *
 * @beta
 */
export function mapThings(map: { data: Record<string, unknown> }, kind: string): MapThing[] {
	const kept = map.data[kind]
	if (!Array.isArray(kept)) return []
	return kept.filter(
		(thing): thing is MapThing =>
			typeof thing === 'object' &&
			thing !== null &&
			Number.isInteger((thing as MapThing).id) &&
			Number.isFinite((thing as MapThing).x) &&
			Number.isFinite((thing as MapThing).z)
	)
}

/**
 * Something wrong with a map, as a game sees it: said before the map is played
 *
 * @beta
 */
export interface MapProblem {
	/** What is wrong, in words, as the editor and the lobby show it */
	message: string
	/** It cannot be played like this. A warning when left out: it can, but probably should not */
	error?: boolean
	/** Where on the map it is, for the editor to show */
	at?: Vec2
	/**
	 * The rule it breaks, by id (`off-map`, `deep-water`…, or a game's own): what silences it, for a map
	 * (`GameMap.silence`) or a game (`MapEditorDef.silence`). A game's own check that says none is `game`
	 */
	rule?: string
	/** What it is about: a click on it in the editor selects it */
	about?: MapTarget
	/**
	 * Where it is shown when it is about something of a panel's rather than the map's (a clip of a cinematic): a click on
	 * it opens that panel at that entry (`editor.panels.reveal(panel, entry)`, as the search of everything does)
	 */
	reveal?: { panel: string; entry: string }
}

/**
 * What a game brings to the map editor, beyond its units: the fields of its own, what can be scattered, its players,
 * and what it takes for a map to be one of its maps. Each that is decided from something can be given as a function
 *
 * @beta
 */
export interface MapEditorDef {
	/** Fields of the game's own on what is placed on a map, shown in the inspector (see `defineMapField`) */
	fields?: MapFieldDef[]
	/**
	 * Unit types the scatter brush puts down many of at once, like a forest. Resources one cell big when left out:
	 * trees. What is scattered belongs to nobody
	 */
	scatter?: string[] | ((registry: Registry) => string[])
	/** Whether the game has creep camps to place. It does when it has a unit type with a bounty, when left out */
	camps?: boolean
	/**
	 * The players of every map of the game, when the game decides who they are, as a tower defense does: the editor
	 * shows those and only lets their starts be set. Open slots to add and take away when left out
	 */
	players?: MapPlayer[] | ((map: GameMap) => MapPlayer[])
	/** A line under the players, saying what the game makes of them: who is the player, who gets a base */
	playersNote?: string
	/**
	 * What is wrong with a map as a map of this game: no start for anyone, no way through. Errors keep it from being
	 * played from the editor; warnings are said
	 */
	check?: (map: GameMap, registry: Registry) => MapProblem[]
	/** The editor's checks the game does not want, by their rules' ids (`MapProblem.rule`), for every map of it */
	silence?: string[]
	/** What the game measures of a map of its own, for the editor's report (`measureMap`): the length of the road */
	measure?: (map: GameMap, registry: Registry) => GameMeasure[]
	/**
	 * The palette's groups of unit types, each saying whose what is put down from it is and whether it makes camps.
	 * Units, heroes, buildings, resources (nobody's) and creeps (the creeps', making camps) when left out
	 */
	palette?: (registry: Registry) => MapPaletteGroup[]
	/**
	 * What the erase brush can be set to take, besides everything and camps. Units, buildings, resources and trees (a
	 * resource one cell big) when left out
	 */
	erase?: MapEraseKind[]
	/**
	 * What the starts must be able to walk to, which the checks look for (`unreachable`): a resource two cells big or
	 * more when left out, a gold mine and not a tree
	 */
	reach?: (def: UnitTypeDef) => boolean
	/** The lowest and the highest the ground is raised to. -4 to 16 when left out */
	heights?: readonly [number, number]
	/**
	 * Where else the game names a thing of a map (a unit type in its waves, a region in a mission's goals): what the
	 * editor lists under Used by and selects with Find references, beyond what it finds on the map itself (placed
	 * objects, camps, random groups, the game's fields, prefabs, cinematics). Given the thing asked about and the map
	 *
	 * @beta
	 */
	references?: (ref: MapRef, map: GameMap, registry: Registry) => MapRefUse[]
}

/**
 * Something of a game or a map that others name: a unit type, a doodad's model, a prefab, a region, a point or a path
 * (by name), a thing named on the map, a cinematic, a file of the game's
 *
 * @beta
 */
export type MapRef =
	| { type: string }
	| { model: string }
	| { prefab: string }
	| { region: string }
	| { point: string }
	| { path: string }
	| { name: string }
	| { cinematic: string }
	| { asset: string }

/**
 * What on the map a use is: what a click on it selects
 *
 * @beta
 */
export type MapRefTarget =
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
 * One place a thing is named: what names it, where, and what on the map that is
 *
 * @beta
 */
export interface MapRefUse {
	/** What names it: `placed`, `camp`, `random group`, `field Spawns`, `prefab`, `cinematic`, or the game's own word */
	what: string
	/** Where: the map's name, a group's, a prefab's, a cinematic's id, a wave's */
	where: string
	/** What on the map the use points at, for the editor to select */
	target?: MapRefTarget
}

/**
 * A group of the palette (`MapEditorDef.palette`)
 *
 * @beta
 */
export interface MapPaletteGroup {
	/** The group's name in the palette */
	name: string
	/** The unit types in the group */
	types: UnitTypeDef[]
	/**
	 * Whose what is put down from it is, by player id (`MAP_CREEPS`, `MAP_NEUTRAL`): the player picked above it when
	 * left out, and nobody for a resource
	 */
	owner?: number
	/** Its units are what camps are made of: the camp tool picks from them */
	camps?: boolean
}

/**
 * A kind of thing the erase brush can be set to take (`MapEditorDef.erase`)
 *
 * @beta
 */
export interface MapEraseKind {
	/** The id of the kind, which `MapEditorDef.erase` lists it by */
	id: string
	/** What the brush's choice calls it */
	name: string
	/** Whether a unit type is of this kind: the erase brush takes the objects it says yes to */
	takes: (def: UnitTypeDef) => boolean
}

/**
 * What the starts must reach when a game does not say: what is mined, not what is cut
 *
 * @internal
 */
export const reachedByDefault = (def: UnitTypeDef): boolean => def.kind === 'resource' && footprintOf(def).w >= 2

/**
 * The heights the ground goes from and to when a game does not say
 *
 * @beta
 */
export const DEFAULT_HEIGHTS: readonly [number, number] = [-4, 16]

/** What a field of a game's own holds, and so how the editor lets it be set */
/**
 * What a field holds: a number, words, yes or no, one of a few, a unit type, a player; a region, a point or a path of
 * the map (kept by id, so that a rename does not lose it; handed to the game by name); a colour (`[r, g, b]`, 0 to 1);
 * a list of words; a vector on the ground (`{ x, z }`)
 *
 * @beta
 */
export type MapFieldKind = 'number' | 'text' | 'toggle' | 'choice' | 'unit' | 'player' | 'region' | 'point' | 'path' | 'color' | 'list' | 'vector'

/** The kinds of field that name a thing of the map, by its id */
export const TARGET_FIELDS = ['region', 'point', 'path'] as const

/**
 * A field of a game's own on what is placed on a map: the wave a spawner sends, whether a gate starts open, what a
 * guard does. The editor shows it in the inspector for what it is a field of, and keeps what it was set to with the
 * object (`MapObject.data`). The engine does nothing with it: the `mapObject` hook hands it to the game as the world
 * is made, which is where the game says what it means. Given in `Rules.editor.fields`
 *
 * @beta
 */
export interface MapFieldDef {
	/** The key it is kept under. Shared by the fields of every mod on the game: give a mod's a prefix */
	id: string
	/** What the inspector calls it */
	name: string
	/** A line more, shown when the pointer rests on it */
	hint?: string
	/**
	 * The fields it is laid out beside in the inspector, by a name they share (`'Position'`): the consecutive fields of
	 * one group two a line, under its name. Alone when left out
	 */
	group?: string
	/** What sort of value the field holds, which the inspector edits it with (`MapFieldKind`) */
	kind: MapFieldKind
	/**
	 * What it is a field of: objects of these unit types, or of the types a function says yes to (every hero, every
	 * building that trains something); or camps, or regions; or the map itself (kept in `GameMap.data`, read as
	 * `world.map.data`), or its players (`MapPlayer.data`, read as `world.map.player(id).data`)
	 */
	for: string[] | ((def: UnitTypeDef) => boolean) | 'camp' | 'region' | 'map' | 'player'
	/** What it is when nothing was set. The game is given this then, and the file does not hold it */
	default?: unknown
	/** For a number: the least and the most it can be, and what the arrows step by */
	min?: number
	/** For a number field: the most it can be */
	max?: number
	/** For a number field: what the arrows step it by */
	step?: number
	/** For a choice: what there is to choose from, as data or worked out from the game */
	options?: readonly MapFieldOption[] | ((registry: Registry) => readonly MapFieldOption[])
}

/**
 * One of the things a choice field can be: the value kept, and what the inspector calls it when that is not the value
 *
 * @beta
 */
export type MapFieldOption = string | { value: string; label: string }

/**
 * Typed help for writing a field
 *
 * @beta
 */
export const defineMapField = (def: MapFieldDef): MapFieldDef => def

/** The game's fields: its own (`Rules.editor.fields`) and those of the components it lists (`Component.field`), under the component's id */
const fieldsOf = (registry: Registry): readonly MapFieldDef[] => {
	const own = registry.module?.editor?.fields ?? []
	let all: MapFieldDef[] | undefined
	for (const component of registry.listedComponents()) {
		if (component.field) (all ??= [...own]).push({ ...component.field, id: component.id })
	}
	return all ?? own
}

/**
 * The game's fields for a placed object, by the type it is of. None for a type the game does not have
 *
 * @beta
 */
export function objectFields(registry: Registry, type: string): MapFieldDef[] {
	if (!registry.units.has(type)) return []
	const def = registry.unit(type)
	return fieldsOf(registry).filter((field) =>
		typeof field.for === 'function' ? field.for(def) : Array.isArray(field.for) && field.for.includes(type)
	)
}

/**
 * The game's fields for a camp
 *
 * @beta
 */
export const campFields = (registry: Registry): MapFieldDef[] => fieldsOf(registry).filter((field) => field.for === 'camp')

/**
 * The game's fields for a region
 *
 * @beta
 */
export const regionFields = (registry: Registry): MapFieldDef[] => fieldsOf(registry).filter((field) => field.for === 'region')

/**
 * The fields of the map itself, and of its players
 *
 * @beta
 */
export const mapFields = (registry: Registry): MapFieldDef[] => fieldsOf(registry).filter((field) => field.for === 'map')
/**
 * The game's fields for players (`for: 'player'`) of a registry, as `MapFieldDef`s
 *
 * @beta
 */
export const playerFields = (registry: Registry): MapFieldDef[] => fieldsOf(registry).filter((field) => field.for === 'player')

/**
 * What a choice field can be set to, as values with what each is called
 *
 * @beta
 */
export function fieldOptions(registry: Registry, field: MapFieldDef): { value: string; label: string }[] {
	const options = typeof field.options === 'function' ? field.options(registry) : (field.options ?? [])
	return options.map((option) => (typeof option === 'string' ? { value: option, label: option } : option))
}

/** What the fields of something placed are, with what was not set at its default: what the game is handed */
export function fieldValues(fields: readonly MapFieldDef[], data: Record<string, unknown> | undefined, map?: GameMap): Record<string, unknown> {
	// what is kept with it and is no field (any more) comes along too: a game may read what an older version of it wrote
	const values: Record<string, unknown> = { ...data }
	for (const field of fields) {
		if (values[field.id] === undefined && field.default !== undefined) values[field.id] = field.default
		// a region, a point or a path is kept by id, and handed to the game by its name: what the game finds it by
		if (map && (TARGET_FIELDS as readonly string[]).includes(field.kind) && typeof values[field.id] === 'number')
			values[field.id] = targetName(map, field.kind as (typeof TARGET_FIELDS)[number], values[field.id] as number)
	}
	return values
}

/** The name of a region, a point or a path of a map by its id: undefined for one the map has not (any more) */
export function targetName(map: GameMap, kind: (typeof TARGET_FIELDS)[number], id: number): string | undefined {
	const list = kind === 'region' ? map.regions : kind === 'point' ? map.points : map.paths
	return list.find((thing) => thing.id === id)?.name
}

/**
 * The game's fields of an object or a camp of a map, as the game is handed them
 *
 * @internal
 */
export const mapObjectData = (registry: Registry, object: MapObject, map?: GameMap): Record<string, unknown> =>
	fieldValues(objectFields(registry, object.type), object.data, map)
/**
 * The game's fields of a camp, with the values it kept and the defaults for the rest; what the `mapCamp` hook hands the game
 *
 * @internal
 */
export const mapCampData = (registry: Registry, camp: MapCamp, map?: GameMap): Record<string, unknown> =>
	fieldValues(campFields(registry), camp.data, map)
/**
 * The game's fields of a region, with the values it kept and the defaults for the rest; what the `mapRegion` hook hands the game
 *
 * @internal
 */
export const mapRegionData = (registry: Registry, region: MapRegion, map?: GameMap): Record<string, unknown> =>
	fieldValues(regionFields(registry), region.data, map)
/**
 * The game's fields of a player, with the values it kept and the defaults for the rest; what the game reads as `world.map.player(id).data`
 *
 * @internal
 */
export const mapPlayerData = (registry: Registry, player: MapPlayer, map?: GameMap): Record<string, unknown> =>
	fieldValues(playerFields(registry), player.data, map)
