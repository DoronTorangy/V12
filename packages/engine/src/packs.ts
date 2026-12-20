import type { AbilityDef, BuffDef, ItemDef, UnitTypeDef, UpgradeDef } from './defs'
import { DATA_KINDS, type DataKind, type GameData, layData } from './gameData'
import type { Rules } from './game'
import type { GameBuilder, ModDef } from './mods'
import type { RaceDef } from './races'
import type { RuleSettingsInit } from './rules'

/*
 * A pack of content as JSON (campaign plan RC6): definitions, data over them and rules, in a file a game names and
 * fetches before its world is made (`packs/<id>/pack.json`), made into a mod (`packFromJson`) that `composeGame`
 * applies as any other. The same bytes in the same order give the same game: each list is added in the order of its
 * ids, packs in the order they are named, and what a save and a lobby check (the game's hash) has each pack's own.
 */

/**
 * A pack of content as its file has it (`packs/<id>/pack.json`): plain data, checked against the pack's schema
 * (`@v12-engine/engine/schemas/pack.schema.json`) as it is read. Its definitions are added to the game's, or put in the place of those of the same id;
 * then its `data` is laid over the whole as a `data.json` is (`layData`), and its `settings` over the game's
 *
 * @beta
 */
export interface PackFile {
	/** Letters, digits, dots and dashes: what the game composed of it is called by (`melee+<id>`) */
	id: string
	/** `major.minor.patch` */
	version: string
	/** A human-readable name for the pack, shown where the id is not enough */
	name?: string
	/** The game and the packs or mods it is made for, as a mod's (`ModDef.requires`) */
	requires?: string[]
	/** Unit type definitions the pack adds to the game's or puts in the place of those of the same id */
	units?: UnitTypeDef[]
	/** Ability definitions the pack adds or replaces */
	abilities?: AbilityDef[]
	/** Buff definitions the pack adds or replaces */
	buffs?: BuffDef[]
	/** Item definitions the pack adds or replaces */
	items?: ItemDef[]
	/** Upgrade definitions the pack adds or replaces */
	upgrades?: UpgradeDef[]
	/** Race definitions the pack adds or replaces */
	races?: RaceDef[]
	/** The rules it changes, as data (`GameBuilder.settings`) */
	settings?: RuleSettingsInit
	/** Values over the definitions, as a `data.json` has them (`GameData`): the editor's Data panel writes here for a pack */
	data?: GameData
	/** What its units look like, as a `looks.json` has them: the client's to lay over the game's view */
	looks?: Record<string, unknown>
}

/**
 * A mod made of a pack (`packFromJson`): the mod, and the pack's file it was made of
 *
 * @beta
 */
export interface PackMod extends ModDef {
	/** The pack's file this mod was made from */
	readonly pack: PackFile
	/** The hash of the pack's bytes as they were read: kept with the game's mods, so the game's hash has it */
	readonly hash: string
}

/**
 * Why a pack's file is not one, where it is first wrong
 *
 * @beta
 */
export class PackError extends Error {}

const ID = /^[a-z0-9][a-z0-9._-]*$/i
const VERSION = /^\d+(\.\d+){0,2}$/

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Checks a pack's file as it is read (the schema's rules a loader needs: the pack's schema has all of them):
 * its id and version, and that each list is of definitions with an id, once each. Throws `PackError` saying where
 *
 * @beta
 */
export function checkPack(json: unknown, where = 'the pack'): PackFile {
	const wrong = (why: string): never => {
		throw new PackError(`${where}: ${why}`)
	}
	if (!isRecord(json)) return wrong('is no object')
	if (typeof json.id !== 'string' || !ID.test(json.id)) wrong('its id is letters, digits, dots and dashes')
	if (typeof json.version !== 'string' || !VERSION.test(json.version)) wrong('its version is major.minor.patch')
	if (json.requires !== undefined && (!Array.isArray(json.requires) || json.requires.some((each) => typeof each !== 'string')))
		wrong('requires is a list of words')
	for (const kind of DATA_KINDS) {
		const list = json[kind]
		if (list === undefined) continue
		if (!Array.isArray(list)) wrong(`${kind} is no list`)
		const seen = new Set<string>()
		for (const [at, def] of (list as unknown[]).entries()) {
			if (!isRecord(def) || typeof def.id !== 'string' || !def.id) wrong(`${kind}[${at}] has no id`)
			const id = (def as { id: string }).id
			if (seen.has(id)) wrong(`${kind} has "${id}" twice`)
			seen.add(id)
		}
	}
	for (const part of ['settings', 'data', 'looks'] as const) if (json[part] !== undefined && !isRecord(json[part])) wrong(`${part} is no object`)
	// the rules' knobs are `settings`, as `PackFile` and the schema say: a pack that names them `rules` is told, not let pass
	// with them ignored
	if (json.rules !== undefined) wrong('"rules" is now "settings": the rules\' knobs a pack changes go under "settings"')
	const known = new Set(['$schema', 'id', 'version', 'name', 'requires', ...DATA_KINDS, 'settings', 'data', 'looks'])
	const unknown = Object.keys(json).find((key) => !known.has(key))
	if (unknown) wrong(`"${unknown}" is nothing a pack has`)
	return json as unknown as PackFile
}

/** A part of a JSON Schema, as far as the pack's schema uses one (`@v12-engine/engine/schemas/pack.schema.json`) */
interface SchemaPart {
	$ref?: string
	type?: string | string[]
	const?: unknown
	enum?: unknown[]
	anyOf?: SchemaPart[]
	not?: SchemaPart
	properties?: Record<string, SchemaPart>
	required?: string[]
	additionalProperties?: boolean | SchemaPart
	propertyNames?: SchemaPart
	items?: SchemaPart | SchemaPart[]
	minItems?: number
	maxItems?: number
	definitions?: Record<string, SchemaPart>
}

/** A word with its article: an object, a number */
const an = (word: string) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`

/** The type of a value as a schema says it */
const typeOf = (value: unknown): string =>
	value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value

/**
 * Checks a pack's file against the pack's schema (`@v12-engine/engine/schemas/pack.schema.json`, made of `PackFile`):
 * where it is first wrong, in words with its place (`units[2].stats.health: is a string, not a number`), or nothing
 * for one that is right. A small reader of the schema, as far as it uses JSON Schema: what a page that loads packs
 * fetches with them, so that a game without packs carries none of it
 *
 * @beta
 */
export function checkPackSchema(json: unknown, schema: object): string | undefined {
	const root = schema as SchemaPart
	const resolve = (part: SchemaPart): SchemaPart => {
		let at = part
		for (let hops = 0; at.$ref && hops < 32; hops++) at = root.definitions?.[decodeURIComponent(at.$ref.replace('#/definitions/', ''))] ?? {}
		return at
	}
	const check = (value: unknown, given: SchemaPart, where: string): string | undefined => {
		const part = resolve(given)
		const type = typeOf(value)
		if (part.type !== undefined) {
			const types = Array.isArray(part.type) ? part.type : [part.type]
			if (!types.some((each) => each === type || (each === 'number' && type === 'integer')))
				return `${where || 'the pack'}: is ${an(type)}, not ${types.join(' or ')}`
		}
		if ('const' in part && value !== part.const) return `${where || 'the pack'}: is not ${JSON.stringify(part.const)}`
		if (part.enum && !part.enum.includes(value))
			return `${where || 'the pack'}: is none of ${part.enum.map((each) => JSON.stringify(each)).join(', ')}`
		if (part.not && check(value, part.not, where) === undefined) return `${where || 'the pack'}: is what it may not be`
		if (part.anyOf) {
			const wrongs = part.anyOf.map((each) => check(value, each, where))
			if (wrongs.every((wrong) => wrong !== undefined)) {
				// the form that went furthest says why: the one wrong deepest in
				return wrongs.reduce((deepest, wrong) => (wrong!.length > deepest!.length ? wrong : deepest))
			}
		}
		if (type === 'object' && (part.properties || part.required || part.additionalProperties !== undefined || part.propertyNames)) {
			const object = value as Record<string, unknown>
			for (const field of part.required ?? []) if (!(field in object)) return `${where || 'the pack'}: has no ${field}`
			for (const [field, each] of Object.entries(object)) {
				const at = where ? `${where}.${field}` : field
				if (part.propertyNames) {
					const name = check(field, part.propertyNames, at)
					if (name) return name
				}
				const own = part.properties?.[field]
				if (own) {
					const wrong = check(each, own, at)
					if (wrong) return wrong
				} else if (part.additionalProperties === false) return `${at}: is nothing ${where || 'a pack'} has`
				else if (typeof part.additionalProperties === 'object') {
					const wrong = check(each, part.additionalProperties, at)
					if (wrong) return wrong
				}
			}
		}
		if (type === 'array') {
			const list = value as unknown[]
			if (part.minItems !== undefined && list.length < part.minItems) return `${where || 'the pack'}: has fewer than ${part.minItems}`
			if (part.maxItems !== undefined && list.length > part.maxItems) return `${where || 'the pack'}: has more than ${part.maxItems}`
			if (part.items)
				for (const [at, each] of list.entries()) {
					const item = Array.isArray(part.items) ? part.items[at] : part.items
					const wrong = item && check(each, item, `${where}[${at}]`)
					if (wrong) return wrong
				}
		}
		return undefined
	}
	return check(json, root, '')
}

/** FNV-1a, twice over with different starts, of a text: as the game's hash is */
function hashOf(text: string): string {
	let a = 0x811c9dc5
	let b = 0x01000193 ^ 0x5bd1e995
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i)
		a = Math.imul(a ^ c, 0x01000193)
		b = Math.imul(b ^ c, 0x5bd1e995)
	}
	return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

const byId = <T extends { id: string }>(defs: readonly T[]) => [...defs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

/** The builder's collection of a kind of the game's data */
const collectionOf = (game: GameBuilder, kind: DataKind) => game[kind] as unknown as GameBuilder['units']

/**
 * Makes a mod of a pack's file (its text, or what was parsed of it): checked, then applying its definitions (each
 * list in the order of its ids, a definition the game has put in its place), its `data` over the whole and its
 * `settings`. Its hash, of the text as given, goes with the game's mods
 *
 * @beta
 */
export function packFromJson(json: string | unknown, where?: string): PackMod {
	const text = typeof json === 'string' ? json : JSON.stringify(json)
	let parsed: unknown
	try {
		parsed = typeof json === 'string' ? JSON.parse(json) : json
	} catch (error) {
		throw new PackError(`${where ?? 'the pack'}: is not JSON (${error instanceof Error ? error.message : String(error)})`)
	}
	const pack = checkPack(parsed, where)
	return {
		id: pack.id,
		version: pack.version,
		...(pack.name !== undefined && { name: pack.name }),
		...(pack.requires !== undefined && { requires: pack.requires }),
		pack,
		hash: hashOf(text),
		apply(game) {
			for (const kind of DATA_KINDS) {
				const defs = pack[kind] as { id: string }[] | undefined
				if (!defs) continue
				const collection = collectionOf(game, kind)
				for (const def of byId(defs)) {
					const own = structuredClone(def) as UnitTypeDef
					if (collection.has(def.id)) collection.override(def.id, () => own)
					else collection.add(own)
				}
			}
			if (pack.data) layPackData(game, pack.data)
			if (pack.settings) game.settings(pack.settings)
		}
	}
}

/** A `data.json`'s values laid over the game as the builder has it: each definition it changes put in its place, those it takes out gone */
function layPackData(game: GameBuilder, data: GameData): void {
	const before = game.current as Rules
	const after = layData(before, data)
	for (const kind of DATA_KINDS) {
		const collection = collectionOf(game, kind)
		const was = new Map(((before[kind] ?? []) as { id: string }[]).map((def) => [def.id, def]))
		const now = (after[kind] ?? []) as unknown as UnitTypeDef[]
		for (const def of now) {
			if (!was.has(def.id)) collection.add(def)
			else if (was.get(def.id) !== (def as unknown)) collection.override(def.id, () => def)
			was.delete(def.id)
		}
		for (const id of was.keys()) collection.remove(id)
	}
	if (after.ai !== before.ai) game.set('ai', after.ai)
	// the rules as data (`GameData.rules`), as a `data.json`'s are laid: supply and heroes over the settings, the upkeep
	// tiers and the resources whole in place of the game's
	const rules = data.rules
	if (rules?.supply || rules?.heroes)
		game.settings({ ...(rules.supply && { supply: rules.supply }), ...(rules.heroes && { heroes: rules.heroes }) } as RuleSettingsInit)
	if (after.upkeep !== before.upkeep) game.set('upkeep', after.upkeep)
	if (after.resources !== before.resources) {
		const was = new Set((before.resources ?? []).map((resource) => resource.id))
		for (const resource of after.resources ?? []) {
			if (was.has(resource.id)) game.resources.override(resource.id, () => resource)
			else game.resources.add(resource)
			was.delete(resource.id)
		}
		for (const id of was) game.resources.remove(id)
	}
}

/**
 * Whether a game was made with packs, and which: those of the mods its composition kept a hash of, by id and version
 *
 * @beta
 */
export const packsOf = (game: Pick<Rules, 'mods'>): { id: string; version: string }[] =>
	(game.mods ?? []).filter((mod) => (mod as { hash?: string }).hash !== undefined).map(({ id, version }) => ({ id, version }))
