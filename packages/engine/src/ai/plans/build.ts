import { baseStats, type Cost, type UnitTypeDef } from '#engine/defs'
import { queueOf, upgradeOf } from '#engine/systems/productionQueue'
import { builtSoFar } from '#engine/systems/construction'
import { snapshotOf } from '#engine/components'
import { distSq, type Vec2 } from '#engine/math'
import { gathering } from '#engine/orders/harvest'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from '#engine/ai/brain'
import { type AiModule, type AiModuleDef, defineModule } from '#engine/ai/module'
import { type AiCondition, type AiConditionData, evaluate } from '#engine/ai/rules'
import { DEFAULT_PLACEMENT, type PlacementName, placementNamed, type PlacementStrategy, type PlacementTable, type SiteRequest } from './placement'
import { makerOf, techPath, type TechPath, type TechStep, techTrouble } from './tech'
import { an, where } from '../geometry'

/*
 * The build plan (AI plan, B3): what a computer player builds, and how it gets there. The old melee player had a fixed
 * ladder (hall, farm, barracks, altar, …) and no way to say "I want gryphons" and have the computer work out that
 * gryphons need an aviary, which needs a keep and a lumber mill. The plan takes **wants** instead: "two of this type,
 * near there, when that holds, this important" (`Want`), from the build order, from the production plan (a unit it
 * wants that nothing of its trains yet), from the economy (another hall, a tower), from goals and from rules. Each
 * think it works out, for every want it has not met, the **steps** to it through the tech tree (`techPath`: what to
 * build, what to turn into what, what to train), takes the wants most important first, and for each acts on the first
 * step it can: finds a spot (`placement.ts`), a builder, pays out of the **purse** (`purse.ts`, the one ledger) and
 * sends the order. What it cannot pay for, it **saves** for: the most important want it cannot afford holds the money
 * in the purse, so that nothing cheaper spends it (as a person saves for a hall and lets the footmen wait). A want
 * with a place where no spot is known (a hall by a mine nobody has looked at) sends a worker to look first: the
 * settler. What is on its way (a builder sent, a site half built, a morph queued) counts as had, so the same want is
 * not acted on twice; a building lost makes a standing want short again, and it is built anew (`rebuild`).
 *
 * The plan is the brain's (`ai.plans.build`): every module adds wants to the same one, and the report shows each want
 * with what it waits for and what it holds. The `build()` module runs it in its place among a brain's modules; the
 * melee player runs it in its own
 */

/**
 * Something a computer player wants built or trained, as plain data (a map's file, a rule's action, a seat's
 * options): a type, how many, under what condition, where, how important. `WantData` is what a save keeps; `Want`
 * is the same with the function forms
 *
 * @beta
 */
export interface WantData {
	/** Its name: what the memory, the report and `drop` know it by. Made up when left out */
	id?: string
	/** The unit type wanted: a building, or a unit (whose buildings the plan puts up; the production plan trains it) */
	type: string
	/** How many of it to have, those on their way counted: 1 when left out */
	count?: number
	/** Only while this holds (`AiConditionData`, as a rule's): a tower after the first attack, a second hall past five minutes */
	when?: AiConditionData
	/** Where: a point, or the name of an entity the map or rules named. Home when left out */
	near?: Vec2 | string
	/** How far from there at the most: 22 when left out */
	within?: number
	/** How its spot is chosen (`PlacementName`): what the type declares, the brain's table, or the role's default when left out */
	placement?: PlacementName
	/** Wants are taken most important first, and the most important one that cannot be paid for saves up: 0 when left out */
	priority?: number
	/** Money to have left over after paying for it: a luxury that waits for gold to spare. 0 when left out */
	spare?: number
	/**
	 * Whether the want stands: kept once met, and short again when what it made is lost, so that it is built anew.
	 * Wants of a brain's or a seat's options stand; one added as the game goes is dropped once met, unless it says so
	 */
	keep?: boolean
	/** For a standing want: whether a building lost is built again (the plan's `rebuild` when left out) */
	rebuild?: boolean
	/** Seconds without a spot for it before a want that does not stand is given up: the plan's `siteTimeout` when left out */
	siteTimeout?: number
	/** Who wants it, for the report: `order`, `production`, `economy`, a goal's or a rule's id */
	by?: string
}

/**
 * A want with the function forms: how many as a function of the brain, a condition as code, a place found each think,
 * a placement strategy of the game's own (`ai.plans.want`, `BuildPlanOptions.wants`)
 *
 * @beta
 */
export interface Want extends Omit<WantData, 'count' | 'when' | 'near' | 'placement'> {
	/** How many of the type the want asks for, or a function of the brain that gives it; 1 when left out */
	count?: number | ((ai: Brain) => number)
	/** A condition the want holds only while true; when it is false the want is not pursued */
	when?: AiCondition
	/** Where to build: a point, the name of an entity or region the map gave, or a function of the brain that finds one each think */
	near?: Vec2 | string | ((ai: Brain) => Vec2 | undefined)
	/** How the spot is chosen: a strategy by name or a function; the build plan's table or the type's own when left out */
	placement?: PlacementName | PlacementStrategy
}

/**
 * How the build plan goes about it (`BrainDef.plans.build`, the `build()` module; the data of it in `AiOptions`)
 *
 * @beta
 */
export interface BuildPlanOptions {
	/** Standing wants: what the brain always has, built anew when lost */
	wants?: Want[]
	/** How each type's spot is chosen, by type id or by role: a name or a function. What a type declares (`UnitTypeDef.ai.placement`) goes over it */
	placement?: PlacementTable
	/** Whether a building lost is built again, for standing wants that do not say: yes when left out */
	rebuild?: boolean
	/** Whether a worker is sent to mend a damaged building when no enemy reaches it: yes when left out */
	repair?: boolean
	/** Seconds without a spot before a want that does not stand is given up: 60 when left out */
	siteTimeout?: number
	/** How far from home a building goes at the most, where a want does not say: 22 when left out */
	within?: number
}

/** What the plan remembers of a want between thinks */
interface WantMemory {
	/** The tick it was added at */
	since: number
	/** Its place among the wants: among equals in priority, the first added goes first. Kept, so a loaded game ranks alike */
	order: number
	/** How many of its type the plan started for it */
	made: number
	/** A standing want met once and not to be built anew */
	satisfied?: true
	/** The tick since which no spot was found for it */
	noSite?: number
	/** The worker sent to look at the ground where it goes */
	settler?: number
}

/**
 * What the build plan remembers between thinks, for a save: each want's memory, and the wants added as the game went
 * that are plain data (a rule's), to have them again
 *
 * @beta
 */
export interface BuildPlanMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Each want by id with its memory, and its data where the want is plain data (a rule's) */
	wants: { id: string; memory: WantMemory; data?: WantData }[]
	/** The order the next want added gets: kept, so that a loaded game ranks the wants it adds as the game saved did */
	added?: number
	/** The want saving up as of the last think (`savingFor`): what a loaded game reads until it thinks again */
	saving?: string
	/** The spots builders are on their way to */
	promised?: PromisedSite[]
}

/**
 * A spot a builder was sent to build a type at, from when it is sent until it begins or is given something else to do
 *
 * @beta
 */
export interface PromisedSite {
	/** The builder's entity id */
	builder: number
	/** The id of the unit type to go up there */
	type: string
	/** The middle of the spot */
	at: Vec2
	/** The tick the builder was sent at */
	since: number
}

/**
 * One want as the report shows it: what it is, how far along, what it waits for (`status`), the steps to it, what it
 * holds in the purse
 *
 * @beta
 */
export interface WantReport {
	/** The want's id, which the plan knows it by */
	id: string
	/** The id of the unit type the want is for */
	type: string
	/** How many of the type it asks for */
	count: number
	/** How many of the type the player has now */
	have: number
	/** How many a worker is on its way to build or the queue is making */
	onItsWay: number
	/** How important the want is; a higher one is served first and holds its money in the purse first */
	priority: number
	/** Who wants it: `order`, `production`, `economy`, a goal's or a rule's id */
	by?: string
	/** Whether it is a standing want, built anew when lost */
	keep?: true
	/** What it waits for or how far it is, in words */
	status: string
	/** The steps to the type that are still to take, in words */
	steps: string[]
	/** What the want holds in the purse */
	holds?: Cost
}

/**
 * The build plan as the report shows it: its wants, and which one saves up
 *
 * @beta
 */
export interface BuildPlanReport {
	/** Every want of the plan */
	wants: WantReport[]
	/** The id of the want that saves up money now, if one does */
	saving?: string
}

/** A want as the plan keeps it: its definition, its memory, and what the last think made of it */
interface Live {
	id: string
	def: Want
	memory: WantMemory
	count: number
	have: number
	onItsWay: number
	status: string
	steps: string[]
	holds?: Cost
}

/** How far from a mine, towards home, a settler is sent to see where the hall by it would go */
const SETTLE_FROM = 10
const WITHIN = 22
const SITE_TIMEOUT = 60
/** Under this part of its health a building is mended */
const MEND_UNDER = 0.9

/** A step in words, for the report: `build lumbermill`, `townhall → keep`, `train peasant` */
const stepWords = (step: Pick<TechStep, 'type' | 'how' | 'from'>) =>
	step.how === 'morph' ? `${step.from} → ${step.type}` : `${step.how} ${step.type}`

/** Whether a want is plain data all through: what a save can keep */
const isData = (def: Want): def is Want & WantData =>
	typeof def.count !== 'function' && typeof def.when !== 'function' && typeof def.near !== 'function' && typeof def.placement !== 'function'

/**
 * The brain's build plan (`ai.plans.build`): its wants, the steps to each, the spots, the builders, the purse. Add a
 * want with `want`, read where each stands with `report`, and let `think` act on them once a think
 *
 * @beta
 */
export class BuildPlan {
	private options: BuildPlanOptions = {}
	private readonly wants = new Map<string, Live>()
	/** Memory of wants a save remembers that no module has asked for yet: given to them as they come */
	private pending: Record<string, WantMemory> = {}
	private added = 0
	private thoughtAt = -1
	private paths = new Map<string, TechPath>()
	/** What is on its way, by type, worked out once a think: asked for every want and every step */
	private onWay = new Map<string, number>()
	/** The builders sent this think: not sent twice */
	private sent = new Set<number>()
	private promises: PromisedSite[] = []
	/** The want saving up this think, if one is */
	private saving: string | undefined
	private warned = new Set<string>()

	constructor(
		/** The brain it plans for */
		readonly ai: Brain,
		options: BuildPlanOptions = {}
	) {
		this.configure(options)
	}

	/** Takes options in, over what it had: the standing wants added, the table of placements merged, the flags replaced */
	configure(options: BuildPlanOptions): void {
		this.options = {
			...this.options,
			...options,
			placement: { ...this.options.placement, ...options.placement }
		}
		for (const def of options.wants ?? []) this.want({ ...def, keep: true })
	}

	/** The plan's options as they stand */
	get settings(): Readonly<BuildPlanOptions> {
		return this.options
	}

	/**
	 * Adds a want, or replaces one of the same id (its memory kept): what the plan works towards from now. Gives back
	 * its id. A want with no `keep` is dropped once met
	 */
	want(def: Want): string {
		if (!def.type) throw new Error('A want needs a type')
		const id = def.id ?? `${def.type}#${++this.added}`
		const live = this.wants.get(id)
		if (live) {
			live.def = { ...def, id }
			return id
		}
		const memory = this.pending[id] ?? { since: this.ai.tick, order: this.added, made: 0 }
		delete this.pending[id]
		// past every order given: a want remembered by a save comes back with its own, and moves nothing on
		this.added = Math.max(this.added, memory.order + 1)
		this.wants.set(id, { id, def: { ...def, id }, memory, count: 0, have: 0, onItsWay: 0, status: 'new', steps: [] })
		return id
	}

	/** Takes a want out, and what a save remembered of it: whether there was one */
	drop(id: string): boolean {
		const remembered = id in this.pending
		delete this.pending[id]
		return this.wants.delete(id) || remembered
	}

	/** A want by id */
	get(id: string): Want | undefined {
		return this.wants.get(id)?.def
	}

	/** The wants, in the order added */
	list(): Want[] {
		return this.ordered().map((live) => live.def)
	}

	/** Where a want stands, in words, as of the last think: `building a barracks at (40, 60)`, `saving for a town hall` */
	status(id: string): string | undefined {
		return this.wants.get(id)?.status
	}

	/** The want saving up, as of the last think: the most important one it could not pay for */
	get savingFor(): string | undefined {
		return this.saving
	}

	/** How many of a type the player has, those under construction and those that count as it included */
	have(type: string): number {
		return this.ai.view.mine.ofType(type).length
	}

	/** How many of a type are on their way beyond those that stand: builders sent to build one, buildings turning into one, units queued */
	onItsWay(type: string): number {
		const known = this.onWay.get(type)
		if (known !== undefined) return known
		let count = 0
		for (const entity of this.ai.view.mine) {
			const own = entity.own
			if (!own) continue
			if (own.order === 'build' && own.build === type) count++
			else if (upgradeOf(entity)?.to === type) count++
			for (const item of queueOf(entity)) if ((item.kind === 'morph' || item.kind === 'unit') && item.id === type) count++
		}
		// a builder sent a moment ago, whose order the picture does not show yet and whose building does not stand
		for (const { builder, type: promised, at } of this.promises)
			if (promised === type && this.ai.view.byId(builder)?.own?.build !== type && !this.ai.view.mine.ofType(type).some((one) => distSq(one, at) < 1)) count++
		this.onWay.set(type, count)
		return count
	}

	/** Whether a type is had or on its way: standing (finished or not), or a builder or a morph on the way to it */
	private had(type: string): boolean {
		return this.ai.view.me.tech.includes(type) || this.have(type) > 0 || this.onItsWay(type) > 0
	}

	/** The steps to being able to make a type (`techPath`), worked out once a think */
	path(type: string): TechPath {
		let found = this.paths.get(type)
		if (!found) this.paths.set(type, (found = techPath(this.ai.view, type, (step) => this.onItsWay(step) > 0)))
		return found
	}

	/** The first step towards a type not had yet, the type's own last: none when nothing is to be done, or the path is blocked */
	next(type: string): TechStep | undefined {
		const path = this.path(type)
		if (techTrouble(path)) return undefined
		for (const step of path.steps) if (!this.had(step.type)) return step
		const maker = makerOf(this.ai.view, type)
		return maker && { type, ...maker, for: type }
	}

	/**
	 * The think, once a think: every want measured against what stands and is on its way (met ones dropped, or kept
	 * standing), those whose condition holds taken most important first, each advanced by the first step it can take:
	 * built, turned into, or saved for. Then the mending, where the plan is to
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt === ai.tick) return
		this.thoughtAt = ai.tick
		this.paths.clear()
		this.onWay.clear()
		this.sent.clear()
		// (the picture is a little behind the orders: a builder just sent does not show it yet)
		const told = ai.tick - ai.session.tickRate
		this.promises = this.promises.filter((each) => each.since > told || ai.view.byId(each.builder)?.own?.build === each.type)
		this.saving = undefined
		// the game's build order, where there is one: its next item is a want before all others, and the only one
		// advanced while the order is followed
		const following = ai.plans.follow() !== undefined
		const active: Live[] = []
		for (const [id, live] of this.wants) {
			const { def } = live
			live.steps = []
			live.holds = undefined
			live.count = typeof def.count === 'function' ? def.count(ai) : (def.count ?? 1)
			live.have = this.have(def.type)
			live.onItsWay = this.onItsWay(def.type)
			if (live.have + live.onItsWay >= live.count) {
				live.status = 'met'
				if (!def.keep) {
					this.wants.delete(id)
					continue
				}
				if (!(def.rebuild ?? this.options.rebuild ?? true)) live.memory.satisfied = true
				continue
			}
			if (live.memory.satisfied) {
				live.status = 'met once, not built anew'
				continue
			}
			if (def.when && !evaluate(def.when, ai)) {
				live.status = 'waits for its condition'
				continue
			}
			if (following && id !== 'order') {
				live.status = 'waits for the build order'
				continue
			}
			active.push(live)
		}
		active.sort((a, b) => (b.def.priority ?? 0) - (a.def.priority ?? 0) || a.memory.order - b.memory.order)
		for (const live of active) this.advance(live)
		if (this.options.repair ?? true) this.mend()
	}

	/** One want, one think: the steps to it, and the first one it can take */
	private advance(live: Live): void {
		const { ai } = this
		const { def } = live
		const path = this.path(def.type)
		const trouble = techTrouble(path)
		if (trouble) {
			live.status = `blocked: ${trouble}`
			if (!this.warned.has(def.type)) {
				this.warned.add(def.type)
				ai.log.warn('ai', `the build plan cannot get to ${def.type}: ${trouble}`, { want: live.id })
			}
			return
		}
		const own = makerOf(ai.view, def.type)
		const steps: TechStep[] = [...path.steps, ...(own ? [{ type: def.type, ...own, for: def.type }] : [])]
		live.steps = steps.map(stepWords)
		let status: string | undefined
		for (const step of steps) {
			const last = step.type === def.type
			// a prerequisite had, or on its way, is waited for by what comes after it
			if (!last && this.had(step.type)) {
				if (!ai.view.me.tech.includes(step.type)) status ??= `waits for ${an(step.type)} to finish`
				continue
			}
			const outcome = this.act(step, live, last)
			status ??= outcome
			// the step was taken, or could not be: what depends on it waits either way; what does not may still go
		}
		live.status = status ?? 'nothing to do'
	}

	/** Takes a step for a want, where it can: what came of it, in words, for the status */
	private act(step: TechStep, live: Live, last: boolean): string {
		const { ai } = this
		const { view, registry } = ai
		const { def } = live
		const type = registry.unit(step.type)
		switch (step.how) {
			case 'train':
				return last ? `to be trained` : `needs ${an(step.type)}`
			case 'morph': {
				const from = view.mine
					.where((entity) => entity.type === step.from && builtSoFar(entity) === undefined && !upgradeOf(entity)?.to && !queueOf(entity).length)
					.first()
				if (!from) return `waits for ${an(step.from)} with nothing to do, to turn into ${an(step.type)}`
				if (!view.has(type.requires)) return `waits for what ${an(step.type)} requires`
				if (!this.pay(live, type.cost)) return this.short(live, step.type)
				ai.send({ type: 'upgradeBuilding', building: from.id, into: step.type })
				if (last) live.memory.made++
				ai.decide(`turns its ${step.from} into ${an(step.type)}${def.by ? `, for ${def.by}` : ''}`, { kind: 'build' })
				return `turning ${an(step.from)} into ${an(step.type)}`
			}
			case 'build': {
				if (!view.has(type.requires)) return `waits for what ${an(step.type)} requires`
				// a place nobody has looked at: a worker goes to see it now, money or no money, so that the ground is known
				// by the time the money is there (the want still saves meanwhile)
				const place = last ? this.placeOf(live) : undefined
				if (place && ai.def.knowledge !== false && !ai.knowledge.map.explored(this.settlePoint(place))) {
					this.sendSettler(live, place)
					this.canPay(live, type.cost)
					return `no ground known at ${where(place)}, a worker sent to look`
				}
				// the money before the spot: looking for one asks the ground many times, and a step that cannot be paid for need not
				if (!this.canPay(live, type.cost)) return this.short(live, step.type)
				const site = this.siteFor(type, last ? live : undefined)
				if (!site) {
					if (last && this.noSite(live)) return `gave up: no spot for ${an(step.type)}`
					return `no spot for ${an(step.type)}${last && live.memory.settler ? ', a worker sent to look' : ''}`
				}
				live.memory.noSite = undefined
				const builder = this.builderFor(type, site)
				if (!builder) return `no builder for ${an(step.type)}`
				this.ai.purse.spend(type.cost, def.priority ?? 0)
				this.sendBuilder(builder, step.type, site)
				if (last) live.memory.made++
				ai.decide(`builds ${an(step.type)} at ${where(site)}${def.by ? `, for ${def.by}` : ''}${last ? '' : `, on the way to ${def.type}`}`, {
					kind: 'build'
				})
				return `building ${an(step.type)} at ${where(site)}`
			}
		}
	}

	/**
	 * Pays for a step out of the purse, with the want's `spare` left over, as important as the want is (what less
	 * important wants and modules hold is its to spend); where it cannot, the most important want that could not pay
	 * holds the money (one at a time), and what is less important waits
	 */
	private pay(live: Live, cost: Cost | undefined): boolean {
		if (!this.canPay(live, cost)) return false
		this.ai.purse.spend(cost, live.def.priority ?? 0)
		return true
	}

	/** Whether a want can pay for a step now (nothing spent); where it cannot, it may hold the money (`pay`) */
	private canPay(live: Live, cost: Cost | undefined): boolean {
		const { purse } = this.ai
		const priority = live.def.priority ?? 0
		if (purse.affords(cost, live.def.spare ?? 0, priority)) return true
		// a luxury (one with money to spare asked) never saves: it buys when there is spare, and that is all
		if (this.saving === undefined && cost && !live.def.spare) {
			this.saving = live.id
			purse.reserve(live.id, cost, priority)
			live.holds = { ...cost }
		}
		return false
	}

	/** A step not paid for, in words: the want holds the money (saving), waits for money to spare (a luxury), or waits for the money */
	private short(live: Live, type: string): string {
		if (live.holds) return `saving for ${an(type)}`
		if (live.def.spare) return `waits for ${live.def.spare} ${this.ai.purse.money} to spare for ${an(type)}`
		return `waits for the money for ${an(type)}`
	}

	/** No spot found this think: for a want that does not stand, given up after `siteTimeout` seconds, and said */
	private noSite(live: Live): boolean {
		const { ai } = this
		live.memory.noSite ??= ai.tick
		const to = this.placeOf(live)
		if (to) this.sendSettler(live, to)
		if (live.def.keep) return false
		const limit = (live.def.siteTimeout ?? this.options.siteTimeout ?? SITE_TIMEOUT) * ai.session.tickRate
		if (ai.tick - live.memory.noSite < limit) return false
		this.wants.delete(live.id)
		ai.decide(`gives up on ${an(live.def.type)}: no spot for it in ${Math.round(limit / ai.session.tickRate)} s`, { kind: 'build' })
		return true
	}

	/** Where a want says it goes, as a point: a point, a named entity it knows of, or what its function gives. Nothing for home */
	private placeOf(live: Live): Vec2 | undefined {
		const { near } = live.def
		if (near === undefined) return undefined
		if (typeof near === 'function') return near(this.ai)
		if (typeof near === 'string') {
			const named = this.ai.view.named(near)
			return named ? { x: named.x, z: named.z } : undefined
		}
		return near
	}

	/** A spot for a type: where the want says, no further than it says, by its strategy; near home for a step on the way */
	private siteFor(type: UnitTypeDef, live: Live | undefined): Vec2 | undefined {
		const { view } = this.ai
		const near = (live && this.placeOf(live)) ?? view.home() ?? view.mine.where((_, def) => !!def.builds?.includes(type.id)).first()
		if (!near) return undefined
		return this.site(type, { near: { x: near.x, z: near.z }, within: live?.def.within ?? this.options.within ?? WITHIN }, live?.def.placement)
	}

	/**
	 * A spot for a type near a place, by a strategy: the one given, else what the type declares (`UnitTypeDef.ai.placement`),
	 * the plan's table by type then by role, the role's default, the rings around the place. What is built on a
	 * deposit goes on one whatever the name
	 */
	site(
		type: UnitTypeDef,
		request: Omit<SiteRequest, 'ordinal'> & { ordinal?: number },
		placement?: PlacementName | PlacementStrategy
	): Vec2 | undefined {
		const strategy = this.strategyFor(type, placement)
		return strategy(this.ai, type, { ...request, ordinal: request.ordinal ?? this.have(type.id) + this.onItsWay(type.id) })
	}

	private strategyFor(type: UnitTypeDef, placement?: PlacementName | PlacementStrategy): PlacementStrategy {
		if (typeof placement === 'function') return placement
		if (type.builtOn !== undefined) return placementNamed('byResource')
		const table = this.options.placement ?? {}
		const roles = this.ai.view.roles.of(type.id)
		const chosen: PlacementName | PlacementStrategy | undefined =
			placement ??
			type.ai?.placement ??
			table[type.id] ??
			roles.map((role) => table[role]).find((each) => each !== undefined) ??
			roles.map((role) => DEFAULT_PLACEMENT[role]).find((each) => each !== undefined)
		if (typeof chosen === 'function') return chosen
		return placementNamed(chosen ?? 'nearHome')
	}

	/** The spots builders are on their way to: free ground still, but not for another building */
	promised(): readonly PromisedSite[] {
		return this.promises
	}

	private sendBuilder(builder: EntityState, type: string, at: Vec2): void {
		this.sent.add(builder.id)
		this.onWay.delete(type)
		this.promises = [...this.promises.filter((each) => each.builder !== builder.id), { builder: builder.id, type, at, since: this.ai.tick }]
		this.ai.send({ type: 'order', entities: [builder.id], order: { type: 'build', unitType: type, point: at } })
	}

	/** The workers sent to look at the ground somewhere, by any want: not builders while they go */
	private settlers(): Set<number> {
		const ids = new Set<number>()
		for (const live of this.wants.values()) {
			const settler = this.ai.view.byId(live.memory.settler)
			if (settler?.own?.order === 'move') ids.add(settler.id)
		}
		return ids
	}

	/**
	 * Who builds a type at a spot: of the player's units that build it, those not hidden, not building, not sent this
	 * think, not off to look at ground and not in a squad or held by a rule; idle first, then whoever carries the least,
	 * then the nearest
	 */
	builderFor(type: UnitTypeDef, site: Vec2): EntityState | undefined {
		const settlers = this.settlers()
		const builders = this.ai.view.mine
			.where(
				(entity, def) =>
					!!def.builds?.includes(type.id) &&
					!!entity.own &&
					!entity.own.hidden &&
					entity.own.order !== 'build' &&
					entity.own.order !== 'repair' &&
					!this.sent.has(entity.id) &&
					!settlers.has(entity.id) &&
					// a unit a squad or a rule has is theirs to move (B1's one order of who may move a unit), not the plan's
					!this.ai.goals.ruled(entity.id) &&
					!this.ai.squads.squadOf(entity)
			)
			.items.slice()
		builders.sort(
			(a, b) =>
				Number(!!a.own?.order) - Number(!!b.own?.order) ||
				(snapshotOf(a, gathering)?.carrying ?? 0) - (snapshotOf(b, gathering)?.carrying ?? 0) ||
				distSq(a, site) - distSq(b, site) ||
				a.id - b.id
		)
		return builders[0]
	}

	/** Where a settler stands to see a place: on its near side, towards home, so that it sees where the building would stand and not the mine alone */
	private settlePoint(to: Vec2): Vec2 {
		const home = this.ai.view.home()
		const away = home ? Math.sqrt(distSq(home, to)) : 0
		return home && away > SETTLE_FROM
			? { x: to.x + ((home.x - to.x) / away) * SETTLE_FROM, z: to.z + ((home.z - to.z) / away) * SETTLE_FROM }
			: { x: to.x, z: to.z }
	}

	/**
	 * A worker sent to where a want goes, to see the ground: one at a time for the want, sent again if it was taken off
	 * it. To the near side of the place, towards home (`settlePoint`)
	 */
	private sendSettler(live: Live, to: Vec2): void {
		const { ai } = this
		const { view } = ai
		const settling = view.byId(live.memory.settler)
		if (settling?.owner === ai.playerId && settling.own?.order === 'move') return
		const type = ai.registry.unit(live.def.type)
		const workers = view.mine.where(
			(entity, def) => !!def.builds?.includes(type.id) && !!entity.own && !entity.own.hidden && !snapshotOf(entity, gathering)?.carrying
		)
		const settler = workers.nearest(to)
		if (!settler) return
		live.memory.settler = settler.id
		ai.send({ type: 'order', entities: [settler.id], order: { type: 'move', point: this.settlePoint(to) } })
		ai.decide(`sends a worker to see the ground at ${where(to)}, for ${an(live.def.type)}`, { kind: 'build' })
	}

	/**
	 * Builds a type now, outside any want: a spot near a place (home when left out), a builder, the purse. What a
	 * module does for a one-off (the melee player's building on a mine). Whether it was sent
	 */
	build(
		type: UnitTypeDef | string,
		options: { near?: Vec2; within?: number; placement?: PlacementName | PlacementStrategy; spare?: number; by?: string } = {}
	): boolean {
		const { ai } = this
		const { view, purse } = ai
		const def = typeof type === 'string' ? ai.registry.unit(type) : type
		if (!view.has(def.requires) || !purse.affords(def.cost, options.spare ?? 0)) return false
		const near = options.near ?? view.home() ?? view.mine.where((_, each) => !!each.builds?.includes(def.id)).first()
		if (!near) return false
		const site = this.site(def, { near: { x: near.x, z: near.z }, within: options.within ?? this.options.within ?? WITHIN }, options.placement)
		if (!site) return false
		const builder = this.builderFor(def, site)
		if (!builder || !purse.spend(def.cost)) return false
		this.sendBuilder(builder, def.id, site)
		ai.decide(`builds ${an(def.id)} at ${where(site)}${options.by ? `, for ${options.by}` : ''}`, { kind: 'build' })
		return true
	}

	/**
	 * Mends: a worker sent to a damaged building of the player's that no enemy strength reaches, one a think, when
	 * the purse has what the mending will cost (`RuleSettings.economy.repairCost` of what is missing). Not one being mended already
	 */
	private mend(): void {
		const { ai } = this
		const { view, purse, registry } = ai
		const share = registry.settings.economy.repairCost
		for (const building of view.mine.buildings().finished()) {
			const def = view.def(building)
			const maxHp = building.maxHealth ?? baseStats(def, registry).health
			if (!(building.health < maxHp * MEND_UNDER) || !def.cost) continue
			if (ai.threat.at(building).enemy > 0) continue
			// (one on its way counts: its goal is here, wherever it is yet)
			const menders = view.mine.where((entity, each) => !!each.builds?.length && entity.own?.order === 'repair' && distSq(entity.own.goal ?? entity, building) < 36)
			if (menders.length) continue
			const missing = 1 - building.health / maxHp
			const price: Cost = {}
			for (const kind in def.cost) price[kind] = Math.ceil(def.cost[kind] * share * missing)
			if (!purse.affords(price)) continue
			const worker = this.builderFor(def, building)
			if (!worker || !worker.own || worker.own.order === 'build') continue
			purse.spend(price)
			this.sent.add(worker.id)
			ai.send({ type: 'order', entities: [worker.id], order: { type: 'repair', target: building.id } })
			ai.decide(`mends its ${def.id} at ${where(building)}: ${Math.round(missing * 100)}% gone, nobody near it`, { kind: 'build' })
			return
		}
	}

	/** The wants in the order they were added: what the report and a save list them in, the same in a loaded game */
	private ordered(): Live[] {
		return [...this.wants.values()].sort((a, b) => a.memory.order - b.memory.order)
	}

	/** Every want as the last think left it, in the order added, the one saving up named */
	report(): BuildPlanReport {
		const wants = this.ordered().map((live): WantReport => ({
			id: live.id,
			type: live.def.type,
			count: live.count,
			have: live.have,
			onItsWay: live.onItsWay,
			priority: live.def.priority ?? 0,
			...(live.def.by !== undefined && { by: live.def.by }),
			...(live.def.keep && { keep: true as const }),
			status: live.status,
			steps: [...live.steps],
			...(live.holds && { holds: { ...live.holds } })
		}))
		return { wants, ...(this.saving !== undefined && { saving: this.saving }) }
	}

	/**
	 * What it remembers, for a save: each standing want's memory (its code gives the want again), and the wants added
	 * as the game went that are plain data, whole. A want that does not stand and has code in it is not kept: the
	 * game loaded from the save would not know when the game saved from would have dropped it
	 */
	save(): BuildPlanMemory {
		const wants: BuildPlanMemory['wants'] = []
		for (const live of this.ordered()) {
			if (live.def.keep) wants.push({ id: live.id, memory: { ...live.memory } })
			else if (isData(live.def)) wants.push({ id: live.id, memory: { ...live.memory }, data: structuredClone(live.def) as WantData })
		}
		for (const id in this.pending) wants.push({ id, memory: { ...this.pending[id] } })
		wants.sort((a, b) => a.memory.order - b.memory.order)
		return {
			v: 1,
			wants,
			added: this.added,
			...(this.saving !== undefined && { saving: this.saving }),
			...(this.promises.length && { promised: structuredClone(this.promises) })
		}
	}

	/** Takes back what `save` gave: whether it was read. The data wants are had again; memory waits for the wants code adds */
	restore(memory: unknown): boolean {
		const given = memory as BuildPlanMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1 || !Array.isArray(given.wants)) return false
		this.pending = {}
		if (typeof given.added === 'number') this.added = Math.max(this.added, given.added)
		this.saving = typeof given.saving === 'string' ? given.saving : undefined
		this.promises = Array.isArray(given.promised) ? structuredClone(given.promised) : []
		for (const entry of given.wants) {
			if (!entry || typeof entry.id !== 'string') continue
			const live = this.wants.get(entry.id)
			if (live) live.memory = { ...entry.memory }
			else this.pending[entry.id] = { ...entry.memory }
			if (entry.data && !live) this.want({ ...entry.data, id: entry.id })
		}
		return true
	}
}

/**
 * The build module: runs the brain's build plan (`ai.plans.build.think()`) in its place among a brain's modules, after
 * what adds wants (rules, goals) and before what gives idle workers something else to do. With options for the plan
 *
 * @beta
 */
export const build = (options: BuildPlanOptions = {}): AiModuleDef =>
	defineModule({ id: 'build', make: (ai: Brain): AiModule => {
		ai.plans.build.configure(options)
		return {
			id: 'build',
			phase: 'plan',
			think: () => ai.plans.build.think()
		}
	} })
