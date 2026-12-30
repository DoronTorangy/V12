import { baseStats, constructionOf, type ResourceId, type UnitTypeDef } from '#engine/defs'
import type { AiArea } from './area'
import type { AiReport } from './report'
import { queueOf } from '#engine/systems/productionQueue'
import { builtSoFar } from '#engine/systems/construction'
import { snapshotOf } from '#engine/components'
import { distSq, type Vec2 } from '#engine/math'
import { gathering } from '#engine/orders/harvest'
import type { EntityState } from '#engine/session/protocol'
import { gathers } from '#engine/shared'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { type AiCondition, evaluate } from './rules'
import type { Base, UnitSet } from './view'
import { pair, point, where } from './geometry'
import { ENGAGED, HALL_REACH } from './reach'

/*
 * The economy (AI plan, C4): the workers, base by base. The old melee player sent an idle worker to the nearest mine
 * with a hall by it and trained workers while it had fewer than so many a hall; nothing kept count of where they
 * worked, so a new hall by a second mine was staffed only by what it trained itself, a mine past what it could take
 * kept getting more, and a raid on the mine was met by workers mining on. This is what a player watches on their
 * economy, written down:
 *
 * - **Workers per base, per resource** (`workersPer`): so many on the money at each base, so many on the other
 *   resource (harvest priorities, a town at a time). An idle worker goes where the most are missing, the
 *   nearest base first among equals.
 * - **Saturation** (`saturate`): a mine takes only so many workers before more of them only queue at it. A worker in
 *   a mine it enters one at a time (`resource.entered`, `slots`) is inside for its gather time, then walks to the hall
 *   and back: while it walks, others go in, so a mine serves as many as fit in one round trip, `slots × (1 + walk /
 *   gather)`, rounded up (five, for a mine twelve steps from a hall). A deposit worked from beside it (a tree) serves
 *   as many as it has slots, by home or, where none is near home, the woods nearest it however far. What stands on a
 *   mine to gather it (`builtOn`, a cursed mine) serves its `gatherers`.
 *   Workers past what their base's deposits serve are not trained.
 * - **Rebalancing**: a base whose deposits ran out, or that has more on them than they serve, gives what it has spare
 *   to a base that is short (a new expansion): workers walk over rather than wait for the new hall to train its own.
 * - **Training** workers at every hall that stands, up to what the bases want together, and a builder or so more
 *   (`builders`): a worker sent to build is off its mine meanwhile.
 * - **Expansions** (`expansions`, `expandWhen`): another hall by a mine nobody has a hall at, near enough home, once
 *   the condition holds (time and an army building, when left out): a want of the build plan, which saves up for it,
 *   sends a worker to look at the ground first where nobody has (the settler), and builds it anew when lost.
 * - **Workers flee a raid** (`workersFlee`): workers a raid is on, at a base its fighters do not hold, walk to the
 *   nearest base no enemy is at, and back to work at their own once it has stood clear a while.
 * - **What goes up by builders** gets one where nobody works on it, and **what the money is gathered at** where it
 *   has to stand on the mine first (`builtOn`) is built at each hall before anything else.
 *
 * Mending and building anew what was lost are the build plan's (B3: `repair`, `rebuild`). What the economy remembers
 * (who fled from where) is plain data in the brain's memory (`BrainMemory.economy`).
 */

/** How far from home a mine is taken for another hall: further is across the map */
const EXPAND_REACH = 64
/** A point so far from a place on the way to another */
function towards(from: Vec2, to: Vec2, distance: number): Vec2 {
	const length = Math.sqrt(distSq(from, to))
	if (length <= distance) return { x: to.x, z: to.z }
	return { x: from.x + ((to.x - from.x) / length) * distance, z: from.z + ((to.z - from.z) / length) * distance }
}

/** How far from a mine's middle its side is, a mine being 3 or 4 wide: where a route to it goes */
const MINE_SIDE = 3.5
/** How far from a mine's middle a route may end and the mine still count as walked to: by its side, a mine being 3 or 4 wide */
const MINE_WALK_REACH = 6
/** How near a base what is at it is */
const AT_BASE = 20
/** How far round the nearest tree the woods go that home gathers from, where none is near home */
const WOODS = 12
/** The odds of the base's fighters near a worker against the foes on it, under which the worker runs */
const FLEE_UNDER = 0.5
/** Seconds a base a worker fled from stands clear before it goes back */
const CLEAR_FOR = 5
/** How near its builder a building half built is being worked on */
const AT_SITE = 10
/** How many workers rebalancing moves in a think: a few at a time, so that a base never empties at once */
const MOVE_AT_ONCE = 3
/** Seconds the other resource runs short, with the money piling up, before one more worker goes to it (AI2) */
const BLOCKED = 15
/** What counts as the other resource running short, and as the money piling up: what little a building or a unit costs of it, and enough for most */
const SHORT_UNDER = 100
const PILED = 300
/** How many more workers on the other resource at most, for what waits on it */
const MORE_AT_MOST = 3
/** What the economy holds the workers that fled by (`ai.goals.take`): no goal sends them anywhere until they are back */
const FLED = 'economy:fled'

/**
 * How many workers a base wants on each resource (`EconomyOptions.workersPer`): as numbers by resource id, or a
 * function of the base (`index` 0 is home)
 *
 * @beta
 */
export type WorkersPer = Partial<Record<ResourceId, number>> | ((ai: Brain, base: Base, index: number) => Partial<Record<ResourceId, number>>)

/**
 * How a brain runs its economy (`BrainDef.economy`, the seat's `AiOptions.economy` over it, the `economy()` module's
 * own under both). Every field has a data form a save keeps; the function forms are the brain's to give again
 *
 * @beta
 */
export interface EconomyOptions {
	/** Workers on the game's money at each base, where `workersPer` says nothing of it: 8 when left out */
	workers?: number
	/** Workers on the other resource, at home only, where `workersPer` says nothing of it: 3 when left out */
	lumberjacks?: number
	/**
	 * Workers on each resource at each base (`WorkersPer`): `{ gold: 5, lumber: 3 }` at every base, or a function of the
	 * base for one that differs (home, an expansion). What it leaves out is `workers` and `lumberjacks`
	 */
	workersPer?: WorkersPer
	/** Whether a base wants no more workers on a deposit than it serves (see the file's comment): yes when left out */
	saturate?: boolean
	/** Whether its halls train workers up to what the bases want: yes when left out */
	trainWorkers?: boolean
	/**
	 * Workers trained past what the bases want, to build with: a worker sent to build is off the mine meanwhile, and a
	 * mine with only as many as it serves would gather less. 1 when left out
	 */
	builders?: number
	/**
	 * How important the price of a worker is to the purse (`Purse`): as the soldiers' when left out, so that whatever saves
	 * up goes before it. Over that of a hero or a hall, the workers that will pay for them come first
	 */
	workersPriority?: number
	/** Halls to have past the first, each by a mine nobody has a hall at: the seat's `expansions`, else none */
	expansions?: number
	/**
	 * When it may expand: a condition (`AiCondition`, as data or a function). Four minutes in and with a building that
	 * trains soldiers, when left out
	 */
	expandWhen?: AiCondition
	/** Whether workers a raid is on walk to a base no enemy is at, and back once theirs is clear: yes when left out */
	workersFlee?: boolean
}

/**
 * What the economy remembers between thinks, as a save keeps it: the workers that fled a raid
 *
 * @beta
 */
export interface EconomyMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Each worker that fled, by id: the base it fled (its middle), where to, since when, and since when its base stood clear */
	fled: Record<string, { from: Vec2; to: Vec2; since: number; clear?: number }>
	/**
	 * Workers more on the other resource at home, while it runs short with the money piling up (AI2): one more each
	 * `BLOCKED` seconds it stays so, at most `MORE_AT_MOST`, one fewer each twice that once it is not. Since when it has
	 * been short (`since`) or not (`easy`), and who was sent to it lately (`moved`)
	 */
	material?: { more: number; since?: number; easy?: number; moved?: Record<string, number> }
}

/**
 * One base as the economy sees it (`ai.economy.bases()`, the report): its deposits, what they serve, the workers it
 * wants and has on each resource
 *
 * @beta
 */
export interface EconomyBase {
	/** The view's base */
	base: Base
	/** Its deposits it gathers from, by resource: those of the money with a hall by them (or something of its own on them), the rest near it */
	deposits: Partial<Record<ResourceId, EntityState[]>>
	/** How many workers its deposits of each resource serve at once */
	serves: Partial<Record<ResourceId, number>>
	/** How many it wants on each resource: what it is to have, no more than what is served where it saturates */
	wants: Partial<Record<ResourceId, number>>
	/** The workers at work on each resource at it, by id */
	working: Partial<Record<ResourceId, number[]>>
}

/**
 * The economy as the report shows it (`AiReport.economy.bases`, `fled`): each base with what it wants and has, the
 * workers that fled, how many it trains, what the next expansion waits for
 *
 * @beta
 */
export interface EconomyReport {
	/** The bases, each with where it is, its hall's entity id and per resource the workers working, wanted and served by it */
	bases: { at: [number, number]; hall: number; workers: Record<ResourceId, [working: number, wants: number, serves: number]> }[]
	/** The workers that fled a raid, each with the unit's id, the place it fled and the tick it fled at */
	fled: { unit: number; from: [number, number]; since: number }[]
	/** Workers it has, those queued counted, and what its bases want together */
	workers: [have: number, want: number]
	/** Where the next hall goes, and what it waits for: the build plan's status of the want */
	expansion?: string
}

/**
 * The id of the want for another hall, on the build plan
 *
 * @internal
 */
export const EXPAND_WANT = 'economy.expand'

/**
 * A brain's economy (`ai.economy`): its workers, base by base, run by the `economy()` module each think (`think`), or
 * by the melee player's turn, and asked by whoever wants to know (`bases`, `freeMine`, `waiting`). Kept in the brain's
 * memory (`BrainMemory.economy`)
 *
 * @internal
 */
export class Economy implements AiArea {
	/** What finds it on a brain (`ai.area(Economy)`): made the first time a module asks for it */
	static readonly id = 'economy'
	/** Makes the economy of a brain; what `ai.area(Economy)` calls the first time a module asks for it */
	static make(ai: Brain): Economy {
		return new Economy(ai)
	}
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'economy'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the computer player’s economy in a shape this brain does not read: it starts afresh'

	/** Whether an `economy()` module is in the brain, or the melee player runs it: without one, nothing here runs by itself */
	enabled = false
	/**
	 * Whether everything else waits for what the money is gathered at (`builtOn`, a cursed mine), with none of it
	 * standing and none on its way: there is no money without it
	 */
	waiting = false
	private memory: EconomyMemory = { v: 1, fled: {} }
	private moduleOptions: EconomyOptions = {}
	private thoughtAt = -1
	private found: { tick: number; bases: EconomyBase[] } | undefined
	private trained = 0

	constructor(
		/** The brain it runs the economy of */
		readonly ai: Brain
	) {}

	/** Puts the `economy()` module's options under the brain's settings: what the module is made with */
	configure(options: EconomyOptions): void {
		this.moduleOptions = options
		this.enabled = true
	}

	/** How it runs the economy: the module's options, the brain's settings over them (`ai.settings.economy`) */
	get options(): EconomyOptions {
		return this.ai.cache('economy.options', () => ({ ...this.moduleOptions, ...this.ai.settings.economy }))
	}

	/** How many of a unit type its buildings have queued: on their way, for what is counted as had */
	private queued(type: string): number {
		let count = 0
		for (const entity of this.ai.view.mine) for (const item of queueOf(entity)) if (item.kind === 'unit' && item.id === type) count++
		return count
	}

	/** What a base wants on a resource where nothing caps it: `workersPer`, then `workers` on the money everywhere, `lumberjacks` on the other at home */
	private asked(kind: ResourceId, base: Base, index: number): number {
		const options = this.options
		const per = typeof options.workersPer === 'function' ? options.workersPer(this.ai, base, index) : (options.workersPer ?? {})
		const asked = per[kind] ?? (kind === this.money ? (options.workers ?? 8) : index === 0 ? (options.lumberjacks ?? 3) : 0)
		// more at home while what it saves for waits on it (AI2)
		return kind === this.material && index === 0 ? asked + (this.memory.material?.more ?? 0) : asked
	}

	/** The game's money: what most things cost (`Registry.currency`), the first resource where it names none */
	get money(): ResourceId {
		const { registry } = this.ai
		return registry.currency ?? registry.resources[0]?.id ?? ''
	}

	/** The other resource workers gather, where the game has one (lumber, in melee) */
	get material(): ResourceId | undefined {
		return this.ai.registry.resources.find((resource) => resource.id !== this.money)?.id
	}

	/** What gathers: the first worker type the player can make (`worker` role) */
	get worker(): UnitTypeDef | undefined {
		return this.ai.view.typesOf('worker')[0]
	}

	/** What stands on a mine to gather it there (`topper` role: `builtOn` the money), where the game has one */
	get topper(): UnitTypeDef | undefined {
		return this.ai.view.typesOf('topper')[0]
	}

	/**
	 * What gathers the other resource where the worker does not (a ghoul, who fights too): of the gatherers the player
	 * can make, the first that gathers it. The worker where it does
	 */
	get lumberjack(): UnitTypeDef | undefined {
		const { worker, material } = this
		if (material === undefined || !worker || gathers(worker, material)) return worker
		return this.ai.view.typesOf('gatherer').find((def) => def.kind === 'unit' && def !== worker && gathers(def, material))
	}

	/** Whether a building takes deposits of a resource (`dropOff`) */
	private takes(def: UnitTypeDef, kind: ResourceId): boolean {
		return def.dropOff === true || (Array.isArray(def.dropOff) && def.dropOff.includes(kind))
	}

	/**
	 * Its bases as the economy sees them, once a think: each of the view's bases (home first) with the deposits it
	 * gathers from, what they serve, the workers it wants and those at work there
	 */
	bases(): EconomyBase[] {
		const { ai } = this
		if (this.found?.tick === ai.tick) return this.found.bases
		const { view } = ai
		const { money, material, topper, worker } = this
		const saturate = this.options.saturate ?? true
		const halls = view.mine
			.buildings()
			.finished()
			.where((_, def) => this.takes(def, money))
		const toppers = topper ? view.mine.ofType(topper.id).finished() : undefined
		const mines = view.resources.ofResource(money).alive()
		const reach = HALL_REACH * HALL_REACH
		const bases: EconomyBase[] = view.bases().map((base, index) => {
			const deposits: EconomyBase['deposits'] = {}
			const serves: EconomyBase['serves'] = {}
			// the money: the mines with a hall of its own by them, at this base; or, where the money is gathered at what
			// stands on a mine, those with one of its own on them
			const served = mines.filter((each) => {
				if (toppers) return toppers.some((top) => top.x === each.x && top.z === each.z && base.buildings.has(top.id))
				// (of two halls by one mine, the nearer)
				const hall = halls.nearest(each)
				return !!hall && distSq(hall, each) < reach && base.buildings.has(hall.id)
			})
			deposits[money] = served
			serves[money] = served.reduce((sum, each) => sum + this.serving(each, base), 0)
			if (material !== undefined) {
				let trees = view.resourcesNear(base).ofResource(material).alive().items
				// none by home (a hall away from the woods): the woods nearest it, however far, or home would never want any
				if (!trees.length && index === 0) {
					const nearest = view.resources.ofResource(material).alive().nearest(base.at)
					if (nearest) trees = view.resourcesNear(nearest, WOODS).ofResource(material).alive().items
				}
				deposits[material] = trees as EntityState[]
				serves[material] = trees.reduce((sum, each) => sum + (view.def(each).resource?.slots ?? 1), 0)
			}
			const wants: EconomyBase['wants'] = {}
			for (const kind of [money, ...(material !== undefined ? [material] : [])]) {
				// the workers only want what they can gather: the other resource is the lumberjacks' where they do not
				if (!worker || !gathers(worker, kind)) continue
				const want = this.asked(kind, base, index)
				wants[kind] = saturate ? Math.min(want, serves[kind] ?? 0) : (serves[kind] ?? 0) > 0 ? want : 0
			}
			return { base, deposits, serves, wants, working: {} }
		})
		// who works where: each harvesting worker at the base nearest where it walks to (the mine, or the hall it brings
		// what it carries to: either is its base's; one sent to another base counts there on its way), else where it is,
		// on what it carries (or what it walks to)
		// (a tower that stands far out is a base with nothing to bring anything to: nobody works there)
		const staffed = bases.filter(({ base }) => !!view.def(base.centre).dropOff)
		if (worker) {
			for (const unit of view.mine.ofType(worker.id)) {
				if (unit.own?.order !== 'harvest') continue
				const kind = snapshotOf(unit, gathering)?.kind ?? this.kindNear(unit.own.goal ?? unit)
				const at = unit.own.goal ?? unit
				let best: EconomyBase | undefined
				let bestDistance = Infinity
				for (const each of staffed.length ? staffed : bases) {
					const d = distSq(each.base.at, at)
					if (d < bestDistance) {
						bestDistance = d
						best = each
					}
				}
				if (best) (best.working[kind] ??= []).push(unit.id)
			}
		}
		this.found = { tick: ai.tick, bases }
		return bases
	}

	/** The resource of the deposit nearest a place: what a worker walking there will gather. The money where none is near */
	private kindNear(at: Vec2): ResourceId {
		const near = this.ai.view.resources.nearest(at)
		return near && distSq(near, at) < 6 * 6 ? (this.ai.view.def(near).resource?.id ?? this.money) : this.money
	}

	/**
	 * How many workers one deposit of the money serves at once, as worked by this base (see the file's comment): what
	 * stands on it to gather it says (`gatherers`); one entered serves its slots for every round trip from the hall
	 * nearest it; one worked from beside, its slots
	 */
	serving(deposit: EntityState, base: Base): number {
		const { view, registry } = this.ai
		const def = view.def(deposit)
		const resource = def.resource
		const { topper, worker } = this
		if (topper?.builtOn === resource?.id && topper) return topper.gatherers ?? 5
		if (!resource?.entered || !worker) return resource?.slots ?? 1
		const hall = base.buildings.where((_, each) => this.takes(each, resource.id)).nearest(deposit)
		if (!hall) return resource.slots
		// the walk between the two edges: what has no size of its own (a deposit) stands in for nothing
		const size = (each: UnitTypeDef) => (each.stats ? baseStats(each, registry).radius : 0) || 0
		const speed = baseStats(worker, registry).moveSpeed || 0
		const gap = Math.max(0, Math.sqrt(distSq(hall, deposit)) - size(view.def(hall)) - size(def))
		const gather = resource.gatherTime ?? worker.harvester?.gatherTime ?? 1
		const walk = speed > 0 ? (2 * gap) / speed : 0
		return Math.max(1, Math.ceil((resource.slots || 1) * (1 + walk / Math.max(0.1, gather))))
	}

	/** Whether a unit is busy for someone else: in a squad (on an errand), held by a rule, or fled */
	private busy(unit: EntityState): boolean {
		const { ai } = this
		return ai.squads.squadOf(unit) !== undefined || ai.goals.ruled(unit.id) || this.memory.fled[unit.id] !== undefined
	}

	/**
	 * A gold mine near enough home that nobody has a hall by, and nothing of anyone's stands on, and that a worker can
	 * walk to from home: the nearest, for another hall. None where every one is taken, or none is known. A mine on
	 * ground cut off from home (a plateau with no ramp, an island) is left out: the walk to it is asked of the ground
	 * the player knows each time, nearest first, so the answer is the picture's alone
	 */
	freeMine(): Vec2 | undefined {
		const { view } = this.ai
		const home = view.home()
		if (!home) return undefined
		const money = this.money
		// anyone's hall that takes the money, in sight or remembered
		const halls = view.all.filter((entity) => view.def(entity).kind === 'building' && this.takes(view.def(entity), money))
		const reach = HALL_REACH * HALL_REACH
		const most = EXPAND_REACH * EXPAND_REACH
		const free = [...view.mines()]
			.map((mine) => ({ mine, d: distSq(mine, home) }))
			.filter(({ mine, d }) => d < most && !halls.some((hall) => distSq(hall, mine) < reach))
			.sort((a, b) => a.d - b.d || a.mine.id - b.mine.id)
		// from the hall's side towards each mine: the ground under the hall itself has no route out
		const out = (view.def(home).radius ?? 2) + 1.5
		for (const { mine } of free) if (this.walkable(towards(home, mine, out), mine)) return { x: mine.x, z: mine.z }
		return undefined
	}

	/** Whether a worker walks from one place to a mine: the route over the ground known to its side (the mine itself is in the way) ends by it */
	private walkable(from: Vec2, mine: Vec2): boolean {
		const route = this.ai.view.findPath(from, towards(mine, from, MINE_SIDE))
		const end = route?.[route.length - 1]
		return !!end && distSq(end, mine) <= MINE_WALK_REACH * MINE_WALK_REACH
	}

	/**
	 * The think, once a think: a builder to every building half built that nobody works on, workers off a raid and back,
	 * idle workers to where they are missing, the spare moved where short, the other resource's gatherers, what the
	 * money is gathered at, workers trained, the next hall wanted. A second call in the same think does nothing
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt === ai.tick) return
		this.thoughtAt = ai.tick
		this.trained = 0
		this.prune()
		const options = this.options
		this.sites()
		if (options.workersFlee ?? true) this.flee()
		this.back()
		this.blocked()
		this.assign()
		this.rebalance()
		this.toMaterial()
		this.toMoney()
		this.lumberjacks()
		this.toppers()
		if (options.trainWorkers ?? true) this.train()
		this.expand()
	}

	/**
	 * Whether the other resource holds it up (lumber, where gold is the money): under `SHORT_UNDER` of it with `PILED` of
	 * the money or more, what it has as the snapshot says. One more worker on it at home each `BLOCKED` seconds it is so,
	 * at most `MORE_AT_MOST`; one fewer each twice that once it is not
	 */
	private blocked(): void {
		const { ai } = this
		const { material } = this
		if (material === undefined) return
		const tick = ai.tick
		const period = BLOCKED * ai.session.tickRate
		const kept = this.memory.material
		const have = ai.view.me.resources
		if ((have[material] ?? 0) < SHORT_UNDER && (have[this.money] ?? 0) >= PILED) {
			const state = (this.memory.material ??= { more: 0 })
			delete state.easy
			state.since ??= tick
			if (tick - state.since < period || state.more >= MORE_AT_MOST) return
			state.more++
			state.since = tick
			ai.decide(`puts ${state.more} more on ${material} at home: ${this.money} piles up while ${material} runs short`, { kind: 'economy' })
			return
		}
		if (!kept) return
		delete kept.since
		if (kept.more <= 0) {
			delete this.memory.material
			return
		}
		kept.easy ??= tick
		if (tick - kept.easy < period * 2) return
		kept.more--
		kept.easy = tick
	}

	/**
	 * Home short on the other resource while more are put on it (`blocked`), and nobody idle to send: a worker of the
	 * money at home, carrying nothing, goes to the trees by home. One a think
	 */
	private toMaterial(): void {
		const { ai } = this
		const { view } = ai
		const { material, money, worker } = this
		if (material === undefined || !(this.memory.material?.more ?? 0) || !worker || !gathers(worker, material)) return
		const home = this.bases()[0]
		if (!home || (home.wants[material] ?? 0) - (home.working[material]?.length ?? 0) <= 0) return
		const tree = nearestOf(home.deposits[material] ?? [], home.base.at)
		if (!tree) return
		// those sent this way a little while ago are on their way still, counted on what they carried last
		const state = this.memory.material!
		const moved = (state.moved ??= {})
		for (const id in moved) {
			const unit = view.byId(Number(id))
			// there once it gathers it, or no longer at it; a minute at the most
			if (!unit || unit.own?.order !== 'harvest' || snapshotOf(unit, gathering)?.kind === material || ai.tick - moved[id] >= 60 * ai.session.tickRate)
				delete moved[id]
		}
		const missing = (home.wants[material] ?? 0) - (home.working[material]?.length ?? 0) - Object.keys(moved).length
		if (missing <= 0) return
		const from = (home.working[money] ?? [])
			.map((id) => view.byId(id)!)
			.filter((unit) => unit && moved[unit.id] === undefined && !unit.own?.hidden && !snapshotOf(unit, gathering)?.carrying && !this.busy(unit))
			.sort((a, b) => distSq(a, tree) - distSq(b, tree) || a.id - b.id)[0]
		if (!from) return
		ai.send({ type: 'order', entities: [from.id], order: { type: 'harvest', target: tree.id } })
		moved[from.id] = ai.tick
		ai.decide(`moves a worker from ${money} to ${material} at home`, { kind: 'economy' })
	}

	/** The other way: home with more on the other resource than it wants any more, and short on the money. One a think, carrying nothing */
	private toMoney(): void {
		const { ai, material, money } = this
		const home = this.bases()[0]
		if (material === undefined || !home || !home.deposits[money]?.length) return
		const cutting = home.working[material] ?? []
		if (cutting.length <= (home.wants[material] ?? 0) || (home.wants[money] ?? 0) <= (home.working[money]?.length ?? 0)) return
		const mine = nearestOf(home.deposits[money]!, home.base.at)!
		// (one on its way to the mine, or waiting by it for its turn, counts as cutting until it brings the first gold home)
		const there = (unit: EntityState) => [unit, unit.own?.goal].some((at) => !!at && distSq(at, mine) < 16)
		const from = cutting
			.map((id) => ai.view.byId(id)!)
			.find((unit) => !unit.own?.hidden && !snapshotOf(unit, gathering)?.carrying && !this.busy(unit) && !there(unit))
		if (!from) return
		ai.send({ type: 'order', entities: [from.id], order: { type: 'harvest', target: mine.id } })
		ai.decide(`moves a worker from ${material} to ${money} at home`, { kind: 'economy' })
	}

	/** Whether it has run at all: by the module, or the melee player's turn */
	get running(): boolean {
		return this.enabled || this.thoughtAt >= 0
	}

	/** Marks the think's economy done another way (a brain's own turn that ran it itself): `think` does nothing more this think */
	done(): void {
		this.thoughtAt = this.ai.tick
	}

	/** What is remembered of the dead, or of what is no longer its own, let go of */
	private prune(): void {
		const { view, goals } = this.ai
		for (const id in this.memory.fled) if (!view.mine.has(Number(id))) delete this.memory.fled[id]
		// what it holds and no longer remembers as fled (a save of before, a unit given away) is let go of
		const held = goals.held(FLED)
		if (held) {
			const away = held.units.filter((id) => this.memory.fled[id] === undefined)
			if (away.length) goals.drop(FLED, away)
		}
	}

	/** Its workers, as of the think */
	private workers(): UnitSet {
		const { worker } = this
		const { view } = this.ai
		return worker ? view.mine.ofType(worker.id) : view.mine.where(() => false)
	}

	/** A builder to every building of its own going up by builders that nobody works on: the nearest free worker */
	private sites(): void {
		const { ai } = this
		const { view } = ai
		const workers = this.workers()
		for (const site of view.mine) {
			// what goes up on its own needs nobody
			if (builtSoFar(site) === undefined || constructionOf(view.def(site)) !== 'builder') continue
			const busy = workers.some(
				(worker) => (worker.own?.order === 'build' || worker.own?.order === 'construct') && distSq(worker, site) < AT_SITE * AT_SITE
			)
			// one sent to it lately is on its way, whatever a picture a few ticks old says (a think sliced by its budget)
			const sent = `construct:${site.id}:`
			if (busy || workers.some((worker) => ai.sentTo(worker.id)?.key === sent)) continue
			const helper = workers.where((worker) => !worker.own?.hidden && worker.own?.order !== 'build' && !this.busy(worker)).nearest(site)
			if (helper) ai.send({ type: 'order', entities: [helper.id], order: { type: 'construct', target: site.id } })
		}
	}

	/**
	 * Workers a raid is on, at a base its fighters do not hold: off to the nearest base no enemy is at. A worker with no
	 * such base stays at work: there is nowhere better to be
	 */
	private flee(): void {
		const { ai } = this
		const { view } = ai
		const foes = view.hostile
			.alive()
			.units()
			.where((entity, def) => !entity.asleep && !!def.attacks?.length)
		if (!foes.length) return
		const bases = view.bases()
		const safe = bases.filter((base) => !foes.near(base.at, AT_BASE).length)
		if (!safe.length) return
		const fled: EntityState[] = []
		for (const unit of this.workers()) {
			if (unit.own?.hidden || this.busy(unit) || unit.own?.order === 'build') continue
			const on = foes.near(unit, ENGAGED)
			if (!on.length) continue
			// held, where the base's fighters near it stand a fair chance against what is on it
			const guards = view.mine.fighters().near(unit, ENGAGED * 2)
			if (guards.length && view.strength.odds(guards, on) >= FLEE_UNDER) continue
			const from = bases.reduce((best, base) => (distSq(base.at, unit) < distSq(best.at, unit) ? base : best), bases[0])
			const to = safe
				.filter((base) => base !== from)
				.reduce<Base | undefined>((best, base) => (!best || distSq(base.at, unit) < distSq(best.at, unit) ? base : best), undefined)
			if (!to) continue
			this.memory.fled[unit.id] = { from: point(from.at), to: point(to.at), since: ai.tick }
			fled.push(unit)
		}
		if (!fled.length) return
		// by where they go: one order for those going the same way
		const byDestination = new Map<string, { to: Vec2; ids: number[] }>()
		for (const unit of fled) {
			const to = this.memory.fled[unit.id].to
			const key = `${to.x},${to.z}`
			const entry = byDestination.get(key) ?? byDestination.set(key, { to, ids: [] }).get(key)!
			entry.ids.push(unit.id)
		}
		// held while away, so that nothing else sends them off (a scout wanted: the pool's workers are a goal's to take)
		ai.goals.take(
			fled.map((unit) => unit.id),
			'told',
			{ id: FLED, seconds: Infinity }
		)
		for (const { to, ids } of byDestination.values()) {
			ai.send({ type: 'order', entities: ids, order: { type: 'move', point: to } })
			ai.decide(`${ids.length === 1 ? '1 worker flees' : `${ids.length} workers flee`} a raid to the base at ${where(to)}`, { kind: 'economy' })
		}
	}

	/** Those that fled, back to work at their own base once it has stood clear long enough */
	private back(): void {
		const { ai } = this
		const { view } = ai
		const foes = view.hostile
			.alive()
			.units()
			.where((entity, def) => !entity.asleep && !!def.attacks?.length)
		const back: number[] = []
		for (const id in this.memory.fled) {
			const fled = this.memory.fled[id]
			if (foes.near(fled.from, AT_BASE).length) {
				delete fled.clear
				continue
			}
			fled.clear ??= ai.tick
			if (ai.tick - fled.clear < CLEAR_FOR * ai.session.tickRate) continue
			back.push(Number(id))
			delete this.memory.fled[id]
		}
		if (!back.length) return
		ai.goals.drop(FLED, back)
		// to the deposit of the money nearest each: to work where they were
		const bases = this.bases()
		const byDeposit = new Map<number, number[]>()
		for (const id of back) {
			const unit = view.byId(id)!
			const deposit = bases
				.flatMap((each) => each.deposits[this.money] ?? [])
				.reduce<EntityState | undefined>((best, each) => (!best || distSq(each, unit) < distSq(best, unit) ? each : best), undefined)
			if (deposit) (byDeposit.get(deposit.id) ?? byDeposit.set(deposit.id, []).get(deposit.id)!).push(id)
		}
		for (const [target, entities] of byDeposit) ai.send({ type: 'order', entities, order: { type: 'harvest', target } })
		ai.decide(`${back.length === 1 ? '1 worker goes' : `${back.length} workers go`} back to work: the raid is over`, { kind: 'economy' })
	}

	/**
	 * The idle workers, each to the base and resource where the most are missing (the nearest base among equals); with
	 * nothing missing anywhere, to the money at the nearest base that has some, rather than stand about
	 */
	private assign(): void {
		const { ai } = this
		const { view } = ai
		const home = view.home()
		const idle = this.workers().where((unit) => !!unit.own && !unit.own.order && !unit.own.hidden && !this.busy(unit))
		if (!idle.length || !home) return
		const bases = this.bases()
		const { money } = this
		// how many each base is short on each resource, as it stands, less what this think sends
		const short = bases.map((each) => {
			const missing: Partial<Record<ResourceId, number>> = {}
			for (const kind in each.wants) missing[kind] = each.wants[kind]! - (each.working[kind]?.length ?? 0)
			return missing
		})
		const orders = new Map<number, number[]>()
		for (const unit of idle) {
			let best: { at: number; kind: ResourceId; missing: number; distance: number } | undefined
			bases.forEach((each, at) => {
				for (const kind in short[at]) {
					const missing = short[at][kind]!
					if (missing <= 0 || !each.deposits[kind]?.length) continue
					const distance = distSq(each.base.at, unit)
					if (!best || missing > best.missing || (missing === best.missing && distance < best.distance)) best = { at, kind, missing, distance }
				}
			})
			let deposit: EntityState | undefined
			if (best) {
				short[best.at][best.kind]! -= 1
				const base = bases[best.at]
				// the money: the deposit of the base nearest the worker; the other: the deposit nearest the base's middle, where
				// the walk to the hall is shortest
				deposit = best.kind === money ? nearestOf(base.deposits[money]!, unit) : nearestOf(base.deposits[best.kind]!, base.base.at)
			} else {
				// nothing missing anywhere: on the money nearest it all the same; with no hall by any mine, the mine nearest home
				const served = bases.flatMap((each) => each.deposits[money] ?? [])
				deposit = served.length ? nearestOf(served, unit) : this.topper ? undefined : view.resources.ofResource(money).alive().nearest(home)
			}
			if (deposit) (orders.get(deposit.id) ?? orders.set(deposit.id, []).get(deposit.id)!).push(unit.id)
		}
		for (const [target, entities] of orders) ai.send({ type: 'order', entities, order: { type: 'harvest', target } })
	}

	/**
	 * A base with more on the money than its deposits serve (or with none left) gives its spare to a base that is short,
	 * a few a think: those not carrying anything, so that nothing gathered is lost on the way
	 */
	private rebalance(): void {
		const { ai } = this
		const { view } = ai
		const { money } = this
		const bases = this.bases()
		if (bases.length < 2) return
		let moved = 0
		for (const from of bases) {
			const working = from.working[money] ?? []
			const spare = working.length - (from.wants[money] ?? 0)
			if (spare <= 0) continue
			const to = bases
				.filter((each) => each !== from && (each.wants[money] ?? 0) - (each.working[money]?.length ?? 0) > 0 && each.deposits[money]?.length)
				.sort((a, b) => distSq(a.base.at, from.base.at) - distSq(b.base.at, from.base.at))[0]
			if (!to) continue
			const missing = (to.wants[money] ?? 0) - (to.working[money]?.length ?? 0)
			const ids = working
				.map((id) => view.byId(id)!)
				.filter((unit) => !unit.own?.hidden && !snapshotOf(unit, gathering)?.carrying && !this.busy(unit))
				.slice(0, Math.min(spare, missing, MOVE_AT_ONCE - moved))
				.map((unit) => unit.id)
			if (!ids.length) continue
			const deposit = nearestOf(to.deposits[money]!, from.base.at)!
			ai.send({ type: 'order', entities: ids, order: { type: 'harvest', target: deposit.id } })
			ai.decide(
				`moves ${ids.length === 1 ? '1 worker' : `${ids.length} workers`} from the base at ${where(from.base.at)} to the one at ${where(to.base.at)}: ${(from.wants[money] ?? 0) === 0 ? 'its mine is gone' : 'it has more than it serves'}`,
				{ kind: 'economy' }
			)
			moved += ids.length
			if (moved >= MOVE_AT_ONCE) return
		}
	}

	/**
	 * Where the worker does not gather the other resource: so many of what does (`lumberjack`, a ghoul) sent to the trees
	 * by home, those at home first, as many as home wants on it (the seat's `lumberjacks`). They are trained as soldiers are
	 */
	private lumberjacks(): void {
		const { ai } = this
		const { view } = ai
		const { lumberjack, worker, material } = this
		const home = view.home()
		if (!lumberjack || lumberjack === worker || material === undefined || !home) return
		const homeBase = view.bases()[0]
		const wanted = homeBase ? this.asked(material, homeBase, 0) : 0
		const all = view.mine.ofType(lumberjack.id).where((unit) => !unit.own?.hidden && !this.busy(unit))
		const chopping = all.filter((unit) => unit.own?.order === 'harvest').length
		if (chopping >= wanted) return
		const tree = view.resources.ofResource(material).nearest(home)
		if (!tree) return
		const free = all.filter((unit) => unit.own?.order !== 'harvest' && distSq(unit, home) < HALL_REACH * HALL_REACH * 4)
		free.sort((a, b) => distSq(a, home) - distSq(b, home))
		const sent = free.slice(0, wanted - chopping)
		if (sent.length) ai.send({ type: 'order', entities: sent.map((unit) => unit.id), order: { type: 'harvest', target: tree.id } })
	}

	/**
	 * Where mines are gathered from at what stands on them (`topper`): one put up on each mine by a hall of its own that
	 * has none, a mine at a time, through the build plan. With none at all and none on its way, everything else waits
	 * (`waiting`)
	 */
	private toppers(): void {
		const { ai } = this
		const { view } = ai
		const { topper } = this
		this.waiting = false
		if (!topper || view.mine.some((entity) => entity.own?.build === topper.id && entity.own.order === 'build')) return
		const hall = view.typesOf('hall')[0]
		const halls = hall ? view.mine.ofType(hall.id).finished() : view.mine.where(() => false)
		for (const at of halls) if (ai.plans.build.build(topper, { near: { x: at.x, z: at.z }, by: 'economy' })) return
		this.waiting = view.mine.ofType(topper.id).length === 0
	}

	/** How many workers the bases want together: what the halls train up to, with `builders` more */
	wanted(): number {
		let sum = 0
		for (const each of this.bases()) for (const kind in each.wants) sum += each.wants[kind] ?? 0
		return sum
	}

	/** Workers trained at every hall with nothing in its queue, while it has fewer (those queued counted) than its bases want */
	private train(): void {
		const { ai } = this
		const { view } = ai
		const { worker } = this
		if (!worker) return
		const halls = view.mine
			.buildings()
			.finished()
			.where((_, def) => (def.trains ?? []).includes(worker.id))
		let have = this.workers().length + this.queued(worker.id)
		const want = this.wanted() + (this.options.builders ?? 1)
		// those at a base that is short train first
		const bases = this.bases()
		const shortAt = (at: Vec2) => {
			const base = bases.find((each) => each.base.buildings.some((building) => building.x === at.x && building.z === at.z))
			if (!base) return 0
			let missing = 0
			for (const kind in base.wants) missing += (base.wants[kind] ?? 0) - (base.working[kind]?.length ?? 0)
			return missing
		}
		const ready = halls.filter((each) => !queueOf(each).length)
		ready.sort((a, b) => shortAt(b) - shortAt(a))
		for (const at of ready) {
			if (have >= want) return
			if (!ai.plans.production.train(at, worker, this.options.workersPriority)) return
			have++
			this.trained++
		}
	}

	/** Another hall by a free mine, as many as it is to have, once the condition holds: a standing want of the build plan */
	private expand(): void {
		const { ai } = this
		const hall = ai.view.typesOf('hall')[0]
		const expansions = this.options.expansions ?? 0
		if (!hall || expansions <= 0) {
			ai.plans.build.drop(EXPAND_WANT)
			return
		}
		const when = this.options.expandWhen ?? DEFAULT_EXPAND_WHEN
		ai.plans.build.want({
			id: EXPAND_WANT,
			type: hall.id,
			count: 1 + expansions,
			priority: 40,
			keep: true,
			by: 'economy',
			// by the mine, not just within sight of it: the first ground seen on the way there would be as far as a hall
			// reaches. Where nobody has looked, the plan sends a worker first
			within: HALL_REACH - 1,
			near: () => this.freeMine(),
			when: (brain) => evaluate(when, brain) && !!this.freeMine()
		})
	}

	/** The economy as the report shows it */
	report(): EconomyReport {
		const { ai } = this
		const { worker } = this
		const running = this.running
		const bases = running ? this.bases() : []
		return {
			bases: bases.map((each) => {
				const workers: EconomyReport['bases'][number]['workers'] = {}
				for (const kind of new Set([...Object.keys(each.wants), ...Object.keys(each.working)]))
					workers[kind] = [each.working[kind]?.length ?? 0, each.wants[kind] ?? 0, each.serves[kind] ?? 0]
				return { at: pair(each.base.at), hall: each.base.centre.id, workers }
			}),
			fled: Object.entries(this.memory.fled).map(([unit, fled]) => ({ unit: Number(unit), from: pair(fled.from), since: fled.since })),
			workers: [worker ? this.workers().length + this.queued(worker.id) : 0, running ? this.wanted() + (this.options.builders ?? 1) : 0],
			...(ai.plans.build.get(EXPAND_WANT) && { expansion: ai.plans.build.status(EXPAND_WANT) ?? 'new' })
		}
	}

	/** What it remembers, for a save: a copy */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return Object.keys(this.memory.fled).length > 0 || this.memory.material !== undefined
	}

	/** Its part of the brain's report */
	reportTo(report: AiReport): void {
		report.economy = { ...report.economy, ...this.report() }
	}

	/** Gives a copy of the economy's memory, for a save of the brain */
	save(): EconomyMemory {
		return structuredClone(this.memory)
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as EconomyMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.memory = {
			v: 1,
			fled: structuredClone(given.fled ?? {}),
			...(given.material && typeof given.material.more === 'number' && { material: { ...given.material } })
		}
		return true
	}
}

/** When it expands, where nothing says: four minutes in, with a building that trains soldiers */
const DEFAULT_EXPAND_WHEN: AiCondition = { all: [{ time: { after: 240 } }, { units: { role: 'barracks' } }] }

/** Of some entities, the one nearest a place */
function nearestOf(entities: readonly EntityState[], to: Vec2): EntityState | undefined {
	let best: EntityState | undefined
	let bestDistance = Infinity
	for (const each of entities) {
		const d = distSq(each, to)
		if (d < bestDistance) {
			bestDistance = d
			best = each
		}
	}
	return best
}

/**
 * The economy module: the workers base by base each think (`ai.economy.think`): builders to sites, workers off a raid and
 * back, the idle where they are missing, the spare moved, the other resource's gatherers, what the money is gathered at,
 * workers trained, another hall wanted. With how it runs where the brain's definition and the seat's options say nothing
 * (`EconomyOptions`)
 *
 * @beta
 */
export const economy = (options: EconomyOptions = {}): AiModuleDef =>
	defineModule({
		id: 'economy',
		make: (ai: Brain): AiModule => {
			ai.area(Economy).configure(options)
			return {
				id: 'economy',
				phase: 'plan',
				think: () => ai.area(Economy).think()
			}
		}
	})

declare module './area' {
	interface AreaMemories {
		economy?: EconomyMemory
	}
}
