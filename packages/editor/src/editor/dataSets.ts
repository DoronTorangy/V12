import {
	type AnySetChoice,
	chooseSet,
	type DataSetChoice,
	type DataTag,
	DATA_KINDS,
	type DataKind,
	overChoice,
	type Registry,
	type Rules,
	type TagDef,
	useDefaults
} from '@v12-engine/engine'

/*
 * The default sets, the tags and the callings in the editor's Data (items-and-spells plan, phase 9): what a game took
 * of each default set (`useDefaults`) chosen again (all of it, all but some, only some, none), the tags its definitions
 * say with their names and looks (`TagDef`), worked out here for `EditorData` and the panel, which keep the changes
 */

/**
 * A default set the game took, as the Data panel shows it: its definitions by id and name, what is chosen of it now and
 * the ids that choice takes
 *
 * @beta
 */
export interface SetRow {
	/** The set's id, what `data.json`'s `defaults` names it by */
	id: string
	/** What the editor calls it */
	name: string
	/** A line about it */
	description?: string
	/** The field of the rules its definitions go in (`items`, `abilities`, `callings`) */
	kind: string
	/** Every definition of the set, in its order */
	defs: { id: string; name: string }[]
	/** What is chosen of it, as a `data.json` says it */
	choice: DataSetChoice
	/** The ids of the set that choice takes, besides the game's own of the same kind */
	taken: string[]
}

/**
 * What the code (and the file, as the game was made) chose of a set, as a `data.json` can say it: `all`, `none`, or
 * `{ only, except }`. Its own definitions and changes (`with`, `change`) are the code's and stay
 *
 * @beta
 */
export function dataChoiceOf(choice: AnySetChoice | undefined): DataSetChoice {
	if (choice === undefined || choice === 'all' || choice === 'none') return choice ?? 'all'
	if (choice.only && !choice.only.length) return 'none'
	if (!choice.only && !choice.except?.length) return 'all'
	return { ...(choice.only && { only: [...choice.only] }), ...(choice.except?.length && { except: [...choice.except] }) }
}

/**
 * The game's rules with its default sets chosen again, each as a `data.json` says over what the code chose (`overChoice`):
 * what a game made of the data would have. The rules as they are, for a game that took no set
 *
 * @beta
 */
export function rulesWithChoices(module: Rules, choices: Readonly<Record<string, DataSetChoice>>): Rules {
	const kept = module.defaults
	if (!kept || !Object.keys(choices).length) return module
	const over: Record<string, AnySetChoice> = {}
	for (const [id, choice] of Object.entries(choices)) if (kept.sets.some((set) => set.id === id)) over[id] = overChoice(kept.chosen[id], choice)
	return useDefaults(module, [], over)
}

/**
 * The default sets a game took (`Rules.defaults`), each with what is chosen of it now: the code's, or `choices` where
 * they say
 *
 * @beta
 */
export function setRows(module: Rules | undefined, choices: Readonly<Record<string, DataSetChoice>> = {}): SetRow[] {
	const kept = module?.defaults
	if (!kept) return []
	return kept.sets.map((set) => {
		const choice = choices[set.id] ?? dataChoiceOf(kept.chosen[set.id])
		const taken = chooseSet(set, overChoice(kept.chosen[set.id], choice) as never).map((def) => def.id)
		return {
			id: set.id,
			name: set.name,
			description: set.description,
			kind: set.kind,
			defs: set.defs.map((def) => ({ id: def.id, name: (def as { name?: string }).name ?? def.id })),
			choice,
			taken: taken.filter((id) => set.defs.some((def) => def.id === id))
		}
	})
}

/**
 * The ids a choice of a set takes out and puts in, of the definitions the editor has, by kind: what changes in the
 * editor's registry as a set is chosen again. `before` and `after` are the rules made of the choices before and after
 *
 * @beta
 */
export function setDifference(before: Rules, after: Rules): { kind: DataKind; out: string[]; in: { id: string }[] }[] {
	const out: { kind: DataKind; out: string[]; in: { id: string }[] }[] = []
	for (const kind of DATA_KINDS) {
		const was = new Set(((before[kind] ?? []) as { id: string }[]).map((def) => def.id))
		const now = (after[kind] ?? []) as { id: string }[]
		const nowIds = new Set(now.map((def) => def.id))
		const gone = [...was].filter((id) => !nowIds.has(id))
		const fresh = now.filter((def) => !was.has(def.id))
		if (gone.length || fresh.length) out.push({ kind, out: gone, in: fresh })
	}
	return out
}

/**
 * A tag as the Data panel's Tags lists it: its id, its name and look where it has one, and how many definitions say it
 *
 * @beta
 */
export interface TagRow {
	/** The tag, as definitions say it */
	id: string
	/** Its name and look (`TagDef`), as it is now: none for a tag that is only its word */
	def?: DataTag
	/** How many definitions say it, by kind */
	uses: Partial<Record<DataKind, number>>
}

/** The kinds of definition that say tags (`tags`) */
const TAGGED: readonly DataKind[] = ['items', 'abilities', 'buffs', 'units']

/**
 * The tags of a game: every word its items, abilities, buffs and unit types say in `tags`, and every tag it names
 * (`registry.tags`), by id, the most used first
 *
 * @beta
 */
export function tagRows(registry: Pick<Registry, 'tags' | 'kinds'>): TagRow[] {
	const rows = new Map<string, TagRow>()
	const row = (id: string) => rows.get(id) ?? (rows.set(id, { id, uses: {} }), rows.get(id)!)
	for (const kind of TAGGED)
		for (const def of (registry.kinds[kind] as { all(): { tags?: unknown }[] }).all())
			if (Array.isArray(def.tags)) for (const tag of def.tags) if (typeof tag === 'string') row(tag).uses[kind] = (row(tag).uses[kind] ?? 0) + 1
	for (const def of registry.tags.all()) {
		const { id, ...rest } = def as TagDef
		row(id).def = rest
	}
	const count = (each: TagRow) => Object.values(each.uses).reduce((sum, n) => sum + (n ?? 0), 0)
	return [...rows.values()].sort((a, b) => count(b) - count(a) || a.id.localeCompare(b.id))
}

/**
 * Whether a definition says every one of some tags (`#attack` typed in Data's search): any, for none
 *
 * @beta
 */
export const hasTags = (def: { tags?: unknown } | undefined, tags: readonly string[]): boolean =>
	!tags.length || (Array.isArray(def?.tags) && tags.every((tag) => (def.tags as unknown[]).some((each) => typeof each === 'string' && each.toLowerCase() === tag)))
