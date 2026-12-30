import type { Layer } from '#engine/defs'
import type { OrderInit } from '#engine/registry'
import type { AiArea } from './area'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { DEFAULT_STANCE, stance, stanceCommand } from '#engine/stances'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { UnitSet } from './view'
import { ATTACK, CAPTURE, CREEP, DEFEND_TASK, DROP, ESCORT, GATHER, HARASS, HOLD, MOVE, PATROL, RETREAT, SCOUT_TASK, TASKS } from './tasks'
import type { TaskCommon, TaskData, TaskDef, TaskDone, TaskOrder, TaskState } from './task'
import { capturePointsOf } from './tasks/shared'
import { heroOfState } from '#engine/hero'
import { pair, plural, point, where } from './geometry'
import { orderKey } from './checks'
import { ENGAGED, FIGHT_REACH, RESEND } from './reach'

/*
 * Squads and their tasks (AI plan, C1): the unit of command. A goal that holds units (B1) used to send them all one
 * order and hope; two goals could send one unit two ways in a think, and nothing watched an order once it was sent.
 * A **squad** is a named group of the player's units with one **task** (attack there, defend here, gather at the rally
 * and then go): the goal, rule or module that made it says what, once, and the squads module (`squads()`) sees it
 * done, think after think:
 *
 * - **An order is sent once and watched.** A unit told to attack-move every second never arrives: it stops and
 *   starts. A task sends its orders as it begins, then each think looks at how it goes (where the squad is, whether a
 *   unit stands idle short of where it was sent, whether its target is still there) and sends again only what was lost.
 * - **A squad regroups when spread.** Units walk at different speeds: a column of footmen and knights arrives one by
 *   one and is beaten one by one. When too many of its units (`regroupWhen`, four tenths) are further than `spread`
 *   from its middle, on its way and out of a fight, the squad gathers on its middle, then goes on.
 * - **A squad retreats when it is losing.** In a fight away from home, with its odds (`Strength.odds`, A4) under
 *   `retreatAt` (three tenths), it falls back home (the classic Groups Flee): the task becomes `retreat`, done
 *   (`retreated`) once home. Whoever made it decides what next.
 * - **A squad is reinforced** (`reinforce`): what it lost since its task began is made up from the pool (the fighters
 *   nothing holds, idle), the nearest first, sent to join it.
 *
 * **Who may move a unit.** The goals' holds are the one place that says (B1): a unit is held by one goal, rule or
 * module at a time (`ai.goals.holder`), and a squad is made of what its **owner** holds. A squad made in a goal's
 * `run` with `claimed.squad` is the goal's: when the goal stops, its squads go; a unit another goal took leaves the squad
 * that think. A squad made anywhere else (a rule, a module) holds its units itself, until it is disbanded (`take`
 * with `seconds: Infinity`, under `squad:<name>` or the owner it names), taking them from whatever goal had them,
 * which is told (`stop('told')`). A unit is in one squad at a time: a squad made of units of another takes them out
 * of it.
 *
 * Tasks are plain data (`TaskState`: its kind, what it was given, its phase, when it began, its own memory), kept in
 * the brain's memory with the squads, so that a save keeps the army on its way. The kit's tasks (`attack`, `defend`,
 * `hold`, `move`, `escort`, `harass`, `scout`, `gather`, `retreat`, `creep`, `patrol`) send the engine's orders; a game's own is
 * `defineTask` (a capture, a garrison, an order of the game's), run with the same regroup, reinforce and retreat
 * around it unless it says it `handles` them.
 */

/** Seconds a squad waits for its stragglers at most, regrouping, before it goes on with what it has */
const REGROUP_FOR = 10
/** How far it goes on after waiting in vain before it stops for its stragglers again, in spreads (`SquadOptions.spread`) */
const WAITED = 3
/** Seconds between two calls for reinforcements */
const REINFORCE_EVERY = 5
/** How far aside of the hottest place on its way a squad that avoids looks for a way round, then half as far again */
const DETOUR = 24
/** Seconds a sighting of their army counts as where it is, for a squad that avoids it */
const AVOID_SEEN = 60

/**
 * How a squad behaves around its task (`SquadsOptions`, `ai.squads.make(name, units, options)`): when it regroups,
 * reinforces, retreats. Plain data, kept in a save
 *
 * @beta
 */
export interface SquadOptions {
	/**
	 * How far from its middle a unit may be before it counts as strayed: what a regroup brings in. Grows with the squad
	 * when left out (8, and three times the square root of its size above that: 12 for sixteen units)
	 */
	spread?: number
	/** The share of its units strayed (`spread`) at which it stops to regroup, on its way and out of a fight: 0.4. `false` never */
	regroupWhen?: number | false
	/** Whether it makes up what it lost since its task began from the pool (the idle fighters nothing holds): no when left out */
	reinforce?: boolean
	/**
	 * Its odds in a fight (`Strength.odds`) under which it falls back home, away from home: 0.3. `false` fights on to the
	 * last (a mission's guards)
	 */
	retreatAt?: number | false
	/** How near home it fights on whatever the odds: there is nowhere to fall back to. 20 when left out */
	home?: number
	/**
	 * Whether the micro module (`micro()`, C2) fights for it once it is in a fight: focus fire, kiting, fleeing, siege.
	 * Yes when left out; `false` for a squad left to its units (a scout, a mission's guards on an order of the game's)
	 */
	micro?: boolean
}

/**
 * How a brain's squads behave, where a squad says nothing for itself (`BrainDef.squads`, the seat's `AiOptions.squads`
 * over it); and the tasks of the game's own (`defineTask`) a save of the brain may name
 *
 * @beta
 */
export interface SquadsOptions extends SquadOptions {
	/** Tasks of the game's own: registered with the brain, so that a squad on one is carried on after a load */
	tasks?: TaskDef[]
}

/**
 * A squad as the brain remembers it: plain data, kept in a save
 *
 * @beta
 */
export interface SquadData {
	/** Unique among the brain's squads */
	name: string
	/** Who it belongs to: a goal's id, a rule's or a module's hold (`squad:<name>` for one of its own) */
	owner: string
	/** Its units, by id, in the picture's order */
	units: number[]
	/** How it behaves: its own, over the brain's */
	options: SquadOptions
	/** What it is doing. None for a squad told nothing yet */
	task?: TaskState
	/** How many units its task began with, or was given since: what reinforcements make up */
	size: number
	/** The tick it was made at */
	made: number
	/** How many times it fell back from a fight it was losing */
	retreats: number
	/** The last time its units or its task changed, and why, in words */
	changed?: { tick: number; why: string }
	/** The tick it may next call for reinforcements */
	nextReinforce?: number
}

/**
 * What the squads remember between thinks, for a save
 *
 * @beta
 */
export interface SquadsMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Each squad's data */
	squads: SquadData[]
}

/**
 * A squad as the report shows it: who it belongs to, its units and their strength, where it is, its task and how it goes
 *
 * @beta
 */
export interface SquadReport {
	/** The squad's name, by which it is found (`ai.squads.named`) */
	name: string
	/** What holds the squad: the module or goal that made it */
	owner: string
	/** The entity ids of its units */
	units: number[]
	/** How strong its units are together */
	strength: number
	/** Its middle */
	at?: [number, number]
	/** How many units it has */
	size: number
	/** Its task: the kind, the phase it is in, since when, where, and how it ended once done */
	task?: { kind: string; phase: string; since: number; at?: [number, number]; done?: TaskDone }
	/** How many times it retreated */
	retreats: number
	/** The tick its task last changed and why */
	changed?: { tick: number; why: string }
}

/**
 * A squad of the brain (`ai.squads.make`, `named`, `all`): a handle over its data, with the task methods. A squad's
 * units are as of the think's picture: the dead and those its owner no longer holds are dropped as the squads module
 * looks at it
 *
 * @beta
 */
export class Squad {
	constructor(
		/** The squads it is one of */
		readonly squads: Squads,
		/** What it is, as plain data: what a save keeps */
		readonly data: SquadData
	) {}

	/** Its name: unique among the brain's squads */
	get name(): string {
		return this.data.name
	}

	/** Who it belongs to: the goal, rule or module that made it */
	get owner(): string {
		return this.data.owner
	}

	/** What it is doing: none for a squad told nothing yet */
	get current(): TaskState | undefined {
		return this.data.task
	}

	/** How its task ended: none while it goes on, or while it has none */
	get done(): TaskDone | undefined {
		return this.data.task?.done
	}

	/** Whether it has nothing to do: no task, or its task is over */
	get idle(): boolean {
		return !this.data.task || this.data.task.done !== undefined
	}

	/** Whether it is still one of the brain's squads: not once disbanded */
	get alive(): boolean {
		return this.squads.named(this.data.name) === this
	}

	/** How it behaves: its own options over the brain's */
	get options(): SquadOptions {
		return this.data.options
	}

	/** Its units, as of the think's picture: those alive and the player's */
	units(): UnitSet {
		const { view } = this.squads.ai
		return new UnitSet(
			view,
			this.data.units.map((id) => view.byId(id)).filter((unit): unit is EntityState => !!unit && unit.health > 0)
		)
	}

	/** How many units it has */
	get length(): number {
		return this.data.units.length
	}

	/** How strong it is together (`UnitSet.strength`) */
	strength(): number {
		return this.units().strength()
	}

	/** Its middle: none with no unit left */
	centre(): Vec2 | undefined {
		return this.units().centre()
	}

	/**
	 * How far from its middle a unit may be before it counts as strayed (`SquadOptions.spread`): grows with the squad
	 * when not given
	 */
	spread(): number {
		return this.data.options.spread ?? Math.max(8, 3 * Math.sqrt(this.data.units.length))
	}

	/** Adds units: what its owner may have (see `Squads.make`), taken out of any other squad */
	add(units: Iterable<EntityState | number>, why = 'given'): this {
		const added = this.squads.enlist(this, ids(units))
		if (added.length) {
			this.data.size = Math.max(this.data.size, this.data.units.length)
			this.changed(`${why}: ${plural(added.length)}`)
		}
		return this
	}

	/** Takes units out: they go back to the pool (its owner lets go of them) */
	remove(units: Iterable<EntityState | number>, why = 'taken out'): this {
		const gone = new Set(ids(units))
		const removed = this.data.units.filter((id) => gone.has(id))
		if (!removed.length) return this
		this.data.units = this.data.units.filter((id) => !gone.has(id))
		this.squads.ai.goals.drop(this.data.owner, removed)
		this.changed(`${why}: ${plural(removed.length)}`)
		return this
	}

	/** Disbands it: its units go back to its owner (a goal's), or to the pool (a squad of its own) */
	disband(why = 'disbanded'): void {
		this.squads.disband(this, why)
	}

	/** Writes down the last change of its units or task, for the report */
	changed(why: string): void {
		this.data.changed = { tick: this.squads.ai.tick, why }
	}

	/**
	 * Gives it a task: one of the kit's by its word (`attack`), or of the game's (`defineTask`, by its def or its id).
	 * What it was doing is over. Its first orders go at once; the squads module watches it from then on
	 */
	task<D extends object, M extends object>(def: TaskDef<D, M>, data: D & TaskCommon): this
	/** Gives the squad a task of a game's own, by its definition and data; what it was doing is over and the squad is returned */
	task(kind: string, data?: TaskData): this
	task(kind: string | TaskDef, data: TaskData = {}): this {
		this.squads.give(this, kind, data)
		return this
	}

	/** Ends its task, saying how: what a task's `think` calls once it is over */
	finish(done: TaskDone): void {
		const state = this.data.task
		if (!state || state.done !== undefined) return
		state.done = done
		state.doneAt = this.squads.ai.tick
		state.phase = 'done'
		state.phaseSince = this.squads.ai.tick
	}

	/**
	 * Goes to fight at a place or a target (an entity, or its id): attack-moves there, fighting what it meets, regroups
	 * on the way, retreats on the odds. Done `cleared` once there with nothing left to fight, `lost` when the target is
	 * gone. `avoid: 'army'` goes round where their strength is on the way (the threat map and their army as last seen),
	 * when there is a way round. `via`: a place to go by on the way (a way of its own: Random Paths). `then`: the task after it
	 */
	attack(target: Vec2 | EntityState | number, options: { avoid?: 'army' | false; via?: Vec2; then?: TaskOrder } = {}): this {
		return this.task(ATTACK, { ...targetOf(this.squads.ai, target), ...options })
	}

	/** Attack-moves to a place, as a group of units would on a click: the squad's attack without its regroup */
	attackMove(at: Vec2, options: { then?: TaskOrder } = {}): this {
		return this.task(ATTACK, { at: point(at), regroup: false, ...options })
	}

	/**
	 * Holds a place against what comes within `radius` of it (16 when left out): fights what comes, goes back once it is
	 * gone. Never over by itself: its owner says when
	 */
	defend(at: Vec2, radius = 16): this {
		return this.task(DEFEND_TASK, { at: point(at), radius })
	}

	/** Goes to a place (where it stands when left out) and holds it: stands, fighting only what comes within reach */
	hold(at?: Vec2): this {
		const there = at ?? this.centre()
		return this.task(HOLD, there ? { at: point(there) } : {})
	}

	/** Walks to a place, fighting nothing on the way. Done `arrived` */
	move(at: Vec2, options: { then?: TaskOrder } = {}): this {
		return this.task(MOVE, { at: point(at), ...options })
	}

	/** Goes with a unit of the player's or an ally's, fighting what comes near it. Done `lost` when it is gone */
	escort(target: EntityState | number): this {
		return this.task(ESCORT, { target: typeof target === 'number' ? target : target.id })
	}

	/**
	 * Goes for the workers at a place, round where their army is (`avoid: 'army'` unless told otherwise), the workers
	 * first once there. Done `cleared`
	 */
	harass(at: Vec2, options: { avoid?: 'army' | false; then?: TaskOrder } = {}): this {
		return this.task(HARASS, { at: point(at), avoid: 'army', ...options })
	}

	/** Goes to look at places, one after the other: each is looked at once in sight, or reached as near as the ground lets. Done `arrived` */
	scout(points: readonly Vec2[]): this {
		return this.task(SCOUT_TASK, { points: points.map(point) })
	}

	/**
	 * Gathers at a rally point before going on (`then`): until `minForces` of it (a share, 1 when left out) is there,
	 * or `seconds` have gone by. Done `arrived`, and on to `then`
	 */
	gather(at: Vec2, options: { minForces?: number; seconds?: number; then?: TaskOrder } = {}): this {
		return this.task(GATHER, { at: point(at), ...options })
	}

	/** Falls back to a place (home when left out), fighting nothing on the way. Done `retreated` */
	retreat(to?: Vec2, why?: string): this {
		const home = to ?? this.squads.ai.view.home()
		return this.task(RETREAT, { ...(home && { at: point(home) }), ...(why && { why }) })
	}

	/**
	 * Walks a round of places, one after the other and back to the first, fighting what it meets on the way (an
	 * attack-move to each): a mission's guards on the road, a watch round the walls. Never over by itself: its owner
	 * says when
	 */
	patrol(points: readonly Vec2[]): this {
		return this.task(PATROL, { points: points.map(point) })
	}

	/** Takes a camp of creeps: fights there until the camp is cleared. Done `cleared` */
	creep(camp: Vec2): this {
		return this.task(CREEP, { at: point(camp) })
	}

	/**
	 * Carried by transports to a place it cannot walk to, let out on the land nearest it (the `drop` task): done
	 * `landed`, then what `then` says (an attack where it landed)
	 */
	drop(at: Vec2, transports: readonly number[], options: { then?: TaskOrder } = {}): this {
		return this.task(DROP, { at: point(at), transports: [...transports], ...(options.then && { then: options.then }) })
	}

	/** Sends its units an order (`move`, `hold`, the game's), all or some of them: counted as the task's last */
	order(order: OrderInit, units: readonly number[] = this.data.units, queue = false): void {
		units = this.living(units)
		if (!units.length) return
		this.squads.ai.send({ type: 'order', entities: [...units], order, ...(queue && { queue: true }) })
		this.sent()
	}

	/**
	 * Puts its units, all or some, in a stance, where the game has stances (`stancesPack`): those not in it already. A
	 * squad that holds is defensive, one sent to fight aggressive
	 */
	setStance(id: string, units: readonly number[] = this.data.units): void {
		if (!this.squads.ai.registry.command('stance')) return
		const change: number[] = []
		for (const unit of this.units()) {
			if (!units.includes(unit.id)) continue
			const now = (unit.components?.[stance.id] as string | undefined) ?? DEFAULT_STANCE
			if (now !== id) change.push(unit.id)
		}
		if (change.length) this.squads.ai.send(stanceCommand.make({ entities: change, stance: id }))
	}

	/**
	 * Sends its units to take a capture point of the game's (`capturePack`), by its id: they fight their way in and
	 * stand in it until it is theirs (`captured`), or it is gone (`lost`)
	 */
	capture(id: string): this {
		const found = capturePointsOf(this.squads.ai).find((each) => each.id === id)
		return this.task(CAPTURE, { point: id, ...(found && { at: point({ x: found.x, z: found.z }) }) })
	}

	/**
	 * Sends its units, all or some, to fight at a place, or a target there: an attack-move, or an attack. Those at that very
	 * order already are left to it (another squad they were in sent it, a moment ago)
	 */
	fight(at: Vec2, units: readonly number[] = this.data.units, target?: number, queue = false): void {
		const { ai } = this.squads
		units = this.living(units)
		if (!units.length) return
		this.setStance(DEFAULT_STANCE, units)
		const attack = { type: 'attack' as const, point: point(at), ...(target !== undefined && { target }), ...(queue && { queue: true }) }
		const told = orderKey({ ...attack, entities: [] })
		const kind = target === undefined ? 'attackMove' : 'attack'
		const entities = queue ? [...units] : units.filter((id) => ai.sentTo(id)?.key !== told || ai.view.byId(id)?.own?.order !== kind)
		if (entities.length) ai.send({ ...attack, entities })
		this.sent()
	}

	/**
	 * Of some of its units, those the picture has: a unit that died since the squads were last looked at (a task given by a
	 * goal before the `squads()` module ran) is no one to order
	 */
	private living(units: readonly number[]): readonly number[] {
		const { mine } = this.squads.ai.view
		return units.every((id) => mine.has(id)) ? units : units.filter((id) => mine.has(id))
	}

	/** Its units that stand with nothing to do: what lost its order, or never had one */
	idleUnits(): EntityState[] {
		return this.units().filter((unit) => !!unit.own && !unit.own.order && !unit.own.hidden)
	}

	/** Whether its last order was sent long enough ago to send one again (`RESEND` seconds): what keeps a stuck unit from being told every think */
	mayResend(): boolean {
		const state = this.data.task
		const { ai } = this.squads
		return !state || state.sent === undefined || ai.tick - state.sent >= RESEND * ai.session.tickRate
	}

	private sent(): void {
		if (this.data.task) this.data.task.sent = this.squads.ai.tick
	}
}

/**
 * Some squads together (`ai.squads.all()`, `idle()`): read as a list, told as one (`ai.squads.all().defend(home)`:
 * each squad is given the task)
 *
 * @beta
 */
export class SquadGroup implements Iterable<Squad> {
	constructor(
		/** The brain they are of */
		readonly ai: Brain,
		/** The squads */
		readonly squads: readonly Squad[]
	) {}

	/** Iterates the squads, so that the set reads as a list */
	[Symbol.iterator](): Iterator<Squad> {
		return this.squads[Symbol.iterator]()
	}

	/** How many squads */
	get length(): number {
		return this.squads.length
	}

	/** Their units together, as a set */
	units(): UnitSet {
		const { view } = this.ai
		const all = this.squads.flatMap((squad) => squad.units().items)
		all.sort((a, b) => view.indexOf(a) - view.indexOf(b))
		return new UnitSet(view, all)
	}

	/** How strong they are together */
	strength(): number {
		return this.units().strength()
	}

	/** Each given the same task */
	task<D extends object, M extends object>(def: TaskDef<D, M>, data: D & TaskCommon): this
	/** Gives each squad the same task, by its kind and data, and returns the set */
	task(kind: string, data?: TaskData): this
	task(kind: string | TaskDef, data: TaskData = {}): this {
		for (const squad of this.squads) squad.squads.give(squad, kind, data)
		return this
	}

	/** Tells each squad to attack a point, an entity or an entity id, as `Squad.attack` does, and returns the set */
	attack(target: Vec2 | EntityState | number, options: { avoid?: 'army' | false; then?: TaskOrder } = {}): this {
		for (const squad of this.squads) squad.attack(target, options)
		return this
	}

	/** Tells each squad to defend a place within a radius as `Squad.defend` does; does nothing without a place; returns the set */
	defend(at: Vec2 | undefined, radius?: number): this {
		if (at) for (const squad of this.squads) squad.defend(at, radius)
		return this
	}

	/** Tells each squad to hold at a place, or where it is, as `Squad.hold` does, and returns the set */
	hold(at?: Vec2): this {
		for (const squad of this.squads) squad.hold(at)
		return this
	}

	/** Tells each squad to move to a point as `Squad.move` does, and returns the set */
	move(at: Vec2): this {
		for (const squad of this.squads) squad.move(at)
		return this
	}

	/** Tells each squad to retreat to a point, or home when left out, as `Squad.retreat` does, and returns the set */
	retreat(to?: Vec2): this {
		for (const squad of this.squads) squad.retreat(to)
		return this
	}

	/** Each disbanded */
	disband(why?: string): void {
		for (const squad of [...this.squads]) squad.disband(why)
	}
}

/** The ids of units given as entities or ids, each once */
function ids(units: Iterable<EntityState | number>): number[] {
	const result: number[] = []
	for (const unit of units) {
		const id = typeof unit === 'number' ? unit : unit.id
		if (!result.includes(id)) result.push(id)
	}
	return result
}

/** A target as an attack's data: a place, or an entity and where it is */
function targetOf(ai: Brain, target: Vec2 | EntityState | number): { target?: number; at?: Vec2 } {
	if (typeof target === 'number') {
		const entity = ai.view.byId(target)
		return { target, ...(entity && { at: point(entity) }) }
	}
	if ('id' in target && typeof (target as EntityState).id === 'number') return { target: (target as EntityState).id, at: point(target) }
	return { at: point(target) }
}

/**
 * A brain's squads (`ai.squads`): made by its goals, rules and modules, watched by the `squads()` module each think
 * (`think`): the dead dropped, what the owner let go of let go of, each task looked at, regroups, retreats and
 * reinforcements seen to. Kept in the brain's memory (`BrainMemory.squads`)
 *
 * @beta
 */
export class Squads implements AiArea {
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'squads'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the computer player’s squads in a shape this brain does not read: they are let go of'

	private list: Squad[] = []
	private readonly tasks = new Map<string, TaskDef>()
	private thoughtAt = -1
	/** How a squad behaves where it says nothing and the brain's settings say nothing either: the `squads()` module's */
	private moduleOptions: SquadOptions = {}

	constructor(
		/** The brain they are the squads of */
		readonly ai: Brain,
		/** The tasks of the game's own its squads may be on (`AiSettings.squads.tasks`) */
		tasks: readonly TaskDef[] = []
	) {
		for (const def of TASKS) this.tasks.set(def.id, def)
		for (const def of tasks) this.define(def)
	}

	/** Puts the `squads()` module's options under the brain's settings */
	configure(options: SquadOptions): void {
		this.moduleOptions = options
	}

	/** How a squad behaves where it says nothing: the module's options, the brain's settings over them (`ai.settings.squads`) */
	get defaults(): SquadOptions {
		const { tasks: _tasks, ...settings } = this.ai.settings.squads ?? {}
		return { ...this.moduleOptions, ...settings }
	}

	/** Registers a task of the game's own, so that a squad on it is carried on after a load. Given by `BrainDef.squads.tasks` */
	define(def: TaskDef): void {
		const known = this.tasks.get(def.id)
		if (known && known !== def && TASKS.includes(known))
			throw new Error(`"${def.id}" is a task of the kit's: a task of the game's needs a name of its own`)
		this.tasks.set(def.id, def)
	}

	/** A kind of task by its id: the kit's, or one registered */
	taskDef(id: string): TaskDef | undefined {
		return this.tasks.get(id)
	}

	/**
	 * Makes a squad of units under a name (one of that name already is disbanded first), with how it behaves where it
	 * is not the brain's way. Whose it is (`owner`): what `options.owner` names (a goal makes its own with
	 * `claimed.squad`), else its own (`squad:<name>`). A goal's squad is made of what the goal holds, and what
	 * nothing holds is given to it; a squad of a rule or a module takes its units from whatever holds them (the goal
	 * told: `stop('told')`) and holds them until it is disbanded. A unit in another squad leaves it
	 */
	make(name: string, units: Iterable<EntityState | number>, options: SquadOptions & { owner?: string } = {}): Squad {
		if (!name) throw new Error('A squad needs a name')
		const { ai } = this
		const { owner: named, ...own } = options
		const owner = named ?? `squad:${name}`
		const old = this.named(name)
		if (old) this.disband(old, 'made anew', old.owner !== owner)
		// the brain's settings (Groups Flee, the odds it falls back at), the squad's own over them
		const behaves = { ...this.defaults, ...own }
		const squad = new Squad(this, { name, owner, units: [], options: behaves, size: 0, made: ai.tick, retreats: 0 })
		this.list.push(squad)
		this.enlist(squad, ids(units))
		squad.data.size = squad.data.units.length
		squad.changed(`made by ${owner === `squad:${name}` ? 'itself' : owner}: ${plural(squad.data.units.length)}`)
		return squad
	}

	/**
	 * Puts units in a squad: those its owner may have (held by it, or given from the pool for a goal; taken for a rule's
	 * or a module's), out of any other squad. Those put in, by id
	 */
	enlist(squad: Squad, wanted: number[]): number[] {
		const { goals, view, session, tick } = this.ai
		const owner = squad.data.owner
		const units = wanted.filter((id) => view.mine.has(id) && !squad.data.units.includes(id))
		if (!units.length) return []
		let put: number[]
		if (goals.get(owner)) {
			// a goal's: what it holds, and what nothing holds given to it; what another holds is not its to have
			goals.give(owner, units)
			put = units.filter((id) => goals.holder(id) === owner)
		} else {
			// a rule's, a module's, its own: taken from whoever holds them, for as long as the hold it is under lasts
			const hold = goals.held(owner)
			const seconds = !hold || hold.kept ? Infinity : Math.max(1, (hold.until - tick) / session.tickRate)
			goals.take(units, 'told', { id: owner, seconds })
			put = units.filter((id) => goals.held(owner)?.units.includes(id))
		}
		if (!put.length) return put
		// in one squad at a time
		for (const other of [...this.list]) {
			if (other === squad || !other.data.units.some((id) => put.includes(id))) continue
			other.data.units = other.data.units.filter((id) => !put.includes(id))
			other.changed(`${plural(put.length)} went to ${squad.name}`)
			if (!other.data.units.length) this.disband(other, `its units went to ${squad.name}`)
		}
		// what died since the squads module last looked is dropped as the new come in: the order is the picture's
		squad.data.units = squad.data.units.filter((id) => view.mine.has(id))
		squad.data.units.push(...put)
		squad.data.units.sort((a, b) => view.indexOf(view.byId(a)!) - view.indexOf(view.byId(b)!))
		return put
	}

	/** A squad by name: none for one there is not */
	named(name: string): Squad | undefined {
		return this.list.find((squad) => squad.data.name === name)
	}

	/** Every squad, as made */
	all(): SquadGroup {
		return new SquadGroup(this.ai, this.list)
	}

	/** The squads with nothing to do: told nothing, or their task over */
	idle(): SquadGroup {
		return new SquadGroup(
			this.ai,
			this.list.filter((squad) => squad.idle)
		)
	}

	/** The squads a goal, rule or module owns */
	of(owner: string): SquadGroup {
		return new SquadGroup(
			this.ai,
			this.list.filter((squad) => squad.data.owner === owner)
		)
	}

	/** The squad a unit is in, by the unit or its id: none for a unit in none */
	squadOf(unit: EntityState | number): Squad | undefined {
		const id = typeof unit === 'number' ? unit : unit.id
		return this.list.find((squad) => squad.data.units.includes(id))
	}

	/** The player's units nothing holds (`ai.goals.pool`, buildings left out): what a squad is made of, or reinforced from */
	pool(): UnitSet {
		return this.ai.goals.pool().units()
	}

	/** Disbands a squad: a squad that held its units itself lets them go back to the pool */
	disband(squad: Squad, why = 'disbanded', letGo = true): void {
		const index = this.list.indexOf(squad)
		if (index < 0) return
		this.list.splice(index, 1)
		const { goals } = this.ai
		if (letGo && !goals.get(squad.data.owner) && goals.held(squad.data.owner)) {
			// what it held is let go of; a hold it shares with other squads of its owner keeps theirs
			const others = new Set(this.list.filter((other) => other.data.owner === squad.data.owner).flatMap((other) => other.data.units))
			goals.drop(
				squad.data.owner,
				squad.data.units.filter((id) => !others.has(id))
			)
		}
		if (squad.data.units.length || why !== 'made anew') this.ai.decide(`squad ${squad.name} disbanded: ${why}`, { kind: 'squad' })
	}

	/**
	 * Gives a squad a task: what it was doing is over, and the new one's first orders go at once. What it has now is what
	 * reinforcements make up to from then on (`SquadData.size`), but for a task it goes on to by itself (`going on`: a
	 * task's `then`, a fall back on the odds), which keeps what the task before was given. The task it is on given
	 * again changes nothing, its `size` kept: what it lost since is what reinforcements make up
	 */
	give(squad: Squad, kind: string | TaskDef, data: TaskData, goingOn = false): void {
		const { ai } = this
		const def = typeof kind === 'string' ? this.tasks.get(kind) : kind
		if (!def)
			throw new Error(
				`The squad "${squad.name}" was given a task "${String(kind)}" the brain does not know: list it in its squads' tasks (defineTask)`
			)
		if (typeof kind !== 'string' && !this.tasks.has(def.id)) this.define(def)
		const before = squad.data.task
		// the task it is on already, given again (a goal's run each think): it goes on as it is, and nothing is sent again
		if (before && before.done === undefined && before.kind === def.id && sameData(before.data, data)) return
		const state: TaskState = { kind: def.id, data: { ...data }, since: ai.tick, phase: 'starting', phaseSince: ai.tick, memory: {} }
		squad.data.task = state
		if (!goingOn) squad.data.size = squad.data.units.length
		squad.changed(before && before.done === undefined ? `${before.kind} → ${def.id}` : `on to ${def.id}`)
		if (squad.data.units.length) def.start(ai, squad, state)
	}

	/**
	 * Looks at every squad, once a think: its units (the dead, and what its owner let go of, dropped; a squad of a goal
	 * that stopped disbanded), then its task (retreat on the odds, the task's own look, regroup, reinforcements). What the
	 * `squads()` module runs; a module may call it sooner
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt !== ai.tick) {
			this.thoughtAt = ai.tick
			this.prune()
			this.advancing = [...this.list]
			this.cursor = 0
		} else if (!this.advancing) return
		// each squad looked at in turn, as many as the tick's budget has room for (F2, `ai.budget`): a think sliced over
		// ticks goes on from the next squad at the next tick, over the same picture
		const squads = this.advancing
		for (; this.cursor < squads.length; this.cursor++) {
			const squad = squads[this.cursor]
			this.advance(squad)
			if (!ai.budget.spent(squad.data.units.length || 1) && this.cursor + 1 < squads.length) {
				this.cursor++
				return ai.budget.later()
			}
		}
		this.advancing = undefined
	}

	/** The squads still to be looked at this think, where a pass stopped for the tick's budget, and the next of them */
	private advancing: Squad[] | undefined
	private cursor = 0

	/** Every squad's units looked at, as a think begins: the dead and what its owner let go of dropped, a squad with none left disbanded */
	private prune(): void {
		const { ai } = this
		const { goals, view } = ai
		for (const squad of [...this.list]) {
			const hold = goals.held(squad.data.owner)
			if (!hold) {
				this.disband(squad, `${squad.data.owner} let go`, false)
				continue
			}
			// what a rule's or a module's hold has that is gone is let go of: with no goals in the brain, nothing else does
			if (!goals.get(squad.data.owner) && hold.units.some((id) => !view.mine.has(id))) hold.units = hold.units.filter((id) => view.mine.has(id))
			const kept = squad.data.units.filter((id) => hold.units.includes(id) && view.mine.has(id) && view.byId(id)!.health > 0)
			if (kept.length !== squad.data.units.length) squad.data.units = kept
			if (!kept.length) {
				squad.finish('wiped')
				this.disband(squad, 'none of its units left', false)
			}
		}
	}

	/** One squad's think: retreat on the odds, the task's own look, then on to the next task, regroup, reinforcements */
	private advance(squad: Squad): void {
		const { ai } = this
		const state = squad.data.task
		const def = state && this.tasks.get(state.kind)
		const handles = def?.handles ?? []
		if (state && def && state.done === undefined) {
			if (!handles.includes('retreat') && this.losing(squad)) return
			const over = def.done?.(ai, squad, state)
			if (over) squad.finish(over)
			else def.think(ai, squad, state)
			if (state.done === undefined && !handles.includes('regroup') && state.data.regroup !== false) this.regroup(squad, state, def)
			const then = state.data.then as TaskOrder | undefined
			if (state.done !== undefined && state.done !== 'lost' && state.done !== 'wiped' && then?.kind && this.tasks.has(then.kind)) {
				this.give(squad, then.kind, then.data ?? {}, true)
			}
		}
		if (squad.data.options.reinforce && !handles.includes('reinforce')) this.reinforce(squad)
	}

	/**
	 * Whether a squad in a fight away from home is losing it (its odds under `retreatAt`), and so falls back: its task
	 * becomes `retreat`, home, and it is said why
	 */
	private losing(squad: Squad): boolean {
		const { ai } = this
		const { view } = ai
		const at = squad.data.options.retreatAt ?? 0.3
		if (at === false || !(at > 0)) return false
		const units = squad.units()
		const middle = units.centre()
		const home = view.home()
		if (!middle || !home) return false
		const safe = squad.data.options.home ?? 20
		if (distSq(middle, home) < safe * safe) return false
		const foes = view.hostile.units().alive().near(middle, FIGHT_REACH)
		if (!foes.length || !foes.some((foe) => units.some((unit) => distSq(unit, foe) <= ENGAGED * ENGAGED))) return false
		const odds = view.strength.odds(units.near(middle, FIGHT_REACH), foes)
		if (odds >= at) return false
		const was = squad.data.task?.kind ?? 'nothing'
		squad.data.retreats++
		this.give(squad, 'retreat', { at: point(home), why: 'odds' }, true)
		ai.decide(`squad ${squad.name} falls back home with ${plural(units.length)}: ${was} lost (odds ${odds.toFixed(2)} under ${at})`, {
			kind: 'squad'
		})
		return true
	}

	/**
	 * Regroups a squad that is strung out on its way: too many of its units (`regroupWhen`) further than `spread` from its
	 * middle, and no fight near. It gathers in its middle and goes on once together, or once it has waited long enough: then
	 * it goes a good way before it stops for them again
	 */
	private regroup(squad: Squad, state: TaskState, def: TaskDef): void {
		const { ai } = this
		const units = squad.units()
		if (units.length < 3) return
		const middle = units.centre()!
		const spread = squad.spread()
		if (state.phase === 'regrouping') {
			const together = units.every((unit) => distSq(unit, middle) <= spread * spread * 0.36)
			if (together || ai.tick - state.phaseSince >= REGROUP_FOR * ai.session.tickRate) {
				// on its way again: the task sends what it sends as it begins
				def.start(ai, squad, state)
				if (!together) state.waited = point(middle)
				ai.decide(`squad ${squad.name} regrouped${together ? '' : ' as much as it waits for'}: on with ${state.kind}`, { kind: 'squad' })
			}
			return
		}
		if (state.phase !== 'going') return
		const when = squad.data.options.regroupWhen ?? 0.4
		if (when === false) return
		const strayed = units.filter((unit) => distSq(unit, middle) > spread * spread).length
		if (strayed <= units.length * when) return
		if (state.waited && distSq(state.waited, middle) < spread * spread * WAITED * WAITED) return
		if (ai.view.hostile.alive().near(middle, FIGHT_REACH).length) return
		state.phase = 'regrouping'
		state.phaseSince = ai.tick
		// (the middle itself may be a wood or a cliff: as near to it as one on foot can come)
		const walker = units.where((_, def) => !def.flying).nearest(middle)
		const route = walker && ai.view.findPath(walker, middle)
		squad.order({ type: 'move', point: point(route?.[route.length - 1] ?? middle) })
		ai.decide(`squad ${squad.name} regroups at ${where(middle)}: ${strayed} of ${units.length} strung out`, { kind: 'squad' })
	}

	/**
	 * Makes up what a squad lost since its task began from the pool: the idle fighters nothing holds, the nearest
	 * first, given to its owner and sent to join it. Never a hero: one crossing the map alone to a fight dies on the
	 * way, and heroes are sent with a squad, not after it. Not while it falls back, nor more often than every few seconds
	 */
	private reinforce(squad: Squad): void {
		const { ai } = this
		const { data } = squad
		const missing = data.size - data.units.length
		if (missing <= 0 || (data.task?.kind === 'retreat' && data.task.done === undefined)) return
		if (data.nextReinforce !== undefined && ai.tick < data.nextReinforce) return
		data.nextReinforce = ai.tick + REINFORCE_EVERY * ai.session.tickRate
		const join = squad.centre() ?? this.whereOf(squad) ?? ai.view.home()
		if (!join) return
		// not a hero (sent with a squad, never after it), nor the wounded (one walking alone into the fight it fled dies there)
		const { strength } = ai.view
		const free = [...this.pool().fighters().idle()]
			.filter((unit) => !heroOfState(unit) && unit.health >= WOUNDED * (unit.maxHealth ?? strength.statsOf(unit).health))
			.sort((a, b) => distSq(a, join) - distSq(b, join) || a.id - b.id)
		const chosen = free.slice(0, missing).map((unit) => unit.id)
		if (!chosen.length) return
		const size = data.size
		squad.add(chosen, 'reinforced')
		data.size = size
		const added = chosen.filter((id) => data.units.includes(id))
		if (!added.length) return
		// to where it is, fighting what they meet on the way
		ai.send({ type: 'attack', entities: added, point: point(join) })
		ai.decide(`squad ${squad.name} reinforced with ${plural(added.length)}`, { kind: 'squad' })
	}

	/** The place a squad's task is about: none for a task about no place */
	whereOf(squad: Squad): Vec2 | undefined {
		const state = squad.data.task
		const def = state && this.tasks.get(state.kind)
		return state && def?.where?.(this.ai, squad, state)
	}

	/**
	 * The way to a place round where the enemy is strong (`avoid: 'army'`): the waypoint to go by, where the straight way
	 * crosses their strength (the threat map, with what is remembered of their towers, and their army as last seen) and a
	 * way round is less hot, tried on either side and then further out, twice at most. A heuristic, not a safe route:
	 * none where the straight way is cool enough, or where there is no way round (`note` says so)
	 */
	route(from: Vec2, to: Vec2, squad: Squad): { waypoints: Vec2[]; note?: string } {
		const { ai } = this
		const { view } = ai
		const units = squad.units()
		const flying = units.length > 0 && units.every((unit) => !!view.def(unit).flying)
		const layer: Layer = flying ? 'air' : 'ground'
		const seen = ai.def.knowledge === false ? [] : ai.knowledge.enemy.armySeen(AVOID_SEEN)
		const danger = (at: Vec2) => {
			let enemy = view.threat.at(at, { layer, remembered: true }).enemy
			for (const army of seen) if (distSq(army.at, at) < 12 * 12) enemy += army.strength
			return enemy
		}
		// the hottest place along a way, looked at every few units of it
		const hottest = (path: readonly Vec2[]) => {
			let worst = { at: path[0] ?? from, enemy: 0 }
			for (let i = 1; i < path.length; i++) {
				const a = path[i - 1]
				const b = path[i]
				const steps = Math.max(1, Math.ceil(Math.sqrt(distSq(a, b)) / 6))
				for (let s = 1; s <= steps; s++) {
					const at = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps }
					const enemy = danger(at)
					if (enemy > worst.enemy) worst = { at, enemy }
				}
			}
			return worst
		}
		const straight = view.findPath(from, to, flying) ?? [from, to]
		const worst = hottest([from, ...straight])
		// what the squad would rather not walk into: half its own strength
		const bearable = Math.max(1e-9, units.strength() * 0.5)
		if (worst.enemy <= bearable) return { waypoints: [] }
		const { width, depth } = view.session.terrain
		const dx = to.x - from.x
		const dz = to.z - from.z
		const length = Math.sqrt(dx * dx + dz * dz) || 1
		const aside = { x: -dz / length, z: dx / length }
		let best: { at: Vec2; enemy: number } | undefined
		for (let attempt = 0; attempt < 2; attempt++) {
			const far = DETOUR * (1 + attempt / 2)
			for (const side of [1, -1]) {
				const at = {
					x: Math.min(width - 1, Math.max(1, worst.at.x + aside.x * far * side)),
					z: Math.min(depth - 1, Math.max(1, worst.at.z + aside.z * far * side))
				}
				const there = view.findPath(from, at, flying)
				const on = there && view.findPath(at, to, flying)
				if (!there || !on) continue
				const enemy = Math.max(hottest([from, ...there]).enemy, hottest([at, ...on]).enemy)
				if (!best || enemy < best.enemy) best = { at, enemy }
			}
			if (best && best.enemy <= bearable) return { waypoints: [point(best.at)], note: `round ${where(worst.at)} by ${where(best.at)}` }
		}
		if (best && best.enemy < worst.enemy)
			return { waypoints: [point(best.at)], note: `no way round ${where(worst.at)} that is safe: by ${where(best.at)}, the least hot` }
		return { waypoints: [], note: `no way round ${where(worst.at)}: straight` }
	}

	/** Every squad as the report shows it */
	report(): SquadReport[] {
		return this.list.map((squad) => {
			const { data } = squad
			const units = squad.units()
			const middle = units.centre()
			const state = data.task
			const at = this.whereOf(squad)
			return {
				name: data.name,
				owner: data.owner,
				units: [...data.units],
				strength: units.strength(),
				...(middle && { at: pair(middle) }),
				size: data.size,
				...(state && {
					task: {
						kind: state.kind,
						phase: state.phase,
						since: state.since,
						...(at && { at: pair(at) }),
						...(state.done !== undefined && { done: state.done })
					}
				}),
				retreats: data.retreats,
				...(data.changed && { changed: { ...data.changed } })
			}
		})
	}

	/** What the squads are, for a save: copies */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.all().length > 0
	}

	/** Gives the squads' data as plain data for a save of the brain */
	save(): SquadsMemory {
		return { v: 1, squads: this.list.map((squad) => structuredClone(squad.data)) }
	}

	/** Takes back what `save` gave: whether it was read. A squad on a task the brain does not know is kept, and does nothing */
	restore(memory: unknown): boolean {
		const given = memory as SquadsMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1 || !Array.isArray(given.squads)) return false
		this.list = given.squads
			.filter((data) => data && typeof data.name === 'string' && Array.isArray(data.units))
			.map((data) => new Squad(this, structuredClone(data)))
		for (const squad of this.list) {
			const kind = squad.data.task?.kind
			if (kind && !this.tasks.has(kind))
				this.ai.log.info('ai', `the squad "${squad.name}" is on a task "${kind}" this brain does not know: it waits`, { squad: squad.name })
		}
		return true
	}
}

/** The share of its health under which a unit is not sent as a reinforcement */
const WOUNDED = 0.5

/** Whether two tasks' data say the same: plain data, field by field */
function sameData(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
	if (Array.isArray(a) !== Array.isArray(b)) return false
	const keys = Object.keys(a).filter((key) => (a as Record<string, unknown>)[key] !== undefined)
	const others = Object.keys(b).filter((key) => (b as Record<string, unknown>)[key] !== undefined)
	return keys.length === others.length && keys.every((key) => sameData((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

/**
 * The squads module: looks at every squad of the brain each think (`ai.squads.think`), after the goals, the rules and
 * the words that make them: their units, their tasks, regroups, retreats, reinforcements. With how they behave where the
 * brain's definition and the seat's options say nothing
 *
 * @beta
 */
export const squads = (options: SquadsOptions = {}): AiModuleDef =>
	defineModule({
		id: 'squads',
		make: (ai: Brain): AiModule => {
			for (const def of options.tasks ?? []) ai.squads.define(def)
			const { tasks: _tasks, ...defaults } = options
			ai.squads.configure(defaults)
			return {
				id: 'squads',
				phase: 'act',
				after: ['goals'],
				think: () => ai.squads.think()
			}
		}
	})

declare module './area' {
	interface AreaMemories {
		squads?: SquadsMemory
	}
}
