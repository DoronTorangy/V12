import { type Cost, type EffectDef, type ResourceId, type UnitTypeDef } from './defs'
import { type Component, defineComponent } from './components'
// (read as a structure asks whether it stands, never as the modules load: the systems' module comes round to this one)
import { constructionSite } from './systems/construction'
import type { Rect, Vec2 } from './math'
import type { StatsCache } from './stats'
import type { EntityState } from './session/protocol'
import type { OrderInit, OrderParams } from './registry'
import type { World } from './world'

/**
 * The number an entity has in its world, unique there
 *
 * @public
 */
export type EntityId = number
/**
 * The number of a player in a world
 *
 * @public
 */
export type PlayerId = number

/**
 * An order a unit carries out or has queued. `State` is what its behaviour keeps in it (`OrderBehavior<State>`): empty
 * as the order is given, so every field of it is one that may not be there yet
 *
 * @beta
 */
export interface Order<State extends object = Record<string, any>, Init extends object = OrderParams> {
	/** The order's number, unique in its world */
	id: number
	/** The order's type, naming the behaviour that carries it out */
	type: string
	/** What it was given, as its type takes it (`OrderInits`): plain data, saved with the order */
	init: Init
	/** Shared by every unit that received the order from the same command */
	groupId: number
	/** Whether the order has begun being carried out */
	started: boolean
	/** Scratch space owned by the order behavior: plain data, saved with the order */
	state: State
}

/**
 * What a unit holds of one of its abilities: its level, cooldown, charges and autocast
 *
 * @beta
 */
export interface AbilityState {
	/** The id of the ability this is the state of */
	id: string
	/** 0 for an ability a hero has not learned yet */
	level: number
	/** Seconds until it can be used again */
	cooldown: number
	/**
	 * Uses left, of an ability with charges (`AbilityDef.charges`): all it holds when left out, and `chargesLeft` says
	 * how many that is. Set while it holds fewer
	 */
	charges?: number
	/** Seconds until the next use is back, while it holds fewer than it can */
	refill?: number
	/** Whether the ability is cast by itself when its conditions are met */
	autocast: boolean
	/** Where it was last aimed */
	point?: Vec2
	/** For one aimed along two points (`vector`): the second, the way it went from `point` */
	to?: Vec2
	/**
	 * The game's own state of the ability on this unit, plain data (numbers, text, lists and plain objects of them):
	 * ammo, a count of what it hit, a mark it left. Saved with the unit and told to its owner's screen with the rest of
	 * the ability (`AbilityInfo.data`), for a button to show. Nothing of the engine's reads it
	 *
	 * @beta
	 */
	data?: Record<string, unknown>
	/**
	 * Its window to be cast again, while it is open (`AbilityDef.recast`): the next cast is a recast
	 *
	 * @beta
	 */
	recast?: RecastWindow
}

/**
 * An ability's window to be cast again (`AbilityState.recast`, `AbilityDef.recast`)
 *
 * @beta
 */
export interface RecastWindow {
	/** Seconds left of it */
	left: number
	/** Seconds it was open for in all, for a button to show how much is left */
	total: number
	/** Recasts made in it so far */
	used: number
	/** The cooldown that starts as it closes, for one whose cooldown waits for it (`after`) */
	cooldown?: number
}

/**
 * A buff on a unit: which, from what level, how long is left and who put it there
 *
 * @beta
 */
export interface BuffInstance {
	/** The id of the buff */
	id: string
	/** Level of the ability it came from */
	level: number
	/** Seconds left. Infinity for buffs that stay */
	remaining: number
	/** Seconds the buff has been on */
	elapsed: number
	/** Entity that put it there */
	source: EntityId
	/** What is left of the shield it gives */
	shield?: number
	/** How many of it there are, for buffs that pile up */
	stacks?: number
	/** The ability it came from, for buffs that do something when their time is up */
	ability?: string
	/**
	 * Kept up by an ability of its source's for as long as it holds (a passive's buff, an aura's): put on again every
	 * round for a moment, with no time of its own to show (`EntityState.buffTimes` says -1)
	 */
	kept?: boolean
	/** State of the game's own about this one buff: a counter, what it has done so far. Plain data: it is saved */
	data?: Record<string, unknown>
}

/**
 * An item someone carries
 *
 * @beta
 */
export interface ItemInstance {
	/** The item instance's number, unique in its world */
	id: number
	/** The id of the item type */
	item: string
	/** Uses left, for items that run out */
	charges: number
	/** Cooldown of the ability the item gives */
	state?: AbilityState
	/** Seconds until its next charge comes back, for an item that refills over time (`ItemDef.refill`) while it is short */
	refill?: number
	/** State of the game's own about this one item: kills it has seen, what it has stored. Plain data: it is saved */
	data?: Record<string, unknown>
}

/**
 * What a shop has of one of its wares (`shopStock`, a component of the entity's)
 *
 * @beta
 */
export interface StockState {
	/** The id of the item type for sale */
	item: string
	/** How many of it the shop has now */
	count: number
	/** Seconds until the next one arrives */
	restock: number
}

/**
 * How a unit's move is going: it is not moving, on its way, got there, or could not
 *
 * @beta
 */
export type MoveStatus = 'idle' | 'moving' | 'arrived' | 'failed'

/**
 * What a unit keeps of its moving: speed, goal, status and the path's bookkeeping
 *
 * @beta
 */
export interface MovementState {
	/** Units per second it goes at now */
	speed: number
	/** The fastest it goes for now, whatever its speed: a group's slowest, as it moves together (`OrderParams.together`) */
	cap?: number
	/** Whether it is idle, on its way, arrived or failed to get there */
	status: MoveStatus
	/** Where it is heading, in cells */
	goal: Vec2
	/** When set the goal follows this entity */
	goalEntity: EntityId
	/** Arrive once this close to the goal (edge distance for entity goals) */
	range: number
	/** The group of units that were sent together; the same as the `groupId` of their order */
	groupId: number
	/** Last destination handed to the navigation */
	navGoal: Vec2
	/** The version of the navigation when the goal was handed to it */
	navVersion: number
	/** Corner of the path the unit is heading for. Progress is measured towards it, so a long way round is not mistaken for standing still */
	corner: Vec2
	/** Closest the unit has been to its corner, used to detect that it stopped making progress */
	bestDistance: number
	/** Seconds it has made no progress towards its corner */
	stalledTime: number
	/**
	 * Seconds it has gone well under its speed on its way, held up by others (not counting getting going, or slowing
	 * to arrive): what has those in its way asked to step aside (see `RuleSettings.movement.lookAhead`)
	 */
	slowTime?: number
	/**
	 * The point it goes round standing units by, on its way to the next corner of its path, when that is not much
	 * longer (`RuleSettings.movement.goesAround`, the `detour` hook): none while it goes straight
	 */
	detour?: Vec2
	/** Where it heads on from `detour`: the corner of its path it went round the knot towards */
	detourAim?: Vec2
	/** On a step aside for another (`MoveOptions.aside`): it goes round nobody and asks nobody to make way */
	aside?: boolean
	/** Whether it was sent on past `detour`, towards its path, as it neared it */
	detourPast?: boolean
	/**
	 * The group of the formation it was last sent in (`OrderInit.formation`, the order's `groupId`): those of one swap
	 * places on the way, and keep the places they get to (`place`)
	 */
	formation?: number
	/**
	 * Its place in its formation, once there. Stepped aside or pushed off it, it walks back once it has stood off it a
	 * while. None once it walks off on a move of its own, or is given another order
	 */
	place?: Vec2
	/** How many times it went back to its place without getting there: it lets it go after a few */
	backTries?: number
	/**
	 * How many times it tried again on this move, held up 3 seconds by others that may yet go (in a crowd, say): sent on
	 * anew, round the whole knot, those in it asked aside. It gives up after 4, or none when what holds it up is the
	 * ground or those holding their ground. Counted again once it gets 2 cells nearer
	 */
	tries?: number
	/** How far it had left to go when it last tried again */
	triedAt?: number
	/**
	 * On a step aside asked by one stepping aside itself: how far down that line it is (2, 3). One that far asks nobody
	 * aside in turn, so that a crowd parts a few deep and no further
	 */
	asideDepth?: number
	/** Whether the last move failed by getting stuck on the way (in a crowd, say), not for there being no way there */
	stuck?: boolean
	/** Whether the unit holds its ground in a fight, so that others come round it */
	anchored: boolean
	/** Whether the navigation lets it through others, as a ghost */
	ghost: boolean
	/**
	 * Whether a buff it carries has it walk through others now (`BuffDef.phasing`): a ghost to the navigation as well,
	 * whatever `ghost` says. Seen to every tick by the movement
	 */
	phased?: boolean
	/** Direction the unit turns to while it stands still. Null when it may face wherever it ended up */
	finalFacing: number | null
	/** A unit it keeps facing while it walks, rather than the way it goes (`OrderParams.faces`): none when left out */
	faces?: EntityId
	/**
	 * The route its side planned to the goal, corner by corner, with what the side knows (`Rules.paths: 'seen'`):
	 * walked a stretch at a time. None where routes know everything, or there is no route
	 */
	route?: Vec2[]
	/** The corner of `route` it heads past next */
	routeAt?: number
	/** What its side knew when the route was planned (`SidePaths.version`): it is planned again once that changes */
	routeVersion?: number
	/** Where along `route` the navigation was last sent it: a stretch no longer than it can see */
	stretch?: Vec2
}

/**
 * What moves of an entity: where it goes, how fast, how it is doing (`MovementState`). Units that walk, swim or fly
 * have it from their type's speed; a building, a tree, or a unit an upgrade stopped has none. Filed (`index`), for the
 * movement system to go through
 *
 * @beta
 */
export const moving = defineComponent<MovementState>({ id: 'core.moving', index: true })

/**
 * What a unit keeps of its fighting: cooldown, swing, targets and recovery
 *
 * @beta
 */
export interface CombatState {
	/** Seconds until the next attack may start */
	cooldown: number
	/** Seconds until the running swing lands. 0 when not swinging */
	swing: number
	/** The entity the running swing is aimed at */
	swingTarget: EntityId
	/**
	 * Which of its attacks the running swing, or the last, is of, by place (`UnitTypeDef.attacks`): the first when left
	 * out, as for every unit with one. It swings one at a time, and waits out the cooldown of the one that hit
	 */
	weapon?: number
	/**
	 * Seconds left of the recovery after its last blow (`AttackDef.recovery`), while what it is told waits: none when
	 * it has none
	 */
	recovery?: number
	/** Target picked by the unit itself rather than by an order */
	autoTarget: EntityId
	/** The entity that last hit it */
	lastAttacker: EntityId
	/** Where an idle unit returns to after chasing */
	guard: Vec2 | null
	/** Does not pick fights of its own accord until it gets an order (set by a game's rules; `stop` no longer sets it) */
	passive: boolean
	/** What it is fighting or closing in on, whoever picked it: 0 for nothing (see `engagement.ts`) */
	engaged?: EntityId
	/** The spot it holds around that, as an angle seen from it. Null when it has none: it flies, it hits a building */
	slot?: number | null
	/** Targets it left alone because it could not get at them, and until when, in world time */
	shunned?: [EntityId, number][]
	/** The tick the allies of whoever it hit were last called to help (`RuleSettings.combat.helpRange`), so that they are asked once in a while, not by every blow. Unset until it hits someone */
	helpedAt?: number
}

/**
 * How an entity fights (`CombatState`): its cooldown, its swing, what it is engaged with. What attacks has it from its
 * type's attack; an upgrade that takes the attack away takes it. Filed (`index`), for the combat system to go through
 *
 * @beta
 */
export const fighting = defineComponent<CombatState>({ id: 'core.fighting', index: true })

/**
 * What a worker keeps of its gathering: what it carries and where it gathered
 *
 * @beta
 */
export interface HarvesterState {
	/** How much of the resource the worker carries */
	carrying: number
	/** What it is that the worker carries, or last gathered. Null for one that has not gathered anything yet */
	kind: ResourceId | null
	/** Last resource this worker gathered from */
	resource: EntityId
}

/**
 * What is left of a deposit and how many are at it
 *
 * @beta
 */
export interface ResourceState {
	/** How much of the resource is left in it */
	amount: number
	/** How many workers are at it, inside or working on it */
	occupants: number
	/** The building that stands on it (`UnitTypeDef.builtOn`), by id: none when nothing does */
	under?: EntityId
}

/**
 * What is left of what can be gathered from an entity, and who is at it (`ResourceState`): a mine's gold, a tree's
 * lumber. What its type gives (`UnitTypeDef.resource`) as it is made. Filed (`index`), for what looks for the nearest
 *
 * @beta
 */
export const deposit = defineComponent<ResourceState>({ id: 'core.deposit', index: true })

/**
 * How far a building under construction has got
 *
 * @beta
 */
export interface ConstructionState {
	/** 0..1 */
	progress: number
	/** Seconds a single builder needs to finish it */
	buildTime: number
	/** Builders that worked on it during the current tick */
	builders: number
	/** What was paid for it, when that is not what its type costs. A cancelled site gives part of this back */
	paid?: Cost
}

/**
 * One thing a building makes: a unit, an upgrade, a revive or a morph
 *
 * @beta
 */
export interface ProductionItem {
	/** What it makes: a unit, an upgrade, a revived hero or a morph into another type */
	kind: 'unit' | 'upgrade' | 'revive' | 'morph'
	/** Unit type, upgrade id, the id of the hero to bring back, or the type the building turns into */
	id: string
	/** What was paid, when that does not follow from the id */
	paid?: Cost
	/** Seconds of work done */
	progress: number
	/** Seconds it takes in all */
	duration: number
}

/** Seconds by team, kept in a save as its entries: what `exposure` and `detection` are */
const byTeam = { save: (value: Map<number, number>) => [...value], load: (saved: unknown) => new Map(saved as [number, number][]) }

/**
 * Seconds an entity stays in sight of other teams, by team, for having attacked them: seen where it stands, in the fog
 * and in a bush. Filed (`index`), for the fog to light those that have it
 *
 * @beta
 */
export const exposure = defineComponent<Map<number, number>>({ id: 'core.exposure', index: true, ...byTeam })

/**
 * Seconds the teams that found an invisible entity with something that reveals it can go on seeing it, by team. Filed
 * (`index`), for the fog to light those that have it
 *
 * @beta
 */
export const detection = defineComponent<Map<number, number>>({ id: 'core.detection', index: true, ...byTeam })

/**
 * Whose picture an entity wears: the type it is drawn as, and the owner whose colour it is drawn in. Nothing in the
 * rules goes by it
 *
 * @beta
 */
export interface Likeness {
	/** The unit type whose picture the entity wears */
	type: string
	/** The player whose colour the entity is drawn in */
	owner: PlayerId
}

/**
 * A rush to a spot: nothing stops it, and what it does happens where it ends
 *
 * @beta
 */
export interface Dash {
	/** Where it ends, east-west in cells */
	x: number
	/** Where it ends, north-south in cells */
	z: number
	/** Where it started */
	from: Vec2
	/** Units per second */
	speed: number
	/** The id of the ability that sent it */
	ability: string
	/** The level of the ability it was cast at */
	level: number
	/**
	 * Which effect of the ability sent it, by its place there (`effectIndex`): what the screen draws it with
	 * (`AbilityLook.effects`). Nothing to the rules
	 *
	 * @beta
	 */
	effect?: number
	/** The effects that happen where it ends */
	effects: EffectDef[]
	/** How high it rises on the way: a leap, over whatever is in between */
	height?: number
	/** A buff it carries for as long as the rush lasts */
	buff?: string
	/**
	 * Dragged by someone (the effect `pull`): `by` whom, in whose name `effects` happen to it as it arrives, and whether
	 * it is dragged after them as they move (`follows`) or to the spot (`x`, `z`). It does nothing of its own meanwhile,
	 * and nothing else moves it
	 *
	 * @beta
	 */
	pulled?: { by: EntityId; follows: boolean }
	/**
	 * The unit it rushes to (a `dash` to a unit, in a game with the moves pack): its landing `effects` happen to it, where
	 * it still is in the world
	 *
	 * @beta
	 */
	target?: EntityId
}

/**
 * Where the units a building makes go: a point, or an entity they follow
 *
 * @beta
 */
export interface RallyPoint {
	/** The place the units go to */
	point: Vec2
	/** The entity they follow; 0 for none */
	target: EntityId
}

/**
 * What a building makes: the queue of what it is making, and its rally point
 *
 * @beta
 */
export interface ProductionState {
	/** What it makes in turn, the first being worked on */
	queue: ProductionItem[]
	/** Where the units it makes go, or null for none */
	rally: RallyPoint | null
}

/**
 * How an order is given (`Entity.order`)
 *
 * @public
 */
export interface OrderOptions {
	/** After what it was told before, rather than in its place: Shift held */
	queue?: boolean
}

/**
 * A point, told from an order's fields: what has a number `x` and `z` (a map's point, an entity's `pos`), which no field
 * of an order is named
 */
const isPoint = (aim: object): aim is Vec2 => typeof (aim as Vec2).x === 'number' && typeof (aim as Vec2).z === 'number'

/**
 * Anything in the world: a unit, a building, a tree.
 *
 * Fields marked `readonly` are kept in step with things elsewhere (the navigation, the spatial index, the lookups
 * of the world), so they are changed through the world's functions only: `World.setOwner`, `World.setHidden`,
 * `World.setLifetime`, `World.place`, `startDash`, `morph` (each through the entity's own internal writes: `moveTo`,
 * `retype`, `changeOwner`…). The rest, like health, mana or cooldowns, a game
 * module may change as it likes: nothing is worked out from them that would not notice.
 *
 * @public
 */
export class Entity {
	/** Whether the entity is in the world; false once it died */
	readonly alive: boolean = true
	/** Hidden entities are inside something (a gold mine) and do not take part in the world */
	readonly hidden: boolean = false
	/**
	 * Only stands there, like a tree: left out of the systems that run every tick, see `isScenery`.
	 * Becomes false for good once something gives it anything to do (`World.wake`)
	 */
	readonly scenery: boolean = false

	/** Where it stands in cells (`x`, `z`), changed through the world's functions only */
	readonly pos: Readonly<Vec2>
	/** Where it stood at the last tick, for the screen to draw between */
	readonly prevPos: Vec2
	/** The way it faces in radians */
	facing = 0
	/** The way it faced at the last tick, in radians, for the screen to draw between */
	prevFacing = 0
	/** How big it is drawn, for the look of a map. Nothing in the rules goes by it */
	scale = 1
	/** Which of the models of its type it is drawn with, for the look of a map. Nothing in the rules goes by it either */
	look?: string
	/**
	 * Drawn as another's type and owner: a soul in the fallen's shape (`SpawnOptions.looksLike`). Its own type and owner
	 * decide everything but the picture
	 */
	likeness?: Likeness
	/** Velocity of the last tick */
	readonly velocity: Vec2 = { x: 0, z: 0 }

	/** Hit points it has now; it dies at 0 */
	health: number
	/** Teams that have seen this entity at least once, one bit per team as `FogOfWar.teamBit` hands them out. Ask `World.hasSeen` */
	seenBy = 0
	/** When it was last hurt, in seconds of the game. Long ago for what never was */
	hurtAt = -Infinity
	/** Seconds until it is gone by itself, for what does not last */
	readonly expires: number | null = null
	/** Seconds it was given to last, for what does not */
	lifetime = 0
	/** Seconds until enemies cannot see it any more, for what is invisible. 0 once they cannot */
	unseenIn: number | null = null

	/**
	 * What it was told to do, the first what it does now and the rest in turn: read here, given and ended through the
	 * orders' functions (`giveOrder`, `clearOrders`, `completeOrder`), which write it with the entity's own `addOrder`,
	 * `keepOrders` and `removeOrder`
	 */
	readonly orders: readonly Order[] = []

	/** Invisible to enemies right now, unless they have found it */
	get unseen(): boolean {
		return this.unseenIn === 0
	}

	/** The most hit points it can have */
	maxHealth: number
	/** Mana it has now */
	mana = 0
	/** The most mana it can have */
	maxMana: number
	/** Does nothing by itself until something wakes it, and is drawn sleeping: creeps at night */
	asleep = false
	/** A fallen hero that is on its way back */
	reviving = false
	/**
	 * What it can cast, with their levels and cooldowns: each state is the game's to change (`cooldown`, `autocast`),
	 * the list the engine's (a type's own, what a hero learns), written with the entity's own internal methods
	 */
	readonly abilities: readonly AbilityState[] = []
	/** What is on it: each instance the game's to change, the list put on and taken off by `applyBuff`, `removeBuff` */
	readonly buffs: readonly BuffInstance[] = []

	/** The resource it stands on (`UnitTypeDef.builtOn`), by id: none for what stands on the ground */
	on?: EntityId
	/** Min corner of the footprint in grid cells, for buildings and resources */
	cell?: { x: number; z: number }

	/** Bookkeeping of the spatial index: the last query that found it. Not game state */
	spatialStamp = 0
	/** Stats as last worked out, see `statsOf`. Derived from the rest, never saved or sent */
	statsCache: StatsCache | null = null
	/**
	 * What everyone in sight was last told of it (`commonEntityState`), told again as it is while it still says the
	 * truth (`commonStillTold`). Derived from the rest, never saved
	 *
	 * @internal
	 */
	told: EntityState | null = null
	/**
	 * What its buffs may hold it to (stunned, rooted, invisible...), one bit each as `buffFlags` works them out, -1 until
	 * it does: put back to that by every write of its buffs. Derived from the rest, never saved or sent
	 *
	 * @internal
	 */
	buffFlags = -1
	/** @internal The version of the buff definitions `buffFlags` was worked out from (`Definitions.version`) */
	buffFlagsOf = 0

	/**
	 * State of game modules and mods by each component's number (`Component.slot`): the one store of it (design review
	 * E4), for `get` and `has` one load from a list. Plain data, which goes into a save (by id: `components`)
	 *
	 * @internal
	 */
	slots: unknown[] = []
	/**
	 * Its components, in the order it was given them: the order a save, a snapshot and the index go through them in,
	 * so that a world hashes and saves the same whatever numbers its process gave its components
	 *
	 * @internal
	 */
	readonly held: Component<unknown, unknown>[] = []
	/**
	 * The index of the world it is in (`EntityIndex`), told when it gets or loses a component, and the way to its world
	 * (`order`). Not game state
	 */
	index: { componentChanged(entity: Entity, id: string, has: boolean): void } | null = null

	constructor(
		/** The entity's number, unique in its world */
		readonly id: EntityId,
		/** Changes when a building is upgraded into another type */
		readonly def: UnitTypeDef,
		/** The player it belongs to, changed through `World.setOwner` only */
		readonly owner: PlayerId,
		position: Vec2
	) {
		this.pos = { x: position.x, z: position.z }
		this.prevPos = { x: position.x, z: position.z }
		// what its type starts with: no game rule changes health or mana
		this.health = this.maxHealth = def.stats.health
		this.maxMana = def.stats.mana ?? 0
	}

	/**
	 * Gives it an order, as its owner would: `unit.order('move', point)`, `unit.order('attack', enemy)`,
	 * `unit.order('cast', { ability: 'blink', point })`. What it is aimed at is a point (`point`), an entity (`target`)
	 * or the order's fields (`OrderInits`). It is the `order` command of its owner through its world (`World.issue`):
	 * taken up at the next tick, turned away as a player's would be (an order its type does not take, a target its owner
	 * does not know), and kept by a replay. `queue` puts it after what it was told before. Throws for an entity that is
	 * in no world (taken out of it)
	 */
	order<Type extends string>(type: Type, aim?: Vec2 | Entity | Omit<OrderInit<Type>, 'type'>, options: OrderOptions = {}): void {
		// the world by its index (`EntityIndex.world`), which the type of the field leaves out: a type of the data a pack
		// schema is made of reaches an entity, and must not reach the world through it
		const world = (this.index as { world?(): World } | null)?.world?.()
		if (!world) throw new Error(`${this.def.id}#${this.id} is in no world: it cannot be given an order`)
		let init: OrderInit
		if (aim instanceof Entity) init = { type, target: aim.id }
		else if (aim && isPoint(aim)) init = { type, point: { x: aim.x, z: aim.z } }
		else init = { ...(aim as object), type } as OrderInit
		world.issue({ type: 'order', player: this.owner, entities: [this.id], order: init, ...(options.queue && { queue: true }) })
	}

	/**
	 * The engine's writes of what is read-only to everyone else, each kept in step by the world's function that calls it
	 * (`World.place`, `World.setOwner`, `World.setHidden`, `World.setLifetime`, `morph`, a death, a hero brought back).
	 * A game changes these through those functions, never here
	 *
	 * @internal
	 */
	moveTo(x: number, z: number): void {
		const pos = this.pos as Vec2
		pos.x = x
		pos.z = z
	}

	/** @internal See `moveTo`: its type, which a building's upgrade or a morph changes */
	retype(def: UnitTypeDef): void {
		;(this as { def: UnitTypeDef }).def = def
	}

	/** @internal See `moveTo`: whose it is (`World.setOwner`) */
	changeOwner(owner: PlayerId): void {
		;(this as { owner: PlayerId }).owner = owner
	}

	/** @internal See `moveTo`: whether it is in the world (a death, a hero brought back) */
	setAlive(alive: boolean): void {
		;(this as { alive: boolean }).alive = alive
	}

	/** @internal See `moveTo`: whether it is inside something (`World.setHidden`) */
	setInside(hidden: boolean): void {
		;(this as { hidden: boolean }).hidden = hidden
	}

	/** @internal See `moveTo`: whether it only stands there (`isScenery`, `World.wake`) */
	setScenery(scenery: boolean): void {
		;(this as { scenery: boolean }).scenery = scenery
	}

	/** @internal See `moveTo`: seconds until it is gone by itself, none for what lasts (`World.setLifetime`). Gives them back */
	expireIn(seconds: number | null): number | null {
		return ((this as { expires: number | null }).expires = seconds)
	}

	/** @internal See `moveTo`: an order put at the end of its queue */
	addOrder(order: Order): void {
		;(this.orders as Order[]).push(order)
	}

	/** @internal See `moveTo`: its queue cut to its first `count` orders, none when left out */
	keepOrders(count = 0): void {
		;(this.orders as Order[]).length = Math.min(count, this.orders.length)
	}

	/** @internal See `moveTo`: an order out of its queue, wherever it is: whether it was there */
	removeOrder(order: Order): boolean {
		const at = this.orders.indexOf(order)
		if (at >= 0) (this.orders as Order[]).splice(at, 1)
		return at >= 0
	}

	/** @internal See `moveTo`: what it can cast, all of it (a morph, an upgrade) */
	setAbilities(abilities: AbilityState[]): void {
		;(this as { abilities: readonly AbilityState[] }).abilities = abilities
	}

	/** @internal See `moveTo`: one more it can cast (a hero learning one) */
	addAbility(ability: AbilityState): void {
		;(this.abilities as AbilityState[]).push(ability)
	}

	/** @internal See `moveTo`: a buff put on (`applyBuff`) */
	addBuff(buff: BuffInstance): void {
		;(this.buffs as BuffInstance[]).push(buff)
		this.buffFlags = -1
	}

	/** @internal See `moveTo`: the buff at an index taken off (`removeBuff`, one run out): it, if there was one */
	dropBuff(index: number): BuffInstance | undefined {
		this.buffFlags = -1
		return (this.buffs as BuffInstance[]).splice(index, 1)[0]
	}

	/** @internal See `moveTo`: every buff off at once (a death, a hero brought back) */
	clearBuffs(): void {
		;(this.buffs as BuffInstance[]).length = 0
		this.buffFlags = -1
	}

	/** @internal See `moveTo`: its buffs changed in place by who had to (a kill's triggers lending the fallen what it carried) */
	buffsChanged(): void {
		this.buffFlags = -1
	}

	/** @internal See `moveTo`: a field a save kept (`ENTITY_SAVE`), as a save is loaded */
	restore(field: string, value: unknown): void {
		;(this as unknown as Record<string, unknown>)[field] = value
		if (field === 'buffs') this.buffFlags = -1
	}

	/** A component of a game module or a mod, see `defineComponent` */
	get<T>(key: Component<T, unknown>): T | undefined {
		return this.slots[key.slot] as T | undefined
	}

	/** Whether it holds the component */
	has(key: Component<unknown>): boolean {
		return this.slots[key.slot] !== undefined
	}

	/** Gives it the component, or a new value of it. `undefined` takes it away (`remove`) */
	set<T>(key: Component<T, unknown>, value: T): void {
		if (value === undefined) return this.remove(key)
		const had = this.slots[key.slot] !== undefined
		this.slots[key.slot] = value
		if (had) return
		this.held.push(key as Component<unknown, unknown>)
		this.index?.componentChanged(this, key.id, true)
	}

	/** Takes the component away; nothing happens when it has none */
	remove(key: Component<unknown>): void {
		if (this.slots[key.slot] === undefined) return
		this.slots[key.slot] = undefined
		// by its number: a module loaded again (a dev server's) defines another object of the same component
		this.held.splice(
			this.held.findIndex((each) => each.slot === key.slot),
			1
		)
		this.index?.componentChanged(this, key.id, false)
	}

	/** Its components, in the order it was given them: each one's value is `get(component)` */
	heldComponents(): readonly Component<unknown, unknown>[] {
		return this.held
	}

	/**
	 * Its components' values by id, in the order it was given them: made each time it is asked, for what reads them
	 * by id now and then (a save, the inspector). What does it often goes through `heldComponents`
	 */
	get components(): Readonly<Record<string, unknown>> {
		const values: Record<string, unknown> = {}
		for (const component of this.held) values[component.id] = this.slots[component.slot]
		return values
	}

	/** Whether its type is a building */
	get isBuilding() {
		return this.def.kind === 'building'
	}

	/** Whether its type is a unit */
	get isUnit() {
		return this.def.kind === 'unit'
	}

	/** Whether its type is a resource */
	get isResource() {
		return this.def.kind === 'resource'
	}

	/** Up in the air, where the ground and what stands on it are not in the way */
	get flying() {
		return this.def.flying === true
	}

	/** Whether its type is a building or a resource: anything but a unit */
	get isStructure() {
		return this.def.kind !== 'unit'
	}

	/** Completed and able to do its job */
	get operational() {
		// (a site is a structure's, and what moves is most of what asks)
		if (!this.alive) return false
		if (this.def.kind === 'unit') return true
		return this.slots[constructionSite.slot] === undefined
	}

	/** The order it carries out now, the first of its orders; nothing when it has none */
	get currentOrder(): Order | undefined {
		return this.orders[0]
	}

	/** Ground area covered by a structure: a new rect each time, for who keeps it (an obstacle, a wall's reshape) */
	get rect(): Rect {
		return { x: this.pos.x, z: this.pos.z, hw: this.halfWidth, hd: this.halfDepth }
	}

	/** Half of what it covers across (`rect.hw`), with no rect made: what is asked all the time (is a structure in sight) */
	get halfWidth(): number {
		const fp = this.def.footprint
		return fp ? fp.w / 2 : this.def.radius
	}

	/** Half of what it covers from front to back (`rect.hd`), as `halfWidth` */
	get halfDepth(): number {
		const fp = this.def.footprint
		return fp ? fp.d / 2 : this.def.radius
	}
}

/**
 * Anything with a place and a size: an entity, or what a client knows of one
 *
 * @beta
 */
export interface Placed {
	/** Where it stands in cells */
	pos: Vec2
	/** The definition of its type */
	def: UnitTypeDef
}

/**
 * Distance from a point to the edge of an entity
 *
 * @beta
 */
export function distanceToEdge(point: Vec2, target: Placed): number {
	if (target.def.footprint) {
		const fp = target.def.footprint
		const dx = Math.max(Math.abs(point.x - target.pos.x) - fp.w / 2, 0)
		const dz = Math.max(Math.abs(point.z - target.pos.z) - fp.d / 2, 0)
		return Math.sqrt(dx * dx + dz * dz)
	}
	const dx = point.x - target.pos.x
	const dz = point.z - target.pos.z
	return Math.max(Math.sqrt(dx * dx + dz * dz) - target.def.radius, 0)
}

/**
 * Distance between the edges of two entities
 *
 * @beta
 */
export function edgeDistance(a: Placed, b: Placed): number {
	return Math.max(distanceToEdge(a.pos, b) - a.def.radius, 0)
}
