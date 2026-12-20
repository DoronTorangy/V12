/*
 * One root object a game is made of (E2E plan AP4): `createGame({ id, name })` gives a `Game` that everything of the
 * game is registered on (its units, abilities, systems, hooks, listeners, missions, maps and its view, fetched as it is
 * needed), and that every host takes (`testWorld`, `startServer`, `mapMode`; the client's `launch`, `startApp`,
 * `appScenes`; the editor's `openEditor`). What it makes is the module underneath (`toRules()`), the full API there as
 * before: a host that is given a `Rules` plays that the same.
 */
import type { AbilityDef, BuffDef, ItemDef, ResourceDef, StatDef, UnitTypeDef, UpgradeDef } from './defs'
import type { AreaDef } from './areas'
import type { BrainDef } from './ai/brain'
import type { CellLayerDef } from './cellLayers'
import type { CommandDef } from './commands'
import { type Component, type ComponentOptions, defineComponent } from './components'
import type { EffectType } from './abilities/effects'
import { defineListener, type EventKey } from './events'
import type { FormationDef } from './formation'
import type { Rules } from './game'
import type { GameFileDef } from './gameFiles'
import type { GamePack } from './packs/pack'
import type { HookDef, HookHandler, HookKey, HookName } from './hooks'
import type { HotContext } from './hotReload'
import { hotRules, onNewGameVersion, replaceIn } from './hotReload'
import type { GameMap } from './map'
import type { ObjectiveDef } from './objectives'
import type { PlayerId } from './entity'
import type { PrefabDef } from './prefabs'
import type { RaceDef } from './races'
import type { OrderBehavior, SystemDef } from './registry'
import type { RuleSettingsInit } from './rules'
import type { RulesProblem } from './rulesCheck'
import { defineSequence, type SequenceDef, type Step } from './sequences'
import type { Targeting } from './targeting'
import type { TileDef } from './tiles'
import { defineTimer, type TimerDef, type TimerInfo } from './timers'
import type { TunableDef } from './tunables'
import type { World } from './world'

/**
 * What a game's start is told (`Game.onStart`): the map its world was made from, the player at the screen (in a page),
 * the lobby's settings (on a server), and whether the world is new (`fresh`) or loaded from a save, which has
 * everything a start gives already. Each host says what it knows; the rest is left out
 *
 * @public
 */
export interface GameStartContext {
	/** The map the world was made from; none for a world made in code */
	map?: GameMap
	/** The player at the screen, in a page */
	player?: PlayerId
	/** What the lobby set, on a server */
	settings?: Record<string, string>
	/** Whether the world is new: false for one loaded from a save. True when left out */
	fresh?: boolean
}

/**
 * What a game does once a world is made, before anyone plays (`Game.onStart`, a mission's `onStart`): computer
 * players seated, a mission given, the first wave sent
 *
 * @public
 */
export type GameStart = (world: World, context: GameStartContext) => void | Promise<void>

/**
 * A game's maps by name (`Game.maps`): each the map, or what fetches it as it is first asked for (`mapsFrom` of a lazy
 * glob), so that a page carries none of a map it does not open
 *
 * @public
 */
export type GameMaps = Readonly<Record<string, GameMap | (() => Promise<GameMap>)>>

/**
 * What a game is made with (`createGame`): its id and name, and any field of the module underneath (`Rules`) said at
 * once: a whole `Rules` is a game too (`createGame(rules)`). What is registered on the game after comes after what is
 * given here
 *
 * @public
 */
export interface GameInit extends Partial<Rules> {
	/** The game's id, which a save, a map (`GameMap.game`) and a server know it by */
	id: string
	/** What the player sees the game called */
	name: string
	/**
	 * Packs of content to play it with in a page, by URL (`'/packs/gnomes/pack.json'`): fetched as a game of it is got
	 * ready, before its world is made, and composed in this order (the client's `mergePacks`). A server plays its own
	 * (`readPacks`). None when left out
	 */
	contentPacks?: readonly string[]
	/**
	 * What is done, as its view is fetched in a page, about a view that names what the rules do not have (the client's
	 * `checkGame`): a warning for each when left out, an error with all of them (`'throw'`), or nothing (`false`)
	 */
	checkView?: 'warn' | 'throw' | false
}

/**
 * Where a listener or a hook's handler registered on a game or a mission goes by: an id of its own, in the place of the
 * one made for it (`<game>.on.<event>.<n>`, `<game>.<mission>.before.<hook>.<n>`), and a priority for a hook (lower
 * runs first: `before` is -1 and `after` 1 when left out, the engine's own handlers 0)
 *
 * @public
 */
export interface HandlerOptions {
	/** Its id, under the game's (or the mission's): `'gate'` is `<game>.gate`. Made for it when left out */
	id?: string
	/** A hook handler's priority: lower runs first. -1 for `before`, 1 for `after` when left out */
	priority?: number
}

/**
 * What a mission registers its parts with (`Game.mission`): each part's id is made of the game's, the mission's and its
 * own (`'raze'` in the mission `homecoming` of `my-game` is `my-game.homecoming.raze`), and the parts go into the game's
 * rules, so that a save finds them by those ids. Its `onStart` runs where the world's map is one it `plays`, or as it is
 * `start`ed
 *
 * @public
 */
export interface Mission {
	/** Its id, the game's and its own: `my-game.homecoming` */
	readonly id: string
	/** The id of a part of it, by its own name: `my-game.homecoming.raze` for `'raze'` */
	idOf(name: string): string
	/** An objective of the mission (`defineObjective`), its id made of the mission's */
	objective(def: ObjectiveDef): ObjectiveDef
	/** A sequence of steps of the mission (`defineSequence`), its id made of the mission's, listed in the rules */
	sequence<D = undefined>(def: { id: string; steps: (Step<D> | readonly Step<D>[])[] }): SequenceDef<D>
	/** A timer of the mission (`defineTimer`), its id made of the mission's, listed in the rules */
	timer<T = undefined>(def: { id: string; run: (world: World, data: T, timer: TimerInfo) => void }): TimerDef<T>
	/** State the mission keeps (`defineComponent`), its id made of the mission's, listed in the rules */
	component<T, S = T>(def: { id: string } & ComponentOptions<T, S>): Component<T, S>
	/** A part of the map the mission watches (`AreaDef`), its id made of the mission's, listed in the rules */
	area(def: AreaDef): AreaDef
	/** How the mission reacts to an event: a listener of the rules (`defineListener`), its id under the mission's */
	on<T>(event: EventKey<T>, run: (world: World, payload: T) => void, options?: HandlerOptions): Mission
	/** A handler of a hook that runs before the engine's own (priority -1), its id under the mission's */
	before<K extends HookName>(hook: K, run: HookHandler<K>, options?: HandlerOptions): Mission
	/** A handler of a game's own hook (`HookKey`) that runs before the rest, its id under the mission's */
	before<T>(hook: HookKey<T>, run: (world: World, event: T) => void, options?: HandlerOptions): Mission
	/** A handler of a hook that runs after the engine's own (priority 1), its id under the mission's */
	after<K extends HookName>(hook: K, run: HookHandler<K>, options?: HandlerOptions): Mission
	/** A handler of a game's own hook (`HookKey`) that runs after the rest, its id under the mission's */
	after<T>(hook: HookKey<T>, run: (world: World, event: T) => void, options?: HandlerOptions): Mission
	/** What the mission does as a world of it starts: its objectives given, its sequences started (`fresh` says whether to) */
	onStart(run: GameStart): Mission
	/** The maps it is played on, by their name (`GameMap.name`) or their name in `Game.maps`: a world made from one starts it */
	plays(...maps: string[]): Mission
	/** Starts it on a world: its `onStart` in the order given. What a campaign's scene calls, knowing whether the world is new */
	start(world: World, context?: GameStartContext): void | Promise<void>
}

/**
 * A game: one object everything of it is registered on, which every host takes (`createGame`). Its rules are made
 * from what it holds (`toRules()`, the module underneath that a server, a test and a worker run); its view is fetched as
 * a page first needs it (`view(() => import('./view'))`, `toView()`), so that the rules are read where nothing draws
 * (a server, a test) without the client. Each method that registers a definition gives it back
 *
 *     export const game = createGame({ id: 'td', name: 'Tower defense' })
 *     export const archer = game.unit({ id: 'archer', name: 'Archer', kind: 'unit', stats: { health: 200 } })
 *     game.on(entityDied, (world, { entity }) => { … })
 *     game.onStart((world, { map }) => { … })
 *     game.maps(mapsFrom(import.meta.glob('./maps/*.vgmap.json', { import: 'default' })))
 *     game.view(() => import('./view'))
 *
 * @public
 */
export interface Game<V = unknown> {
	/** The game's id (`Rules.id`): what a save, a map, a replay and a server call it by */
	readonly id: string
	/** What the player sees the game called (`Rules.name`) */
	readonly name: string
	/** Packs of content to play it with in a page, by URL (`GameInit.contentPacks`) */
	readonly contentPacks: readonly string[]
	/** What a page does about a view that does not fit the rules as it fetches it (`GameInit.checkView`) */
	readonly checkView: 'warn' | 'throw' | false
	/** Whether a view was given (`view`): a game without one has rules alone, for a server or a test */
	readonly hasView: boolean
	/** A unit type (`UnitTypeDef`), building or resource alike */
	unit<T extends UnitTypeDef>(def: T): T
	/** An ability (`AbilityDef`) */
	ability<T extends AbilityDef>(def: T): T
	/** A buff (`BuffDef`) */
	buff<T extends BuffDef>(def: T): T
	/** An item (`ItemDef`) */
	item<T extends ItemDef>(def: T): T
	/** An upgrade (`UpgradeDef`) */
	upgrade<T extends UpgradeDef>(def: T): T
	/** A side players can play (`RaceDef`) */
	race<T extends RaceDef>(def: T): T
	/** What players have amounts of and pay with (`ResourceDef`) */
	resource<T extends ResourceDef>(def: T): T
	/** A stat of the game's own (`StatDef`) */
	stat<T extends StatDef>(def: T): T
	/** A system of the game's own (`SystemDef`): after the core ones unless it says a phase; one named as a core one takes its place */
	system<T extends SystemDef>(def: T): T
	/** An order type (`OrderBehavior`), or one in the place of a core one of its type */
	order<T extends OrderBehavior>(def: T): T
	/** State of its own (`defineComponent`), listed so that a world, a save and a snapshot find it */
	component<T extends Component<any, any>>(component: T): T
	/** A command of its own (`defineCommand`), or one in the place of a core one */
	command<T extends CommandDef>(def: T): T
	/** An event of its own (`defineEvent`), listed so that a world finds it */
	event<T extends EventKey<any>>(key: T): T
	/** A part of the map the rules watch (`AreaDef`) */
	area<T extends AreaDef>(def: T): T
	/** A group of things spawned as one (`definePrefab`) */
	prefab<T extends PrefabDef>(def: T): T
	/** Something set to go off later (`defineTimer`) */
	timer<T extends TimerDef<any>>(def: T): T
	/** A script of steps (`defineSequence`) */
	sequence<T extends SequenceDef<any>>(def: T): T
	/** A file of its own data its rules read (`defineGameFile`) */
	file<T extends GameFileDef<any>>(def: T): T
	/** A brain of its computer players (`defineBrain`): the first given is what a seat that names none gets */
	brain<T extends BrainDef>(def: T): T
	/** What the ground can be painted with (`TileDef`), in order */
	tile<T extends TileDef>(def: T): T
	/** A type of effect of its own (`defineEffect`), or one in the place of the engine's of its type */
	effect<T extends EffectType>(def: T): T
	/** A way of aiming of its own (`defineTargeting`) */
	targeting<T extends Targeting>(def: T): T
	/** A formation of its own (`FormationDef`) */
	formation<T extends FormationDef>(def: T): T
	/** A number of its rules to tune while it plays (`defineTunable`) */
	tunable<T extends TunableDef>(def: T): T
	/** A layer of cells of its own (`CellLayerDef`) */
	cellLayer<T extends CellLayerDef>(def: T): T
	/** A part of the rules it opts into (`GamePack`: `heroesPack()`), before its own */
	pack(pack: GamePack): Game<V>
	/** Its numbers that are not about any one unit (`RuleSettingsInit`), laid over what was said before, group by group */
	settings(settings: RuleSettingsInit): Game<V>
	/** How the game reacts to an event, the engine's or its own: a listener (`defineListener`), its id made for it */
	on<T>(event: EventKey<T>, run: (world: World, payload: T) => void, options?: HandlerOptions): Game<V>
	/** A handler of a hook that runs before the engine's own (priority -1): one that may say no (`event.cancel()`) */
	before<K extends HookName>(hook: K, run: HookHandler<K>, options?: HandlerOptions): Game<V>
	/** A handler of a game's own hook (`HookKey`) that runs before the rest */
	before<T>(hook: HookKey<T>, run: (world: World, event: T) => void, options?: HandlerOptions): Game<V>
	/** A handler of a hook that runs after the engine's own (priority 1): one that reads or changes what they made of it */
	after<K extends HookName>(hook: K, run: HookHandler<K>, options?: HandlerOptions): Game<V>
	/** A handler of a game's own hook (`HookKey`) that runs after the rest */
	after<T>(hook: HookKey<T>, run: (world: World, event: T) => void, options?: HandlerOptions): Game<V>
	/** What the game does once a world is made, before anyone plays; each given runs, in order, before a mission's */
	onStart(run: GameStart): Game<V>
	/** A mission: its parts registered through `setup` with ids made of the game's and the mission's (`Mission`) */
	mission(id: string, setup: (mission: Mission) => void): Mission
	/** Its maps by name, laid over those given before; the first is the one a game is on when nothing says which */
	maps(maps: GameMaps): Game<V>
	/**
	 * Its view (how it looks and sounds: the client's `GameView`), or what fetches it as a page first needs it:
	 * `() => import('./view')` (a module whose `view` or `default` is the view). Given so, nothing of the client is part
	 * of what imports the game, which a server and a test do
	 */
	view(view: V | (() => Promise<unknown>)): Game<V>
	/**
	 * What does not fit: the rules against themselves (`checkRules`), ids given twice among what was registered (one
	 * takes the other's place unseen), and each map (fetched where it is lazy) against the rules: a type it places that
	 * no unit type is, a map of another game. A save or a map naming an id that nothing registered is what this finds
	 * before it is played
	 */
	check(): Promise<RulesProblem[]>
	/**
	 * The module underneath (`Rules`): what the hosts run. The same object each time; what is registered after it was
	 * made is put into it in place
	 */
	toRules(): Rules
	/** The view, fetched the first time it is asked for. Throws when none was given */
	toView(): Promise<V>
	/** Its start: the `onStart`s given, then the mission whose map the world was made from. None when it has neither */
	toStart(): GameStart | undefined
	/** Its maps by name, as given (`maps`) */
	toMaps(): GameMaps
	/** A map of it by name (the first when left out), fetched where it is lazy, as a copy: a game changes nothing of the next one's */
	loadMap(name?: string): Promise<GameMap>
}

/** What marks a game made by `createGame` */
const GAME = Symbol.for('@v12-engine/engine/game')

/**
 * Whether something is a game made by `createGame`, rather than the module underneath (`Rules`)
 *
 * @public
 */
export function isGame(value: unknown): value is Game<unknown> {
	return !!value && typeof value === 'object' && (value as Record<symbol, unknown>)[GAME] === true
}

/**
 * The module underneath what a host is given: a game's (`toRules()`), or the module itself
 *
 * @beta
 */
export function rulesOf(game: Game<unknown> | Rules): Rules {
	return isGame(game) ? game.toRules() : game
}

/**
 * The start of what a host is given, where it says none of its own: a game's (`toStart()`); a module has none
 *
 * @beta
 */
export function startOf(game: Game<unknown> | Rules): GameStart | undefined {
	return isGame(game) ? game.toStart() : undefined
}

/** The fields of a module that are lists a game registers into, by the method that does */
const LISTS = {
	unit: 'units',
	ability: 'abilities',
	buff: 'buffs',
	item: 'items',
	upgrade: 'upgrades',
	race: 'races',
	resource: 'resources',
	stat: 'stats',
	system: 'systems',
	order: 'orders',
	component: 'components',
	command: 'commands',
	event: 'events',
	area: 'areas',
	prefab: 'prefabs',
	timer: 'timers',
	sequence: 'sequences',
	file: 'files',
	brain: 'brains',
	tile: 'tiles',
	effect: 'effects',
	targeting: 'targetings',
	formation: 'formations',
	tunable: 'tunables',
	cellLayer: 'cellLayers',
	pack: 'packs',
	hook: 'hooks',
	listener: 'listeners'
} as const satisfies Record<string, keyof Rules>

type ListField = (typeof LISTS)[keyof typeof LISTS]

/**
 * Runs each in order, each after the one before has settled: at once, as long as none gives a promise (a start that is
 * plain code is over when it returns, as a host that does not wait for it expects)
 */
function inOrder(runs: readonly (() => void | Promise<void>)[]): void | Promise<void> {
	let next = 0
	const go = (): void | Promise<void> => {
		while (next < runs.length) {
			const made = runs[next++]()
			if (made && typeof (made as Promise<void>).then === 'function') return (made as Promise<void>).then(go)
		}
	}
	return go()
}

/** The same name, written otherwise: `Home stead`, `homestead` and `home-stead` are one */
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * Makes a game: one object its units, abilities, systems, hooks and listeners, missions, maps and view are registered
 * on, which every host takes (`Game`). `init` is its id and name, and any field of the module underneath said at once:
 * `createGame(rules)` makes a game of a module written whole
 *
 * @public
 */
export function createGame<V = unknown>(init: GameInit): Game<V> {
	const { contentPacks = [], checkView = 'warn', id, name } = init
	if (!id) throw new Error('createGame: a game needs an id')
	const added = new Map<ListField, unknown[]>()
	/** The settings given by `settings()`, laid over the module's own as the rules are made */
	let settings: Record<string, unknown> = {}
	const starts: GameStart[] = []
	const missions: Array<{ mission: Mission; maps: string[] }> = []
	let maps: Record<string, GameMap | (() => Promise<GameMap>)> = {}
	let viewGiven: V | (() => Promise<unknown>) | undefined
	let hasView = false
	let viewFetched: Promise<V> | undefined
	let built: Rules | undefined
	let stale = false
	/** The name in `maps` of each map read, by its own name (`GameMap.name`) */
	const keyOfName = new Map<string, string>()
	/**
	 * The maps given as loaders (`LazyMaps`) that have been fetched: among the game's maps (`Rules.maps`) from then on, so
	 * that a save or a server's welcome of a game on one keeps only what changed of its ground, as of a map given whole
	 */
	const fetched: GameMap[] = []
	/** How many handlers each id made for one has been given, so that each is its own */
	const counts = new Map<string, number>()

	const add = <T>(field: ListField, def: T): T => {
		const list = added.get(field) ?? []
		list.push(def)
		added.set(field, list)
		stale = true
		return def
	}
	/** An id made for a handler that was given none: `<under>.<what>.<name>.<n>` */
	const madeId = (under: string, what: string, name: string) => {
		const key = `${under}.${what}.${name}`
		const n = (counts.get(key) ?? 0) + 1
		counts.set(key, n)
		return n === 1 ? key : `${key}.${n}`
	}
	const hookName = (hook: unknown) => (typeof hook === 'string' ? hook : (hook as { id: string }).id)
	const listen = (under: string, event: EventKey<any>, run: (world: World, payload: any) => void, options?: HandlerOptions) =>
		add('listeners', defineListener({ id: options?.id ? `${under}.${options.id}` : madeId(under, 'on', String(event.id)), event, run }))
	const hook = (under: string, when: 'before' | 'after', name: unknown, run: (world: World, event: any) => void, options?: HandlerOptions) =>
		add<HookDef>('hooks', {
			hook: name as HookDef['hook'],
			id: options?.id ? `${under}.${options.id}` : madeId(under, when, hookName(name)),
			priority: options?.priority ?? (when === 'before' ? -1 : 1),
			run
		})

	/**
	 * The module, made of what it was given and what was registered since. What it was given is read as it is now: a
	 * module given whole and taken anew in place while it runs (`hotRules` on it, hot reload) is in the next one made
	 */
	const build = (): Rules => {
		const { contentPacks: _packs, checkView: _check, ...given } = init
		const rules: Rules = { ...given, units: [...(given.units ?? [])] } as Rules
		const into = rules as unknown as Record<string, unknown[] | undefined>
		for (const [field, list] of added) into[field] = [...(into[field] ?? []), ...list]
		if (Object.keys(settings).length) {
			const merged: Record<string, unknown> = { ...given.settings }
			for (const [key, value] of Object.entries(settings)) {
				const was = merged[key]
				merged[key] = was && value && typeof was === 'object' && typeof value === 'object' && !Array.isArray(value) ? { ...was, ...value } : value
			}
			rules.settings = merged as RuleSettingsInit
		}
		const loaded = [...Object.values(maps).filter((map): map is GameMap => typeof map !== 'function'), ...fetched]
		if (!given.maps && loaded.length) rules.maps = loaded
		return rules
	}

	const game: Game<V> & { [GAME]: true } = {
		[GAME]: true,
		id,
		name,
		contentPacks: [...contentPacks],
		checkView,
		get hasView() {
			return hasView
		},
		unit: (def) => add('units', def),
		ability: (def) => add('abilities', def),
		buff: (def) => add('buffs', def),
		item: (def) => add('items', def),
		upgrade: (def) => add('upgrades', def),
		race: (def) => add('races', def),
		resource: (def) => add('resources', def),
		stat: (def) => add('stats', def),
		system: (def) => add('systems', def),
		order: (def) => add('orders', def),
		component: (component) => add('components', component),
		command: (def) => add('commands', def),
		event: (key) => add('events', key),
		area: (def) => add('areas', def),
		prefab: (def) => add('prefabs', def),
		timer: (def) => add('timers', def),
		sequence: (def) => add('sequences', def),
		file: (def) => add('files', def),
		brain: (def) => add('brains', def),
		tile: (def) => add('tiles', def),
		effect: (def) => add('effects', def),
		targeting: (def) => add('targetings', def),
		formation: (def) => add('formations', def),
		tunable: (def) => add('tunables', def),
		cellLayer: (def) => add('cellLayers', def),
		pack(pack) {
			add('packs', pack)
			return game
		},
		settings(more) {
			const next: Record<string, unknown> = { ...settings }
			for (const [key, value] of Object.entries(more)) {
				const was = next[key]
				next[key] = was && value && typeof was === 'object' && typeof value === 'object' && !Array.isArray(value) ? { ...was, ...value } : value
			}
			settings = next
			stale = true
			return game
		},
		on(event, run, options) {
			listen(id, event, run, options)
			return game
		},
		before(name: unknown, run: (world: World, event: any) => void, options?: HandlerOptions) {
			hook(id, 'before', name, run, options)
			return game
		},
		after(name: unknown, run: (world: World, event: any) => void, options?: HandlerOptions) {
			hook(id, 'after', name, run, options)
			return game
		},
		onStart(run) {
			starts.push(run)
			return game
		},
		mission(missionId, setup) {
			const prefix = `${id}.${missionId}`
			if (missions.some((each) => each.mission.id === prefix)) throw new Error(`createGame: the mission "${missionId}" is given twice`)
			const idOf = (name: string) => `${prefix}.${name}`
			const own: GameStart[] = []
			const plays: string[] = []
			const mission: Mission = {
				id: prefix,
				idOf,
				objective: (def) => ({ ...def, id: idOf(def.id) }),
				sequence: (def) => add('sequences', defineSequence({ ...def, id: idOf(def.id) })),
				timer: (def) => add('timers', defineTimer({ ...def, id: idOf(def.id) })),
				component: (def) => add('components', defineComponent({ ...def, id: idOf(def.id) })),
				area: (def) => add('areas', { ...def, id: idOf(def.id) }),
				on(event, run, options) {
					listen(prefix, event, run, options)
					return mission
				},
				before(name: unknown, run: (world: World, event: any) => void, options?: HandlerOptions) {
					hook(prefix, 'before', name, run, options)
					return mission
				},
				after(name: unknown, run: (world: World, event: any) => void, options?: HandlerOptions) {
					hook(prefix, 'after', name, run, options)
					return mission
				},
				onStart(run) {
					own.push(run)
					return mission
				},
				plays(...names) {
					plays.push(...names)
					return mission
				},
				start: (world, context = {}) => inOrder(own.map((run) => () => run(world, { fresh: true, ...context })))
			}
			setup(mission)
			missions.push({ mission, maps: plays })
			return mission
		},
		maps(more) {
			const wrapped: Record<string, GameMap | (() => Promise<GameMap>)> = {}
			for (const [key, map] of Object.entries(more)) {
				if (typeof map !== 'function') {
					keyOfName.set(map.name, key)
					wrapped[key] = map
				} else
					// a map fetched is known by its name from then on, for the start to find its mission by
					wrapped[key] = () =>
						map().then((read) => {
							keyOfName.set(read.name, key)
							if (!fetched.some((other) => other.name === read.name)) {
								fetched.push(read)
								// the rules made already (what the hosts hold) know it in place, as the next made will
								if (built && !init.maps) built.maps = [...(built.maps ?? []), read]
							}
							return read
						})
			}
			maps = { ...maps, ...wrapped }
			stale = true
			return game
		},
		view(view) {
			viewGiven = view
			hasView = true
			viewFetched = undefined
			return game
		},
		async check() {
			const rules = game.toRules()
			// (the checks fetched as they are asked for: a page that imports the game carries none of them)
			const { checkRules } = await import('./rulesCheck')
			const problems: RulesProblem[] = [...checkRules(rules)]
			// what was registered twice: the second takes the first's place, and nothing says so
			for (const [field, list] of added) {
				const seen = new Set<string>()
				for (const def of list) {
					const id = (def as { id?: unknown; type?: unknown }).id ?? (def as { type?: unknown }).type
					if (typeof id !== 'string') continue
					if (seen.has(id)) problems.push({ level: 'error', where: field, id, message: `${field} has "${id}" twice: the second takes the first's place` })
					seen.add(id)
				}
			}
			const units = new Set(rules.units.map((unit) => unit.id))
			for (const name of Object.keys(maps)) {
				let map: GameMap
				try {
					map = await game.loadMap(name)
				} catch (error) {
					problems.push({ level: 'error', where: `maps.${name}`, id: name, message: `The map "${name}" could not be read: ${String(error)}` })
					continue
				}
				if (map.game !== undefined && map.game !== rules.id)
					problems.push({ level: 'warning', where: `maps.${name}`, id: map.game, message: `The map "${name}" says it is of the game "${map.game}", not "${rules.id}"` })
				const told = new Set<string>()
				for (const object of map.objects) {
					if (units.has(object.type) || told.has(object.type)) continue
					told.add(object.type)
					problems.push({
						level: 'error',
						where: `maps.${name}.objects`,
						id: object.type,
						message: `The map "${name}" places a "${object.type}", which no unit type of the game is`
					})
				}
			}
			return problems
		},
		toRules() {
			if (!built) {
				built = build()
				// the module it was given taken anew in place (hot reload, `hotRules`): the rules the hosts hold take it too
				onNewGameVersion((current) => {
					if (current === init && built) hotRules(undefined, built, build())
				})
			} else if (stale) replaceIn(built, build())
			stale = false
			return built
		},
		toView() {
			if (!hasView) return Promise.reject(new Error(`The game "${id}" has no view: give it one with game.view(…)`))
			if (!viewFetched) {
				const view = viewGiven
				const fetched =
					typeof view === 'function'
						? (view as () => Promise<unknown>)().then((module) => {
								const read = module as { view?: unknown; default?: unknown } | null
								if (read && typeof read === 'object' && read.view && typeof read.view === 'object') return read.view as V
								if (read && typeof read === 'object' && 'default' in read) return read.default as V
								return module as V
							})
						: Promise.resolve(view as V)
				viewFetched = fetched
				// a fetch that failed is tried again the next time it is asked for
				fetched.catch(() => {
					if (viewFetched === fetched) viewFetched = undefined
				})
			}
			return viewFetched
		},
		toStart() {
			if (!starts.length && !missions.length) return undefined
			return (world, context) => {
				const { map } = context
				const key = map && keyOfName.get(map.name)
				const played = map
					? missions.filter(({ maps: plays }) => plays.some((name) => sameName(name, map.name) || (key !== undefined && sameName(name, key))))
					: []
				return inOrder([...starts.map((run) => () => run(world, context)), ...played.map(({ mission }) => () => mission.start(world, context))])
			}
		},
		toMaps: () => maps,
		async loadMap(name) {
			const names = Object.keys(maps)
			const asked = name ?? names[0]
			if (asked === undefined) throw new Error(`The game "${id}" has no maps: give it some with game.maps(…)`)
			const map = maps[asked]
			if (!map) throw new Error(`The game "${id}" has no map "${asked}": its maps are ${names.join(', ')}`)
			return structuredClone(typeof map === 'function' ? await map() : map)
		}
	}
	return game
}

/**
 * A game's module's new version, taken while it runs (hot reload), as `hotRules` takes a module's: at the end of the
 * module that makes the game, the call to Vite written out as it is (Vite finds a module that takes its own new
 * versions by it):
 *
 *     if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))
 *
 * The rules the hosts were given are made the new version's in place (`hotRules`); the view, a module of its own, takes
 * its own (the client's `hotView`). What does not go loads the page again
 *
 * @public
 */
export function hotGame(hot: HotContext | undefined, current: Game<unknown>, next: unknown): void {
	if (!isGame(next)) return hot?.invalidate(`${current.id}: its module does not give the game as it did`)
	hotRules(hot, current.toRules(), next.toRules())
}
