import { type GameMap, MAP_CREEPS, type Registry } from '@v12-engine/engine'
import { inferRoles } from '@v12-engine/engine/ai'
import { filterBy } from '@v12-engine/client/kit'
import { named, type MapCollections } from './map/collections'
import type { Named } from './map/types'

/*
 * What the Hierarchy's search finds by its fields (EQ4): `owner:2 type:footman tag:ranged`, each word a field and
 * what it is, every one of them held (AND), with words of no field matched against what the row says, as the search
 * always did. What `editor.selection.where` and `selectWhere` take too, so the query selects in code as in the panel.
 */

/**
 * The fields a search of the selection asks by (`owner:`, `type:`, `kind:`, `tag:`, `name:`)
 *
 * @beta
 */
export const SELECTION_QUERY_FIELDS = ['owner', 'type', 'kind', 'tag', 'name'] as const

/**
 * A field a search of the selection asks by (`SELECTION_QUERY_FIELDS`)
 *
 * @beta
 */
export type SelectionQueryField = (typeof SELECTION_QUERY_FIELDS)[number]

/**
 * A search of what is on the map by its fields (`parseSelectionQuery`): for each field, what it is to be (each one
 * held), and the words of no field, matched against what the Hierarchy calls a thing
 *
 * @beta
 */
export interface SelectionQuery {
	/** A player by id (`owner:2`) or by name with no spaces (`owner:player2`), `neutral` or `creeps` */
	owner: string[]
	/** A unit type by id or name (`type:footman`): an object of it, a camp with it among its creeps */
	type: string[]
	/** A kind of thing, as its row of the Hierarchy or its kind is called: `kind:building`, `kind:region`, `kind:doodad` */
	kind: string[]
	/** A tag of the unit type (`tag:ranged`): the game's (`UnitTypeDef.ai.tags`) and the kit's (`ranged`, `melee`, `hitsAir`) */
	tag: string[]
	/** Words in its name (`name:gate`) */
	name: string[]
	/** The rest, matched against what the Hierarchy calls it */
	words: string
}

/**
 * A thing of the map as a search by fields reads it (`queriedThing`)
 *
 * @internal
 */
export interface QueriedThing {
	/** The words its kind is called by: its collection, its row of the Hierarchy, what one and several are called */
	kinds: string[]
	/** Whose it is, by id and by name; none for what nobody owns */
	owner?: { id: number; name: string }
	/** The unit types it is of, ids and names: an object's, a camp's creeps' */
	types: string[]
	tags: readonly string[]
	name?: string
	/** What the Hierarchy calls it */
	label: string
}

/**
 * The search typed, by its fields: nothing where no word of it names a field, which is a search of the words alone.
 * A field said twice must be both (`tag:ranged tag:hitsAir`); its value is read without regard to case
 *
 * @beta
 */
export function parseSelectionQuery(text: string): SelectionQuery | undefined {
	const query: SelectionQuery = { owner: [], type: [], kind: [], tag: [], name: [], words: '' }
	const words: string[] = []
	let fields = 0
	for (const word of text.trim().split(/\s+/)) {
		const at = word.indexOf(':')
		const field = at > 0 ? (word.slice(0, at).toLowerCase() as SelectionQueryField) : undefined
		if (field && (SELECTION_QUERY_FIELDS as readonly string[]).includes(field) && at < word.length - 1) {
			query[field].push(word.slice(at + 1).toLowerCase())
			fields++
		} else if (word) words.push(word)
	}
	query.words = words.join(' ')
	return fields ? query : undefined
}

/**
 * Whether a thing is what a search by fields asks: every field it says held, and the words in what it is called
 *
 * @internal
 */
export function selectionQueryMatches(query: SelectionQuery, thing: QueriedThing): boolean {
	const owner = thing.owner
	return (
		query.owner.every((want) => !!owner && (String(owner.id) === want || owner.name.toLowerCase().replace(/\s+/g, '') === want)) &&
		query.type.every((want) => thing.types.some((type) => type.toLowerCase() === want)) &&
		query.kind.every((want) => thing.kinds.some((kind) => kind.toLowerCase().startsWith(want))) &&
		query.tag.every((want) => thing.tags.some((tag) => tag.toLowerCase() === want)) &&
		query.name.every((want) => !!thing.name?.toLowerCase().includes(want)) &&
		(!query.words || filterBy([thing], query.words, (each) => each.label).length > 0)
	)
}

/** The tags of every unit type of a game, the kit's and the game's, worked out once a registry */
const tagsByRegistry = new WeakMap<Registry, Map<string, readonly string[]>>()

function tagsOf(registry: Registry, type: string): readonly string[] {
	let tags = tagsByRegistry.get(registry)
	if (!tags) {
		const table = inferRoles(registry)
		tags = new Map()
		for (const def of registry.units.all()) tags.set(def.id, [...new Set([...(table[def.id]?.tags ?? []), ...(def.ai?.tags ?? [])])])
		tagsByRegistry.set(registry, tags)
	}
	return tags.get(type) ?? []
}

/**
 * Whose a player is called, as the Hierarchy says it: its name, `creeps`, or `neutral`
 *
 * @internal
 */
export const ownerName = (map: Pick<GameMap, 'players'>, id: number): string =>
	map.players.find((player) => player.id === id)?.name ?? (id === MAP_CREEPS ? 'creeps' : 'neutral')

/**
 * A thing of the map as a search by fields reads it: its kind, owner, types, tags, name and what it is called.
 * Nothing for a thing that is not on the map
 *
 * @internal
 */
export function queriedThing(editor: { collections: MapCollections; map: GameMap }, registry: Registry, target: Named): QueriedThing | undefined {
	const { collections, map } = editor
	const collection = collections.of(target)
	const item = collections.item(map, target) as ({ id: number; owner?: unknown; type?: unknown; units?: unknown } & object) | undefined
	if (!item) return undefined
	const typeIds = [
		...(typeof item.type === 'string' ? [item.type] : []),
		...(Array.isArray(item.units) ? item.units.filter((unit): unit is string => typeof unit === 'string') : [])
	]
	const types = typeIds.flatMap((type) => (registry.units.has(type) ? [type, registry.unit(type).name ?? type] : [type]))
	const owner = typeof item.owner === 'number' ? { id: item.owner, name: ownerName(map, item.owner) } : undefined
	return {
		kinds: [collection.id, collection.groupOf(item), collection.words.one, collection.words.many],
		owner,
		types,
		tags: [...new Set(typeIds.flatMap((type) => tagsOf(registry, type)))],
		name: collection.nameOf(item),
		label: collection.listed(item, (id) => ownerName(map, id))
	}
}

/**
 * Every thing on the map a search by fields finds (`parseSelectionQuery`), kind by kind; `takes` leaves out what may
 * not be picked (hidden, locked)
 *
 * @internal
 */
export function thingsWhere(
	editor: { collections: MapCollections; map: GameMap },
	registry: Registry,
	query: SelectionQuery,
	takes: (target: Named) => boolean = () => true
): Named[] {
	const found: Named[] = []
	for (const collection of editor.collections.all()) {
		for (const item of collection.list(editor.map)) {
			const target = named(collection.id, item.id)
			const thing = takes(target) ? queriedThing(editor, registry, target) : undefined
			if (thing && selectionQueryMatches(query, thing)) found.push(target)
		}
	}
	return found
}
