import { type CallingDef, callingsOf, withCallings } from './callings'
import { type DataCellLayer, dataCellLayersProblem, layCellLayerData } from './cellLayers'
import type { AiProfile } from './ai/profiles'
import { dispelEffects } from './abilities/dispel'
import type { EffectType } from './abilities/effects'
import { coreEffects } from './abilities/effects/core'
import { COMMON_EFFECT_FIELDS } from './abilities/effectFields'
import { defineComponent } from './components'
import { dataDefaults, dataDefaultsProblem, type DataSetChoice } from './defaultSets'
import type { Definitions } from './definitions'
import {
	type AbilityDef,
	type BuffDef,
	CORE_STAT_KEYS,
	type ItemDef,
	type ResourceDef,
	type TagDef,
	type UnitTypeDef,
	type UpgradeDef,
	type UpkeepTier
} from './defs'
import { defineEngineEvent } from './events'
import { hasPack } from './packs/pack'
import { type Check, Invalid, string } from './fields'
import type { Rules } from './game'
import { rootLogger } from './log'
import type { RaceDef } from './races'
import type { Registry } from './registry'
import { replicateEvent } from './replication'
import { summonEffects } from './summons'

/*
 * The game's data in the editor (S61): the numbers and words of a game's definitions (a unit's health, an ability's
 * cooldown) changed in the editor's Data panel, tried at once in a game played there, and kept in the game's
 * `data.json`, which the game reads over what its code says (`layData`). The code stays where a definition is made
 * and what it does; which of its fields can be changed there is the game's to say (`Rules.editable`): a
 * definition has no schema of its own to read.
 */

/**
 * The kinds of definition a game's data is kept for, by the field of the game module they are listed in
 *
 * @beta
 */
export const DATA_KINDS = ['units', 'abilities', 'buffs', 'items', 'upgrades', 'races'] as const
/**
 * The kind of definition a game's data is kept for: one of `DATA_KINDS` (`units`, `abilities`, `buffs`, `items`, `upgrades`, `races`)
 *
 * @beta
 */
export type DataKind = (typeof DATA_KINDS)[number]

/**
 * What a definition of each kind must have besides its id and its name, as the type says (`UnitTypeDef.radius`...),
 * with what one made of nothing starts as (`NEW_DEFINITION`: the Data panel's New, from empty). A unit type is a unit
 * unless its `kind` says otherwise
 *
 * @beta
 */
export const REQUIRED_FIELDS: Readonly<Record<DataKind, Readonly<DataValues>>> = {
	units: { kind: 'unit', radius: 0.5, stats: { health: 100 }, sight: 8 },
	abilities: { target: 'none', effects: [] },
	buffs: {},
	items: { cost: {} },
	upgrades: { cost: {}, researchTime: 30, effects: [] },
	races: {}
}

/**
 * What a definition in a `data.json` says to be one of its own, made of nothing, where the game has none by its id
 * (`{ "new": true, "name": "Peon", "stats": { "health": 220 } }`): what its kind must have (`REQUIRED_FIELDS`), its
 * name its id until it says, with what else is said over it. A unit type's `kind` is taken from it too
 *
 * @beta
 */
export const NEW_DEFINITION = 'new'

/**
 * A definition made of nothing, by an id: what its kind must have (`REQUIRED_FIELDS`), named by its id
 *
 * @beta
 */
export function blankDefinition<K extends DataKind>(kind: K, id: string, unitKind?: string): DataDefs[K] {
	const required = structuredClone(REQUIRED_FIELDS[kind]) as Record<string, unknown>
	if (kind === 'units' && unitKind) required.kind = unitKind
	return { id, name: id, ...required } as unknown as DataDefs[K]
}

/** The kinds of thing a unit type made of nothing may be (`UnitTypeDef.kind`) */
const UNIT_KINDS = ['unit', 'building', 'resource']

/**
 * A definition of each kind
 *
 * @beta
 */
export interface DataDefs {
	/** The unit types of the game, each a `UnitTypeDef` */
	units: UnitTypeDef
	/** The abilities of the game, each an `AbilityDef` */
	abilities: AbilityDef
	/** The buffs of the game, each a `BuffDef` */
	buffs: BuffDef
	/** The items of the game, each an `ItemDef` */
	items: ItemDef
	/** The upgrades of the game, each an `UpgradeDef` */
	upgrades: UpgradeDef
	/** The races of the game, each a `RaceDef` */
	races: RaceDef
}

/**
 * What a field of the data can hold: a number, words, yes or no
 *
 * @beta
 */
export type DataValue = number | string | boolean

/**
 * What a field can be set to: one of those, a list of words (ids: the abilities of a unit, what a building trains), or a
 * list of things whole (the effects of an ability: a `rows` field)
 *
 * @beta
 */
export type FieldValue = DataValue | string[] | DataValues[]

/**
 * What a definition in a `data.json` is a copy of, when the game has none by its id: `{ "copyOf": "footman", "name":
 * "Champion" }` is a footman by another name. The copy is the definition it names, with what else is said over it,
 * and knows what it is a copy of (`basedOn`)
 *
 * @beta
 */
export const COPY_OF = 'copyOf'

/**
 * Values of a definition, as its own fields nest them: `{ stats: { health: 420 }, cost: { gold: 135 } }`. What a
 * `data.json` keeps of each definition, and what `world.redefine` is given. A list of things by place (a unit's attacks)
 * is written as a list or as its places (`{ attacks: { 0: { damagePoint: 0.5 } } }`), each over the thing there. A list
 * of things changed whole (an ability's effects, the units a race's start adds: a `rows` field) written as places goes
 * over the things there, and written as a list is the list: those things, in that order, each in full
 *
 * @beta
 */
export interface DataValues {
	/** A field of the definition by name: a value, a list of values, or nested values (a `stats` group, a list of `effects`) */
	[field: string]: DataValue | DataValue[] | DataValues | DataValues[]
}

/**
 * The values of a game's definitions, by kind and id: what its `data.json` holds. `removed` takes definitions of the
 * game's out, by kind (the Data panel's Delete): what still names one is the rules' check's to say (`checkRules`)
 *
 * @beta
 */
export type GameData = Partial<Record<DataKind, Record<string, DataValues>>> & {
	removed?: Partial<Record<DataKind, string[]>>
	/**
	 * How the game's computers play each race (campaign plan AR4), by race id: each a whole profile, in the place of the
	 * code's (`Rules.ai.races`). What the editor's Data panel writes of a race's AI
	 */
	ai?: { races?: Record<string, AiProfile> }
	/** The rules as data (campaign plan RC7), laid over the game's (`DataRules`): what the Data panel's Rules writes */
	rules?: DataRules
	/**
	 * What the game takes of the default sets it took in code (`useDefaults`), by set id, over what its code chose: all
	 * of a set, none, only some ids or all but some (`DataSetChoice`): `{ "items": { "except": ["sightWard"] } }`. Laid
	 * first, so the rest of the file changes what it took
	 */
	defaults?: Record<string, DataSetChoice>
	/**
	 * The tags named and given a look (`TagDef`), by tag (items-and-spells plan, phase 9): each over the code's `TagDef`
	 * of that tag, or one of its own. What the Data panel's Tags writes: `{ "lifesteal": { "color": "#c04040", "filter": true } }`
	 */
	tags?: Record<string, DataTag>
	/**
	 * The callings heroes may have (`CallingDef`), by id: each over the game's calling of that id (its name, line, icon,
	 * colour), or one of its own. What the Data panel's Callings writes: `{ "vanguard": { "name": "Bulwark" } }`. A calling
	 * of the default set is left out with `defaults.callings`
	 */
	callings?: Record<string, DataCalling>
	/**
	 * The values of the game's layers of cells (`CellLayerDef.values`), by layer: each over the code's value of the same
	 * number, or one of its own (`DataCellLayer`). What the editor writes of a style of grass made or changed there, its
	 * name and what it is to the rules (`FoliageStyleDef`): in the game's `data.json` for every map, in a map's
	 * definitions (`GameMap.definitions`) for that map alone
	 */
	cellLayers?: Record<string, DataCellLayer>
}

/**
 * What a `data.json` says of a tag (`GameData.tags`): a `TagDef` without its id, over the code's of the same tag
 *
 * @beta
 */
export type DataTag = Omit<TagDef, 'id'>

/**
 * What a `data.json` says of a calling (`GameData.callings`): a `CallingDef` without its id, any of it, over the game's
 * of the same id. One of its own is named by its id where it says no name
 *
 * @beta
 */
export type DataCalling = Partial<Omit<CallingDef, 'id'>>

/** The fields a tag and a calling of a `data.json` may say, and what each holds */
const TAG_FIELDS: Readonly<Record<string, 'string' | 'boolean'>> = { name: 'string', description: 'string', icon: 'string', color: 'string', filter: 'boolean' }
const CALLING_FIELDS: Readonly<Record<string, 'string' | 'boolean'>> = { name: 'string', description: 'string', icon: 'string', color: 'string' }

/**
 * Why what a `data.json` says of its tags or callings (`GameData.tags`, `callings`) is not right, where it first is
 * not: nothing when it is
 *
 * @beta
 */
export function dataEntriesProblem(section: 'tags' | 'callings', said: unknown): string | undefined {
	if (!isRecord(said)) return `${section} is no object by id`
	const known = section === 'tags' ? TAG_FIELDS : CALLING_FIELDS
	for (const [id, entry] of Object.entries(said)) {
		if (!isRecord(entry)) return `${section}.${id} is no object`
		for (const [field, value] of Object.entries(entry)) {
			if (!(field in known)) return `${section}.${id}.${field} is nothing a ${section === 'tags' ? 'tag' : 'calling'} says (${Object.keys(known).join(', ')})`
			if (typeof value !== known[field]) return `${section}.${id}.${field} is no ${known[field] === 'string' ? 'word' : 'yes or no'}`
		}
	}
	return undefined
}

/** Definitions with what a `data.json` says by id laid over them, field by field; one it says of an id they have not, added */
function layEntries<D extends { id: string }>(list: readonly D[], said: Record<string, object>, made: (id: string) => D): D[] {
	const out = list.map((def) => (said[def.id] ? { ...def, ...said[def.id] } : def))
	for (const [id, entry] of Object.entries(said)) if (!list.some((def) => def.id === id)) out.push({ ...made(id), ...entry })
	return out
}

/**
 * The rules a `data.json` may say (campaign plan RC7), each over the game's: the supply's and
 * the heroes' numbers, the resources and the upkeep's tiers whole (in place of `Rules.resources`, `upkeep`)
 *
 * @beta
 */
export interface DataRules {
	/** The supply numbers: `max` is the most supply a player can have, `pools` names the extra supply pools by id with their own `max` */
	supply?: { max?: number; pools?: Record<string, { name: string; max: number }> }
	/**
	 * The hero rules: `maxHeroes` a player may have, `maxHeroLevel` a hero can reach, `xpRange` the distance within which
	 * units share experience, `assistTime` the seconds within which harm or help makes an assist (0 for none), and
	 * `buybackCooldown` the seconds a hero bought back waits to be again
	 */
	heroes?: { maxHeroes?: number; maxHeroLevel?: number; xpRange?: number; assistTime?: number; buybackCooldown?: number }
	/** The resource kinds of the game whole, in place of `Rules.resources` */
	resources?: ResourceDef[]
	/** The upkeep tiers whole, in place of `Rules.upkeep` */
	upkeep?: UpkeepTier[]
}

/**
 * Why rules said as data are not, where they are first wrong: nothing for rules that are
 *
 * @beta
 */
export function dataRulesProblem(rules: unknown): string | undefined {
	if (!isRecord(rules)) return 'rules is no object'
	const known = new Set(['supply', 'heroes', 'resources', 'upkeep'])
	const other = Object.keys(rules).find((key) => !known.has(key))
	if (other) return `rules.${other} is nothing the rules say as data`
	const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
	for (const part of ['supply', 'heroes'] as const) {
		const said = rules[part]
		if (said === undefined) continue
		if (!isRecord(said)) return `rules.${part} is no object`
		for (const [key, value] of Object.entries(said)) if (key !== 'pools' && !number(value)) return `rules.${part}.${key} is no number`
	}
	for (const part of ['resources', 'upkeep'] as const) {
		const said = rules[part]
		if (said !== undefined && (!Array.isArray(said) || !said.every(isRecord))) return `rules.${part} is no list`
	}
	return undefined
}

/** The game with the rules a `data.json` says laid over its own */
function withDataRules(game: Rules, rules: DataRules): Rules {
	const out: Rules = { ...game }
	const own = game.settings ?? {}
	const next: Record<string, unknown> = { ...own }
	if (rules.supply) next.supply = { ...own.supply, ...rules.supply }
	if (rules.heroes) next.heroes = { ...own.heroes, ...rules.heroes }
	if (rules.supply || rules.heroes) out.settings = next as Rules['settings']
	if (rules.resources) out.resources = rules.resources
	if (rules.upkeep) out.upkeep = rules.upkeep
	return out
}

/**
 * A field of a definition the editor may change, and how it shows it
 *
 * @beta
 */
export interface EditableField {
	/** Where it is in the definition, by its fields: `stats.health`, `cost.gold`, `bounty.0` (a place in a list) */
	path: string
	/** What it is called in the editor: the last part of its path, when left out */
	name?: string
	/**
	 * What it holds. What the definition has there now, when left out (a number where it has nothing). A `list` is of
	 * words, in order: ids of the kind `of` says, when it says. An `id` is one id of the kind `of` says (the hall a race
	 * starts with), picked from what the game has of that kind. `rows` is a list of things, each with fields of its own
	 * (`effects.0.amount`), added, taken out and put in another order whole: an ability's effects. An `either` is a value
	 * of more than one kind: yes or no, one of the words of `options` (`origin.caster`: true, false or `otherwise`), or a
	 * number as well where `orNumber` says (a missile's `pierce`: true, false or how many it goes through)
	 */
	kind?: 'number' | 'integer' | 'text' | 'boolean' | 'choice' | 'either' | 'list' | 'id' | 'rows'
	/** Of a `list` or an `id`: the kind of definition its words are ids of (`abilities` for a unit's abilities) */
	of?: DataKind
	/**
	 * Of a `list`: one id or a list of them (a building's `upgradesTo`). Shown as a list either way; a list of one is
	 * kept as the one id
	 */
	one?: boolean
	/** Of a `number` or `integer` field, or the number of an `either`: the least it can be set to in the editor */
	min?: number
	/** Of a `number` or `integer` field, or the number of an `either`: the most it can be set to in the editor */
	max?: number
	/** Of a `number` field, or the number of an `either`: the size of one step of the editor's input */
	step?: number
	/** What a `choice` can be; the words an `either` can be besides yes and no */
	options?: readonly string[]
	/** Of an `either`: it may be a number besides, any (`number`) or a whole one (`integer`). Not a number when left out */
	orNumber?: 'number' | 'integer'
	/** Of `rows` of effects: the types a row can be, those the game has (`defineEffect`). A row of no type when left out */
	types?: readonly string[]
	/** The heading it is shown under: the first part of its path, when left out (`stats`, `cost`) */
	group?: string
	/** A line about it, shown when the pointer is over it */
	hint?: string
}

/**
 * A field as the editor shows it: everything said
 *
 * @beta
 */
export interface DataField extends EditableField {
	/** The field's path in the definition (`stats.health`, `cost.gold`), as `data.json` nests it */
	name: string
	/** How the field is edited, `EditableField.kind` with the guess made when the game did not say */
	kind: NonNullable<EditableField['kind']>
	/** The heading the field is shown under in the editor, the first part of its path when `EditableField.group` is not said */
	group: string
}

/**
 * Which fields of a kind of definition can be changed: `all` of them (every number, word and yes or no in the
 * definition, as it has them, but its id and kind), some (their paths, or fields said in full), or none (nothing, or
 * an empty list). A function says it for each definition, as it is now: null for none
 *
 * @beta
 */
export type EditableFields<D = unknown> =
	'all' | readonly (string | EditableField)[] | ((def: D) => 'all' | readonly (string | EditableField)[] | null)

/**
 * What of a game's data the editor can change, by kind (`Rules.editable`). `all` for every field of every definition
 *
 * @beta
 */
export type EditableData = 'all' | { [K in DataKind]?: EditableFields<DataDefs[K]> }

/** Fields that are never changed from the editor: what a definition is known by, what kind of thing it is and of */
const FIXED = new Set(['id', 'kind', 'basedOn', NEW_DEFINITION])

/**
 * The lists of ids of each kind of definition, and what they are ids of: what `all` makes editable as lists, and the
 * kind a list field names when the game does not say. Those `always` are there to fill in though a definition has none
 */
const LISTS: Partial<Record<DataKind, Record<string, { of: DataKind; one?: true; always?: (def: Record<string, unknown>) => boolean }>>> = {
	units: {
		abilities: { of: 'abilities', always: () => true },
		requires: { of: 'units', always: () => true },
		provides: { of: 'units' },
		builds: { of: 'units', always: (def) => def.kind === 'unit' && !!def.harvester },
		trains: { of: 'units', always: (def) => def.kind === 'building' },
		researches: { of: 'upgrades', always: (def) => def.kind === 'building' },
		sells: { of: 'items' },
		hires: { of: 'units' },
		// one type, or several (GP6)
		upgradesTo: { of: 'units', one: true },
		'hero.learns': { of: 'abilities' },
		'hero.spells': { of: 'abilities' },
		// the abilities that alone may target it (LB7), offered though it has none
		targetableBy: { of: 'abilities', always: () => true },
		// a hero's forms (LB6): what it learns in each and what of its own each keeps, offered for every form it has
		'hero.forms.*.learns': { of: 'abilities', always: () => true },
		'hero.forms.*.keeps': { of: 'abilities', always: () => true }
	},
	items: { from: { of: 'items' } },
	// what an ability may be made into for good (AB16)
	abilities: { upgrades: { of: 'abilities' } }
}

/** The lists of things whose fields are changed by place (`attacks.1.acquisitionRange`), and only by place: a unit's attacks */
const BY_PLACE: Partial<Record<DataKind, readonly string[]>> = { units: ['attacks', 'pools.*.thresholds'] }

/** Whether a path is that of a list by place, one with a `*` for any one part of it standing for it (`pools.*.thresholds`) */
const isByPlace = (byPlace: readonly string[], path: string): boolean => byPlace.some((list) => byPath({ [list]: true }, path))

/** A list of things changed whole as well as by place (`ROWS`): what its things are, and when it is offered though a definition has none */
interface RowsSpec {
	/** Its things are effects (`EffectDef`): each of a type the game has, with the fields the type reads */
	effects?: true
	/** The fields of each of its things, by their path in it, for things of no type */
	row?: (game: Pick<Rules, 'stats'> | null | undefined) => readonly EditableField[]
	/** Offered empty where the definition has no list there, when this says */
	when?: (def: Record<string, unknown>) => boolean
	hint?: string
}

/**
 * The lists of things changed whole in the editor (campaign plan RC2), each thing a row: added, taken out, put in
 * another order, its fields by place (`effects.0.amount`). The effects of abilities, of buffs, the changes of an
 * upgrade, the units a race's start adds. Offered where every thing in them is data (no function among them)
 */
const ROWS: Partial<Record<DataKind, Record<string, RowsSpec>>> = {
	abilities: {
		effects: { effects: true, when: (def) => def.target !== 'passive', hint: 'What it does, in order' },
		passive: { effects: true, when: (def) => def.target === 'passive', hint: 'What it does all the time' },
		// what a recast does (AB8), where it says what (its own effects otherwise)
		'recast.effects': { effects: true, when: (def) => isRecord(def.recast), hint: 'What a recast does: the ability’s own effects when it has none' },
		// what a hold let go early does (AB15), where it has a tap
		'hold.tap.effects': {
			effects: true,
			when: (def) => isRecord(def.hold) && isRecord(def.hold.tap),
			hint: 'What it does let go before its tap’s seconds, in place of its own effects'
		}
	},
	buffs: {
		onApply: { effects: true, when: () => true, hint: 'What happens as it is put on, in the name of who put it there' },
		'onTick.effects': { effects: true, when: (def) => isRecord(def.onTick), hint: 'What happens every so often while it lasts' },
		passive: { effects: true, when: () => true, hint: 'What the carrier’s attacks, hurts, casts and kills set off while it carries it (onHit, onDamaged…)' },
		onCarrierDeath: { effects: true, when: () => true, hint: 'What happens where its carrier dies carrying it, in the name of who put it on' },
		onMaxStacks: { effects: true, when: (def) => def.maxStacks !== undefined, hint: 'What happens to its carrier as it comes to its most stacks' }
	},
	upgrades: {
		effects: {
			row: (game) => [
				{ path: 'units', kind: 'list', of: 'units', hint: 'The unit types that benefit: every one of the player’s when left out' },
				...[...CORE_STAT_KEYS, ...(game?.stats ?? []).map((stat) => stat.id)].map((stat): EditableField => ({
					path: `stats.${stat}`,
					kind: 'number',
					hint: `What a level adds to ${stat}`
				}))
			],
			hint: 'What each level changes'
		}
	},
	races: {
		'startingBase.units': {
			row: () => [
				{ path: 'type', kind: 'id', of: 'units', hint: 'The unit type' },
				{ path: 'count', kind: 'integer', min: 1, hint: 'How many' }
			],
			when: (def) => isRecord(def.startingBase) && typeof def.startingBase.spawn !== 'function',
			hint: 'What else it starts with, by unit type'
		}
	}
}

/** How deep lists of things go in a thing of a list (a missile's effects in an ability's): deeper ones stay the code's */
const MAX_ROWS_DEPTH = 2

/**
 * The fields that are one id of a kind of definition, by path (a `*` for a place in a list), and what they are ids of:
 * what `all` makes an `id` field, picked in the editor from what the game has. A race's start as data (`StartingBaseData`)
 */
const IDS: Partial<Record<DataKind, Record<string, DataKind>>> = {
	races: { 'startingBase.hall': 'units', 'startingBase.workers.type': 'units', 'startingBase.onMine': 'units' },
	// whose level an ability of a hero's form starts at (`HeroForm.levels`), where it is one of the hero's own
	// and the abilities of a ground object (AB13): a trap's, a thing used's, a barrel's
	units: {
		'hero.forms.*.levels.*': 'abilities',
		// a hero's innate (items-and-spells phase 4): one ability, had for no point
		'hero.innate': 'abilities',
		'trigger.ability': 'abilities',
		'use.ability': 'abilities',
		'burst.ability': 'abilities',
		// the buffs at a pool's thresholds (AB14)
		'pools.*.thresholds.*.buff': 'buffs'
	},
	// the buff whose stacks grow an ability's costs (AB14)
	abilities: { 'costGrowth.buff': 'buffs', 'hold.buff': 'buffs' },
	// the shield a buff's overheal puts on
	buffs: { 'overheal.buff': 'buffs' }
}

/**
 * A field offered though a definition has nothing there (`FILLED_IN`): where `when` says, and only in a game with its
 * pack on where it names one. A `<pool>` in its path is each pool a unit of the game has (`UnitTypeDef.pools`), a
 * `<calling>` each calling of the game's (`callingsOf`)
 */
interface FilledIn extends EditableField {
	when: (def: Record<string, unknown>) => boolean
	/** The pack whose field it is, by id (`GamePack.id`): its literal, so that this file pulls none of a pack's code in */
	pack?: string
}

/** The ids of the engine's opt-in packs whose fields the Data panel offers (`resourcesPack`, …), as `GamePack.id` has them */
const RESOURCES_PACK = 'core.resources'
const HOLDS_PACK = 'core.holds'
const CHANGES_PACK = 'core.abilityChanges'
const GROUND_PACK = 'core.groundObjects'
const VISION_PACK = 'core.vision'
const HEROES_PACK = 'core.heroes'
const BURNING_PACK = 'burning'

/** The pools the units of a game have (`UnitTypeDef.pools`), by id, in order: what a `<pool>` in a field's path stands for */
function poolsOf(game: { units?: readonly UnitTypeDef[] } | null | undefined): string[] {
	return [...new Set((game?.units ?? []).flatMap((def) => (isRecord(def.pools) ? Object.keys(def.pools) : [])))].sort()
}

/**
 * Fields offered though a definition has nothing there, for `all`, where `when` says: a copy of a race says what it
 * keeps of the original's code (`RaceDef.inherits`), kept unless it says otherwise
 */
const FILLED_IN: Partial<Record<DataKind, FilledIn[]>> = {
	// what a hero's form does with the cooldowns going in and out (LB10), for each form it has; nothing picked is the default
	units: [
		// words of the game's for what it is (AB6): what effects, targets and conditions go by
		{ path: 'tags', kind: 'list', hint: 'Words of the game’s for what it is (undead, mechanical, ward): what effects and abilities may go by', when: () => true },
		// vision (AB18)
		{ path: 'trueSight', kind: 'number', min: 0, hint: 'Finds invisible and camouflaged enemies this near, for its team: a Sentry Ward', when: () => true, pack: VISION_PACK },
		// unit resources (AB14): a pool of the game's it has too, and what its attacks cost
		{ path: 'pools.<pool>.max', kind: 'number', min: 0, hint: 'The most of this pool it holds: it has the pool once this is set', when: () => true, pack: RESOURCES_PACK },
		...(
			[
				['start', 'What of it it starts with: its max when left out'],
				['regen', 'What comes back each second'],
				['decay', 'What goes each second once idle'],
				['idle', 'Seconds without gaining before it decays'],
				['moving', 'What comes for each cell walked'],
				['reload', 'Seconds to fill it again once it is empty']
			] as const
		).map(([part, hint]): FilledIn => ({ path: `pools.*.${part}`, kind: 'number', min: 0, hint, when: () => true, pack: RESOURCES_PACK })),
		{ path: 'pools.*.name', kind: 'text', hint: 'What it is called on the screen', when: () => true, pack: RESOURCES_PACK },
		{ path: 'pools.*.color', kind: 'text', hint: 'The colour of its bar (#e0a030)', when: () => true, pack: RESOURCES_PACK },
		// the backswing (items-and-spells plan, phases 8 and 9: the Attack tab's marker), offered though an attack says none
		{
			path: 'attacks.*.recovery',
			kind: 'number',
			min: 0,
			hint: 'Seconds it is held after the blow, the backswing, shortened by attack speed as the swing is: none when left out',
			when: (def) => Array.isArray(def.attacks)
		},
		{
			path: 'attacks.*.cleave.part',
			kind: 'number',
			min: 0,
			hint: 'A blow from up close strikes the enemies round its target too: this part of its damage each',
			when: (def) => Array.isArray(def.attacks)
		},
		{ path: 'attacks.*.cleave.radius', kind: 'number', min: 0, hint: 'How far round the target the cleave reaches', when: (def) => Array.isArray(def.attacks) },
		{
			path: 'attacks.*.cleave.angle',
			kind: 'number',
			min: 0,
			max: 6.2832,
			hint: 'How wide a cone from the attacker through the target, in radians: all round when left out',
			when: (def) => Array.isArray(def.attacks)
		},
		{ path: 'attackCost.<pool>', kind: 'number', min: 0, hint: 'What each attack costs of this pool: it does not attack with less', when: (def) => Array.isArray(def.attacks), pack: RESOURCES_PACK },
		// ground objects (AB13): a trap, a thing used, a wall of wind, a barrel
		{ path: 'trigger.ability', kind: 'id', of: 'abilities', hint: 'A trap: this ability goes off in its maker’s name as one it is for comes near', when: () => true, pack: GROUND_PACK },
		{ path: 'trigger.radius', kind: 'number', min: 0, hint: 'How near sets it off', when: (def) => isRecord(def.trigger), pack: GROUND_PACK },
		{ path: 'trigger.by', options: ['enemies', 'allies', 'all', 'maker'], hint: 'Who sets it off: enemies when left out', when: (def) => isRecord(def.trigger), pack: GROUND_PACK },
		{ path: 'trigger.arm', kind: 'number', min: 0, hint: 'Seconds before it is armed', when: (def) => isRecord(def.trigger), pack: GROUND_PACK },
		{ path: 'trigger.times', kind: 'integer', min: 1, hint: 'How many times it goes off before it is gone: once when left out', when: (def) => isRecord(def.trigger), pack: GROUND_PACK },
		{ path: 'use.ability', kind: 'id', of: 'abilities', hint: 'Right-clicked, it is walked up to and used: this ability goes off (a lantern, a portal)', when: () => true, pack: GROUND_PACK },
		{ path: 'use.by', options: ['allies', 'enemies', 'all'], hint: 'Who may use it: allies when left out', when: (def) => isRecord(def.use), pack: GROUND_PACK },
		{ path: 'use.range', kind: 'number', min: 0, hint: 'How near one must come to use it', when: (def) => isRecord(def.use), pack: GROUND_PACK },
		{ path: 'use.times', kind: 'integer', min: 1, hint: 'How many times it may be used', when: (def) => isRecord(def.use), pack: GROUND_PACK },
		{ path: 'blocksMissiles', options: ['enemies', 'all'], hint: 'Stops the missiles of its enemies, or everyone’s: a wall of wind', when: () => true, pack: GROUND_PACK },
		{ path: 'burst.ability', kind: 'id', of: 'abilities', hint: 'This ability goes off where it dies, in its maker’s name: a barrel', when: () => true, pack: GROUND_PACK },
		{ path: 'burst.chain', kind: 'number', min: 0, hint: 'Those of its type and owner this near die too, and go off in turn', when: (def) => isRecord(def.burst), pack: GROUND_PACK },
		// how it burns (GR20's burning pack): offered for what burns, or may, of a game with the pack
		{ path: 'burns.seconds', kind: 'number', min: 0, hint: 'Seconds it burns before it is burnt down: 20 when left out', when: (def) => def.burns !== false, pack: BURNING_PACK },
		{
			path: 'burns.leaves',
			kind: 'text',
			hint: 'What is left once it has burnt down: felled (it comes down), nothing (it burns away), or a unit type put in its place (a charred stump)',
			when: (def) => def.burns !== false,
			pack: BURNING_PACK
		},
		{ path: 'burns.wood', kind: 'boolean', hint: 'What it leaves keeps the wood it had left', when: (def) => def.burns !== false, pack: BURNING_PACK },
		{ path: 'burns.how', kind: 'text', hint: 'What kind of burning it is, for its look and its death: burnt when left out', when: (def) => def.burns !== false, pack: BURNING_PACK },
		// a hero's callings (items-and-spells phase 4): a strength, 1 to 3, for each calling of the game's
		{
			path: 'hero.callings.<calling>',
			kind: 'integer',
			min: 1,
			max: 3,
			hint: 'How strong it is in this calling, 1 to 3: what the shop suggests, the tooltips and the computer players go by. None: not one of its callings',
			when: (def) => isRecord(def.hero),
			pack: HEROES_PACK
		},
		{
			path: 'hero.innate',
			kind: 'id',
			of: 'abilities',
			hint: 'Its innate: an ability it has from level 1 for no point, its level growing with the hero’s',
			when: (def) => isRecord(def.hero)
		},
		{
			path: 'hero.forms.*.cooldowns',
			hint: 'Its cooldowns going in and out of the form. Left alone, what is put away runs down by the time away; keep: as left; reset: ready; shared: one with the form’s ability that takes its place',
			when: () => true
		}
	],
	// uses an ability holds (GP5), offered though it has none, for what is cast
	abilities: [
		// a window to cast it again (AB8), offered though it has none, for what is cast
		{ path: 'recast.window', kind: 'number', min: 0, hint: 'Seconds after it is cast that it may be cast again', when: (def) => def.target !== 'passive' },
		{ path: 'recast.count', kind: 'integer', min: 1, hint: 'How many times it may be cast again in the window (once when left out)', when: (def) => isRecord(def.recast) },
		{
			path: 'recast.cooldown',
			hint: 'When the cooldown starts: after the last recast or the window’s end (when left out), or at the first cast',
			when: (def) => isRecord(def.recast)
		},
		{ path: 'recast.mark', kind: 'id', of: 'buffs', hint: 'A recast goes to the unit carrying this buff from the caster (a tracking wave’s mark)', when: (def) => isRecord(def.recast) },
		{ path: 'recast.range', kind: 'number', min: 0, hint: 'How far a recast reaches: the ability’s range when left out', when: (def) => isRecord(def.recast) },
		{ path: 'recast.manaCost', kind: 'number', min: 0, hint: 'Mana a recast costs: none when left out', when: (def) => isRecord(def.recast) },
		// only what has one of these tags (AB6), for one cast on a unit
		{
			path: 'targets.tags',
			kind: 'list',
			hint: 'Only what has one of these tags of its type (undead, mechanical): everything it may target when left out',
			when: (def) => def.target === 'unit'
		},
		// its wind-up (the Attack tab's cast), offered though it has none
		{ path: 'castTime', kind: 'number', min: 0, hint: 'Seconds from the order to its going off, the caster winding up: at once when left out', when: (def) => def.target !== 'passive' },
		// a hero's ultimate (LB6), offered though it says nothing
		{
			path: 'ultimate',
			kind: 'boolean',
			hint: 'A hero’s ultimate: first learned at level 6 unless its required level says otherwise',
			when: () => true
		},
		{
			path: 'charges.count',
			kind: 'integer',
			min: 1,
			hint: 'Uses it holds, for one used so many times before it waits: its cooldown is then between two uses',
			when: (def) => def.target !== 'passive'
		},
		{
			path: 'charges.refill',
			kind: 'number',
			min: 0,
			hint: 'Seconds until a use is back, while it holds fewer than it can',
			when: (def) => def.target !== 'passive'
		},
		// how a recast is aimed (AB8)
		{ path: 'recast.target', kind: 'text', hint: 'How a recast is aimed (none, unit, point, direction, vector): as the ability is when left out', when: (def) => isRecord(def.recast) },
		// a tether that breaks (AB15), on a channel
		{ path: 'channel.leash', kind: 'number', min: 0, hint: 'The channel breaks as its target gets farther than this, dies or hides: a tether', when: (def) => isRecord(def.channel) },
		// the holds pack's (AB15)
		{ path: 'channel.aimed', kind: 'boolean', hint: 'Aimed as it goes: the caster’s pointer moves where it goes off', when: (def) => isRecord(def.channel), pack: HOLDS_PACK },
		{ path: 'channel.walks', kind: 'boolean', hint: 'Kept up as the caster walks', when: (def) => isRecord(def.channel), pack: HOLDS_PACK },
		...(
			[
				['hold.max', 'Seconds held for it to be full: held to charge, let go to cast'],
				['hold.upTo', 'Seconds held after which it goes off by itself: as it is full when left out'],
				['hold.range.from', 'How far it reaches let go at once'],
				['hold.range.to', 'How far it reaches let go full'],
				['hold.scale', 'What its amounts come to full, times what they are let go at once (1.5: half again)']
			] as const
		).map(
			([path, hint]): FilledIn => ({
				path,
				kind: 'number',
				min: 0,
				hint,
				when: (def) => ['none', 'point', 'direction'].includes(String(def.target ?? 'none')) && !def.channel,
				pack: HOLDS_PACK
			})
		),
		{ path: 'hold.buff', kind: 'id', of: 'buffs', hint: 'A buff on the caster while it holds: a slow', when: (def) => isRecord(def.hold), pack: HOLDS_PACK },
		{
			path: 'hold.tap.under',
			kind: 'number',
			min: 0,
			hint: 'Let go before so many seconds, it does its tap’s effects in place of its own (a stab, not the hook)',
			when: (def) => isRecord(def.hold),
			pack: HOLDS_PACK
		},
		// the resources pack's (AB14): by each pool of the game's
		{ path: 'cost.<pool>', kind: 'number', min: 0, hint: 'What it costs of the caster’s pool: not ready with less', when: (def) => def.target !== 'passive', pack: RESOURCES_PACK },
		{ path: 'gain.<pool>', kind: 'number', min: 0, hint: 'What it gives the caster’s pool as it goes off', when: (def) => def.target !== 'passive', pack: RESOURCES_PACK },
		{ path: 'costGrowth.buff', kind: 'id', of: 'buffs', hint: 'Its costs grow with the stacks of this buff of the caster’s', when: (def) => def.target !== 'passive', pack: RESOURCES_PACK },
		{
			path: 'costGrowth.per',
			kind: 'number',
			min: 0,
			hint: 'How much more for each stack: 1, twice with one stack, three times with two',
			when: (def) => def.target !== 'passive',
			pack: RESOURCES_PACK
		},
		// the ability changes pack's (AB16)
		{ path: 'upgrades', kind: 'list', of: 'abilities', hint: 'What it may be made into for good, chosen once', when: () => true, pack: CHANGES_PACK }
	],
	// what takes a buff off before its time (AB7), offered though it says nothing
	buffs: [
		{ path: 'breaksOn', kind: 'list', hint: 'What takes it off before its time: damage (its carrier hurt), attack (its attack lands), cast', when: () => true },
		// crowd control that takes orders (AB5)
		{
			path: 'control',
			hint: 'It takes its carrier’s orders while it lasts: fear (away from who put it on), charm (to them), taunt (attacks them)',
			when: (def) => typeof def.control !== 'function'
		},
		{ path: 'suppress', kind: 'boolean', hint: 'Held like a stun, but tenacity does not shorten it and a cleanse does not take it off', when: () => true },
		{ path: 'grounded', kind: 'boolean', hint: 'Its carrier cannot dash or blink of its own', when: () => true },
		{ path: 'unstoppable', kind: 'boolean', hint: 'Nothing that holds a unit up (stun, root, silence, fear, a throw…) does anything to its carrier', when: () => true },
		// vision (AB18), read in a game with the vision pack
		{ path: 'revealed', kind: 'boolean', hint: 'Its carrier is seen by the team of whoever put it on, wherever it stands (with the vision pack)', when: () => true, pack: VISION_PACK },
		{
			path: 'camouflage',
			kind: 'number',
			min: 0,
			hint: 'Its carrier is seen by its enemies only from this near, unless something finds it (with the vision pack)',
			when: (def) => typeof def.camouflage !== 'function',
			pack: VISION_PACK
		},
		{ path: 'trueSight', kind: 'number', min: 0, hint: 'Its carrier finds invisible and camouflaged enemies this near (with the vision pack)', when: () => true, pack: VISION_PACK },
		// out of harm's and out of reach, and a floor to its health (AB9)
		{ path: 'invulnerable', kind: 'boolean', hint: 'Its carrier takes no damage, and no enemy’s ability is cast on it', when: (def) => typeof def.invulnerable !== 'function' },
		{
			path: 'untargetable',
			kind: 'boolean',
			hint: 'Nothing of anyone else’s reaches its carrier: no ability cast on it, no attack, no area, no missile',
			when: (def) => typeof def.untargetable !== 'function'
		},
		{ path: 'minHealth', kind: 'number', min: 0, hint: 'The least health damage leaves its carrier with (1: it cannot die of it)', when: (def) => typeof def.minHealth !== 'function' },
		// what it burns each second (AB14), of mana and of each pool of the game's
		{ path: 'drain.mana', kind: 'number', min: 0, hint: 'Mana it takes of its carrier each second: off when there is not enough', when: () => true, pack: RESOURCES_PACK },
		{ path: 'drain.<pool>', kind: 'number', min: 0, hint: 'What it takes of its carrier’s pool each second: off when there is not enough', when: () => true, pack: RESOURCES_PACK },
		// words to find it by, walking through units, a cleave, overheal, health for mana (items-and-spells phases 2 and 4)
		{ path: 'tags', kind: 'list', hint: 'Words of the game’s for what it is (fire, slow, anti-heal): what a search and code find it by', when: () => true },
		{ path: 'phasing', kind: 'boolean', hint: 'Its carrier walks through other units and they through it; walls and buildings still stop it', when: (def) => typeof def.phasing !== 'function' },
		{ path: 'cleave.part', kind: 'number', min: 0, hint: 'Its carrier’s blows from up close strike the enemies round the target too, this part of the damage each', when: () => true },
		{ path: 'cleave.radius', kind: 'number', min: 0, hint: 'How far round the target the cleave reaches', when: (def) => isRecord(def.cleave) },
		{ path: 'cleave.angle', kind: 'number', min: 0, max: 6.2832, hint: 'How wide a cone from the attacker through the target, in radians: all round when left out', when: (def) => isRecord(def.cleave) },
		{ path: 'overheal.buff', kind: 'id', of: 'buffs', hint: 'Healing past full health its carrier gives (or gets) becomes a shield: this buff, on whoever was healed', when: () => true },
		{ path: 'overheal.part', kind: 'number', min: 0, hint: 'The part of what spilled over the shield holds: all of it when left out', when: (def) => isRecord(def.overheal) },
		{ path: 'overheal.most', kind: 'number', min: 0, hint: 'The most the shield holds, a part of the healed one’s max health: a third when left out', when: (def) => isRecord(def.overheal) },
		{ path: 'overheal.of', options: ['given', 'taken'], hint: 'Of the healing its carrier gives (given, when left out), or gets (taken)', when: (def) => isRecord(def.overheal) },
		{
			path: 'paysWithHealth',
			kind: 'either',
			orNumber: 'number',
			min: 0,
			hint: 'Its carrier pays for its abilities with health, not mana: this much health a point of mana (1 when on)',
			when: () => true
		}
	],
	// what an item table draws by (GP3), offered though an item says neither
	items: [
		{ path: 'level', kind: 'integer', min: 1, hint: 'How good it is: what an item table draws by (a level)', when: () => true },
		{ path: 'class', kind: 'text', hint: 'Its kind of item, a word of the game’s: what an item table draws by (a class)', when: () => true },
		// the item rules (items-and-spells phase 5)
		{
			path: 'tier',
			kind: 'text',
			hint: 'Where it goes in a shop: consumable, starter, basic, intermediate, legendary, relic (found, not sold), or a tier of the game’s',
			when: () => true
		},
		{ path: 'tags', kind: 'list', hint: 'Words of the game’s for what it is (attack, lifesteal, early): what a search (#lifesteal) and a shop’s filters go by', when: () => true },
		{ path: 'suits', kind: 'list', hint: 'The callings of heroes it is meant for (vanguard, ranger): what a shop suggests, never a lock', when: () => true },
		{ path: 'unique', kind: 'text', hint: 'A name for its passive: two carried, of it or of items sharing the name, work once', when: () => true },
		{ path: 'group', kind: 'text', hint: 'A group a hero carries only so many of (boots: one pair)', when: () => true },
		{ path: 'groupLimit', kind: 'integer', min: 1, hint: 'How many of its group one hero may carry: the game’s limit of the group, or 1, when left out', when: (def) => def.group !== undefined },
		{ path: 'stack', kind: 'integer', min: 1, hint: 'How many go in one slot, their charges added (a stack of potions)', when: (def) => def.charges !== undefined },
		{ path: 'refill.shop', kind: 'boolean', hint: 'Its charges all come back at a shop', when: (def) => def.charges !== undefined },
		{ path: 'refill.every', kind: 'number', min: 0, hint: 'Seconds for one of its charges to come back, wherever it is', when: (def) => def.charges !== undefined },
		{ path: 'sellRate', kind: 'number', min: 0, max: 1, step: 0.05, hint: 'The part of its price a shop gives back: the game’s when left out', when: () => true }
	],
	races: [
		{
			path: 'inherits.hooks',
			kind: 'boolean',
			hint: "Keeps the hooks of the race this is a copy of: how it gathers, where it builds. Off, it plays by the game's rules alone",
			when: (def) => !!def.basedOn
		},
		{
			path: 'inherits.onStart',
			kind: 'boolean',
			hint: 'Keeps the onStart of the race this is a copy of: what its players begin with that is not a unit (a ground of its own)',
			when: (def) => !!def.basedOn
		}
	]
}

/** The words a path is one of (a `choice`), by kind and path, `*` for any one part of it */
const CHOICES: Partial<Record<DataKind, Record<string, readonly string[]>>> = {
	units: {
		'hero.forms.*.cooldowns': ['keep', 'reset', 'shared'],
		'trigger.by': ['enemies', 'allies', 'all', 'maker'],
		'use.by': ['allies', 'enemies', 'all'],
		blocksMissiles: ['enemies', 'all']
	},
	buffs: { control: ['fear', 'charm', 'taunt'], 'overheal.of': ['given', 'taken'] },
	abilities: { 'recast.cooldown': ['after', 'first'] }
}

/** The kind of definition a path is an id of, as `IDS` says, or undefined */
function idKindOf(kind: DataKind, path: string): DataKind | undefined {
	return byPath(IDS[kind], path)
}

/**
 * What a table by path says of a path: by the path itself, or by one with a `*` for any one part of it (a place in a
 * list, a form of a hero's: `hero.forms.*.keeps`)
 */
function byPath<T>(table: Record<string, T> | undefined, path: string): T | undefined {
	if (!table) return undefined
	if (path in table) return table[path]
	const parts = path.split('.')
	for (const [key, value] of Object.entries(table)) {
		if (!key.includes('*')) continue
		const keys = key.split('.')
		if (keys.length === parts.length && keys.every((each, i) => each === '*' || each === parts[i])) return value
	}
	return undefined
}

/** The paths a path with a `*` stands for in a definition: one for each key of what is there (`hero.forms.bear.keeps`) */
function expandedPaths(def: unknown, path: string): string[] {
	const star = path.indexOf('.*')
	if (star < 0) return [path]
	const head = path.slice(0, star)
	const there = valueAt(def, head)
	// a list by place (a unit's attacks) is each of its places
	const keys = Array.isArray(there) ? there.map((_, index) => String(index)) : isRecord(there) ? Object.keys(there) : []
	return keys.flatMap((key) => expandedPaths(def, `${head}.${key}${path.slice(star + 2)}`))
}

/** The list by place a path is in, and the place: `attacks.1.acquisitionRange` is in `attacks` at 1 */
function placeOf(kind: DataKind, path: string): { list: string; place: number } | undefined {
	const parts = path.split('.')
	for (const general of BY_PLACE[kind] ?? []) {
		const keys = general.split('.')
		if (parts.length <= keys.length || !keys.every((each, i) => each === '*' || each === parts[i])) continue
		const place = Number(parts[keys.length])
		if (Number.isInteger(place)) return { list: parts.slice(0, keys.length).join('.'), place }
	}
	return undefined
}

const isWords = (value: unknown): value is string[] => Array.isArray(value) && value.every((each) => typeof each === 'string')
const MAX_DEPTH = 4

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isValue = (value: unknown): value is DataValue =>
	typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))

/**
 * What is at a path of a definition, or undefined
 *
 * @beta
 */
export function valueAt(def: unknown, path: string): unknown {
	let at: unknown = def
	for (const part of path.split('.')) {
		if (typeof at !== 'object' || at === null) return undefined
		at = (at as Record<string, unknown>)[part]
	}
	return at
}

/**
 * Values with one field set, nested as the path says: `nested('stats.health', 420)` is `{ stats: { health: 420 } }`
 *
 * @beta
 */
export function nested(path: string, value: FieldValue): DataValues {
	const parts = path.split('.')
	let out: DataValues = { [parts.pop()!]: value }
	while (parts.length) out = { [parts.pop()!]: out }
	return out
}

/**
 * Every number, word and yes or no of a definition, by path, and its lists of ids as lists: what `all` makes editable.
 * A list of numbers (a bounty's two ends) is by place, and so are the things of a list `byPlace` names (a unit's
 * attacks); another list of things (drops) or of lists stays the code's
 */
function leaves(def: unknown, lists: Record<string, unknown> = {}, prefix = '', depth = 0, byPlace: readonly string[] = []): string[] {
	if (depth > MAX_DEPTH) return []
	const out: string[] = []
	const entries = Array.isArray(def) ? def.map((value, i) => [String(i), value] as const) : Object.entries(def as object)
	for (const [key, value] of entries) {
		if (depth === 0 && FIXED.has(key)) continue
		const path = prefix ? `${prefix}.${key}` : key
		if (isValue(value)) out.push(path)
		else if (byPath(lists, path) && isWords(value)) out.push(path)
		else if (
			Array.isArray(value) ? value.every((each) => typeof each === 'number') || (isByPlace(byPlace, path) && value.every(isRecord)) : isRecord(value)
		)
			out.push(...leaves(value, lists, path, depth + 1, byPlace))
	}
	return out
}

const kindOf = (value: unknown): DataField['kind'] => (typeof value === 'boolean' ? 'boolean' : typeof value === 'string' ? 'text' : 'number')

function fieldOf(kind: DataKind, def: unknown, field: string | EditableField): DataField {
	const said = typeof field === 'string' ? { path: field } : field
	// the words a path is one of, where the data has it already and nothing says so (`hero.forms.bear.cooldowns`)
	const options = said.options ?? byPath(CHOICES[kind], said.path)
	const given = options ? { ...said, options } : said
	const parts = given.path.split('.')
	const list = byPath(LISTS[kind], given.path)
	const value = valueAt(def, given.path)
	const listed =
		given.kind === 'list' ||
		(given.kind === undefined && (isWords(value) || (value === undefined && !!list) || (!!list?.one && typeof value === 'string')))
	const idOf = (given.kind === 'id' || given.kind === undefined) && typeof value !== 'number' ? idKindOf(kind, given.path) : undefined
	const place = placeOf(kind, given.path)
	// a hero's form, under a heading of its own: `form bear`, its `learns`, `keeps`, `levels maul`
	const form = kind === 'units' && parts.length > 3 && parts[0] === 'hero' && parts[1] === 'forms'
	return {
		...given,
		// a field of a thing in a list by place is named by what is left of its path: `type`, `count`
		name:
			given.name ??
			(place ? given.path.slice(`${place.list}.${place.place}.`.length) : form ? parts.slice(3).join(' ') : parts[parts.length - 1]),
		kind: given.kind ?? (given.options ? 'choice' : listed ? 'list' : idOf ? 'id' : kindOf(value)),
		// a thing of a list by place under its own heading: `attacks 2`, `start units 1`
		group:
			given.group ??
			(place
				? `${place.list.split('.').join(' ')} ${place.place + 1}`
				: form
					? `form ${parts[2]}`
					: parts.length > 1
						? parts[0]
						: listed
							? 'lists'
							: ''),
		...(listed && (given.of ?? list?.of) && { of: given.of ?? list!.of }),
		...(listed && (given.one ?? list?.one) && { one: true }),
		...(!listed && (given.of ?? idOf) && { of: given.of ?? idOf })
	}
}

/** Whether a value is data all through, no function anywhere in it: as a list must be to be changed whole and kept in a file */
const isData = (value: unknown, depth = 0): boolean =>
	depth <= 8 &&
	(value === undefined ||
		isValue(value) ||
		(Array.isArray(value) && value.every((each) => isData(each, depth + 1))) ||
		(isRecord(value) && Object.values(value).every((each) => isData(each, depth + 1))))

/** The game a definition's fields are worked out for: what it lets be changed, its kinds of effect and its stats */
type FieldsGame = Pick<Rules, 'editable' | 'effects' | 'stats'> & Partial<Pick<Rules, 'packs'>>

/** The kinds of effect a game has, by type: the engine's, its packs' and its own (`Rules.effects`), one of its own over the engine's of its type */
function effectTypesByType(game: (Pick<Rules, 'effects'> & Partial<Pick<Rules, 'packs'>>) | null | undefined): Map<string, EffectType> {
	const kinds = new Map<string, EffectType>()
	for (const kind of [...coreEffects, ...summonEffects, ...dispelEffects, ...(game?.packs ?? []).flatMap((pack) => pack.effects ?? []), ...(game?.effects ?? [])])
		kinds.set(kind.type, kind)
	return kinds
}

/**
 * The fields an effect of a type has, by their path in it: those its type reads (`defineEffect`'s `fields`), then those
 * every effect may have (`EffectCommon`). Only those every effect may have, for a type the game has not
 *
 * @beta
 */
export function effectFields(game: (Pick<Rules, 'effects'> & Partial<Pick<Rules, 'packs'>>) | null | undefined, type: string): EditableField[] {
	return [...(effectTypesByType(game).get(type)?.fields ?? []), ...Object.values(COMMON_EFFECT_FIELDS).flat()]
}

/**
 * The types of effect a game has (`defineEffect`): the engine's and its own, in order of their names
 *
 * @beta
 */
export function effectTypesOf(game: (Pick<Rules, 'effects'> & Partial<Pick<Rules, 'packs'>>) | null | undefined): string[] {
	return [...effectTypesByType(game).keys()].sort()
}

/**
 * A list of things changed whole (`ROWS`), and the fields of each of its things by place under a heading of its own
 * (`effects 1`): its type for an effect, then what it has, then what its type or the list says it may have. The lists
 * inside a thing (a missile's effects) the same, a few deep
 */
function rowsFields(
	game: FieldsGame | null | undefined,
	spec: RowsSpec,
	path: string,
	heading: string,
	rows: readonly unknown[],
	depth = 0
): DataField[] {
	const types = spec.effects ? effectTypesOf(game) : undefined
	const out: DataField[] = [
		{ path, name: path.split('.').pop()!, kind: 'rows', group: heading, ...(types && { types }), ...(spec.hint && { hint: spec.hint }) }
	]
	rows.forEach((row, place) => {
		if (!isRecord(row)) return
		const at = `${path}.${place}`
		const group = `${heading} ${place + 1}`
		const declared = spec.effects ? effectFields(game, String(row.type)) : (spec.row?.(game) ?? [])
		const lists = Object.fromEntries(declared.filter((field) => field.kind === 'list').map((field) => [field.path, field]))
		const own = (field: EditableField, value: unknown): DataField => ({
			...field,
			path: `${at}.${field.path}`,
			name: field.name ?? field.path,
			kind: field.kind ?? (field.options ? 'choice' : isWords(value) ? 'list' : kindOf(value)),
			group: field.group ?? group
		})
		// its type, picked in the editor among the game's: words in the file, so that one the game has not is the rules' check's to say (`checkRules`)
		if (spec.effects) out.push({ path: `${at}.type`, name: 'type', kind: 'text', group, hint: 'What kind of effect it is' })
		const present = leaves(row, lists).filter((each) => !spec.effects || each !== 'type')
		for (const each of present) out.push(own(declared.find((field) => field.path === each) ?? { path: each }, valueAt(row, each)))
		for (const field of declared) {
			const value = valueAt(row, field.path)
			if (field.kind !== 'rows') {
				// one number for every level where it has one by level (`Scaled`): its levels are fields by place as well
				const byLevel = (field.kind === 'number' || field.kind === 'integer') && Array.isArray(value)
				if (value === undefined || byLevel) out.push(own(field, undefined))
			} else if (depth < MAX_ROWS_DEPTH && (value === undefined || (Array.isArray(value) && isData(value))))
				out.push(
					...rowsFields(
						game,
						{ effects: true, hint: field.hint },
						`${at}.${field.path}`,
						`${group} ${field.path}`,
						(value as unknown[]) ?? [],
						depth + 1
					)
				)
		}
	})
	return out
}

/** The lists of things changed whole of a definition (`ROWS`), with their things' fields: those it has, all data, and those offered empty */
function allRows(game: FieldsGame | null | undefined, kind: DataKind, def: unknown): DataField[] {
	return Object.entries(ROWS[kind] ?? {}).flatMap(([path, spec]) => {
		const rows = valueAt(def, path)
		const offered = rows === undefined ? !!spec.when?.(def as Record<string, unknown>) : Array.isArray(rows) && isData(rows)
		return offered ? rowsFields(game, spec, path, path.split('.').join(' '), (rows as unknown[]) ?? []) : []
	})
}

/**
 * An upgrade's requirements by level (`UpgradeDef.requires`, a list for each): a list of ids for each of its levels,
 * those it has and up to its last
 */
function levelLists(def: UpgradeDef): DataField[] {
	const levels = Math.max(def.maxLevel ?? 1, def.requires?.length ?? 0)
	return Array.from({ length: Math.min(levels, MAX_LIST) }, (_, level) => ({
		path: `requires.${level}`,
		name: `level ${level + 1}`,
		kind: 'list' as const,
		of: 'units' as const,
		group: 'requires',
		hint: `The buildings needed for level ${level + 1}: all of them`
	}))
}

/**
 * The fields of a definition the editor may change, as the game says (`Rules.editable`), each with what it
 * holds and the heading it goes under. None for a game that says nothing of that kind
 *
 * @beta
 */
export function editableFields<K extends DataKind>(
	game: (Pick<Rules, 'editable'> & Partial<Pick<Rules, 'effects' | 'stats' | 'packs' | 'units'>>) | null | undefined,
	kind: K,
	def: DataDefs[K]
): DataField[] {
	const editable = game?.editable
	if (!editable) return []
	let said: EditableFields<DataDefs[K]> | undefined | null = editable === 'all' ? 'all' : (editable[kind] as EditableFields<DataDefs[K]> | undefined)
	if (typeof said === 'function') said = said(def)
	if (!said) return []
	if (said === 'all') {
		const lists: NonNullable<(typeof LISTS)[DataKind]> = LISTS[kind] ?? {}
		const paths = leaves(def, lists, '', 0, BY_PLACE[kind])
		// the lists a definition of its kind is filled in with though it has none yet: abilities for a unit with none
		for (const [general, list] of Object.entries(lists))
			for (const path of expandedPaths(def, general))
				if (!paths.includes(path) && valueAt(def, path) === undefined && list.always?.(def as unknown as Record<string, unknown>)) paths.push(path)
		const fields = paths.map((path) => fieldOf(kind, def, path))
		// and those offered though the definition has nothing there, where they apply
		for (const { when, pack, ...field } of FILLED_IN[kind] ?? []) {
			if (pack && !hasPack(game, pack)) continue
			const general = field.path.includes('<pool>')
				? poolsOf(game).map((pool) => field.path.replace('<pool>', pool))
				: field.path.includes('<calling>')
					? callingsOf({ packs: game?.packs }).map((calling) => field.path.replace('<calling>', calling.id))
					: [field.path]
			for (const path of general.flatMap((each) => expandedPaths(def, each)))
				if (!paths.includes(path) && !fields.some((each) => each.path === path) && when(def as unknown as Record<string, unknown>))
					fields.push(fieldOf(kind, def, { ...field, path }))
		}
		// the lists of things changed whole, and an upgrade's requirements by level
		fields.push(...allRows(game, kind, def))
		if (kind === 'upgrades') fields.push(...levelLists(def as UpgradeDef))
		return fields
	}
	return said.flatMap((field) => {
		const path = typeof field === 'string' ? field : field.path
		const spec = ROWS[kind]?.[path]
		if (!spec) return [fieldOf(kind, def, field)]
		const rows = valueAt(def, path)
		if (rows !== undefined && !(Array.isArray(rows) && isData(rows))) return []
		return rowsFields(game, spec, path, path.split('.').join(' '), (rows as unknown[]) ?? [])
	})
}

/** How many words a list field holds at most, and how long each is */
const MAX_LIST = 64
const MAX_WORD = 100

/** Whether something is values as a data file has them: numbers, words, yes or no, lists of them and of things, a few deep */
function isValues(value: unknown, depth = 0): value is DataValues {
	return isRecord(value) && depth <= 6 && Object.entries(value).every(([key, each]) => /^[\w$]+$/.test(key) && isEntry(each, depth + 1))
}
const isEntry = (value: unknown, depth: number): boolean =>
	(isValue(value) && (typeof value !== 'string' || value.length <= 200)) ||
	(Array.isArray(value) && value.length <= MAX_LIST && value.every((each) => isEntry(each, depth + 1))) ||
	isValues(value, depth)

/** Whether something is a list of things as a `rows` field takes it whole */
const isRows = (value: unknown): value is DataValues[] => Array.isArray(value) && value.length <= MAX_LIST && value.every((row) => isValues(row))

/**
 * A value as a field takes it, or the reason it does not
 *
 * @beta
 */
export function fitValue(field: DataField, value: unknown): { value: FieldValue } | { error: string } {
	switch (field.kind) {
		case 'rows':
			return isRows(value) && (!field.types || value.every((row) => typeof row.type === 'string'))
				? { value: value.map((row) => ({ ...row })) }
				: { error: `${field.path} is a list of things${field.types ? ', each of a type' : ''}` }
		case 'list': {
			// one id where it may be one (`one`): as given, or a list of one
			const words = field.one && typeof value === 'string' ? [value] : value
			return isWords(words) && words.length <= MAX_LIST && words.every((each) => each.length <= MAX_WORD)
				? { value: field.one && words.length === 1 ? words[0] : [...words] }
				: { error: `${field.path} is a list of words` }
		}
		case 'boolean':
			return typeof value === 'boolean' ? { value } : { error: `${field.path} is yes or no` }
		case 'text':
			return typeof value === 'string' ? { value } : { error: `${field.path} is words` }
		case 'id':
			return typeof value === 'string' && value.length <= MAX_WORD
				? { value }
				: { error: `${field.path} is an id${field.of ? ` of the ${field.of}` : ''}` }
		case 'choice':
			return typeof value === 'string' && (!field.options || field.options.includes(value))
				? { value }
				: { error: `${field.path} is one of ${(field.options ?? []).join(', ')}` }
		case 'either':
			if (typeof value === 'boolean' || (typeof value === 'string' && field.options?.includes(value))) return { value }
			if (field.orNumber && typeof value === 'number' && Number.isFinite(value)) return { value: fitNumber(field, field.orNumber, value) }
			return { error: `${field.path} is ${['yes or no', ...(field.options ?? []), ...(field.orNumber ? ['a number'] : [])].join(', ')}` }
		default:
			return typeof value === 'number' && Number.isFinite(value)
				? { value: fitNumber(field, field.kind, value) }
				: { error: `${field.path} is a number` }
	}
}

/** A number within a field's ends, whole where it is an integer */
function fitNumber(field: DataField, kind: string, value: number): number {
	let set = kind === 'integer' ? Math.round(value) : value
	if (field.min !== undefined) set = Math.max(set, field.min)
	if (field.max !== undefined) set = Math.min(set, field.max)
	return set
}

/** Whether a list in the data is one of things by place (a unit's attacks) or of numbers (a bounty's two ends): walked by place, as a record of indices is */
const byPlace = (value: unknown): value is unknown[] =>
	Array.isArray(value) && value.length > 0 && (value.every(isRecord) || value.every((each) => typeof each === 'number'))

/**
 * Every path of values, with what is there: a list of things or numbers by place (`attacks.0.damagePoint`), a list of
 * words whole, and a list of things whole where `whole` says (a `rows` field's)
 */
function pathsOf(values: DataValues, whole: (path: string) => boolean = () => false, prefix = ''): { path: string; value: unknown }[] {
	return Object.entries(values).flatMap(([key, value]) => {
		const path = prefix ? `${prefix}.${key}` : key
		return isRecord(value) || (byPlace(value) && !whole(path)) ? pathsOf(value as DataValues, whole, path) : [{ path, value }]
	})
}

/** Whether a record is one of places in a list: every key a whole number */
const places = (value: Record<string, unknown>): boolean => Object.keys(value).length > 0 && Object.keys(value).every((key) => /^\d+$/.test(key))

/**
 * A definition with values over it: a copy, the parts the values go into copied too, the rest (its functions, its
 * lists of things) shared with the one it was made from. Values by place (`{ attacks: { 0: { damagePoint: 0.5 } } }`)
 * go into the list there, or make one where there is none. Nothing of the definition given is changed
 *
 * @beta
 */
export function layValues<D>(def: D, values: DataValues): D {
	const over = (into: unknown, from: DataValues): unknown => {
		const copy: Record<string, unknown> = Array.isArray(into) ? ([...into] as unknown as Record<string, unknown>) : { ...(into as object) }
		for (const [key, value] of Object.entries(from)) {
			if (!isRecord(value)) {
				copy[key] = value
				continue
			}
			const there = copy[key]
			const inner = isRecord(there) || Array.isArray(there) ? there : places(value) ? [] : {}
			copy[key] = over(inner, value as DataValues)
		}
		return copy
	}
	return over(def, values) as D
}

/**
 * Values merged: what `b` says over what `a` says, at any depth. Places said over a list go into it (`{ 0: { amount:
 * 50 } }` over a list of effects); a list said is the list
 *
 * @beta
 */
export function mergeValues(a: DataValues, b: DataValues): DataValues {
	const out: DataValues = { ...a }
	for (const [key, value] of Object.entries(b)) {
		const before = out[key]
		if (isRecord(value) && isRecord(before)) out[key] = mergeValues(before as DataValues, value as DataValues)
		else if (isRecord(value) && Array.isArray(before) && places(value)) {
			const list: unknown[] = [...before]
			for (const [place, each] of Object.entries(value))
				list[Number(place)] =
					isRecord(each) && isRecord(list[Number(place)]) ? mergeValues(list[Number(place)] as DataValues, each as DataValues) : each
			out[key] = list as DataValues[]
		} else out[key] = value
	}
	return out
}

/**
 * Only the values of the fields that can be changed, each as its field takes it. What is not is left out and said:
 * a field the game no longer lets be changed, a value of another kind
 *
 * @beta
 */
export function editableValues(fields: readonly DataField[], values: DataValues, said: (why: string) => void = () => {}): DataValues {
	let out: DataValues = {}
	const rows = new Set(fields.filter((field) => field.kind === 'rows').map((field) => field.path))
	for (const { path, value } of pathsOf(values, (path) => rows.has(path))) {
		const field = fields.find((each) => each.path === path)
		if (!field) {
			said(`${path} cannot be changed from the data`)
			continue
		}
		const fit = fitValue(field, value)
		if ('error' in fit) said(fit.error)
		else out = mergeValues(out, nested(path, fit.value))
	}
	return out
}

/**
 * The game with what its `data.json` says over what its code says: `export default layData(game, dataFile)`. Only
 * the fields the game lets be changed (`Rules.editable`) are taken, and of the kind each holds; anything else in
 * the file is left out, and said in the log. The game given is not changed
 *
 * @beta
 */
export function layData(game: Rules, file: unknown): Rules {
	if (!isRecord(file)) return game
	const warn = (why: string) => rootLogger.warn('game', `${game.id}'s data.json: ${why}`)
	// what it takes of the default sets, first: the definitions the rest of it changes are among them
	if (file.defaults !== undefined) {
		const wrong = dataDefaultsProblem(file.defaults, game)
		if (wrong) warn(wrong)
		else game = dataDefaults(game, file.defaults as Record<string, DataSetChoice>)
	}
	let out: Rules = { ...game }
	// tags named and given a look, and the callings: over the game's, by id
	if (file.tags !== undefined) {
		const wrong = dataEntriesProblem('tags', file.tags)
		if (wrong) warn(wrong)
		else out.tags = layEntries(out.tags ?? [], file.tags as Record<string, DataTag>, (id) => ({ id }))
	}
	if (file.callings !== undefined) {
		const wrong = dataEntriesProblem('callings', file.callings)
		if (wrong) warn(wrong)
		else out = withCallings(out, layEntries(callingsOf(out), file.callings as Record<string, DataCalling>, (id) => ({ id, name: id })))
	}
	// the values of the layers of cells (a style of grass, its name and rules): over the game's, by number
	if (file.cellLayers !== undefined) {
		const wrong = dataCellLayersProblem(file.cellLayers)
		if (wrong) warn(wrong)
		else {
			const said = file.cellLayers as Record<string, DataCellLayer>
			if (out.cellLayers) out.cellLayers = layCellLayerData(out.cellLayers, said)
			for (const layer of Object.keys(said)) if (!out.cellLayers?.some((def) => def.id === layer)) warn(`cellLayers: the game has no layer of cells "${layer}"`)
		}
	}
	for (const kind of DATA_KINDS) {
		const values = file[kind]
		if (values === undefined) continue
		const defs = game[kind] as { id: string }[] | undefined
		if (!isRecord(values) || !defs) {
			warn(`there are no ${kind} to set`)
			continue
		}
		const seen = new Set(Object.keys(values))
		/** What is said of a definition as its fields take it, what it is a copy of (or that it is new) left out */
		const over = (def: { id: string }, own: Record<string, unknown>) => {
			const { [COPY_OF]: _, [NEW_DEFINITION]: isNew, ...rest } = own
			// a unit type made of nothing says its kind, which is taken as it is made
			if (isNew === true) delete rest.kind
			const fields = editableFields(game, kind, def as never)
			return layValues(
				def,
				editableValues(fields, rest as DataValues, (why) => warn(`${kind}.${def.id}: ${why}`))
			)
		}
		const made = defs.map((def) => {
			const own = values[def.id]
			if (!isRecord(own)) return def
			seen.delete(def.id)
			return over(def, own)
		})
		// definitions of its own made of nothing
		for (const id of seen) {
			const own = values[id]
			if (!isRecord(own) || own[NEW_DEFINITION] !== true) continue
			made.push(over(blankDefinition(kind, id, unitKindOf(own.kind)), own))
			seen.delete(id)
		}
		// copies, of the game's or of copies before them: as many rounds as it takes, each making those it can
		for (let progress = true; progress;) {
			progress = false
			for (const id of seen) {
				const own = values[id]
				const from = isRecord(own) ? own[COPY_OF] : undefined
				const base = typeof from === 'string' ? made.find((def) => def.id === from) : undefined
				if (!base) continue
				made.push(over({ ...base, id, basedOn: from as string } as { id: string }, own as Record<string, unknown>))
				seen.delete(id)
				progress = true
			}
		}
		;(out as unknown as Record<string, unknown>)[kind] = made
		for (const id of seen) {
			const from = isRecord(values[id]) ? (values[id] as Record<string, unknown>)[COPY_OF] : undefined
			warn(typeof from === 'string' ? `${kind}.${id} is a copy of "${from}", which the game has not` : `the game has no ${kind} "${id}"`)
		}
	}
	// how the computers play each race: the file's profile of a race in the place of the code's
	const ai = file.ai
	if (ai !== undefined) {
		const races = isRecord(ai) ? ai.races : undefined
		if (!isRecord(ai) || (races !== undefined && !isRecord(races))) warn('ai is no { races: { <race>: <profile> } }')
		else if (isRecord(races)) {
			const own = { ...game.ai?.races }
			for (const [race, profile] of Object.entries(races)) {
				if (!isRecord(profile)) {
					warn(`ai.races.${race} is no profile`)
					continue
				}
				if (!(out.races ?? []).some((def) => def.id === race)) warn(`ai.races: the game has no race "${race}"`)
				own[race] = profile as AiProfile
			}
			out.ai = { ...game.ai, races: own }
		}
	}
	// the rules as data, over the game's
	if (file.rules !== undefined) {
		const wrong = dataRulesProblem(file.rules)
		if (wrong) warn(wrong)
		else Object.assign(out, withDataRules(out, file.rules as DataRules))
	}
	// the definitions taken out, after the copies of them are made
	const removed = file.removed
	if (isRecord(removed)) {
		for (const [kind, ids] of Object.entries(removed)) {
			const list = (out as unknown as Record<string, { id: string }[] | undefined>)[kind]
			if (!DATA_KINDS.includes(kind as DataKind) || !list || !isWords(ids)) {
				warn(`removed.${kind} is no list of ${kind} of the game`)
				continue
			}
			for (const id of ids) if (!list.some((def) => def.id === id)) warn(`removed.${kind}: the game has no ${kind} "${id}"`)
			;(out as unknown as Record<string, unknown>)[kind] = list.filter((def) => !ids.includes(def.id))
		}
	}
	return out
}

/** The kind of thing a unit type made of nothing is, as its data says: a unit when it says none the game knows */
const unitKindOf = (said: unknown): string | undefined => (typeof said === 'string' && UNIT_KINDS.includes(said) ? said : undefined)

/**
 * What a world's definitions were changed to while it runs (`world.redefine`), by kind and id: kept with the world
 * and in its save, so that a load has them again
 *
 * @beta
 */
export const redefinitions = defineComponent<GameData>({ id: 'core.redefinitions', default: () => ({}) })

/**
 * A definition changed while the game runs: what it is now
 *
 * @beta
 */
export const definitionChanged = defineEngineEvent<{ kind: DataKind; id: string; values?: DataValues }>({ id: 'core.definitionChanged' })

/**
 * Puts a definition with values over it into the registry, in the place of the one there: what is made of it from
 * then on is made of the new one. False for a definition the game does not have
 *
 * @beta
 */
export function redefineIn(registry: Registry, kind: DataKind, id: string, values: DataValues): boolean {
	// a copy of another, by an id the game has nothing by: made, and the rest of what is said put over it
	const copyOf = values[COPY_OF]
	if (typeof copyOf === 'string' && !definitionIn(registry, kind, id)) {
		if (!copyDefinition(registry, kind, copyOf, id)) return false
		const { [COPY_OF]: _, ...rest } = values
		return Object.keys(rest).length ? redefineIn(registry, kind, id, rest) : true
	}
	// one of its own made of nothing, the same
	if (values[NEW_DEFINITION] === true && !definitionIn(registry, kind, id)) {
		if (!id) return false
		;(registry.kinds[kind] as Definitions<DataDefs[DataKind]>).define(blankDefinition(kind, id, unitKindOf(values.kind)))
		const { [NEW_DEFINITION]: _, kind: __, ...rest } = values
		return Object.keys(rest).length ? redefineIn(registry, kind, id, rest) : true
	}
	if (COPY_OF in values || NEW_DEFINITION in values) {
		const { [COPY_OF]: _, [NEW_DEFINITION]: __, ...rest } = values
		values = rest
	}
	const defs = registry.kinds[kind] as Definitions<DataDefs[DataKind]>
	const def = defs.find(id)
	if (!def) return false
	defs.define(layValues(def, values))
	return true
}

/**
 * A new definition, a copy of one the registry has, by an id it has nothing by: what it is drawn as is the one it is
 * a copy of (`basedOn`) until the game gives it a look of its own. False for one it does not have, or an id it has
 *
 * @beta
 */
export function copyDefinition(registry: Registry, kind: DataKind, from: string, id: string): boolean {
	const base = definitionIn(registry, kind, from)
	if (!base || definitionIn(registry, kind, id) || !id) return false
	const copy = { ...base, id, basedOn: from }
	;(registry.kinds[kind] as Definitions<DataDefs[DataKind]>).define(copy as DataDefs[DataKind])
	return true
}

/**
 * Takes a definition out of the registry (the Data panel's Delete): what is made of it from then on is not. False for
 * one it has not. Not for a world that runs: its units of the type are there
 *
 * @beta
 */
export function removeDefinition(registry: Registry, kind: DataKind, id: string): boolean {
	return (registry.kinds[kind] as Definitions<DataDefs[DataKind]>).remove(id)
}

/**
 * The definition of a kind and id in the registry, as it is now, or undefined
 *
 * @beta
 */
export function definitionIn<K extends DataKind>(registry: Registry, kind: K, id: string): DataDefs[K] | undefined {
	return (registry.kinds[kind] as Definitions<DataDefs[K]>).find(id)
}

/**
 * Every definition of a kind the registry has
 *
 * @beta
 */
export function definitionsIn<K extends DataKind>(registry: Registry, kind: K): DataDefs[K][] {
	return (registry.kinds[kind] as Definitions<DataDefs[K]>).all()
}

/** Puts what a save kept of the definitions changed while it ran back into the registry: before its entities are made */
export function restoreRedefinitions(registry: Registry, kept: unknown): void {
	if (!isRecord(kept)) return
	for (const kind of DATA_KINDS) {
		const byId = kept[kind]
		if (!isRecord(byId)) continue
		for (const [id, values] of Object.entries(byId)) if (isRecord(values)) redefineIn(registry, kind, id, values as DataValues)
	}
}

/** A path into a definition: names and places, joined by dots */
/** A path into a definition, as the Data panel names a field: `stats.health` */
export const pathCheck: Check<string> = (value, path) => {
	const text = string(value, path)
	if (!/^[A-Za-z_$][\w$]*(\.[\w$]+)*$/.test(text)) throw new Invalid(`${path} is a path like stats.health`)
	return text
}

/** A value of a field the Data panel may set: a number, words, yes or no, a list of words, or a list of things whole */
export const valueCheck: Check<FieldValue> = (value, path) => {
	if (isValue(value) && (typeof value !== 'string' || value.length <= 200)) return value
	if (isWords(value) && value.length <= MAX_LIST && value.every((each) => each.length <= MAX_WORD)) return value
	if (isRows(value)) return value
	throw new Invalid(`${path} is a number, words, yes or no, a list of words, or a list of things`)
}

/** A definition changed while the game runs (`world.redefine`): to everyone, whose screens read the definitions */
export const toldRedefined = replicateEvent(definitionChanged, 'redefined', ({ kind, id, values }) =>
	values ? { type: 'redefined', kind, definition: id, values: structuredClone(values) } : undefined
)
