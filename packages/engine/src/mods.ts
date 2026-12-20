import type { RaceDef } from './races'
import { notePartOwners, partOwners } from './errors'
import type { Component } from './components'
import type { EventKey } from './events'
import type { EffectType } from './abilities/effects'
import type { CommandDef } from './commands'
import type { AbilityDef, BuffDef, ItemDef, ResourceDef, StatDef, TagDef, UnitTypeDef, UpgradeDef } from './defs'
import type { Rules } from './game'
import type { AreaDef } from './areas'
import type { CellLayerDef } from './cellLayers'
import type { ListenerDef } from './events'
import type { SequenceDef } from './sequences'
import type { TimerDef } from './timers'
import type { HookDef } from './hooks'
import type { OrderBehavior, SystemDef } from './registry'
import { overSettings, type RuleSettingsInit, rulesSaid } from './rules'
import type { GamePack } from './packs/pack'

/**
 * A mod: changes to a game, made on top of it instead of on a copy of it. A new hero, other numbers, a rule of its
 * own. `composeGame` applies mods to a game in the order they need each other, and tells about two mods that change
 * the same thing without one knowing of the other, before anyone plays.
 *
 * @beta
 */
export interface ModDef {
	/** The mod's id, shared by every mod: others list it in `requires` */
	id: string
	/** `major.minor.patch`. Mods that need this one say which versions they work with */
	version: string
	/** The mod's name as a list shows it; its id when left out */
	name?: string
	/**
	 * The game and the mods it is made for, each `id`, `id@1.2.3` (that version only) or `id@^1.2` (that major version,
	 * from 1.2 on). The game counts as one of them, by its id and `Rules.version`
	 */
	requires?: string[]
	/** Makes the changes, through the builder */
	apply(game: GameBuilder): void
}

/**
 * Typed help for writing a mod
 *
 * @beta
 */

/**
 * Definitions of one kind, by id: what a mod adds, changes or takes out
 *
 * @beta
 */
export interface Collection<T> {
	/** Finds the definition with this id; undefined when there is none */
	get(id: string): T | undefined
	/** Whether a definition with this id is there */
	has(id: string): boolean
	/** Throws when there is one of that id already: that is `override` */
	add(def: T): void
	/** Changes one that is there: a new definition, or the fields that are different. Throws when there is none */
	override(id: string, change: Partial<T> | ((def: T) => T)): void
	/** Throws when there is none of that id */
	remove(id: string): void
	/** Every definition in the collection, in order */
	all(): readonly T[]
}

/**
 * The game a mod is applied to, as it stands after the mods before it
 *
 * @beta
 */
export interface GameBuilder {
	/** What the game is so far: to read, not to change. Changes go through the rest of the builder */
	readonly current: Readonly<Rules>
	/** The unit types of the game so far */
	units: Collection<UnitTypeDef>
	/** The abilities of the game so far */
	abilities: Collection<AbilityDef>
	/** The buffs of the game so far */
	buffs: Collection<BuffDef>
	/** The items of the game so far */
	items: Collection<ItemDef>
	/** The tags of items the game names (`Rules.tags`, `TagDef`): what a shop shows of a tag and filters by @beta */
	tags: Collection<TagDef>
	/** The upgrades of the game so far */
	upgrades: Collection<UpgradeDef>
	/** The sides players can play (`Rules.races`) */
	races: Collection<RaceDef>
	/** The stats a unit has, by id (`StatDef`) */
	stats: Collection<StatDef>
	/** The resources players gather and spend (`Rules.resources`) */
	resources: Collection<ResourceDef>
	/** Kinds of ability effects, by their type (`defineEffect`) */
	effects: Collection<EffectType>
	/** How unit orders are carried out, by type */
	orders: Collection<OrderBehavior>
	/** The commands a player can give, by type (`CommandDef`) */
	commands: Collection<CommandDef>
	/** The game's hook handlers, by id. `withoutHook` takes out one of the engine's */
	hooks: Collection<HookDef>
	/** How the game reacts to events, by id */
	listeners: Collection<ListenerDef>
	/** The state of its own the game keeps, by id: a mod's own components are added here */
	components: Collection<Component<any>>
	/** The events of its own the game emits, by id */
	events: Collection<EventKey<any>>
	/** The parts of the map the rules watch, by id */
	areas: Collection<AreaDef>
	/** The layers of cells painted on its maps, by id (`Rules.cellLayers`): a mod's own grass, with `foliagePack` among its packs @beta */
	cellLayers: Collection<CellLayerDef>
	/** What the game can set to go off later, by id */
	timers: Collection<TimerDef>
	/** The game's scripts of steps, by id */
	sequences: Collection<SequenceDef>
	/** Takes out one of the engine's hook handlers by id, which `hooks` cannot reach */
	withoutHook(id: string): void
	/** The parts of the rules the game opts into (`Rules.packs`), by id: `packs.add(heroesPack())` @beta */
	packs: Collection<GamePack>
	/** Takes out a command of the engine's or a pack's, by its type (`Rules.withoutCommands`) @beta */
	withoutCommand(type: string): void
	/** Takes out an order of the engine's or a pack's, by its type (`Rules.withoutOrders`) @beta */
	withoutOrder(type: string): void
	/** Adds a system of the mod's own, or one in place of the engine's of the same name */
	addSystem(system: SystemDef): void
	/** Takes out a system: one of the engine's, or one the game gave as an object, by name */
	withoutSystem(name: string): void
	/** Changes rules of the game (`RuleSettings`): any of them, a group in part (`{ supply: { max: 200 } }`) */
	settings(changes: RuleSettingsInit): void
	/** Changes one of the game's settings that are one thing, not a list */
	set<K extends Setting>(key: K, value: Rules[K]): void
}

/** The parts of a game a mod can only put something else in the place of */
type Setting = 'name' | 'currency' | 'upkeep' | 'day' | 'victory' | 'startingBase' | 'report' | 'ai'

/**
 * Throws when a requirement is not met, or two mods change the same thing without one requiring the other
 *
 * @beta
 */
export class ModError extends Error {}

/**
 * A game with mods on it: a new `Rules`, which `createWorld` takes like any other. Its id names the game and
 * the mods (`melee+goldRush`), and `mods` lists them with their versions. Mods are applied after the ones they
 * require, otherwise in the order given. Neither the game nor the mods are changed
 *
 * @beta
 */
export function composeGame(base: Rules, mods: ModDef[]): Rules {
	const ordered = order(base, mods)
	const draft: Rules = {
		...base,
		units: [...base.units],
		// a pack's with the hash of its bytes (`packFromJson`): the game's hash has it, what a save and a lobby check
		mods: [...(base.mods ?? []), ...ordered.map((mod) => ({ id: mod.id, version: mod.version, ...((mod as { hash?: string }).hash && { hash: (mod as { hash?: string }).hash }) }))]
	}
	const touched = new Map<string, string>()
	const conflicts: string[] = []
	const requires = closure(ordered)

	for (const mod of ordered) {
		// who changed what: a second mod changing it, without knowing of the first, is a conflict
		const touch = (what: string) => {
			const before = touched.get(what)
			if (before && before !== mod.id && !requires.get(mod.id)!.has(before) && !requires.get(before)!.has(mod.id)) {
				conflicts.push(`${what}: changed by "${before}" and by "${mod.id}", and neither requires the other`)
			}
			touched.set(what, mod.id)
		}
		mod.apply(builder(draft, touch))
	}
	if (conflicts.length) throw new ModError(`Mods that do not go together:\n${conflicts.join('\n')}`)
	draft.id = [base.id, ...ordered.map((mod) => mod.id)].join('+')
	// whose each part is, for saying which mod a part that throws belongs to (`ErrorSite.mod`). Beside the game, not
	// in it: what a game is, and its hash, stay what they were
	notePartOwners(draft, new Map([...partOwners(base), ...touched]))
	// what it was made of, to make it again of their new versions (hot reload, `recompose`): beside it, as the owners
	compositions.set(draft, { base, mods })
	return draft
}

/** What each game made by `composeGame` was made of: its base and its mods, as they were given */
const compositions = new WeakMap<Rules, { base: Rules; mods: readonly ModDef[] }>()

/**
 * What a game made by `composeGame` was made of, its base and its mods; nothing for one that was not
 *
 * @internal
 */
export function compositionOf(game: Rules): { base: Rules; mods: readonly ModDef[] } | undefined {
	return compositions.get(game)
}

/**
 * A game made by `composeGame` made again, of its base and its mods as they are now (a base made of mods made again
 * too): what a game played with mods takes as one of them, or its base, is saved while it runs (hot reload). A game not
 * made so is itself. Throws as `composeGame` does: mods that no longer go together
 *
 * @beta
 */
export function recompose(game: Rules): Rules {
	const made = compositions.get(game)
	return made ? composeGame(recompose(made.base), [...made.mods]) : game
}

/**
 * Whether a game is made of this game or mod: is it, or has it as its base or one of its mods, at any depth
 *
 * @beta
 */
export function isMadeOf(game: Rules, part: Rules | ModDef): boolean {
	if (game === part) return true
	const made = compositions.get(game)
	return !!made && (made.mods.includes(part as ModDef) || isMadeOf(made.base, part))
}

function builder(draft: Rules, touch: (what: string) => void): GameBuilder {
	const list = <T, K extends keyof Rules>(field: K, kind: string, idOf: (def: T) => string): Collection<T> => {
		const items = () => ((draft[field] as T[] | undefined) ?? []) as T[]
		const write = (next: T[]) => ((draft as unknown as Record<string, unknown>)[field] = next)
		const find = (id: string) => items().find((def) => idOf(def) === id)
		const must = (id: string) => find(id) ?? fail(`${kind} "${id}" is not in the game`)
		return {
			get: find,
			has: (id) => !!find(id),
			all: items,
			add(def) {
				const id = idOf(def)
				if (find(id)) fail(`${kind} "${id}" is in the game already: override it instead`)
				touch(`${kind} "${id}"`)
				write([...items(), def])
			},
			override(id, change) {
				const old = must(id)
				touch(`${kind} "${id}"`)
				const next = typeof change === 'function' ? change(old) : { ...old, ...change }
				write(items().map((def) => (def === old ? next : def)))
			},
			remove(id) {
				const old = must(id)
				touch(`${kind} "${id}"`)
				write(items().filter((def) => def !== old))
			}
		}
	}

	const effects = list<EffectType, 'effects'>('effects', 'effect', (def) => def.type)

	return {
		get current() {
			return draft
		},
		units: list<UnitTypeDef, 'units'>('units', 'unit type', (def) => def.id),
		abilities: list<AbilityDef, 'abilities'>('abilities', 'ability', (def) => def.id),
		buffs: list<BuffDef, 'buffs'>('buffs', 'buff', (def) => def.id),
		items: list<ItemDef, 'items'>('items', 'item', (def) => def.id),
		tags: list<TagDef, 'tags'>('tags', 'tag', (def) => def.id),
		upgrades: list<UpgradeDef, 'upgrades'>('upgrades', 'upgrade', (def) => def.id),
		races: list<RaceDef, 'races'>('races', 'race', (def) => def.id),
		stats: list<StatDef, 'stats'>('stats', 'stat', (def) => def.id),
		resources: list<ResourceDef, 'resources'>('resources', 'resource', (def) => def.id),
		effects,
		orders: list<OrderBehavior, 'orders'>('orders', 'order', (def) => def.type),
		commands: list<CommandDef, 'commands'>('commands', 'command', (def) => def.type),
		hooks: list<HookDef, 'hooks'>('hooks', 'hook handler', (def) => def.id),
		listeners: list<ListenerDef, 'listeners'>('listeners', 'listener', (def) => def.id),
		components: list<Component<any>, 'components'>('components', 'component', (def) => def.id),
		events: list<EventKey<any>, 'events'>('events', 'event', (def) => def.id),
		areas: list<AreaDef, 'areas'>('areas', 'area', (def) => def.id),
		cellLayers: list<CellLayerDef, 'cellLayers'>('cellLayers', 'layer of cells', (def) => def.id),
		timers: list<TimerDef, 'timers'>('timers', 'timer', (def) => def.id),
		sequences: list<SequenceDef, 'sequences'>('sequences', 'sequence', (def) => def.id),
		withoutHook(id) {
			touch(`hook handler "${id}"`)
			draft.withoutHooks = [...(draft.withoutHooks ?? []), id]
		},
		packs: list<GamePack, 'packs'>('packs', 'pack', (def) => def.id),
		withoutCommand(type) {
			touch(`command "${type}"`)
			draft.withoutCommands = [...(draft.withoutCommands ?? []), type]
		},
		withoutOrder(type) {
			touch(`order "${type}"`)
			draft.withoutOrders = [...(draft.withoutOrders ?? []), type]
		},
		addSystem(system) {
			if (typeof system !== 'function') touch(`system "${system.name}"`)
			draft.systems = [...(draft.systems ?? []), system]
		},
		withoutSystem(name) {
			touch(`system "${name}"`)
			const systems = draft.systems ?? []
			const own = systems.filter((system) => typeof system !== 'function' && system.name === name)
			if (own.length) draft.systems = systems.filter((system) => !own.includes(system))
			else draft.withoutSystems = [...(draft.withoutSystems ?? []), name]
		},
		settings(changes) {
			for (const name of rulesSaid(changes)) touch(`rule "${name}"`)
			draft.settings = overSettings(draft.settings ?? {}, changes)
		},
		set(key, value) {
			touch(`setting "${key}"`)
			draft[key] = value
		}
	}
}

/** The mods in the order they are applied: each after what it requires. Throws for what is missing or out of range */
function order(base: Rules, mods: ModDef[]): ModDef[] {
	const byId = new Map<string, ModDef>()
	for (const mod of mods) {
		if (byId.has(mod.id) || mod.id === base.id) fail(`"${mod.id}" is there twice`)
		version(mod.version, `the version of "${mod.id}"`)
		byId.set(mod.id, mod)
	}
	const versions = new Map<string, string>([[base.id, base.version ?? '1.0.0'], ...mods.map((mod) => [mod.id, mod.version] as [string, string])])
	for (const mod of mods) {
		for (const requirement of mod.requires ?? []) {
			const [id, range] = requirement.split('@')
			const have = versions.get(id)
			if (have === undefined) fail(`"${mod.id}" requires "${id}", which is not there`)
			if (range && !satisfies(have, range)) fail(`"${mod.id}" requires ${id} ${range}, and it is ${have}`)
		}
	}
	const ordered: ModDef[] = []
	const state = new Map<string, 'visiting' | 'done'>()
	const visit = (mod: ModDef, path: string[]) => {
		if (state.get(mod.id) === 'done') return
		if (state.get(mod.id) === 'visiting') fail(`Mods require each other in a circle: ${[...path, mod.id].join(' → ')}`)
		state.set(mod.id, 'visiting')
		for (const requirement of mod.requires ?? []) {
			const needed = byId.get(requirement.split('@')[0])
			if (needed) visit(needed, [...path, mod.id])
		}
		state.set(mod.id, 'done')
		ordered.push(mod)
	}
	for (const mod of mods) visit(mod, [])
	return ordered
}

/** For each mod, every mod it requires, directly or through others */
function closure(mods: ModDef[]): Map<string, Set<string>> {
	const all = new Map<string, Set<string>>()
	// in order, so whatever a mod requires has its set already
	for (const mod of mods) {
		const set = new Set<string>()
		for (const requirement of mod.requires ?? []) {
			const id = requirement.split('@')[0]
			set.add(id)
			for (const further of all.get(id) ?? []) set.add(further)
		}
		all.set(mod.id, set)
	}
	return all
}

function version(text: string, what: string): number[] {
	const parts = text.split('.').map(Number)
	if (parts.length < 1 || parts.length > 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) fail(`${what} is not a version: "${text}"`)
	while (parts.length < 3) parts.push(0)
	return parts
}

/**
 * Whether a version is in a range: `1.2.3` exactly, or `^1.2` for 1.2 and later of major version 1
 *
 * @beta
 */
export function satisfies(have: string, range: string): boolean {
	const caret = range.startsWith('^')
	const want = version(caret ? range.slice(1) : range, `the range "${range}"`)
	const is = version(have, `the version "${have}"`)
	if (!caret) return is.every((part, i) => part === want[i])
	if (is[0] !== want[0]) return false
	for (let i = 1; i < 3; i++) if (is[i] !== want[i]) return is[i] > want[i]
	return true
}

function fail(message: string): never {
	throw new ModError(message)
}

/**
 * What identifies a game exactly: its definitions, the source of its code, and its mods. Two worlds made from games
 * with the same hash play by the same rules: what a lobby, a save and a replay check
 *
 * @internal
 */
export function gameHash(game: Rules, options: { code?: boolean } = {}): string {
	const code = options.code ?? true
	const text = JSON.stringify(game, function (this: unknown, key, value) {
		// what only a server runs, around the games: not the game itself, and not on a player's side
		if (key === 'server') return undefined
		// a component's number is the process's, given in the order its modules defined components (a server's entry
		// defines more of the engine's before the game's than a player's page does): its id is what the game is (bug 18)
		if (key === 'slot' && isComponent(this)) return undefined
		// the maps it ships: what a map is is the map's hash, not the game's (S36)
		if (key === 'maps' && value === game.maps) return undefined
		// without the code: that a function is there, not how a build happens to print it
		if (typeof value === 'function') return code ? `fn:${value.toString()}` : 'fn'
		if (typeof value === 'number' && !Number.isFinite(value)) return String(value)
		return value
	})
	// FNV-1a, twice over with different starts, for 64 bits: enough to tell versions apart, not a secret
	let a = 0x811c9dc5
	let b = 0x01000193 ^ 0x5bd1e995
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i)
		a = Math.imul(a ^ c, 0x01000193)
		b = Math.imul(b ^ c, 0x5bd1e995)
	}
	return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/** Whether an object is a component (`defineComponent`): an id, its number, and every field a component has, in its shape */
const isComponent = (value: unknown): boolean => {
	const part = value as { id?: unknown; slot?: unknown } | null
	return typeof part?.id === 'string' && typeof part.slot === 'number' && 'replicate' in part && 'snapshot' in part && 'refs' in part
}
