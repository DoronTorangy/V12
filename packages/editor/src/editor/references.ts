import {
	type GameMap,
	type MapEditorDef,
	type MapFieldDef,
	type MapRef,
	type MapRefTarget,
	type MapRefUse,
	type MapThing,
	type Registry,
	tableItems
} from '@v12-engine/engine'
import type { CinematicDef, RefDef } from '@v12-engine/client'
import type { MapKindDef } from './kinds'
import type { Named, PrefabFile } from './MapEditor'
import { editorDataOf } from './map/editorData'
import { levelNamesRegion, REGION_AREA_KINDS } from './map/helpers'
import { placedList } from './map/placedLists'
import { type BuiltInCollectionId, collectionShape, idOf, keptEntries, kindOf, MapCollections, named, namedKey } from './map/collections'

/*
 * Find references (master plan FB4): where a thing is named, over the map (placed objects, camps and their @groups,
 * random groups, what objects are drawn from, the item tables that drop it and what drops from them, the game's fields on objects, camps, regions and the kinds' things), the
 * prefabs' contents, the cinematics (their refs and what they preload) and what the game says of its own
 * (`MapEditorDef.references`). The files' uses are the asset index's (`AssetIndex.usesOf`); `EditorClient.find` puts
 * both together. Replace with is the map editor's (`replaceType`, `replaceModel`, `replacePrefabInstances`).
 */

/**
 * Something others name: see `MapRef`
 *
 * @beta
 */
export type Reference = MapRef

/**
 * One place a thing is named, with what a click selects on the map
 *
 * @beta
 */
export interface ReferenceUse extends MapRefUse {
	/** What on the map a click on the use selects, when it can be selected */
	select?: Named
}

/**
 * What the search reads: the map and the game, and what the editor holds beside them
 *
 * @beta
 */
export interface ReferenceSource {
	/** The map the references are searched in */
	map: GameMap
	/** The registry whose definitions the references are searched in */
	registry: Registry
	/** The game's kinds of thing, with their fields */
	kinds?: readonly MapKindDef[]
	/** The things of a kind on the map */
	things?: (kind: string) => readonly MapThing[]
	/** The prefab files of the game by name, to search in */
	prefabs?: ReadonlyMap<string, PrefabFile>
	/** The game's cinematics by name, to search in */
	cinematics?: ReadonlyMap<string, CinematicDef>
	/** What the game says of its own */
	game?: MapEditorDef['references']
}

/**
 * What a reference is called: the type's name, the model's file, the region's name
 *
 * @internal
 */
export function referenceLabel(ref: Reference, registry?: Registry): string {
	if ('type' in ref) return registry?.units.has(ref.type) ? registry.unit(ref.type).name : ref.type
	if ('model' in ref) return ref.model.slice(ref.model.lastIndexOf('/') + 1)
	if ('prefab' in ref) return `the prefab ${ref.prefab}`
	if ('region' in ref) return `the region ${ref.region}`
	if ('point' in ref) return `the point ${ref.point}`
	if ('path' in ref) return `the path ${ref.path}`
	if ('name' in ref) return ref.name
	if ('cinematic' in ref) return `the cinematic ${ref.cinematic}`
	return ref.asset
}

/**
 * The kind of a reference and what it names: `type:footman`
 *
 * @internal
 */
export const referenceKey = (ref: Reference): string => {
	const [kind, value] = Object.entries(ref)[0]
	return `${kind}:${value}`
}

/**
 * Whether two references name the same thing
 *
 * @internal
 */
export const sameReference = (a: Reference, b: Reference): boolean => referenceKey(a) === referenceKey(b)

/**
 * What a selected thing is referred to by: a region, a point, a path or a named thing by its name; nothing for the rest
 *
 * @internal
 */
export function referenceOf(target: Named, map: GameMap): Reference | undefined {
	const kind = kindOf(target)
	const collection = collectionShape(kind)
	const item = collection.list(map).find((each) => each.id === idOf(target))
	const name = item && collection.nameOf(item)
	if (!name) return undefined
	// what the rules know by its name is referred to as what it is (`{ region: 'gate' }`); the rest by the name alone
	return collection.alwaysNamed ? ({ [namedKey(kind as BuiltInCollectionId)]: name } as Reference) : { name }
}

const selectOf = (target: MapRefTarget | undefined): Named | undefined => target as Named | undefined

/** The kind of field that names what the reference is, and what the field holds for it: a type's id, or a region's id */
function fieldWanted(ref: Reference, map: GameMap): { kind: MapFieldDef['kind']; value: unknown } | undefined {
	if ('type' in ref) return { kind: 'unit', value: ref.type }
	if ('region' in ref) {
		const region = map.regions.find((each) => each.name === ref.region)
		return region && { kind: 'region', value: region.id }
	}
	if ('point' in ref) {
		const point = map.points.find((each) => each.name === ref.point)
		return point && { kind: 'point', value: point.id }
	}
	if ('path' in ref) {
		const path = map.paths.find((each) => each.name === ref.path)
		return path && { kind: 'path', value: path.id }
	}
	return undefined
}

/** The fields of a list of fields that hold the value wanted, in some data */
function fieldsHolding<F extends Pick<MapFieldDef, 'id' | 'kind' | 'name'>>(
	fields: readonly F[] | undefined,
	data: Record<string, unknown> | undefined,
	wanted: { kind: MapFieldDef['kind']; value: unknown }
): F[] {
	if (!fields || !data) return []
	return fields.filter((field) => {
		if (field.kind !== wanted.kind) return false
		const value = data[field.id]
		return value === wanted.value || (Array.isArray(value) && value.includes(wanted.value))
	})
}

/** Every string a cinematic's ref names: what it talks of by name, a region, and the type it asks for */
function refWords(ref: RefDef | string | undefined, out: { names: string[]; regions: string[]; types: string[] }): void {
	if (!ref) return
	if (typeof ref === 'string') return void out.names.push(ref)
	if ('name' in ref) out.names.push(ref.name)
	else if ('region' in ref) out.regions.push(ref.region)
	else if ('query' in ref) {
		if (ref.query.type) out.types.push(ref.query.type)
		if (ref.query.name) out.names.push(ref.query.name)
		refWords(ref.query.near, out)
		if (typeof ref.query.nearest !== 'boolean') refWords(ref.query.nearest, out)
	}
}

/**
 * Where a thing is named: on the map, in the prefabs, in the cinematics, and as the game says. Each use with what
 * names it and where, and what to select on the map for it
 *
 * @beta
 */
export function findReferences(ref: Reference, source: ReferenceSource): ReferenceUse[] {
	const { map, registry } = source
	const uses: ReferenceUse[] = []
	const use = (what: string, where: string, target?: MapRefTarget) => uses.push({ what, where, ...(target && { target, select: selectOf(target) }) })
	const here = map.name
	if ('type' in ref) {
		for (const object of map.objects) if (object.type === ref.type) use('placed', here, { object: object.id })
		for (const camp of map.camps) if (camp.units.includes(ref.type)) use('camp', here, { camp: camp.id })
		for (const group of map.randomGroups ?? []) {
			if (group.choices?.some((choice) => choice.type === ref.type)) {
				use('random group', group.name)
				// and every object drawn from it may come out as the type
				for (const object of map.objects) if (object.random === group.name) use(`drawn from ${group.name}`, here, { object: object.id })
			}
		}
		for (const camp of map.camps)
			for (const unit of camp.units)
				if (
					unit.startsWith('@') &&
					map.randomGroups?.some((group) => group.name === unit.slice(1) && group.choices?.some((choice) => choice.type === ref.type))
				)
					use(`camp of @${unit.slice(1)}`, here, { camp: camp.id })
		// an item's type: the tables that drop it, and what drops from them
		for (const table of map.itemTables ?? []) {
			if (!table.items.some((each) => each.item === ref.type) && !tableItems(table, registry).some((each) => each.item === ref.type)) continue
			use('item table', table.name)
			for (const object of map.objects) if (object.drops === table.name) use(`drops from ${table.name}`, here, { object: object.id })
		}
	}
	if ('model' in ref) for (const doodad of map.doodads) if (doodad.model === ref.model) use('doodad', here, { doodad: doodad.id })
	if ('prefab' in ref) {
		for (const instance of editorDataOf(map).prefabs ?? []) {
			if (instance.prefab !== ref.prefab) continue
			// its first part, of whatever kind
			const [first] = keptEntries(instance.parts).flatMap(([kind, parts]) => Object.values(parts).map((id) => named(kind, id)))
			use('instance', here, first)
		}
	}
	// every kind on the map, the game's too
	const collections = new MapCollections(registry, () => source.kinds ?? [])
	if ('name' in ref)
		for (const collection of collections.all())
			for (const item of collection.list(map)) if (collection.nameOf(item) === ref.name) use('named', here, named(collection.id, item.id))
	// the game's fields that name it: on what has fields of the game's (objects, camps, regions), and the kinds' things
	const wanted = fieldWanted(ref, map)
	if (wanted) {
		for (const collection of collections.all()) {
			if (!collection.fields) continue
			for (const item of collection.list(map) as { id: number; data?: Record<string, unknown> }[])
				for (const field of fieldsHolding(collection.fields(item), item.data, wanted)) use(`field ${field.name}`, here, named(collection.id, item.id))
		}
		for (const kind of source.kinds ?? [])
			for (const thing of source.things?.(kind.id) ?? [])
				for (const field of fieldsHolding(kind.fields, thing.data, wanted))
					use(`${kind.name}'s ${field.name}`, here, { thing: thing.id, kind: kind.id })
	}
	// what names a path or a region by its name on the map, outside the game's fields: the first orders that follow the
	// path; the look's places over the region (the mist's, the weather's...), and the detail levels that change over it
	// or load as the camera comes over it (a doodad's own, the map's by model)
	if ('path' in ref)
		for (const object of map.objects) if (object.orders?.some((order) => order.path === ref.path)) use('first orders', here, { object: object.id })
	if ('region' in ref) {
		for (const kind of REGION_AREA_KINDS) {
			const { words } = collections.get(kind)
			for (const area of placedList(kind).read(map))
				if ('region' in area.shape && area.shape.region === ref.region) use(words.one, here, named(kind, area.id) as MapRefTarget)
		}
		for (const doodad of map.doodads)
			if (doodad.detail?.levels?.some((level) => levelNamesRegion(level, ref.region))) use('detail level', here, { doodad: doodad.id })
		const detail = map.environment?.detail
		if (detail?.levels?.some((level) => levelNamesRegion(level, ref.region))) use('detail level of the map', here)
		for (const [model, levels] of Object.entries(detail?.models ?? {}))
			if (levels.some((level) => levelNamesRegion(level, ref.region))) use(`detail level of ${model}`, here)
	}
	// the prefabs: their objects, camps and doodads
	for (const [name, file] of source.prefabs ?? []) {
		const { contents } = file
		if ('type' in ref) {
			for (const object of contents.objects) if (object.type === ref.type) use('prefab', name)
			for (const camp of contents.camps) if (camp.units.includes(ref.type)) use('prefab camp', name)
		}
		if ('model' in ref) for (const doodad of contents.doodads) if (doodad.model === ref.model) use('prefab', name)
	}
	// the cinematics: what they talk of by name, the regions, the types they ask for, what they preload
	for (const [id, def] of source.cinematics ?? []) {
		const words = { names: [] as string[], regions: [] as string[], types: [] as string[] }
		for (const each of Object.values(def.refs ?? {})) refWords(each, words)
		const named =
			('type' in ref && (words.types.includes(ref.type) || def.preload?.types?.includes(ref.type))) ||
			('model' in ref && def.preload?.models?.includes(ref.model)) ||
			('region' in ref && words.regions.includes(ref.region)) ||
			('name' in ref && words.names.includes(ref.name))
		if (named) use('cinematic', id)
	}
	for (const each of source.game?.(ref, map, registry) ?? []) uses.push({ ...each, ...(each.target && { select: selectOf(each.target) }) })
	return uses
}

/**
 * The targets of the uses, each once
 *
 * @internal
 */
export function referenceTargets(uses: readonly ReferenceUse[]): Named[] {
	const seen = new Set<string>()
	const out: Named[] = []
	for (const each of uses) {
		if (!each.select) continue
		const key = JSON.stringify(each.select)
		if (seen.has(key)) continue
		seen.add(key)
		out.push(each.select)
	}
	return out
}

/**
 * A reference from words typed (`uses:footman`, `uses:trees/oak.glb`, `uses:Gate`): a unit type by id or name, a
 * doodad's model, a prefab, a region, point or path by name, or a thing named on the map; nothing it cannot tell
 *
 * @internal
 */
export function referenceFromWords(words: string, source: Pick<ReferenceSource, 'map' | 'registry' | 'prefabs'>): Reference | undefined {
	const text = words.trim()
	if (!text) return undefined
	const lower = text.toLowerCase()
	const { map, registry } = source
	if (registry.units.has(text)) return { type: text }
	const type = registry.units.all().find((def) => def.name.toLowerCase() === lower)
	if (type) return { type: type.id }
	if (map.doodads.some((doodad) => doodad.model === text)) return { model: text }
	if (source.prefabs?.has(text)) return { prefab: text }
	if (map.regions.some((region) => region.name === text)) return { region: text }
	if (map.points.some((point) => point.name === text)) return { point: text }
	if (map.paths.some((path) => path.name === text)) return { path: text }
	if (map.objects.some((object) => object.name === text) || map.doodads.some((doodad) => doodad.name === text)) return { name: text }
	return undefined
}
