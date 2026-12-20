import type { AdvanceState, AlongPath, AttackGroundState, AttackState, FollowState, HoldState, PatrolState } from './orders/basic'
import type { GameFileDef } from './gameFiles'
import type { ReplicatedEvent, SnapshotField } from './replication'
import { DATA_KINDS, type DataDefs, type DataKind } from './gameData'
import { Definitions } from './definitions'
import type { BuildState, RepairState, WorkState } from './orders/build'
import type { CastState } from './orders/cast'
import type { HarvestState } from './orders/harvest'
import type { ItemOrderState } from './orders/items'
import type { BoardState, LoadState, UnloadState } from './transport'
import type { RaceDef } from './races'
import type { Logger } from './log'
import type { Component } from './components'
import { engineEventById, type EventKey, isGameEvent } from './events'
import type { EffectHandler, EffectType } from './abilities/effects'
import type { Targeting } from './targeting'
import type { CommandDef } from './commands'
import {
	type AbilityDef,
	type BuffDef,
	CORE_STAT_KEYS,
	type DayCycle,
	type ItemDef,
	noStats,
	type ResourceDef,
	type ResourceId,
	type StatDef,
	type Stats,
	type TagDef,
	type UnitTypeDef,
	type UpgradeDef,
	type UpkeepTier
} from './defs'
import type { Entity, EntityId, Order, PlayerId } from './entity'
import type { Vec2 } from './math'
import type { StatField } from './stats'
import type { FormationDef } from './formation'
import type { AssembledGame, Rules } from './game'
import { gameHash } from './mods'
import { defaultSettings, type RuleSettings } from './rules'
import type { TileDef } from './tiles'
import type { PrefabDef } from './prefabs'
import type { TunableDef } from './tunables'
import type { World } from './world'
import type { CellLayerDef } from './cellLayers'
import type { ResolvedScore } from './score'

/**
 * Where an order stands after an update: still `running`, `done`, or `failed`
 *
 * @beta
 */
export type OrderStatus = 'running' | 'done' | 'failed'

/**
 * What an order can be given, every order's field in one: for what reads an order of any type (the queue, a save, a
 * screen's waypoints). An order of a type is given its own of them (`OrderInits`)
 *
 * @beta
 */
export interface OrderParams {
	/** The entity an order is aimed at: to attack, follow, harvest from, repair, board or load */
	target?: EntityId
	/** The point an order is aimed at, in world coordinates */
	point?: Vec2
	/** Type to build, for build orders */
	unitType?: string
	/** Ability to use, for cast orders */
	ability?: string
	/** For an ability aimed along two points (`vector`): the second, the way it goes from `point` */
	to?: Vec2
	/** An item: the one to use, drop or hand over by its place in the inventory, or the one on the ground to pick up */
	item?: number
	/** Direction to face at the end. Commands fill this in with the direction of travel */
	facing?: number
	/**
	 * For a move: the group goes at the pace of its slowest (campaign plan GP1), so that it arrives together. The
	 * command works the pace out (`speedCap`)
	 */
	together?: boolean
	/** For a move: the fastest it goes, set by the command for a group that goes `together`: the slowest one's speed */
	speedCap?: number
	/**
	 * For a move: a unit it keeps facing all the way, rather than the way it walks: backing off from a foe, circling
	 * it, giving ground shield up. Where that one is gone or hidden it turns the way it walks again
	 */
	faces?: EntityId
	/** A path of the map, by its name (`MapPath`): for the orders that go along one (`followPath`, `attackPath`) */
	path?: string
	/**
	 * Which way along `path`: to its first point or its last. Away from the end the unit is nearer to when left out: a
	 * minion back on its lane after a chase, past its middle, goes on the way it was going
	 */
	towards?: 'first' | 'last'
}

/**
 * What each order type is given (`Order.init`), by type (design review E14): the engine's, and a game's own added by
 * declaration merging, as `OrderStates` is:
 *
 * ```ts
 * declare module '@v12-engine/engine' {
 * 	interface OrderInits {
 * 		'mygame.dig': { point?: Vec2 }
 * 	}
 * }
 * ```
 *
 * Every field may be missing from what a command sends, which comes from a player: the behaviour's `accepts` checks
 * what it needs
 *
 * @beta
 */
export interface OrderInits {
	/** What a `move` order is given (`Order.init`): point, facing, target, together, speedCap and faces: where to, which way to face at the end, an entity to go to, group pace, a unit to keep facing on the way */
	move: Pick<OrderParams, 'point' | 'facing' | 'target' | 'together' | 'speedCap' | 'faces'>
	/** What a `hold` order is given (`Order.init`): facing: which way to face while holding */
	hold: Pick<OrderParams, 'facing'>
	/** What a `attack` order is given (`Order.init`): the target to attack and the facing to keep */
	attack: Pick<OrderParams, 'target' | 'facing'>
	/** What a `attackMove` order is given (`Order.init`): the point to advance to, fighting what it meets, and the facing at the end */
	attackMove: Pick<OrderParams, 'point' | 'facing'>
	/** What a `followPath` order is given (`Order.init`): the map path to follow by name and which end (`towards`) to go to */
	followPath: Pick<OrderParams, 'path' | 'towards'>
	/** What a `attackPath` order is given (`Order.init`): the map path to advance along, fighting, and which end (`towards`) to go to */
	attackPath: Pick<OrderParams, 'path' | 'towards'>
	/** What a `patrolPath` order is given (`Order.init`): the map path to patrol along and which end (`towards`) to start towards */
	patrolPath: Pick<OrderParams, 'path' | 'towards'>
	/** What a `patrol` order is given (`Order.init`): the point to patrol to and back from, and the facing */
	patrol: Pick<OrderParams, 'point' | 'facing'>
	/** What a `follow` order is given (`Order.init`): the entity to follow */
	follow: Pick<OrderParams, 'target'>
	/** What a `attackGround` order is given (`Order.init`): the point to attack and optionally an entity there */
	attackGround: Pick<OrderParams, 'point' | 'target'>
	/** What a `cast` order is given (`Order.init`): the ability, an item to use, the target, the point and the second point (`to`) of a vector ability */
	cast: Pick<OrderParams, 'ability' | 'item' | 'target' | 'point' | 'to'>
	/** What a `harvest` order is given (`Order.init`): the resource entity to gather from */
	harvest: Pick<OrderParams, 'target'>
	/** What a `return` order is given (`Order.init`): the hall to hand in at; the resource to go back to when left out */
	return: Pick<OrderParams, 'target'>
	/** What a `build` order is given (`Order.init`): the unit type to build, the point and the facing of the site */
	build: Pick<OrderParams, 'unitType' | 'point' | 'facing'>
	/** What a `construct` order is given (`Order.init`): the unfinished building to work on */
	construct: Pick<OrderParams, 'target'>
	/** What a `repair` order is given (`Order.init`): the building to repair */
	repair: Pick<OrderParams, 'target'>
	/** What a `pickUp` order is given (`Order.init`): the item on the ground to pick up (`target`) and the inventory slot */
	pickUp: Pick<OrderParams, 'target' | 'item'>
	/** What a `dropItem` order is given (`Order.init`): the inventory slot to drop, and the point or the unit to drop it at */
	dropItem: Pick<OrderParams, 'item' | 'point' | 'target'>
	/** What a `board` order is given (`Order.init`): the transport to board */
	board: Pick<OrderParams, 'target'>
	/** What a `load` order is given (`Order.init`): the unit for a transport to load */
	load: Pick<OrderParams, 'target'>
	/** What a `unload` order is given (`Order.init`): the point to unload the cargo at */
	unload: Pick<OrderParams, 'point'>
}

/**
 * What an order of a type is given: its `OrderInits` entry, every order's fields (`OrderParams`) for a type not in it
 *
 * @beta
 */
export type OrderInitOf<Type extends string> = Type extends keyof OrderInits ? OrderInits[Type] : OrderParams

/**
 * What a command asks a unit to do: the order's type and what it is given (`OrderInitOf`). Turned into an `Order` once
 * it is accepted
 *
 * @beta
 */
export type OrderInit<Type extends string = string> = {
	type: Type
	/**
	 * The formation units ordered to a point together take, by id (`FormationDef`): the engine's `rows`, `circle`,
	 * `square` or `none`, or a game's own. What the rules say (`RuleSettings.movement.formation`: `rows`) when left out
	 */
	formation?: string
} & OrderInitOf<Type>

/**
 * Logic behind an order type. Orders are the only way units act, which is what
 * makes queueing work for everything. Game modules can register their own.
 *
 * `State` is what it keeps in the order (`Order.state`), every field optional: the order starts with none of them.
 * `OrderStates` names each order type's, for `registry.order(type)` to hand back the behaviour typed
 *
 * @public
 */
export interface OrderBehavior<State extends object = Record<string, any>, Init extends object = OrderParams> {
	/** The order type this behaviour handles, the key of `registry.order` and of `Order.type` */
	type: string
	/** Units ordered to a point together are spread out in a formation instead of all walking to the same spot */
	formation?: boolean
	/** Whether the entity is able to carry out this order at all */
	accepts(world: World, entity: Entity, init: Init): boolean
	/** Called once when the order reaches the front of the queue */
	start?(world: World, entity: Entity, order: Order<State, Init>): void
	/** Runs each tick while the order is at the front; returns whether it is still running, done or failed. `dt` is the tick's seconds */
	update(world: World, entity: Entity, order: Order<State, Init>, dt: number): OrderStatus
	/** Called when the order finishes or is interrupted, to undo anything it left behind */
	end?(world: World, entity: Entity, order: Order<State, Init>): void
	/**
	 * Whether the unit is in the middle of it and cannot be called away (a cast past turning back): what was to come
	 * after is dropped, it is finished first (`interrupt`). Never, when left out
	 */
	committed?(order: Order<State, Init>): boolean
	/**
	 * Whether the unit stands waiting by a fight for a spot in it (an attack or an attack-move held up: `holdOff`): an
	 * ally on its way may ask it aside (`settings.movement.makesWay`). Never, when left out
	 */
	waiting?(order: Order<State, Init>): boolean
	/** Whether the unit keeps something up that being stunned breaks off (a channelled ability). Never, when left out */
	channelling?(order: Order<State, Init>): boolean
	/** Whether the unit has begun what it builds (its site is down): what it builds is counted as itself. Never, when left out */
	building?(order: Order<State, Init>): boolean
}

/**
 * A fact the engine asks of an order, its behaviour's to say (`OrderBehavior.committed`, `waiting`, `channelling`,
 * `building`)
 *
 * @beta
 */
export type OrderFact = 'committed' | 'waiting' | 'channelling' | 'building'

/**
 * What each order type keeps in its orders (`Order.state`), by type: the engine's, and a game's own added to it by
 * declaration merging, for `registry.order(type)` to say what its behaviour keeps:
 *
 * ```ts
 * declare module '@v12-engine/engine' {
 * 	interface OrderStates {
 * 		'mygame.dig': { dug?: number }
 * 	}
 * }
 * ```
 *
 * @beta
 */
export interface OrderStates {
	/** What a `move` order keeps in `Order.state` */
	move: NoState
	/** What a `hold` order keeps in `Order.state` */
	hold: HoldState
	/** What a `attack` order keeps in `Order.state` */
	attack: AttackState
	/** What a `attackMove` order keeps in `Order.state` */
	attackMove: AdvanceState
	/** What a `followPath` order keeps in `Order.state` */
	followPath: AlongPath
	/** What a `attackPath` order keeps in `Order.state` */
	attackPath: AlongPath & AdvanceState
	/** What a `patrol` order keeps in `Order.state` */
	patrol: PatrolState
	/** What a `follow` order keeps in `Order.state` */
	follow: FollowState
	/** What a `attackGround` order keeps in `Order.state` */
	attackGround: AttackGroundState
	/** What a `cast` order keeps in `Order.state` */
	cast: CastState
	/** What a `harvest` order keeps in `Order.state` */
	harvest: HarvestState
	/** What a `return` order keeps in `Order.state` */
	return: HarvestState
	/** What a `build` order keeps in `Order.state` */
	build: BuildState
	/** What a `construct` order keeps in `Order.state` */
	construct: WorkState
	/** What a `repair` order keeps in `Order.state` */
	repair: RepairState
	/** What a `pickUp` order keeps in `Order.state` */
	pickUp: ItemOrderState
	/** What a `dropItem` order keeps in `Order.state` */
	dropItem: ItemOrderState
	/** What a `board` order keeps in `Order.state` */
	board: BoardState
	/** What a `load` order keeps in `Order.state` */
	load: LoadState
	/** What a `unload` order keeps in `Order.state` */
	unload: UnloadState
}

/**
 * What an order that keeps nothing keeps
 *
 * @beta
 */
export type NoState = Record<string, never>

/**
 * What an order of a type keeps: its `OrderStates` entry, any plain data for a type not in it
 *
 * @beta
 */
export type OrderStateOf<Type extends string> = Type extends keyof OrderStates ? OrderStates[Type] : Record<string, any>

/**
 * The part of a tick a system runs in, see `PHASES` in the scheduler
 *
 * @beta
 */
export type SystemPhase = 'commands' | 'decide' | 'move' | 'resolve' | 'cleanup'

/**
 * Something that runs every tick, or every few: moves units, lands attacks, works out what each team sees.
 * When it runs is worked out once, from its phase, then from what it says it comes before and after.
 *
 * @public
 */
export interface System {
	/** Unique in a world. A game's system with the name of a core one takes its place */
	name: string
	/** `cleanup` when left out: after everything else in the tick */
	phase?: SystemPhase
	/** Names of systems in the same phase this one runs ahead of, or after */
	before?: string[]
	/** Names of systems in the same phase this one runs after */
	after?: string[]
	/** Runs once in so many ticks, for work that does not need doing every tick. Every tick when left out */
	every?: number
	/** With `every`, the tick in each round it runs at: systems with the same `every` and other offsets spread the work */
	offset?: number
	/**
	 * `dt` is the time since it last ran: the length of a tick, times `every`. Before `each`, for a system that has
	 * both. One of the two is needed
	 */
	update?(world: World, dt: number): void
	/**
	 * What `each` is run for (OB5): every unit (`'units'`, when left out, in `World.units`' order), what has a component,
	 * in the order of its id (`EntityIndex.ordered`: a system about a few, like the buildings that train, does not look
	 * at every unit and tree), or the units a test says yes to. The two orders differ for scenery woken into a unit
	 * (`Spawning.wake`), which `World.units` has last: moving a system from one to the other can change which of two
	 * equals goes first, unless it breaks ties by id
	 *
	 * @beta
	 */
	over?: SystemOver
	/**
	 * Run for each entity of `over`, in order, after `update`. The dead are not left out: a system that wants only the
	 * living says so
	 *
	 * @beta
	 */
	each?(world: World, entity: Entity, dt: number): void
	/**
	 * What it keeps in itself, for a save: plain data. For state that is easier kept in a system than in a component
	 * (`World.state`): a computer player's plans, a director's mood
	 */
	save?(world: World): unknown
	/** Takes back what `save` gave, in a world loaded from a save: when it is made, or added again (`addSystem`) */
	restore?(world: World, data: unknown): void
}

/**
 * What a system runs `each` for (`System.over`): every unit, what has a component, or the units a test says yes to
 *
 * @beta
 */
export type SystemOver = 'units' | Component<unknown, unknown> | ((entity: Entity, world: World) => boolean)

/**
 * A system, or what makes one for each world: for a system that keeps state of its own, which belongs to one game
 *
 * @public
 */
export type SystemDef = System | ((world: World) => System)

/**
 * What is thrown for a component or an event of its own that a game uses without listing it (`Rules.components`,
 * `Rules.events`): no world finds it by its id, so a save, a snapshot or the index would lose it
 *
 * @beta
 */
export class UnlistedError extends Error {
	constructor(
		/** What it is: a component or an event */
		readonly kind: 'component' | 'event',
		/** Its id */
		readonly id: string,
		/** The id of the game that used it */
		readonly game: string
	) {
		super(`The ${kind} "${id}" is used by the game "${game}" without being listed in it: add it to Rules.${kind}s, as its timers and listeners are`)
		this.name = 'UnlistedError'
	}
}

/** A list's entries by id, with their place: worked out once a list (`tile`, `resource`, `tunable` are asked every tick) */
const indexes = new WeakMap<readonly { id: string }[], Map<string, { def: never; at: number }>>()
function indexOf<T extends { id: string }>(list: readonly T[]): Map<string, { def: T; at: number }> {
	let index = indexes.get(list)
	if (!index) indexes.set(list, (index = new Map(list.map((def, at) => [def.id, { def: def as never, at }]))))
	return index as Map<string, { def: T; at: number }>
}

/**
 * The registry of a game's definitions and behaviours: unit types, abilities, orders, systems, buffs and the rest, by id
 *
 * @public
 */
export class Registry {
	/** The game's unit types, buildings and resources (`Rules.units`) */
	readonly units = new Definitions<UnitTypeDef>('unit type', undefined, (def) => {
		if (def.kind !== 'unit' && !def.footprint) throw new Error(`Unit type "${def.id}" needs a footprint`)
	})
	/** The orders units can be given, the engine's and the game's, by type */
	readonly orders = new Definitions<OrderBehavior>('order type', (behavior) => behavior.type)
	/** How groups line up (`Rules.formations`) */
	readonly formations = new Definitions<FormationDef>('formation')
	/** The game's research (`Rules.upgrades`) */
	readonly upgrades = new Definitions<UpgradeDef>('upgrade')
	/** Every ability there is, of units, heroes and items alike (`Rules.abilities`) */
	readonly abilities = new Definitions<AbilityDef>('ability')
	/** The game's buffs (`Rules.buffs`) */
	readonly buffs = new Definitions<BuffDef>('buff')
	/** The game's items (`Rules.items`) */
	readonly items = new Definitions<ItemDef>('item')
	/** The tags of the game's items named and given a look (`Rules.tags`): a tag none names is its own word */
	readonly tags = new Definitions<TagDef>('tag')
	/** The game's races, in its order (`Rules.races`): none in a game without */
	readonly races = new Definitions<RaceDef>('race')
	/** The game's prefabs (`Rules.prefabs`) */
	readonly prefabs = new Definitions<PrefabDef>('prefab')
	/** The commands a world takes, the engine's and the game's, by type */
	readonly commands = new Definitions<CommandDef>('command', (def) => def.type)
	/** What each type of an ability's effect does, by type */
	readonly effects = new Definitions<EffectType>('effect type', (effect) => effect.type)
	/** A game's own ways of aiming an ability (`Rules.targetings`), by name */
	readonly targetings = new Definitions<Targeting>('way of aiming')
	/**
	 * The kinds of definition a game's data is kept for (`DataKind`), each its collection: what the Data panel, mods,
	 * saves and a game's reload walk, one loop each
	 */
	readonly kinds: { readonly [K in DataKind]: Definitions<DataDefs[K]> } = {
		units: this.units,
		abilities: this.abilities,
		buffs: this.buffs,
		items: this.items,
		upgrades: this.upgrades,
		races: this.races
	}
	/** The components the game lists (`Rules.components`), and those its app keeps in its worlds, by id */
	private readonly components = new Map<string, Component<unknown>>()
	/** The engine's own components (`coreComponents`) and the listed, by id: what `component` finds, in one look */
	private readonly known = new Map<string, Component<unknown>>()
	/** The events of its own the game lists (`Rules.events`), by id */
	private readonly events = new Map<string, EventKey<unknown>>()

	/**
	 * Takes in the engine's own components, which every game has (`coreComponents`)
	 *
	 * @internal
	 */
	defineCore(components: readonly Component<unknown>[]): void {
		for (const component of components) if (!this.components.has(component.id)) this.known.set(component.id, component)
	}

	/** Takes in the components and events a game lists. Throws for an id that is there twice, another way */
	defineParts(components: readonly Component<unknown>[], events: readonly EventKey<unknown>[]): void {
		for (const component of components) {
			const before = this.components.get(component.id)
			if (before && before !== component) throw new Error(`The component "${component.id}" is there twice`)
			this.components.set(component.id, component)
			this.known.set(component.id, component)
		}
		for (const event of events) {
			const before = this.events.get(event.id)
			if (before && before !== event) throw new Error(`The event "${event.id}" is there twice`)
			this.events.set(event.id, event)
		}
	}

	/** A component of this game by its id: one the game lists, or one of the engine's own (`coreComponents`). None for any other */
	component(id: string): Component<unknown> | undefined {
		return this.known.get(id)
	}

	/** A component of this game by its id, as something of the world uses it: throws for one the game does not list (`UnlistedError`) */
	used(id: string): Component<unknown> {
		const found = this.component(id)
		if (!found) throw new UnlistedError('component', id, this.game)
		return found
	}

	/**
	 * An event of the game's own by its id: listed, or the engine's (`core.`), as the engine defined it. One of a game's
	 * that it does not list throws (`UnlistedError`). Never another game's: a process may hold more than one, each
	 * defining an id its own way (E7)
	 */
	event(id: string): EventKey<unknown> | undefined {
		const listed = this.events.get(id) ?? engineEventById(id)
		if (listed) return listed
		if (isGameEvent(id)) throw new UnlistedError('event', id, this.game)
		return undefined
	}

	/**
	 * The components the game lists, for what goes through them all: the map's fields they have
	 *
	 * @beta
	 */
	listedComponents(): Iterable<Component<unknown, unknown>> {
		return this.components.values()
	}

	/** Whether the game lists a component or an event, or it is one of the engine's own */
	lists(kind: 'component' | 'event', id: string): boolean {
		return kind === 'component' ? this.known.has(id) : this.events.has(id) || engineEventById(id) !== undefined
	}

	/** The log of the world this is the registry of, once there is one (`World.log`) */
	log?: Logger

	/**
	 * Takes the definitions of another registry of the same game over its own (`world.reload`): its unit types,
	 * abilities, buffs, items, upgrades and races, the code of its effects and orders, its rules, and its module. Those
	 * it has that the other has not are kept (a world may have units of them). What the game is made of otherwise (its
	 * resources, stats, components, events) stays as it is: a world was made of it
	 */
	takeFrom(other: Registry): void {
		for (const kind of DATA_KINDS) (this.kinds[kind] as Definitions<unknown>).takeFrom(other.kinds[kind] as Definitions<unknown>)
		this.effects.takeFrom(other.effects)
		this.targetings.takeFrom(other.targetings)
		this.orders.takeFrom(other.orders)
		this.formations.takeFrom(other.formations)
		this.tags.takeFrom(other.tags)
		this.settings = other.settings
		this.score = other.score
		this.day = other.day
		this.report = other.report
		this.tunables = other.tunables
		this.files = new Map(other.files)
		this.fileDefs = new Map(other.fileDefs)
		this.upkeep = other.upkeep
		this.module = other.module
		// what identifies the game is worked out again, of the module as it is now
		this.hashed = this.dataHashed = undefined
	}

	/** Lowest threshold first. Empty for a game without upkeep */
	upkeep: UpkeepTier[] = []
	/** Id of the game module it was made from */
	game = ''
	/** The game module it was made from */
	module: Rules | null = null
	private hashed?: string

	/** What identifies the game exactly, mods and code included (see `gameHash`). Worked out the first time it is asked for */
	get hash(): string {
		return (this.hashed ??= this.module ? gameHash(this.module) : '')
	}

	private dataHashed?: string

	/**
	 * What identifies the game's data: everything but how its code reads (see `gameHash`). What a server and a player
	 * check they share: the two run builds of the same code that print it differently
	 */
	get dataHash(): string {
		return (this.dataHashed ??= this.module ? gameHash(this.module, { code: false }) : '')
	}

	/** The version of what the game keeps in a save (`Rules.saves.version`): 1 for a game that says none */
	get saveVersion(): number {
		return this.module?.saves?.version ?? 1
	}
	/** The game's own stats, next to the engine's (`Rules.stats`) */
	stats: StatDef[] = []
	/** The game put together with its packs (`assembleGame`): set as the registry is made of it */
	assembly: AssembledGame | null = null
	/** The engine's parts and the game's that give an entity something as it is made (`Component.onSpawn`), in order */
	spawning: readonly Component<unknown, unknown>[] = []
	/** The engine's parts and the game's that call something off as an entity leaves its owner (`Component.onLeave`) */
	leaving: readonly Component<unknown, unknown>[] = []
	/** The engine's parts and the game's that may have a structure stand open, in nobody's way (`Component.passable`) */
	passing: readonly Component<unknown, unknown>[] = []
	/** Whether a structure stands open now, in nobody's way, by its parts (`Component.passable`): a gate opened */
	standsOpen(entity: Entity): boolean {
		for (const part of this.passing) if (entity.has(part) && part.passable!(entity.get(part)!, entity)) return true
		return false
	}
	/** What the game's packs add to a unit's stats (`GamePack.stats`): a hero's growth */
	statFields: StatField[] = []
	/** How each event of the world is told to a player, the engine's then the packs' (`replicateEvent`), in order */
	replications: readonly ReplicatedEvent[] = []
	/** The parts of a player's snapshot, the engine's then the packs' (`SnapshotField`), in order */
	snapshotFields: readonly SnapshotField[] = []
	/** What the game counts of its players (`RuleSettings.score`), its stats made: null for a game that counts nothing */
	score: ResolvedScore | null = null
	/** What each of the game's own files was read as (`Rules.files`), by id */
	private files = new Map<string, unknown>()
	/** The game's own files (`Rules.files`), by id */
	private fileDefs = new Map<string, GameFileDef<unknown>>()

	/** What the rules read of a file of the game's own data (`Rules.files`): throws for one the game does not list */
	file<T>(def: GameFileDef<T>): T {
		if (!this.files.has(def.id)) throw new Error(`The file "${def.id}" is not the game's: list it in Rules.files`)
		return this.files.get(def.id) as T
	}

	/** Puts what a file of the game's is read as, for this registry's world alone: the editor's panel, as it is edited */
	setFile<T>(def: GameFileDef<T>, value: T): void {
		this.files.set(def.id, value)
		this.fileDefs.set(def.id, def as GameFileDef<unknown>)
	}

	/** A file of the game's own data by its id (`waves.json`): what reads it, for an editor that writes it. None for one the game does not list */
	fileDef(id: string): GameFileDef<unknown> | undefined {
		return this.fileDefs.get(id)
	}

	/** A prefab of the game's by id, for `world.spawnPrefab`; throws for one there is not */
	prefab(id: string): PrefabDef {
		const def = this.prefabs.find(id)
		if (!def) throw new Error(`No prefab is called "${id}": list it in Rules.prefabs, or give the prefab itself`)
		return def
	}

	/** What the ground can be painted with, in the order of their indices: the first is 1 (`Rules.tiles`) */
	tiles: TileDef[] = []
	/** The game's layers of cells (`Rules.cellLayers`): what `Terrain.cells` is keyed by, with what each means */
	cellLayers: CellLayerDef[] = []
	/** The numbers of the rules to be tuned while the game plays (`Rules.tunables`) */
	tunables: TunableDef[] = []

	/** A tunable by id, or nothing for one the game does not have */
	tunable(id: string): TunableDef | undefined {
		return indexOf(this.tunables).get(id)?.def
	}

	/** The index of a tile of the game, for painting the ground in code: `terrain.tiles[cell] = registry.tile('road')` */
	tile(id: string): number {
		const found = indexOf(this.tiles).get(id)
		if (!found) throw new Error(`Unknown tile "${id}"`)
		return found.at + 1
	}

	/** The ids of the game's tiles, in the order of their indices */
	get tileIds(): string[] {
		return this.tiles.map((tile) => tile.id)
	}
	/** Every stat there is in the game, the engine's first */
	statKeys: string[] = [...CORE_STAT_KEYS]
	/** Every stat of the game at 0, its own at their default: what base stats start from */
	statDefaults: Readonly<Stats> = noStats() as Stats
	/** The game's numbers that are not about any one unit (`Rules.settings`) */
	settings: Readonly<RuleSettings> = defaultSettings
	/** Null for a game where it is always day */
	day: DayCycle | null = null
	/** What the game tells each player about itself, see `Rules.report`. Asked by the session that runs the world */
	report: ((world: World, player: PlayerId) => Record<string, unknown>) | null = null
	/** The resources of the game, in the order players are shown them */
	resources: ResourceDef[] = []
	/**
	 * The resource prices, bounties, revives and sales are in: the game's money. Null for a game without one,
	 * where there is nothing of that kind to pay with
	 */
	currency: ResourceId | null = null
	/** The command type, or undefined for one the game does not have: commands come from outside, and may name anything */
	command(type: string): CommandDef | undefined {
		return this.commands.find(type)
	}

	/** The definition of a resource, or undefined for one the game does not have */
	resource(id: ResourceId): ResourceDef | undefined {
		return indexOf(this.resources).get(id)?.def
	}

	/** A unit type by id: throws for one the game does not have (`units`) */
	unit(id: string): UnitTypeDef {
		return this.units.get(id)
	}

	/** An upgrade by id: throws for one the game does not have (`upgrades`) */
	upgrade(id: string): UpgradeDef {
		return this.upgrades.get(id)
	}

	/** A race by id: throws for one the game does not have (`races`) */
	race(id: string): RaceDef {
		return this.races.get(id)
	}

	/** An ability by id: throws for one the game does not have (`abilities`) */
	ability(id: string): AbilityDef {
		return this.abilities.get(id)
	}

	/** A buff by id: throws for one the game does not have (`buffs`) */
	buff(id: string): BuffDef {
		return this.buffs.get(id)
	}

	/** An item by id: throws for one the game does not have (`items`) */
	item(id: string): ItemDef {
		return this.items.get(id)
	}

	/** What an effect type does: throws for one there is not (`effects`) */
	effect(type: string): EffectHandler {
		return this.effects.get(type).run as EffectHandler
	}

	/** An order type's behaviour, typed by what its orders keep (`OrderStates`): throws for one there is not (`orders`) */
	order<Type extends string>(type: Type): OrderBehavior<OrderStateOf<Type>, OrderInitOf<Type>> {
		return this.orders.get(type) as unknown as OrderBehavior<OrderStateOf<Type>, OrderInitOf<Type>>
	}

	/** A formation by id: throws for one there is not (`formations`) */
	formation(id: string): FormationDef {
		return this.formations.get(id)
	}
}
