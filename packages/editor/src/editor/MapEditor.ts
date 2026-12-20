import { MapDocument, type MapDocumentOptions } from './map/document'
import type { GameMap, Registry, Terrain } from '@v12-engine/engine'
import { type CollectionId, thingKindOf } from './map/collections'
import { GroundArea } from './map/ground'
import { TerrainRulesArea } from './map/terrainRules'
import { InfoArea } from './map/info'
import { LookArea } from './map/look'
import { MarkersArea } from './map/markers'
import { NamesArea } from './map/names'
import { ObjectsArea } from './map/objects'
import { PlayersArea } from './map/players'
import { ThingsArea } from './map/things'
import { BatchArea } from './map/many'
import { PrefabsArea } from './map/prefabs'
import { BrushesArea } from './map/brushes'
import type { CollectionWriter, Namer } from './map/types'

export type {
	Arrangement,
	CollectionWriter,
	Namer,
	SpreadShape,
	Around,
	BrushOptions,
	BrushTool,
	MapClip,
	EraseKind,
	Facing,
	GenerateOptions,
	MapKind,
	Named,
	ObjectPose,
	ObjectProperties,
	ObjectProperty,
	PaintWhere,
	Symmetry
} from './map/types'
export { DEFAULT_ERASE, kindPlural, REGION_COLORS } from './map/types'
export {
	BUILT_IN_COLLECTIONS,
	type BuiltInCollectionId,
	type ByCollection,
	byCollectionEntries,
	type CollectionId,
	collectionOfKey,
	collectionShape,
	idIn,
	idOf,
	keepIn,
	type KeptByKind,
	keptEntries,
	keptOf,
	kindCollection,
	kindOf,
	type MapCollection,
	MapCollections,
	type MarkerPoses,
	type Moving,
	named,
	namedKey,
	sameTarget,
	type SelectionIds,
	thingKindOf
} from './map/collections'
export { BatchArea, clipCount, type Pasted, type PasteTold } from './map/many'
export {
	type PrefabFile,
	type PrefabGround,
	type PrefabInstance,
	type PrefabParts,
	type PrefabPose,
	PrefabsArea,
	readPrefabFile,
	transformClip,
	turnGround
} from './map/prefabs'
export { counted, countedAll, type KindWords } from './map/helpers'
export { ID_SPREAD, IdSource, type IdKind, MapDocument, type MapDocumentOptions } from './map/document'
export { BrushesArea, brushClears, brushWeight, maxBrushRadius } from './map/brushes'
export { GroundArea } from './map/ground'
export { InfoArea } from './map/info'
export { cliffLookColor, LookArea } from './map/look'
export { MarkersArea } from './map/markers'
export { NamesArea } from './map/names'
export { ObjectsArea } from './map/objects'
export { PlayersArea } from './map/players'
export { ThingsArea } from './map/things'

/**
 * The areas of a game's own on the map editor, by id: what `editor.area(id)` gives, typed. Empty here: a game adds its
 * own by declaration merging,
 *
 * ```ts
 * declare module '@v12-engine/editor' {
 * 	interface MapEditorAreas {
 * 		'td.waves': WavesArea
 * 	}
 * }
 * ```
 *
 * @beta
 */
export interface MapEditorAreas {}

/**
 * The area of a game's own of an id, as `MapEditorAreas` says it: unknown for an id it does not name
 *
 * @beta
 */
export type MapAreaOf<K extends string> = K extends keyof MapEditorAreas ? MapEditorAreas[K] : unknown

/**
 * An area of a game's own on the map editor: its id, and how it is made, with the editor (its document and the areas
 * it needs: `editor.objects`, `editor.names`...). Given where the editor is made (`MapEditorOptions.areas`), added to
 * one there is (`editor.addArea`), or by an extension of the editor's (`EditorExtension.areas`)
 *
 * @beta
 */
export interface MapAreaDef<T = unknown> {
	/** The area's id, which `editor.area(id)` finds it by */
	id: string
	/** Makes the area for a map editor, with its document and the areas it needs */
	make(editor: MapEditor): T
}

/**
 * How a map editor is made: as its document (`MapDocumentOptions`), with areas of the game's own
 *
 * @beta
 */
export interface MapEditorOptions extends MapDocumentOptions {
	/** Areas of the game's own (`MapAreaDef`), made with the editor in the order given */
	areas?: readonly MapAreaDef[]
}

/**
 * Everything the map editor does to a map, apart from showing it. Keeps the terrain in line with the layers,
 * checks where things may go, and remembers what came before for undo.
 *
 *
 * Every change is an operation of the history (see `MapHistory`), with a name. Each method that changes the map is
 * one on its own; `run` makes one of several, and `begin` with `commit` or `cancel` one of what happens over time,
 * like a drag
 *
 * It is a document (`MapDocument`: the map, its terrain, its history, the ids of what is made) with its areas, a plain
 * class each made with the document and the areas it needs: the ground (`editor.ground`), objects and camps
 * (`editor.objects`), cameras, regions, points, paths and doodads (`editor.markers`), things of the game's own kinds
 * (`editor.things`), names and the game's fields (`editor.names`), the players (`editor.players`), what the map says of
 * itself (`editor.info`), its look (`editor.look`), many things at once (`editor.batch`), prefabs (`editor.prefabs`)
 * and the brushes (`editor.brushes`)
 *
 * Made by the editor for its map (`editor.doc`), and without a screen too, for a script or a test:
 * `new MapEditor(map, registry)`
 *
 * @beta
 */
export class MapEditor extends MapDocument {
	/** The ground as a whole: the map's size, the bounds of play, heightmaps, new land */
	readonly ground = new GroundArea(this)
	/** The tiles painted by height and slope: bands told once, or kept live as the ground is shaped */
	readonly terrainRules = new TerrainRulesArea(this)
	/** What stands on the map: objects and camps, where they may go, whose they are, and what they start as */
	readonly objects = new ObjectsArea(this)
	/** The map's players: who plays, where they start, their races, teams, resources and computer players */
	readonly players = new PlayersArea(this)
	/** What the map says of itself and the game says of it: its name, forces, random groups, item tables, data, problems */
	readonly info = new InfoArea(this)
	/** How the map looks and sounds: its environment, grounds, sounds, lights, effects, decals, wind, clouds, weather, mist, day */
	readonly look = new LookArea(this, this.ground)
	/** What things are called, one name each across the map, and the game's own fields on them */
	readonly names = new NamesArea(this, (kind) => this.writerOf(kind))
	/** What the rules know by name or the map is dressed with: cameras, regions, points, paths and doodads */
	readonly markers = new MarkersArea(this, this.names)
	/** Things of kinds of the game's own, kept in the map's data under the kind's name */
	readonly things = new ThingsArea(this, this.names)
	/** Many things at once, of any kind: the map's symmetry, copy and paste, lining up, moving markers together */
	readonly batch = new BatchArea(this, (kind) => this.writerOf(kind), this.objects, this.markers, this.names)
	/** Prefabs on the map: instances placed, read off their parts, brought to a new version, reverted, applied, unpacked */
	readonly prefabs = new PrefabsArea(this, (kind) => this.writerOf(kind), this.batch, this.objects, this.markers, this.things)
	/** The brushes: a stroke raises the land, cuts cliffs, lays water and paint, scatters and erases */
	readonly brushes = new BrushesArea(this, this.ground, this.objects, this.markers, this.batch)
	/** The areas of the game's own, by id (`MapAreaDef`), with what each was made of */
	private readonly own = new Map<string, { def: MapAreaDef; area: unknown }>()

	/** @param terrain one of the same size to reuse, so that whatever draws it can stay */
	constructor(map: GameMap, registry: Registry, terrain?: Terrain, options: MapEditorOptions = {}) {
		super(map, registry, terrain, options)
		for (const def of options.areas ?? []) this.addArea(def)
		// another map opened in this one's place: the game's areas are made again for it, as with a new editor
		this.whenOpened(() => {
			for (const [id, { def }] of this.own) this.own.set(id, { def, area: def.make(this) })
		})
	}

	/**
	 * Adds an area of the game's own (`MapAreaDef`), made now with this editor. One of the same id is an error. Gives
	 * back what takes it away
	 */
	addArea(def: MapAreaDef): () => void {
		if (this.own.has(def.id)) throw new Error(`The map editor has an area called ${def.id} already`)
		this.own.set(def.id, { def, area: def.make(this) })
		return () => {
			if (this.own.get(def.id)?.def === def) this.own.delete(def.id)
		}
	}

	/** An area of the game's own, by its id, typed as `MapEditorAreas` says. One there is none of is an error, said by its id */
	area<K extends string>(id: K): MapAreaOf<K> {
		if (!this.own.has(id)) throw new Error(`The map editor has no area called ${id}`)
		return this.own.get(id)!.area as MapAreaOf<K>
	}

	/** Takes an area of the game's own away, by its id: nothing for one there is none of */
	removeArea(id: string): void {
		this.own.delete(id)
	}

	/** Whether there is an area of the game's own of an id */
	hasArea(id: string): boolean {
		return this.own.has(id)
	}

	/**
	 * How the things of a kind are written (`CollectionWriter`): by the area that has them, a copy given a name of its own
	 * where the copied one's is taken
	 */
	writerOf(kind: CollectionId): CollectionWriter {
		const named: Namer = (item) => (item.name ? { ...item, name: this.names.freeName(item.name) } : item)
		const of = thingKindOf(kind)
		if (of !== undefined) return this.things.writer(of, named)
		switch (kind) {
			case 'objects':
			case 'camps':
				return this.objects.writer(kind, named)
			case 'regions':
			case 'points':
			case 'paths':
			case 'doodads':
				return this.markers.writer(kind, named)
			case 'lights':
			case 'fx':
			case 'decals':
			case 'sounds':
			case 'waterfalls':
			case 'mistAreas':
			case 'weatherAreas':
			case 'cloudPatches':
			case 'pictureZones':
				return this.look.writer(kind, named)
		}
		throw new Error(`There is no kind of thing ${kind} on the map`)
	}
}
