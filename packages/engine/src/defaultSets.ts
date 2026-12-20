/**
 * The engine's default sets (items-and-spells plan, phase 5): definitions a game takes whole, takes but some of, takes
 * and changes, or leaves (`useDefaults`). The default items (`defaultItemSet`) are one; a set of hero spells or of
 * callings plugs in the same way, by the field of the rules its definitions go in (`DefaultSet.kind`) or by a way of
 * its own of laying them (`DefaultSet.lay`). What the game chose is kept with its rules (`Rules.defaults`), so that its
 * `data.json` can choose again (`GameData.defaults`, read by `layData`): the Data panel's "start from the defaults"
 */
import type { AbilityDef, BuffDef, TagDef, UnitTypeDef } from './defs'
import type { Rules } from './game'
import type { GamePack } from './packs/pack'

/**
 * A field of the rules a set's definitions go in (`DefaultSet.kind`): a list of definitions with ids
 *
 * @beta
 */
export type SetKind = 'units' | 'abilities' | 'buffs' | 'items' | 'upgrades' | 'races' | 'tags' | (string & {})

/**
 * What a set's definitions use besides themselves, each taken along as a chosen definition names its id (anywhere in
 * it, or in another taken along): an item's ability, the buff the ability puts on, the ward it plants. Tags all come,
 * as the vocabulary of the set, unless nothing of it is chosen
 *
 * @beta
 */
export interface SetUses {
	/** Abilities: what items do when used, their passives */
	abilities?: readonly AbilityDef[]
	/** Buffs the definitions or their abilities put on */
	buffs?: readonly BuffDef[]
	/** Unit types they bring into the world: a ward, a wolf */
	units?: readonly UnitTypeDef[]
	/** The tags they say, named and given a look (`Rules.tags`) */
	tags?: readonly TagDef[]
}

/**
 * A default set of definitions: what the engine offers a game to take whole or in part (`useDefaults`)
 *
 * @beta
 */
export interface DefaultSet<D extends { id: string } = { id: string }> {
	/** The set's id: what a choice names it by (`{ items: 'all' }`) and a `data.json` too */
	id: string
	/** What the editor calls it */
	name: string
	/** A line about it */
	description?: string
	/** The field of the rules its definitions go in (`items`), unless it lays them its own way (`lay`) */
	kind: SetKind
	/** Its definitions, in order */
	defs: readonly D[]
	/** What they use besides (`SetUses`), taken along as they name it */
	uses?: SetUses
	/** The packs it needs (the stats its items give), added to a game that has none of their ids while anything of it is chosen */
	packs?: () => GamePack[]
	/**
	 * Lays what was chosen of it in the rules, for a set that goes in no list of the rules (callings handed to a pack):
	 * the definitions chosen, all of them, in the place of what an earlier choice laid (none, to take it all out)
	 */
	lay?(rules: Rules, defs: readonly D[]): Rules
}

/**
 * What a game takes of a default set, in code: `all` of it (when left out), `none`, or some: `only` these ids, all
 * `except` these, with definitions of its own besides or in the place of the set's of the same id (`with`), and some of
 * them changed (`change`, by id: fields laid over the set's, or a function of it)
 *
 * @beta
 */
export type SetChoice<D extends { id: string } = { id: string }> = 'all' | 'none' | SetPick<D>

/**
 * Some of a default set (`SetChoice`)
 *
 * @beta
 */
export interface SetPick<D extends { id: string } = { id: string }> {
	/** Only these, by id: every one when left out */
	only?: readonly string[]
	/** All but these, by id */
	except?: readonly string[]
	/** Definitions of the game's besides: one with the id of one of the set's takes its place */
	with?: readonly D[]
	/** Changes to some of the set's, by id: fields laid over it (deep, a list whole), or a function of it */
	change?: Readonly<Record<string, DeepPart<D> | ((def: D) => D)>>
}

/**
 * What a game takes of a set, as `useDefaults` is given it for sets of any kind (`SetChoice`): a function of `change`
 * says the kind of definition it is given (`(def: ItemDef) => ({ ...def, cost: { gold: 900 } })`)
 *
 * @beta
 */
export type AnySetChoice =
	| 'all'
	| 'none'
	| {
			only?: readonly string[]
			except?: readonly string[]
			with?: readonly { id: string }[]
			change?: Readonly<Record<string, object | ((def: never) => { id: string })>>
	  }

/**
 * Part of a definition, at any depth: what a set's `change` lays over one
 *
 * @beta
 */
export type DeepPart<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPart<T[K]> } : T

/**
 * What a `data.json` takes of a default set (`GameData.defaults`): all of it, none, only some ids, or all but some.
 * Over what the code chose of it, whose own definitions (`with`) and changes stay; the data changes the set's
 * definitions as any other (`items.<id>`)
 *
 * @beta
 */
export type DataSetChoice = 'all' | 'none' | { only?: string[]; except?: string[] }

/**
 * The default sets a game took, kept with its rules (`Rules.defaults`): the sets, what was chosen of each, and what
 * they added to the rules by field (ids; `packs` by pack id), so that a choice made again takes it out first
 *
 * @beta
 */
export interface ChosenDefaults {
	/** The sets, by their order of taking */
	readonly sets: readonly DefaultSet<{ id: string }>[]
	/** What was chosen of each, by set id */
	readonly chosen: Readonly<Record<string, AnySetChoice>>
	/** What they put in the rules, by field (`items`, `abilities`, `packs`…), by id */
	readonly added: Readonly<Record<string, readonly string[]>>
	/** The game's unit types before what it did not take of the sets came off their shops and loot, where something did */
	readonly units?: Rules['units']
}

const isPlain = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype

/** `over` laid on `under` at any depth: plain objects part by part, anything else (a list) whole */
function deepLay<T>(under: T, over: unknown): T {
	if (!isPlain(under) || !isPlain(over)) return over as T
	const out: Record<string, unknown> = { ...under }
	for (const [key, value] of Object.entries(over)) out[key] = value === undefined ? out[key] : deepLay(out[key], value)
	return out as T
}

/** A choice as a pick: `all` nothing said, `none` only nothing */
function pickOf<D extends { id: string }>(choice: SetChoice<D> | undefined): SetPick<D> {
	if (choice === undefined || choice === 'all') return {}
	if (choice === 'none') return { only: [] }
	return choice
}

/**
 * The definitions a choice takes of a default set (`SetChoice`): those it keeps, changed as it says, and its own
 * besides, one with an id of the set's in that one's place
 *
 * @beta
 */
export function chooseSet<D extends { id: string }>(set: Pick<DefaultSet<D>, 'defs'>, choice?: SetChoice<D>): D[] {
	const pick = pickOf(choice)
	const own = new Map((pick.with ?? []).map((def) => [def.id, def]))
	const kept = set.defs.filter((def) => (pick.only ? pick.only.includes(def.id) : true) && !pick.except?.includes(def.id))
	const out = kept.map((def) => {
		if (own.has(def.id)) {
			const mine = own.get(def.id)!
			own.delete(def.id)
			return mine
		}
		const change = pick.change?.[def.id]
		if (change === undefined) return def
		return typeof change === 'function' ? change(def) : deepLay(def, change)
	})
	return [...out, ...own.values()]
}

/** Every string anywhere in a value: the ids a definition names, wherever it names them */
function stringsIn(value: unknown, into: Set<string>, seen = new Set<unknown>()): void {
	if (typeof value === 'string') into.add(value)
	else if (typeof value === 'object' && value !== null && !seen.has(value)) {
		seen.add(value)
		for (const each of Array.isArray(value) ? value : Object.values(value)) stringsIn(each, into, seen)
	}
}

/** What of a set's uses the chosen definitions need: those whose ids they name, and those these name, by field */
function usedBy(defs: readonly { id: string }[], uses: SetUses | undefined): Record<string, { id: string }[]> {
	const out: Record<string, { id: string }[]> = {}
	if (!uses || !defs.length) return out
	const named = new Set<string>()
	stringsIn(defs, named)
	const taken = new Set<unknown>()
	for (let more = true; more; ) {
		more = false
		for (const field of ['abilities', 'buffs', 'units'] as const) {
			for (const def of uses[field] ?? []) {
				if (taken.has(def) || !named.has(def.id)) continue
				taken.add(def)
				;(out[field] ??= []).push(def)
				stringsIn(def, named)
				more = true
			}
		}
	}
	if (uses.tags?.length) out.tags = [...uses.tags]
	return out
}

/** The rules with what earlier choices added taken out (`ChosenDefaults.added`), and the sets that lay their own way cleared */
function withoutDefaults(rules: Rules): Rules {
	const kept = rules.defaults
	if (!kept) return rules
	let out: Rules = { ...rules }
	const table = out as unknown as Record<string, unknown>
	for (const [field, ids] of Object.entries(kept.added)) {
		const list = table[field]
		if (!Array.isArray(list)) continue
		const gone = new Set(ids)
		table[field] = list.filter((def: { id?: string }) => !gone.has(def.id as string))
	}
	for (const set of kept.sets) if (set.lay) out = set.lay(out, [])
	if (kept.units) out.units = kept.units
	delete out.defaults
	return out
}

/**
 * The game with default sets taken, as it chooses of each (`SetChoice`, all of a set it says nothing of): their
 * definitions in the fields of the rules they go in, after the game's own, one of the game's with the id of one of a
 * set's in that one's place; what they use besides (`SetUses`); the packs they need, where the game has none of their
 * id. Kept with the rules (`Rules.defaults`), so that its `data.json` can choose again (`layData`), and so that calling
 * it again chooses again: `useDefaults(game, [], { items: 'none' })`. The game given is not changed
 *
 * ```ts
 * export const game = layData(useDefaults(rules, [defaultItemSet], { items: { except: ['sightWard'] } }), dataFile)
 * ```
 *
 * @beta
 */
export function useDefaults(rules: Rules, sets: readonly DefaultSet[], choices: Readonly<Record<string, AnySetChoice>> = {}): Rules {
	const before = rules.defaults
	const all = [...(before?.sets ?? []).filter((set) => !sets.some((each) => each.id === set.id)), ...sets]
	const chosen: Record<string, AnySetChoice> = { ...before?.chosen, ...choices }
	let out: Rules = { ...withoutDefaults(rules) }
	const table = () => out as unknown as Record<string, unknown>
	const added: Record<string, string[]> = {}
	/** Puts definitions after a field's own, those of an id already there left out: the game's own come first */
	const put = (field: string, defs: readonly { id: string }[]) => {
		const there = (table()[field] as { id: string }[] | undefined) ?? []
		const ids = new Set(there.map((def) => def.id))
		const fresh = defs.filter((def) => !ids.has(def.id))
		if (!fresh.length) return
		table()[field] = [...there, ...fresh]
		;(added[field] ??= []).push(...fresh.map((def) => def.id))
	}
	for (const set of all) {
		const defs = chooseSet(set, chosen[set.id] as SetChoice | undefined)
		if (set.lay) out = set.lay(out, defs)
		else put(set.kind, defs)
		for (const [field, used] of Object.entries(usedBy(defs, set.uses))) put(field, used)
		if (!defs.length || !set.packs) continue
		for (const pack of set.packs()) {
			if ((out.packs ?? []).some((each) => each.id === pack.id)) continue
			out = { ...out, packs: [...(out.packs ?? []), pack] }
			;(added.packs ??= []).push(pack.id)
		}
	}
	const shops = withoutLeftItems(out, all)
	return { ...shops, defaults: { sets: all, chosen, added, ...(shops.units !== out.units && { units: out.units }) } }
}

/**
 * The rules with the items of a set the game did not take off its shops and its loot (`UnitTypeDef.sells`, `drops`): a
 * shop of the game's that sells the set's items whole sells what was taken of them
 */
function withoutLeftItems(rules: Rules, sets: readonly DefaultSet[]): Rules {
	const offered = new Set(sets.filter((set) => set.kind === 'items').flatMap((set) => set.defs.map((def) => def.id)))
	if (!offered.size) return rules
	const have = new Set((rules.items ?? []).map((def) => def.id))
	const left = (id: string) => offered.has(id) && !have.has(id)
	if (!rules.units.some((unit) => unit.sells?.some(left) || (Array.isArray(unit.drops) && unit.drops.some((drop) => left(drop.item))))) return rules
	return {
		...rules,
		units: rules.units.map((unit) => {
			const sells = unit.sells?.some(left) ? unit.sells.filter((id) => !left(id)) : unit.sells
			const drops = Array.isArray(unit.drops) && unit.drops.some((drop) => left(drop.item)) ? unit.drops.filter((drop) => !left(drop.item)) : unit.drops
			return sells === unit.sells && drops === unit.drops ? unit : { ...unit, sells, drops }
		})
	}
}

/**
 * What a `data.json` takes of a set laid over what the code took (`DataSetChoice`): the data's all, none, only or except
 * in the place of the code's, the code's own definitions (`with`) and changes kept
 *
 * @beta
 */
export function overChoice(code: AnySetChoice | undefined, data: DataSetChoice): AnySetChoice {
	const { with: own, change } = pickOf(code as SetChoice | undefined)
	const said = data === 'all' ? {} : data === 'none' ? { only: [] } : { only: data.only, except: data.except }
	return { ...said, ...(own && { with: own }), ...(change && { change }) }
}

/**
 * Why what a `data.json` says of the default sets is not right, where it first is not: nothing when it is
 *
 * @beta
 */
export function dataDefaultsProblem(said: unknown, rules: Rules): string | undefined {
	if (!isPlain(said)) return 'defaults is no object of sets'
	const sets = rules.defaults?.sets ?? []
	for (const [id, choice] of Object.entries(said)) {
		if (!sets.some((set) => set.id === id)) return `defaults.${id}: the game takes no default set "${id}" (useDefaults)`
		if (choice === 'all' || choice === 'none') continue
		if (!isPlain(choice)) return `defaults.${id} is all, none, or { only, except }`
		for (const [key, ids] of Object.entries(choice)) {
			if (key !== 'only' && key !== 'except') return `defaults.${id}.${key} is nothing a data.json chooses by (only, except)`
			if (!Array.isArray(ids) || !ids.every((each) => typeof each === 'string')) return `defaults.${id}.${key} is no list of ids`
		}
	}
	return undefined
}

/**
 * The game with what its `data.json` takes of the default sets (`GameData.defaults`) over what its code took: what
 * `layData` does first
 *
 * @internal
 */
export function dataDefaults(rules: Rules, said: Record<string, DataSetChoice>): Rules {
	const chosen = rules.defaults?.chosen ?? {}
	const choices: Record<string, AnySetChoice> = {}
	for (const [id, choice] of Object.entries(said)) choices[id] = overChoice(chosen[id], choice)
	return useDefaults(rules, [], choices)
}
