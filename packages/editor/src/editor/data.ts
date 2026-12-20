import {
	checkRules,
	COPY_OF,
	type FieldValue,
	DATA_KINDS,
	type DataField,
	type DataKind,
	type DataValues,
	type GameData,
	definitionIn,
	definitionsIn,
	editableFields,
	effectFields,
	fitValue,
	type Rules,
	mergeValues,
	nested,
	NEW_DEFINITION,
	redefineIn,
	type Registry,
	removeDefinition,
	type RulesProblem,
	valueAt,
	dataRulesProblem,
	type CallingDef,
	callingsOf,
	type DataCalling,
	dataEntriesProblem,
	type DataSetChoice,
	type DataTag,
	dataDefaultsProblem
} from '@v12-engine/engine'
import { rulesWithChoices, type SetRow, setDifference, setRows, type TagRow, tagRows } from './dataSets'
import type { AiProfile } from '@v12-engine/engine/ai'
import type { Project } from './project'
import { redefineCommand } from '@v12-engine/engine/debug'
import type { GameClient } from '@v12-engine/client'
import { done, type EditorResult, refused } from './result'

/*
 * The game's data in the editor (S61): the fields of its definitions the game lets be changed (`Rules.editable`),
 * changed here, tried at once in a game played here, and kept in the game's `data.json`, which it reads over its code
 * (`layData`). The Data panel draws it; code does all of it too (`editor.data`).
 */

/** What the editor's data reaches of the editor */
export interface DataHost {
	/** The project the game's `data.json` is kept in, where there is one */
	readonly project: Pick<Project, 'has' | 'saveData' | 'removeData' | 'saveRaceAi' | 'saveRules'> & Partial<Pick<Project, 'saveSection'>>
	/** The editor's registry: what it puts down and names is the data as changed */
	readonly registry: Registry
	/** The game's id, for its folder */
	readonly game: string
	/** The game played here, while there is one */
	readonly played?: GameClient
	say(text: string): void
	/** The editor's panels: the Data panel opened by `show` */
	readonly dock?: { open(id: string): void }
	/**
	 * The map being edited, for the scope "This map" (`EditorData.scope`): its own definitions, and setting them, a
	 * step of its history. None where there is no map
	 */
	readonly mapData?: { definitions(): GameData | undefined; setDefinitions(definitions: GameData | undefined): void }
	/** A copy was made (`copy`): what it looks like, its sounds and pictures, are those of what it is a copy of */
	copied?(kind: DataKind, id: string): void
}

/** A field changed since the editor was opened: what it was, what it is now, and whether that is kept in the file yet */
export interface DataChange {
	/**
	 * The kind of definition it is of, `rules`: the rules as data (`setRule`, campaign plan RC7), or a part of the file
	 * kept by id (`DataSection`: a tag named, a calling, what is taken of a default set)
	 */
	kind: DataKind | 'rules' | DataSection
	id: string
	path: string
	value: FieldValue
	/** What it was when the editor opened, from the code and the file then */
	was: unknown
	/** What it was last kept as in the file, since the editor opened */
	keptAs?: FieldValue
	kept: boolean
}

/** What is kept of a change */
type Change = Omit<DataChange, 'kept'>

/**
 * A field's name in words, as the panel says it: `buildTime` is "Build time", `attackDamage` "Attack damage", `maxHP`
 * "Max HP". A name that already has spaces is the game's own and stays as it was said, but for its first letter
 *
 * @beta
 */
export function fieldWords(name: string): string {
	const spaced = /\s/.test(name)
		? name
		: name
				.replace(/[_-]+/g, ' ')
				.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
				.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
				.split(' ')
				.map((word, place) => (word.length > 1 && word === word.toUpperCase() ? word : place === 0 ? word : word.toLowerCase()))
				.join(' ')
	return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/**
 * What the kinds are called in the editor
 *
 * @beta
 */
export const DATA_KIND_NAMES: Readonly<Record<DataKind, string>> = {
	units: 'Units',
	abilities: 'Abilities',
	buffs: 'Buffs',
	items: 'Items',
	upgrades: 'Upgrades',
	races: 'Races'
}

/**
 * A part of the game's `data.json` kept by id, an entry whole (items-and-spells plan, phase 9): its tags named
 * (`GameData.tags`), its callings (`callings`), what it takes of each default set (`defaults`)
 *
 * @beta
 */
export type DataSection = 'tags' | 'callings' | 'defaults'

const SECTIONS: readonly string[] = ['tags', 'callings', 'defaults']
const isSection = (kind: string): kind is DataSection => SECTIONS.includes(kind)

/** The path of a change of a part of the file kept by id (`DataSection`): the entry whole */
const ENTRY = '-entry'

const key = (kind: DataKind | 'rules' | DataSection, id: string, path: string) => `${kind}\n${id}\n${path}`

/** The path of the change that takes a definition out (`remove`): no field's, what it was the definition itself */
const REMOVED = '-removed'

/**
 * The path of the change that sets how the computers play a race (`setRaceAi`): no field of the race's, its profile
 * whole, kept in the file's `ai.races` (campaign plan AR4)
 */
const RACE_AI = '-ai'

/** An id as the dev server takes it into the file */
const ID = /^[a-z0-9][a-z0-9_.-]*$/i

/** Whether two values are the same: lists by what is in them, in order, things by their fields */
const same = (a: unknown, b: unknown): boolean =>
	a === b ||
	(Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((each, i) => same(each, b[i]))) ||
	(isThing(a) && isThing(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((field) => same(a[field], b[field])))

const isThing = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A copy of data, its lists and things copied all through: what a list of things changed whole is made of */
const copied = <T>(value: T): T =>
	(Array.isArray(value)
		? value.map(copied)
		: isThing(value)
			? Object.fromEntries(
					Object.entries(value)
						.filter(([, each]) => each !== undefined)
						.map(([field, each]) => [field, copied(each)])
				)
			: value) as T

/** Data with one value put at a path in it (`0.amount`), the parts on the way copied: what a list was, with a change under it taken back */
function putAt(into: unknown, path: string, value: unknown): unknown {
	const [first, ...rest] = path.split('.')
	const copy: Record<string, unknown> = Array.isArray(into) ? ([...into] as unknown as Record<string, unknown>) : { ...(into as object) }
	if (!rest.length) {
		if (value === undefined) delete copy[first]
		else copy[first] = value
	} else copy[first] = putAt(copy[first] ?? {}, rest.join('.'), value)
	return copy
}

/** Whether the file has a change as it is now: kept as it is, or never kept and back to what it was */
const isKept = (change: Change): boolean => (change.keptAs === undefined ? same(change.value, change.was) : same(change.value, change.keptAs))

/**
 * The game's data as the editor changes it (`editor.data`): which definitions and fields can be changed, what they are
 * now, a change (tried at once in the game played here), the changes not yet kept, and keeping them in `data.json`
 *
 * @beta
 */
export class EditorData {
	private readonly changes = new Map<string, Change>()
	/**
	 * Where Keep keeps the changes (campaign plan RC8): the game's `data.json` (`game`, when left as it is), or the
	 * map being edited (`map`, its `GameMap.definitions`, saved with the map, played on it alone)
	 */
	private kept: 'game' | 'map' = 'game'

	/** Where Keep keeps the changes: the game's `data.json`, or this map's definitions */
	get scope(): 'game' | 'map' {
		return this.kept
	}

	set scope(scope: 'game' | 'map') {
		if (scope === 'map' && !this.host.mapData) throw new Error('There is no map to keep the definitions in')
		this.kept = scope
		this.changed()
	}
	/** The definition the Data panel shows */
	private shown?: { kind: DataKind; id: string }
	/** The game's rules with the default sets as last chosen here (`setChoice`): what the registry has of them now */
	private laidSets?: Rules
	/** The tags named here, kept or not: what the registry's tags are put back to as their changes go */
	private readonly touchedTags = new Set<string>()
	/** Whether the callings were set in the registry here: put back as the game's once their changes go */
	private callingsLaid = false

	/** The definitions of each kind that can be changed, by name, as they were last listed: for the registry they were listed of */
	private readonly listed = new Map<DataKind, { id: string; name: string }[]>()
	private listedOf?: object

	/** `told` is told whenever anything here changes, for whatever shows it */
	constructor(
		private readonly host: DataHost,
		private readonly told: () => void = () => {}
	) {}

	/** Something changed here: what was listed is listed again, and whoever shows it is told */
	private changed(): void {
		this.listed.clear()
		this.told()
	}

	/** The kinds the game lets something be changed of, with how many definitions each */
	kinds(): { kind: DataKind; name: string; count: number }[] {
		return DATA_KINDS.map((kind) => ({ kind, name: DATA_KIND_NAMES[kind], count: this.defs(kind).length })).filter((each) => each.count)
	}

	/** The definitions of a kind with a field that can be changed, by name */
	defs(kind: DataKind): { id: string; name: string }[] {
		const { registry } = this.host
		if (this.listedOf !== registry) {
			this.listed.clear()
			this.listedOf = registry
		}
		let list = this.listed.get(kind)
		if (!list) {
			list = definitionsIn(registry, kind)
				.filter((def) => editableFields(registry.module, kind, def).length)
				.map((def) => ({ id: def.id, name: (def as { name?: string }).name ?? def.id }))
				.sort((a, b) => a.name.localeCompare(b.name))
			this.listed.set(kind, list)
		}
		return list
	}

	/** The fields of a definition that can be changed, as the game says: none for one it has not */
	fields(kind: DataKind, id: string): DataField[] {
		const def = definitionIn(this.host.registry, kind, id)
		return def ? editableFields(this.host.registry.module, kind, def) : []
	}

	/** What a field of a definition is now, changes included */
	value(kind: DataKind, id: string, path: string): unknown {
		return valueAt(definitionIn(this.host.registry, kind, id), path)
	}

	/**
	 * Changes a field of a definition: in the editor, and in the game played here at once. Gives back why not, for a
	 * field the game does not let be changed or a value it does not take; nothing when it is done. Made to fit where it
	 * can (a number within its bounds)
	 */
	set(kind: DataKind, id: string, path: string, value: unknown): EditorResult {
		const field = this.fields(kind, id).find((each) => each.path === path)
		if (!field) return refused(`${path} of ${id} cannot be changed`)
		const fit = fitValue(field, value)
		if ('error' in fit) return refused(fit.error)
		// a list of ids, or one id: of what the game has
		if (field.of && (Array.isArray(fit.value) || field.kind === 'id' || field.one)) {
			const given = Array.isArray(fit.value) ? (fit.value as string[]) : [fit.value as string]
			const missing = given.find((each) => !definitionIn(this.host.registry, field.of!, each))
			if (missing !== undefined) return refused(`There is no ${field.of.replace(/s$/, '')} "${missing}"`)
		}
		const at = key(kind, id, path)
		const before = this.changes.get(at)
		let was = before ? before.was : this.value(kind, id, path)
		// a list of things changed whole takes in the changes made in it: what it was is as they were before them
		if (field.kind === 'rows') {
			was = copied(was)
			for (const [other, change] of [...this.changes]) {
				if (change.kind !== kind || change.id !== id || !change.path.startsWith(`${path}.`)) continue
				if (!before) was = putAt(was, change.path.slice(path.length + 1), change.was)
				this.changes.delete(other)
			}
		}
		// back to what it was, and nothing kept of it: no change at all
		if (same(fit.value, was) && before?.keptAs === undefined) this.changes.delete(at)
		else this.changes.set(at, { kind, id, path, value: fit.value, was, keptAs: before?.keptAs })
		this.apply(kind, id, nested(path, fit.value))
		this.changed()
		return done()
	}

	/** The things of a list of things changed whole (`rows`), as they are now: copies, to change and set back */
	rows(kind: DataKind, id: string, path: string): Record<string, unknown>[] {
		const now = this.value(kind, id, path)
		return Array.isArray(now) ? copied(now as Record<string, unknown>[]) : []
	}

	/**
	 * Adds a thing at the end of a list of things changed whole (an ability's effects): an effect of `type`, with
	 * nothing else said, or a copy of the last thing of a list of no type (empty for an empty one)
	 */
	addRow(kind: DataKind, id: string, path: string, type?: string): EditorResult {
		const rows = this.rows(kind, id, path)
		const row = type !== undefined ? { type } : copied(rows[rows.length - 1] ?? {})
		return this.set(kind, id, path, [...rows, row])
	}

	/** Takes a thing out of a list of things changed whole, by place */
	removeRow(kind: DataKind, id: string, path: string, place: number): EditorResult {
		const rows = this.rows(kind, id, path)
		if (!rows[place]) return refused(`${path} has nothing at ${place + 1}`)
		rows.splice(place, 1)
		return this.set(kind, id, path, rows)
	}

	/** Puts a thing of a list of things changed whole at another place: one up is `place - 1` */
	moveRow(kind: DataKind, id: string, path: string, place: number, to: number): EditorResult {
		const rows = this.rows(kind, id, path)
		if (!rows[place] || to < 0 || to >= rows.length) return refused(`${path} has no place ${to + 1}`)
		const [moved] = rows.splice(place, 1)
		rows.splice(to, 0, moved)
		return this.set(kind, id, path, rows)
	}

	/**
	 * Makes an effect of a list of things another type: what it said of the fields the new type has too (its amount, its
	 * radius) kept, the rest gone
	 */
	retypeRow(kind: DataKind, id: string, path: string, place: number, type: string): EditorResult {
		const rows = this.rows(kind, id, path)
		const row = rows[place]
		if (!row) return refused(`${path} has nothing at ${place + 1}`)
		const kept = new Set(effectFields(this.host.registry.module, type).map((field) => field.path.split('.')[0]))
		rows[place] = { type, ...Object.fromEntries(Object.entries(row).filter(([field]) => kept.has(field))) }
		return this.set(kind, id, path, rows)
	}

	/**
	 * A new definition, a copy of one, by an id the game has nothing by (as a Footman copied into a Champion): in the
	 * editor, and in the game played here at once, drawn as what it is a copy of. Kept in `data.json` as `copyOf` with
	 * what is changed of it. `name` names it. Refused, saying why, where it cannot be; done with the new id
	 */
	copy(kind: DataKind, from: string, id: string, name?: string): EditorResult<string> {
		const trimmed = id.trim()
		if (!ID.test(trimmed)) return refused('An id is a word: letters and digits, with - _ and .')
		if (definitionIn(this.host.registry, kind, trimmed)) return refused(`There is already a ${kind.replace(/s$/, '')} "${trimmed}"`)
		const base = definitionIn(this.host.registry, kind, from)
		if (!base || !this.fields(kind, from).length) return refused(`${from} cannot be copied`)
		this.changes.set(key(kind, trimmed, COPY_OF), { kind, id: trimmed, path: COPY_OF, value: from, was: undefined })
		this.apply(kind, trimmed, { [COPY_OF]: from })
		this.host.copied?.(kind, trimmed)
		if (name?.trim() && this.fields(kind, trimmed).some((field) => field.path === 'name')) this.set(kind, trimmed, 'name', name.trim())
		this.shown = { kind, id: trimmed }
		this.changed()
		return done(trimmed)
	}

	/**
	 * A new definition of a kind (the Data panel's New, campaign plan RC3): a copy of `template` (`copy`), or made of
	 * nothing where none is said, with what its kind must have (`REQUIRED_FIELDS`), kept in `data.json` as `"new":
	 * true`. `name` names it. Done with the new id, or refused saying why
	 */
	make(kind: DataKind, id: string, name?: string, template?: string): EditorResult<string> {
		if (template !== undefined) return this.copy(kind, template, id, name)
		const trimmed = id.trim()
		if (!ID.test(trimmed)) return refused('An id is a word: letters and digits, with - _ and .')
		if (definitionIn(this.host.registry, kind, trimmed)) return refused(`There is already a ${kind.replace(/s$/, '')} "${trimmed}"`)
		this.apply(kind, trimmed, { [NEW_DEFINITION]: true })
		if (!this.fields(kind, trimmed).length) {
			removeDefinition(this.host.registry, kind, trimmed)
			return refused(`The game lets nothing of its ${kind} be changed`)
		}
		this.changes.set(key(kind, trimmed, NEW_DEFINITION), { kind, id: trimmed, path: NEW_DEFINITION, value: true, was: undefined })
		if (name?.trim() && this.fields(kind, trimmed).some((field) => field.path === 'name')) this.set(kind, trimmed, 'name', name.trim())
		this.shown = { kind, id: trimmed }
		this.changed()
		return done(trimmed)
	}

	/**
	 * The template New offers for a kind besides nothing: the smallest definition the game has of it, by what it says
	 * (a function counted as a word), or none for a kind it has none of
	 */
	smallest(kind: DataKind): string | undefined {
		const size = (def: object) => JSON.stringify(def, (_, value: unknown) => (typeof value === 'function' ? 'f' : value)).length
		const defs = this.defs(kind).map(({ id }) => definitionIn(this.host.registry, kind, id)!)
		return defs.reduce<{ id: string; size: number } | undefined>((best, def) => {
			const each = size(def)
			return !best || each < best.size ? { id: def.id, size: each } : best
		}, undefined)?.id
	}

	/**
	 * Takes a definition out of the game (the Data panel's Delete, campaign plan RC3): out of the editor at once, and
	 * out of the lists of ids that name it (what a building trains, a unit's abilities); kept in `data.json` as
	 * `removed`. One made here and not kept is only gone. A game played here has it until it is started again. What
	 * else names it is a problem (`problems`)
	 */
	remove(kind: DataKind, id: string): EditorResult {
		const def = definitionIn(this.host.registry, kind, id)
		if (!def) return refused(`There is no ${kind.replace(/s$/, '')} "${id}"`)
		// out of the lists that name it, as changes of their own
		for (const other of DATA_KINDS)
			for (const { id: of } of this.defs(other)) {
				if (other === kind && of === id) continue
				for (const field of this.fields(other, of)) {
					// a list, or the one id a list of one is kept as (`one`: a building's upgradesTo)
					const value = this.value(other, of, field.path)
					const now = field.one && typeof value === 'string' ? [value] : value
					if (field.kind === 'list' && field.of === kind && Array.isArray(now) && now.includes(id))
						this.set(
							other,
							of,
							field.path,
							now.filter((each) => each !== id)
						)
				}
			}
		const madeHere = [COPY_OF, NEW_DEFINITION].some((path) => {
			const change = this.changes.get(key(kind, id, path))
			return change && change.keptAs === undefined
		})
		for (const [at, change] of [...this.changes])
			if (change.kind === kind && change.id === id && (madeHere || !isKept(change))) this.changes.delete(at)
		if (!madeHere) this.changes.set(key(kind, id, REMOVED), { kind, id, path: REMOVED, value: true, was: def })
		removeDefinition(this.host.registry, kind, id)
		if (this.host.played) this.host.say(`${id} is out of the game played here once it is started again`)
		if (this.shown?.kind === kind && this.shown.id === id) this.shown = undefined
		this.changed()
		return done()
	}

	/**
	 * How the game's computers play a race (`GameAi.races[race]`, campaign plan AR4), as it is now: the code's (and the
	 * file's, as the game was made of it), or what was set here. A copy, to change and set back
	 */
	raceAi(race: string): AiProfile {
		const change = this.changes.get(key('races', race, RACE_AI))
		return copied((change ? change.value : this.host.registry.module?.ai?.races?.[race]) ?? {}) as AiProfile
	}

	/**
	 * Sets how the game's computers play a race, the whole profile: kept in `data.json`'s `ai.races` with the rest (Keep),
	 * taken back with them (Undo all). A computer seated after a game is started here plays by it
	 */
	setRaceAi(race: string, profile: AiProfile): EditorResult {
		if (!definitionIn(this.host.registry, 'races', race)) return refused(`There is no race "${race}"`)
		const at = key('races', race, RACE_AI)
		const before = this.changes.get(at)
		const was = before ? before.was : copied(this.host.registry.module?.ai?.races?.[race] ?? {})
		const value = copied(profile) as unknown as FieldValue
		if (same(value, was) && before?.keptAs === undefined) this.changes.delete(at)
		else this.changes.set(at, { kind: 'races', id: race, path: RACE_AI, value, was, keptAs: before?.keptAs })
		this.changed()
		return done()
	}

	/**
	 * A part of the rules as they are now (campaign plan RC7, `DataRules`: `supply`, `heroes`,
	 * `resources`, `upkeep`): what was set here, or the game's
	 */
	rule(path: string): unknown {
		const change = this.changes.get(key('rules', 'rules', path))
		if (change) return copied(change.value)
		const game = this.host.registry.module
		return copied(path === 'resources' || path === 'upkeep' ? game?.[path] : valueAt(game?.settings, path))
	}

	/**
	 * Sets a part of the rules as data, whole: kept in `data.json`'s `rules` with the rest (Keep), taken back with
	 * them (Undo all), what a game started here after it is made of. Why not, for rules the data cannot say
	 */
	setRule(path: string, value: unknown): EditorResult {
		const wrong = dataRulesProblem(nested(path, value as FieldValue))
		if (wrong) return refused(wrong)
		const at = key('rules', 'rules', path)
		const before = this.changes.get(at)
		const was = before ? before.was : this.rule(path)
		const now = copied(value) as FieldValue
		if (same(now, was) && before?.keptAs === undefined) this.changes.delete(at)
		else this.changes.set(at, { kind: 'rules', id: 'rules', path, value: now, was, keptAs: before?.keptAs })
		this.changed()
		return done()
	}

	/**
	 * An entry of a part of the file kept by id (`DataSection`), as it is now: what was set here, or the game's (its tag
	 * named, its calling, what it took of a default set as a `data.json` says it). None where there is none
	 */
	section(section: DataSection, id: string): unknown {
		const change = this.changes.get(key(section, id, ENTRY))
		if (change) return change.value === null ? undefined : copied(change.value)
		return this.sectionOfGame(section, id)
	}

	/** An entry of a part of the file as the game has it, without what was set here */
	private sectionOfGame(section: DataSection, id: string): unknown {
		const { registry } = this.host
		const game = registry.module
		const plain = <T extends { id: string }>(def: T | undefined) => {
			if (!def) return undefined
			const { id: _id, ...rest } = def
			return copied(rest)
		}
		if (section === 'tags') return plain(game?.tags?.find((each) => each.id === id))
		if (section === 'callings') return plain((game ? callingsOf(game) : callingsOf(registry)).find((each) => each.id === id))
		return game?.defaults?.sets.some((set) => set.id === id) ? setRows(game).find((row) => row.id === id)?.choice : undefined
	}

	/**
	 * Sets an entry of a part of the file kept by id, whole (items-and-spells plan, phase 9): a tag's name and look
	 * (`tags`), a calling (`callings`), what is taken of a default set (`defaults`, `DataSetChoice`); nothing takes the
	 * file's entry out. In the editor at once (the tags, the callings, the definitions a set takes), kept with the rest
	 * (Keep), taken back with them (Undo all); a game started here after is made of it
	 */
	setSection(section: DataSection, id: string, value: unknown): EditorResult {
		if (!ID.test(id)) return refused('An id is a word: letters and digits, with - _ and .')
		if (value !== undefined) {
			const wrong =
				section === 'defaults'
					? dataDefaultsProblem({ [id]: value }, this.host.registry.module ?? ({} as Rules))
					: dataEntriesProblem(section, { [id]: value })
			if (wrong) return refused(wrong)
		}
		const at = key(section, id, ENTRY)
		const before = this.changes.get(at)
		const was = before ? before.was : this.sectionOfGame(section, id)
		const now = (value === undefined ? null : copied(value)) as FieldValue
		if (same(value, was) && before?.keptAs === undefined) this.changes.delete(at)
		else this.changes.set(at, { kind: section, id, path: ENTRY, value: now, was, keptAs: before?.keptAs })
		if (section === 'tags') this.touchedTags.add(id)
		this.applySections()
		this.changed()
		return done()
	}

	/** Whether an entry of a part of the file was changed and not kept yet */
	isSectionChanged(section: DataSection, id: string): boolean {
		const change = this.changes.get(key(section, id, ENTRY))
		return !!change && !isKept(change)
	}

	/**
	 * Puts what is set here of the parts of the file kept by id into the editor's registry: the definitions the default
	 * sets take as chosen now (what they used to take out, what they take now in, with the changes made here of them),
	 * the tags' names and looks, the callings. Each from the game's, so a change taken back is the game's again
	 */
	private applySections(): void {
		const { registry } = this.host
		const game = registry.module
		if (!game) return
		const entries = (section: DataSection) =>
			[...this.changes.values()].filter((change) => change.kind === section).map((change) => ({ id: change.id, value: change.value as unknown }))
		const choices: Record<string, DataSetChoice> = {}
		for (const { id, value } of entries('defaults')) if (value !== null) choices[id] = value as DataSetChoice
		const before = this.laidSets ?? game
		const after = rulesWithChoices(game, choices)
		for (const { kind, out, in: fresh } of setDifference(before, after)) {
			for (const id of out) removeDefinition(registry, kind, id)
			for (const def of fresh) {
				;(registry.kinds[kind] as { define(def: unknown): void }).define(def)
				for (const change of this.changes.values())
					if (change.kind === kind && change.id === def.id && change.path !== REMOVED && change.path !== RACE_AI)
						redefineIn(registry, kind, def.id, nested(change.path, change.value))
			}
		}
		this.laidSets = after
		// the tags: each named here as set, or as the game has it
		const tags = new Map(entries('tags').map(({ id, value }) => [id, value]))
		for (const id of this.touchedTags) {
			const said = tags.get(id)
			const own = after.tags?.find((each) => each.id === id)
			if (said !== undefined && said !== null) registry.tags.define({ id, ...(said as DataTag) })
			else if (own && !tags.has(id)) registry.tags.define(own)
			else registry.tags.remove(id)
		}
		// the callings: the game's as the sets are chosen, with what is set here over them by id
		const callings = entries('callings')
		if (!callings.length && !Object.keys(choices).length && !this.callingsLaid) return
		this.callingsLaid = true
		let list: CallingDef[] = [...callingsOf(after)]
		for (const { id, value } of callings) {
			const at = list.findIndex((each) => each.id === id)
			if (value === null) list = list.filter((each) => each.id !== id)
			else if (at >= 0) list[at] = { ...list[at], ...(value as DataCalling) }
			else list.push({ id, name: id, ...(value as DataCalling) })
		}
		const settings = registry.settings
		registry.settings = { ...settings, heroes: { ...settings.heroes, callings: list } }
	}

	/**
	 * The tags of the game (`tagRows`): every word its definitions say in `tags`, and those it names, with their names
	 * and looks as they are now and how many say each
	 */
	tags(): TagRow[] {
		return tagRows(this.host.registry)
	}

	/** Names a tag and gives it a look (`TagDef`: name, line, icon, colour, a shop's filter), or takes that away (nothing) */
	setTag(id: string, def: DataTag | undefined): EditorResult {
		return this.setSection('tags', id.trim().toLowerCase(), def)
	}

	/**
	 * Gives definitions a tag, or takes it off them (`on` false): several at once, each a change of its `tags`. Why not,
	 * for the first that cannot be
	 */
	tag(kind: DataKind, ids: readonly string[], tag: string, on = true): EditorResult {
		const word = tag
			.trim()
			.toLowerCase()
			.replace(/^#|^tag:/, '')
		if (!word || /\s/.test(word)) return refused('A tag is one word')
		for (const id of ids) {
			const now = this.value(kind, id, 'tags')
			const list = Array.isArray(now) ? (now as string[]) : []
			if (on === list.includes(word)) continue
			const result = this.set(kind, id, 'tags', on ? [...list, word] : list.filter((each) => each !== word))
			if (!result.ok) return refused(`${id}: ${result.why}`)
		}
		return done()
	}

	/** The callings heroes may have, as they are now (`callingsOf`), changes included */
	callings(): readonly CallingDef[] {
		return this.host.registry.settings.heroes?.callings ?? []
	}

	/** Sets a calling's name and look over the game's, or makes one of the game's own, by id */
	setCalling(id: string, values: DataCalling): EditorResult {
		return this.setSection('callings', id.trim(), values)
	}

	/**
	 * Takes a calling out: one of the default set by leaving it out of what is taken of it (`defaults.callings`), one
	 * made here or in the file by taking its entry out. Why not, for one the code gives
	 */
	removeCalling(id: string): EditorResult {
		const set = this.sets().find((row) => row.kind === 'callings' && row.defs.some((def) => def.id === id))
		if (set) {
			const choice = set.choice
			const next: DataSetChoice =
				choice === 'none'
					? 'none'
					: choice === 'all'
						? { except: [id] }
						: choice.only
							? { only: choice.only.filter((each) => each !== id) }
							: { except: [...new Set([...(choice.except ?? []), id])] }
			if (this.changes.has(key('callings', id, ENTRY))) this.setSection('callings', id, undefined)
			return this.setChoice(set.id, next)
		}
		if (!this.callings().some((each) => each.id === id)) return refused(`There is no calling "${id}"`)
		if (!this.changes.has(key('callings', id, ENTRY))) return refused(`${id} is a calling of the game’s code: take it out there`)
		return this.setSection('callings', id, undefined)
	}

	/** The default sets the game took (`useDefaults`), each with what is chosen of it now */
	sets(): SetRow[] {
		const choices: Record<string, DataSetChoice> = {}
		for (const change of this.changes.values()) if (change.kind === 'defaults' && change.value !== null) choices[change.id] = change.value as DataSetChoice
		return setRows(this.host.registry.module ?? undefined, choices)
	}

	/**
	 * Chooses what the game takes of a default set it took (`DataSetChoice`): all of it, none (start empty), only some
	 * ids, or all but some. Its own definitions made beside it (New) and its changes stay. Kept in `data.json`'s
	 * `defaults` (Keep)
	 */
	setChoice(set: string, choice: DataSetChoice): EditorResult {
		if (!this.host.registry.module?.defaults?.sets.some((each) => each.id === set)) return refused(`The game takes no default set "${set}" (useDefaults)`)
		return this.setSection('defaults', set, choice)
	}

	/** Whether a definition was taken out here (`remove`), kept so or not */
	isRemoved(kind: DataKind, id: string): boolean {
		return this.changes.has(key(kind, id, REMOVED))
	}

	/**
	 * What of the game's rules does not fit together as the editor has them now, changes and all (`checkRules`): each
	 * with the definition and field it is in where it is in one (`RulesProblem.at`), errors first
	 */
	problems(): RulesProblem[] {
		const { registry } = this.host
		const rules = { ...registry.module, ...Object.fromEntries(DATA_KINDS.map((kind) => [kind, definitionsIn(registry, kind)])) } as Rules
		const all = checkRules(rules)
		return [...all.filter((each) => each.level === 'error'), ...all.filter((each) => each.level !== 'error')]
	}

	/** What a definition made here is a copy of (`copy`), not kept yet or kept: none for the game's own */
	copyOf(kind: DataKind, id: string): string | undefined {
		const def = definitionIn(this.host.registry, kind, id) as { basedOn?: string } | undefined
		return def?.basedOn
	}

	/** The changes since the editor was opened, those not kept yet first; only those not kept with `unkept` */
	list(options: { unkept?: boolean } = {}): DataChange[] {
		const all = [...this.changes.values()].map((change): DataChange => ({ ...change, kept: isKept(change) }))
		return options.unkept ? all.filter((change) => !change.kept) : [...all.filter((change) => !change.kept), ...all.filter((change) => change.kept)]
	}

	/** Whether a field was changed and not kept yet */
	isChanged(kind: DataKind, id: string, path: string): boolean {
		const change = this.changes.get(key(kind, id, path))
		return !!change && !isKept(change)
	}

	/**
	 * Takes back the changes not kept yet: of a field, of a definition, or all of them. Back to what the field was
	 * when the editor opened, or was last kept as
	 */
	reset(kind?: DataKind | DataSection, id?: string, path?: string): void {
		for (const [at, change] of [...this.changes]) {
			if (isKept(change) || (kind && change.kind !== kind) || (id && change.id !== id) || (path && change.path !== path)) continue
			// how the computers play a race, and the rules as data: nothing of them is in the registry, only here; the parts
			// of the file kept by id are put back in it below, all together
			if (change.path === RACE_AI || change.kind === 'rules' || isSection(change.kind)) {
				if (change.keptAs === undefined) this.changes.delete(at)
				else change.value = change.keptAs
				continue
			}
			// a definition taken out and not kept is back as it was
			if (change.path === REMOVED) {
				this.changes.delete(at)
				;(this.host.registry.kinds[change.kind as DataKind] as { define(def: unknown): void }).define(change.was)
				continue
			}
			const back = change.keptAs ?? change.was
			if (change.keptAs === undefined) this.changes.delete(at)
			else change.value = change.keptAs
			if (back !== undefined) this.apply(change.kind as DataKind, change.id, nested(change.path, back as FieldValue))
		}
		this.applySections()
		this.changed()
	}

	/**
	 * Writes the changes not kept yet into the game's `data.json`, through the dev server, and says where. A project
	 * is needed: the editor of a game that runs without one has nowhere to keep them
	 */
	async keep(): Promise<string> {
		const unkept = this.list({ unkept: true })
		if (!unkept.length) return 'Nothing changed to keep'
		if (this.kept === 'map' && this.host.mapData) return this.keepInMap(unkept)
		if (!this.host.project.has()) {
			this.host.say('There is no project to keep the data in: run the editor from the dev server')
			return 'No project'
		}
		const byDef = new Map<string, { kind: DataKind; id: string; values: DataValues }>()
		const removed = unkept.filter((change) => change.path === REMOVED)
		const raced = unkept.filter((change) => change.path === RACE_AI)
		const ruled = unkept.filter((change) => change.kind === 'rules')
		const sectioned = unkept.filter((change) => isSection(change.kind))
		if (sectioned.length && !this.host.project.saveSection) {
			this.host.say('This project keeps no tags, callings or default sets')
			return 'No sections'
		}
		for (const change of unkept) {
			if (change.path === REMOVED || change.path === RACE_AI || change.kind === 'rules' || isSection(change.kind)) continue
			const at = `${change.kind}\n${change.id}`
			const before = byDef.get(at) ?? { kind: change.kind as DataKind, id: change.id, values: {} }
			byDef.set(at, { ...before, values: mergeValues(before.values, nested(change.path, change.value)) })
		}
		let file = ''
		try {
			for (const { kind, id, values } of byDef.values()) file = (await this.host.project.saveData(this.host.game, kind, id, values)).file
			for (const { kind, id } of removed) file = (await this.host.project.removeData(this.host.game, kind as DataKind, id)).file
			for (const { id, value } of raced)
				file = (await this.host.project.saveRaceAi(this.host.game, id, value as unknown as Record<string, unknown>)).file
			for (const { path, value } of ruled) file = (await this.host.project.saveRules(this.host.game, path, value)).file
			for (const { kind, id, value } of sectioned) file = (await this.host.project.saveSection!(this.host.game, kind as DataSection, id, value)).file
		} catch (error) {
			const said = error instanceof Error ? error.message : String(error)
			this.host.say(said)
			return said
		}
		// what it is kept as is what a reset goes back to
		for (const change of unkept) this.changes.get(key(change.kind, change.id, change.path))!.keptAs = change.value
		this.changed()
		const said = `Kept ${unkept.length} ${unkept.length === 1 ? 'change' : 'changes'} in ${file}`
		this.host.say(said)
		return said
	}

	/** The changes not kept, into the map's definitions over what it has (`scope` `map`): a step of the map's history */
	private keepInMap(unkept: DataChange[]): string {
		const map = this.host.mapData!
		map.setDefinitions(mergeData(map.definitions() ?? {}, this.dataOf(unkept)))
		for (const change of unkept) this.changes.get(key(change.kind, change.id, change.path))!.keptAs = change.value
		this.changed()
		const said = `Kept ${unkept.length} ${unkept.length === 1 ? 'change' : 'changes'} in this map: saved with it, played on it alone`
		this.host.say(said)
		return said
	}

	/**
	 * Every change since the editor opened, kept or not, as a `data.json` has them: what a game played here is made of
	 * over the game's code (`layData`), copies and all
	 */
	asData(): GameData {
		return this.dataOf([...this.changes.values()])
	}

	/** Changes as a `data.json` has them */
	private dataOf(changes: readonly Change[]): GameData {
		const out: GameData = {}
		for (const change of changes) {
			if (change.path === RACE_AI) {
				;((out.ai ??= {}).races ??= {})[change.id] = change.value as AiProfile
				continue
			}
			if (change.kind === 'rules') {
				out.rules = mergeValues((out.rules ?? {}) as DataValues, nested(change.path, change.value)) as GameData['rules']
				continue
			}
			// a part of the file kept by id: the entry whole; one taken out is not there
			if (isSection(change.kind)) {
				if (change.value !== null) ((out[change.kind] ??= {}) as Record<string, unknown>)[change.id] = copied(change.value)
				continue
			}
			if (change.path === REMOVED) {
				const removed = (out.removed ??= {})
				;(removed[change.kind as DataKind] ??= []).push(change.id)
				continue
			}
			const byId = (out[change.kind as DataKind] ??= {})
			byId[change.id] = mergeValues(byId[change.id] ?? {}, nested(change.path, change.value))
		}
		return out
	}

	/**
	 * Every change since the editor opened put into the editor's registry again: after it took a new version of the
	 * game's definitions (hot reload), the changes over them as they were over the old
	 */
	reapply(): void {
		this.laidSets = undefined
		this.callingsLaid = false
		this.applySections()
		for (const change of this.changes.values())
			if (change.path === RACE_AI || change.kind === 'rules' || isSection(change.kind)) continue
			else if (change.path === REMOVED) removeDefinition(this.host.registry, change.kind as DataKind, change.id)
			else redefineIn(this.host.registry, change.kind as DataKind, change.id, nested(change.path, change.value))
		this.changed()
	}

	/** The definition the Data panel shows, and showing one there: the panel opened */
	showing(): { kind: DataKind; id: string } | undefined {
		return this.shown
	}

	show(kind: DataKind, id: string): void {
		this.shown = { kind, id }
		this.host.dock?.open('data')
		this.changed()
	}

	/**
	 * Gives a game just started here every change since the editor opened: the page's game was made of the data as it
	 * was then, kept changes and all. Called by the editor's interface as it starts one
	 */
	played(game: GameClient): void {
		for (const change of this.changes.values()) {
			// a world that runs keeps its definitions: the page's game was made of the file, kept removals and all; and
			// what its computers play by is read as they are seated
			if (change.path === REMOVED || change.path === RACE_AI || change.kind === 'rules' || isSection(change.kind)) continue
			this.applyTo(game, change.kind as DataKind, change.id, change.path, change.value)
			// a copy, drawn as what it copies
			if (change.path === COPY_OF) game.copied(change.kind as DataKind, change.id)
		}
	}

	/** A change into the editor's registry, and into the game played here */
	private apply(kind: DataKind, id: string, values: DataValues): void {
		redefineIn(this.host.registry, kind, id, values)
		const game = this.host.played
		if (!game) return
		const path = Object.keys(values).length ? pathOf(values) : undefined
		if (path) this.applyTo(game, kind, id, path.path, path.value)
	}

	private applyTo(game: GameClient, kind: DataKind, id: string, path: string, value: FieldValue): void {
		const world = game.debug?.world
		// in the page, straight into the world; one elsewhere is sent it, as the debug tools are
		if (world && world.registry !== this.host.registry) world.redefine(kind, id, nested(path, value))
		else if (!world) game.session.send(redefineCommand.make({ kind, id, path, value }))
	}
}

/** The one path of values that nest one field */
function pathOf(values: DataValues): { path: string; value: FieldValue } | undefined {
	const [field, value] = Object.entries(values)[0] ?? []
	if (field === undefined) return undefined
	if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
		const inner = pathOf(value)
		return inner && { path: `${field}.${inner.path}`, value: inner.value }
	}
	return { path: field, value: value as FieldValue }
}

/** What `b` says over what `a` has, as two `data.json`s: by definition field by field, the lists taken out together, a race's AI and the rules' parts whole */
function mergeData(a: GameData, b: GameData): GameData {
	const out: GameData = structuredClone(a)
	for (const kind of DATA_KINDS) {
		const values = b[kind]
		if (!values) continue
		const byId = (out[kind] ??= {})
		for (const [id, said] of Object.entries(values)) byId[id] = mergeValues(byId[id] ?? {}, said)
	}
	for (const [kind, ids] of Object.entries(b.removed ?? {}) as [DataKind, string[]][]) {
		const removed = (out.removed ??= {})
		removed[kind] = [...new Set([...(removed[kind] ?? []), ...ids])]
	}
	for (const section of ['tags', 'callings', 'defaults'] as const) if (b[section]) (out as Record<string, unknown>)[section] = { ...out[section], ...b[section] }
	if (b.ai?.races) out.ai = { ...out.ai, races: { ...out.ai?.races, ...b.ai.races } }
	if (b.rules) out.rules = { ...out.rules, ...b.rules }
	return out
}
