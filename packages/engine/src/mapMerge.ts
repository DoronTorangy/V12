import { type GameMap, parseMap, serializeMap } from './map'
import { BY_ID as ID_LISTS, LAYERS } from './map/schema'

/*
 * Map files that merge (S26). Git merges a map file line by line, which goes a long way since format 3 (an object to a
 * line, a row of the ground to a line): what it cannot, two changes to the same row or the same object, comes here,
 * as the three files git gives a merge driver (what both came from, ours, theirs). What only one side changed is
 * taken; what both changed alike is taken once; what both changed otherwise is ours, and said, for a person to see to.
 */

/**
 * A merge of two versions of a map from the one they came from
 *
 * @beta
 */
export interface MapMerge {
	/** The map the two versions were merged into */
	map: GameMap
	/** What both sides changed otherwise, in words: ours was kept for each */
	conflicts: string[]
}

/** The parts of a map file that are lists of things with ids, merged thing by thing: the map's table says (`MAP_FIELDS`) */
const BY_ID = new Set(ID_LISTS)

/** What they are as text, to be compared: the same value, the same text */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The three-way choice of one value: what only one side changed is that side's; both alike, either; both otherwise,
 * ours, and a conflict. `undefined` is a value too: a part one side took out
 */
function pick<T>(base: T, ours: T, theirs: T): { value: T; conflict: boolean } {
	if (same(ours, theirs)) return { value: ours, conflict: false }
	if (same(ours, base)) return { value: theirs, conflict: false }
	if (same(theirs, base)) return { value: ours, conflict: false }
	return { value: ours, conflict: true }
}

/** What a thing of a list is called in what is said: its kind and its id, and its name or type where it has one */
function nameOf(list: string, entry: { id: number; name?: unknown; type?: unknown } | undefined, id: number): string {
	const kind = list === 'objects' ? 'object' : list.replace(/s$/, '')
	const called = typeof entry?.name === 'string' ? ` "${entry.name}"` : typeof entry?.type === 'string' ? ` (${entry.type})` : ''
	return `${kind} ${id}${called}`
}

/** Merges two lists of things by their ids: each thing chosen as a value of its own, in the order of their ids */
function mergeList(list: string, base: unknown[], ours: unknown[], theirs: unknown[], conflicts: string[]): unknown[] {
	const byId = (entries: unknown[]) => new Map(entries.map((entry) => [(entry as { id: number }).id, entry]))
	const [b, o, t] = [byId(base), byId(ours), byId(theirs)]
	const ids = [...new Set([...b.keys(), ...o.keys(), ...t.keys()])].sort((x, y) => x - y)
	const merged: unknown[] = []
	for (const id of ids) {
		const chosen = pick(b.get(id), o.get(id), t.get(id))
		if (chosen.conflict) {
			const what = nameOf(list, (o.get(id) ?? t.get(id)) as { id: number }, id)
			conflicts.push(
				o.has(id) && t.has(id)
					? `${what} was changed on both sides: ours is kept`
					: `${what} was changed on one side and taken out on the other: ours is kept`
			)
		}
		if (chosen.value !== undefined) merged.push(chosen.value)
	}
	return merged
}

/** Whether a value is a list of things with ids: what of a map's look is merged thing by thing (its lights, effects, decals) */
const listOfIds = (value: unknown): value is { id: number }[] =>
	Array.isArray(value) && value.every((entry) => !!entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'number')

/**
 * Merges what a map looks like (`GameMap.environment`, the client's to read) part by part: a list of things with ids
 * (its lights, effects, decals, sounds) thing by thing, as the map's own lists are, and each other part as a value
 */
function mergeEnvironment(base: unknown, ours: unknown, theirs: unknown, conflicts: string[]): { value: unknown; conflict: boolean } {
	const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
	if (![base, ours, theirs].every((value) => value === undefined || plain(value))) return pick(base, ours, theirs)
	const [b, o, t] = [base, ours, theirs].map((value) => (value ?? {}) as Record<string, unknown>)
	const merged: Record<string, unknown> = {}
	for (const key of new Set([...Object.keys(b), ...Object.keys(o), ...Object.keys(t)])) {
		if ([b[key], o[key], t[key]].every((value) => value === undefined || listOfIds(value))) {
			const list = mergeList(key, (b[key] ?? []) as unknown[], (o[key] ?? []) as unknown[], (t[key] ?? []) as unknown[], conflicts)
			if (list.length || o[key] !== undefined) merged[key] = list
			continue
		}
		const chosen = pick(b[key], o[key], t[key])
		if (chosen.conflict) conflicts.push(`the map's look's ${key} was changed on both sides: ours is kept`)
		if (chosen.value !== undefined) merged[key] = chosen.value
	}
	return { value: Object.keys(merged).length || ours !== undefined ? merged : undefined, conflict: false }
}

/**
 * Merges two versions of a map from the one they came from: parts and things by their ids (those of its look too: its
 * lights, effects, decals), the ground cell by cell. Never throws for what both changed: ours is kept there, and said
 * (`conflicts`). Maps of different sizes are not merged (ours, and said)
 *
 * @beta
 */
export function mergeMaps(base: GameMap, ours: GameMap, theirs: GameMap): MapMerge {
	const conflicts: string[] = []
	if (ours.width !== theirs.width || ours.depth !== theirs.depth || base.width !== ours.width || base.depth !== ours.depth) {
		return { map: ours, conflicts: ['the size of the map changed: ours is kept whole'] }
	}
	const [b, o, t] = [base, ours, theirs].map((map) => serializeMap(map) as unknown as Record<string, unknown>)
	const merged: Record<string, unknown> = { ...o }
	const keys = new Set([...Object.keys(b), ...Object.keys(o), ...Object.keys(t)])
	for (const key of keys) {
		if (key === 'format' || (LAYERS as readonly string[]).includes(key)) continue
		if (BY_ID.has(key) && [b[key] ?? [], o[key] ?? [], t[key] ?? []].every(Array.isArray)) {
			const list = mergeList(key, (b[key] ?? []) as unknown[], (o[key] ?? []) as unknown[], (t[key] ?? []) as unknown[], conflicts)
			if (list.length || o[key] !== undefined) merged[key] = list
			else delete merged[key]
			continue
		}
		const chosen = key === 'environment' ? mergeEnvironment(b[key], o[key], t[key], conflicts) : pick(b[key], o[key], t[key])
		if (chosen.conflict) conflicts.push(`the map's ${key} was changed on both sides: ours is kept`)
		if (chosen.value === undefined) delete merged[key]
		else merged[key] = chosen.value
	}
	const map = parseMap(merged)
	// the paint by cell only where both name their tiles alike: an index means another tile otherwise
	const paintable = same(o.tileset, t.tileset) && same(b.tileset, o.tileset)
	for (const layer of LAYERS) {
		if (layer === 'tiles' && !paintable) {
			if (!same(Array.from(ours.tiles), Array.from(theirs.tiles)))
				conflicts.push('the paint was changed on both sides with different tiles: ours is kept')
			map.tiles = ours.tiles.slice()
			continue
		}
		const [from, mine, yours] = [base[layer], ours[layer], theirs[layer]]
		const into = mine.slice()
		let both = 0
		for (let i = 0; i < into.length; i++) {
			if (mine[i] === yours[i]) continue
			if (mine[i] === from[i]) into[i] = yours[i]
			else if (yours[i] !== from[i]) both++
		}
		if (both)
			conflicts.push(
				`${both} ${layer === 'ground' ? 'corners of the ground' : `cells of the ${layer === 'tiles' ? 'paint' : layer}`} were changed on both sides: ours is kept there`
			)
		;(map as unknown as Record<string, unknown>)[layer] = into
	}
	return { map, conflicts }
}
