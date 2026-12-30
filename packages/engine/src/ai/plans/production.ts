import { supplyOf, type UnitTypeDef, type UpgradeDef } from '#engine/defs'
import { queueOf } from '#engine/systems/productionQueue'
import type { EntityState } from '#engine/session/protocol'
import { availableToPlayer } from '#engine/shared'
import { type Brain } from '#engine/ai/brain'
import { type AiModule, type AiModuleDef, defineModule } from '#engine/ai/module'
import type { Want } from './build'
import { an } from '../geometry'

/*
 * The production plan (AI plan, B3): what a computer player trains and researches. The old melee player trained, at
 * each barracks, "whatever answers their army best, then whatever there is the least of", and researched "whatever is
 * first with gold to spare". The plan keeps a **composition** instead: the army it wants, as shares by unit type or
 * tag (`{ footman: 2, rifleman: 1 }`, `{ ranged: 1, melee: 1 }`), from the brain's definition, the seat's options, the
 * profile (D1) and the waves (D2) as those land; what is trained is what is furthest under its share, with what
 * answers the enemy's army seen (`Strength.counterFor`, A4) pulling the shares about: a type that cannot hit what
 * they field is not trained while they field it. **Wants** of units (`ai.plans.want({ type: 'gryphon', count: 4 })`)
 * come before the composition: the build plan puts their buildings up, this plan trains them. It trains at every
 * building that trains, as the queue length and the purse allow, and keeps **supply ahead**: when what it would train
 * next does not fit, it wants one more of the cheapest building that provides supply. **Research** goes by a ranked
 * list (`research: ['swords', ...]`, or a function giving the next), or, left to itself, by what the army it has uses
 * most, with money to spare. **Upkeep** (`Rules.upkeep`) is read: the composition trains no further into a tier
 * of upkeep than `upkeepTier` says, unless the money would lie idle (`upkeepSpare`), and no supply is wanted past it.
 * Nothing here is of one game: the types come from the roles and the definitions
 */

/**
 * The army a computer player wants, as shares by unit type id or tag (the kit's `ranged`, `melee`, `hitsAir`, a
 * game's own): `{ footman: 2, rifleman: 1 }` is two footmen to a rifleman. A tag's share is split among the types
 * that have it; a type named gets its own beside. Types it cannot train yet are left out until it can
 *
 * @beta
 */
export type Composition = Record<string, number>

/**
 * How the production plan goes about it (`BrainDef.plans.production`, the `production()` module; the data of it in
 * `AiOptions.composition` and `research`)
 *
 * @beta
 */
export interface ProductionPlanOptions {
	/** The army it wants (`Composition`), or a function of the brain giving it. Even shares of every soldier type it can train when left out */
	composition?: Composition | ((ai: Brain) => Composition)
	/**
	 * How much what answers the enemy's army seen pulls the shares about: 0 not at all, 1 (left out) as much as a
	 * share; a type that cannot hit what they field is not trained while they field it
	 */
	counters?: number
	/** Whether it trains soldiers at all: yes when left out. Workers and heroes are the economy's and the hero module's */
	train?: boolean
	/** How many may queue at one building: 2 when left out */
	queue?: number
	/** Whether to want one more of what provides supply when what it would train next does not fit: yes when left out */
	supplyAhead?: boolean
	/** Supply to keep free beyond the next unit's, so that the farm is up before it is needed: 4 when left out */
	supplyMargin?: number
	/** Upgrades to research, in order, by id (the first it can is next), or a function of the brain giving the next; what the army it has uses most when left out */
	research?: string[] | ((ai: Brain) => string | undefined)
	/** Money to have left over before researching: 200 when left out (research is a luxury) */
	researchSpare?: number
	/** How important training and research are to the purse (`Purse`): 0 when left out, under every want that saves */
	priority?: number
	/**
	 * The tier of the game's upkeep (`Rules.upkeep`: 0 none, 1 the first) the composition trains no further into:
	 * a soldier that would take the supply used past it waits, and no supply is wanted past it, unless the money would
	 * lie idle (`upkeepSpare`). What is wanted outright (a wave's, a build order's) is trained all the same. `UPKEEP_TIER`
	 * (1) when left out; `false` reads no upkeep
	 */
	upkeepTier?: number | false
	/** Money free past which upkeep is not read (it would lie idle else): `UPKEEP_SPARE` (600) when left out */
	upkeepSpare?: number
}

/**
 * The tier of upkeep the production plan trains no further into where its options say none (`upkeepTier`)
 *
 * @beta
 */
export const UPKEEP_TIER = 1

/**
 * The money free past which the production plan reads no upkeep: what would lie idle else (`upkeepSpare`)
 *
 * @beta
 */
export const UPKEEP_SPARE = 600

/**
 * One type as the production plan weighs it, for the report: its share of the army wanted (`target`, 0..1), its share
 * now (`share`), how well it answers their army (`counter`: 1 is as good as against anyone), and what the two come
 * to (`urge`: the most urgent is trained next)
 *
 * @beta
 */
export interface CompositionReport {
	/** The id of the unit type */
	type: string
	/** How much of the army is wanted of the type, 0..1 */
	target: number
	/** How many of the type the player has */
	have: number
	/** How much of the army it is now, 0..1 */
	share: number
	/** How well the type answers their army: 1 is as good as against anyone */
	counter: number
	/** How urgent it is to train the type next, from the target, the share and the counter */
	urge: number
}

/**
 * The production plan as the report shows it: the composition as weighed, what it trained and researched this
 * think, the unit wants it trains towards, and why it did not train where it did not
 *
 * @beta
 */
export interface ProductionPlanReport {
	/** The unit types weighed, each with its target, share, counter and urge */
	composition: CompositionReport[]
	/** The unit types it queued this think */
	trained: string[]
	/** The upgrades it researched this think */
	researched: string[]
	/** The unit wants it trains towards */
	wants: string[]
	/** Why it did not train, or what it does, in words */
	status: string
}

const QUEUE = 2
const SUPPLY_MARGIN = 4
/** The id of the build plan's want of supply */
const SUPPLY_WANT = 'production.supply'
const RESEARCH_SPARE = 200
/** After so many refusals in a row a type is not asked for again for so many seconds */
const REFUSED_TIMES = 3
const REFUSED_FOR = 15

/**
 * What the production plan remembers between thinks, for a save: what its want of supply was set with
 *
 * @beta
 */
export interface ProductionPlanMemory {
	/** The want of supply it set: the supply building's type, how many it needs and the most it asked for */
	supply?: { type: string; need: number; most?: number }
}

/**
 * The brain's production plan (`ai.plans.production`): what it trains and researches, by the wants of units, the
 * composition and the counters, with supply kept ahead. `train` and `research` are the primitives any module uses
 * to queue something through the purse; `think` runs the plan once a think
 *
 * @beta
 */
export class ProductionPlan {
	private options: ProductionPlanOptions = {}
	private thoughtAt = -1
	private trained: string[] = []
	private researched: string[] = []
	private status = 'new'
	private weighed: CompositionReport[] = []
	private wantedNow: string[] = []
	/** What the supply want was last set with (`supplyAhead`): kept in a save, for a loaded game to have it again */
	private supply: { type: string; need: number; most: number } | undefined
	/** What it asked to be trained and has no answer for yet, by the command's number */
	private readonly asked = new Map<number, string>()
	/** How many times in a row the game refused to train a type, and when last (a rule of its own the picture says nothing of) */
	private readonly refusals = new Map<string, { times: number; tick: number }>()

	constructor(
		/** The brain it plans for */
		readonly ai: Brain,
		options: ProductionPlanOptions = {}
	) {
		this.configure(options)
	}

	/** Takes options in, over what it had */
	configure(options: ProductionPlanOptions): void {
		this.options = { ...this.options, ...options }
	}

	/** The plan's options as they stand */
	get settings(): Readonly<ProductionPlanOptions> {
		return this.options
	}

	/** Whether the player may make a type or research an upgrade (`key`: `upgrade:<id>`), as its race and the game's `available` hook say */
	private may(def: { readonly race?: string }, key: string): boolean {
		const { me } = this.ai.view
		return availableToPlayer(def, { race: me.race, availability: me.availability }, key)
	}

	/** How many of a unit type the player's buildings are training */
	queued(type: string): number {
		let count = 0
		for (const entity of this.ai.view.mine) for (const item of queueOf(entity)) if (item.kind === 'unit' && item.id === type) count++
		return count
	}

	/** The answers to what it asked to be trained: whether each was refused */
	private hear(): void {
		const { ai } = this
		for (const { seq, refusal } of ai.view.events.of('command')) {
			const type = this.asked.get(seq)
			if (type === undefined) continue
			this.asked.delete(seq)
			if (refusal) this.refusals.set(type, { times: (this.refusals.get(type)?.times ?? 0) + 1, tick: ai.tick })
			else this.refusals.delete(type)
		}
	}

	/**
	 * Whether the game keeps refusing to train a type, by a rule of its own that the picture says nothing of (a second
	 * hero only with the next tier of the hall): asked every think, it would hold the money for what never comes. It is
	 * asked again every so often
	 */
	refused(type: string): boolean {
		this.hear()
		const refusals = this.refusals.get(type)
		return !!refusals && refusals.times >= REFUSED_TIMES && this.ai.tick - refusals.tick < REFUSED_FOR * this.ai.session.tickRate
	}

	/**
	 * Trains a unit at a building, when it fits the supply, the queue has room and the purse allows: whether it was
	 * sent. The supply used is bumped on the view's `me` at once, so that the next call this think does not queue past
	 * the cap before the command lands. What the economy, the hero module and this plan all train through
	 */
	train(building: EntityState, type: UnitTypeDef, priority = this.options.priority ?? 0): boolean {
		const { ai } = this
		const { me } = ai.view
		const supply = supplyOf(type)
		if (this.refused(type.id)) return false
		if (supply > 0 && me.supplyUsed + supply > me.supplyCap) return false
		if (queueOf(building).length >= (this.options.queue ?? QUEUE)) return false
		if (!ai.purse.affords(type.cost, 0, priority)) return false
		ai.purse.spend(type.cost, priority)
		me.supplyUsed += supply
		this.asked.set(ai.send({ type: 'train', building: building.id, unitType: type.id }), type.id)
		return true
	}

	/**
	 * Researches an upgrade at a building, when it is not researching already, the building's queue has room and the
	 * purse allows with `spare` left over: whether it was sent. `me.researching` is bumped at once
	 */
	research(building: EntityState, upgrade: UpgradeDef, spare = 0, priority = this.options.priority ?? 0): boolean {
		const { ai } = this
		const { me } = ai.view
		if (me.researching.includes(upgrade.id)) return false
		if (queueOf(building).length >= (this.options.queue ?? QUEUE)) return false
		if (!ai.purse.affords(upgrade.cost, spare, priority)) return false
		ai.purse.spend(upgrade.cost, priority)
		me.researching.push(upgrade.id)
		ai.send({ type: 'research', building: building.id, upgrade: upgrade.id })
		return true
	}

	/** Whether an upgrade can be researched now: a level left, not under way, the player's to make, what the next level requires standing */
	researchable(upgrade: UpgradeDef): boolean {
		const { me } = this.ai.view
		const level = me.upgrades[upgrade.id] ?? 0
		return (
			level < (upgrade.maxLevel ?? 1) &&
			!me.researching.includes(upgrade.id) &&
			this.may(upgrade, `upgrade:${upgrade.id}`) &&
			this.ai.view.has(upgrade.requires?.[level])
		)
	}

	/** The soldier types the player can train now: at a finished building of its own, their requirements standing */
	trainable(): UnitTypeDef[] {
		const { view, registry } = this.ai
		const types: UnitTypeDef[] = []
		for (const building of view.mine.buildings().finished()) {
			for (const id of view.def(building).trains ?? []) {
				if (!registry.units.has(id)) continue
				const def = registry.unit(id)
				if (types.includes(def) || !view.hasRole(id, 'soldier') || !this.may(def, id) || !view.has(def.requires)) continue
				types.push(def)
			}
		}
		return types
	}

	/** The army's composition wanted, as given: the function asked, the data as it is */
	private composition(): Composition | undefined {
		const { composition } = this.options
		return typeof composition === 'function' ? composition(this.ai) : composition
	}

	/**
	 * The composition as weighed this think, for the types it can train: each type's share wanted (the composition's
	 * for its id, or for a tag or role where no type has that id, split among the types that have it; even when there is no composition), its
	 * share of the soldiers now, how well it answers the enemy's army seen, and its urge: `target × (1 + counters ×
	 * (counter − 1)) − share`. The most urgent is trained first
	 */
	weigh(): CompositionReport[] {
		const { view } = this.ai
		const types = this.trainable()
		if (!types.length) return []
		const composition = this.composition()
		const weights = new Map<UnitTypeDef, number>()
		if (composition) {
			for (const [key, share] of Object.entries(composition)) {
				// a key is a type's id first (the fixture's `soldier` is a type and a role): a tag or a role only where no type has the id
				const tagged = this.ai.registry.units.has(key)
					? types.filter((def) => def.id === key)
					: types.filter((def) => view.roles.hasTag(def.id, key) || view.roles.has(def.id, key))
				for (const def of tagged) weights.set(def, (weights.get(def) ?? 0) + share / tagged.length)
			}
		}
		let total = 0
		for (const def of types) total += composition ? (weights.get(def) ?? 0) : 1
		const soldiers = view.mine.fighters().where((_, def) => !def.hero)
		const counters = this.counters(types)
		const pull = this.options.counters ?? 1
		return types.map((def) => {
			const target = total > 0 ? (composition ? (weights.get(def) ?? 0) : 1) / total : 0
			const have = soldiers.ofType(def.id).length
			const share = soldiers.length ? have / soldiers.length : 0
			const counter = counters.get(def.id) ?? 1
			return { type: def.id, target, have, share, counter, urge: target * (1 + pull * (counter - 1)) - share }
		})
	}

	/** How well each type answers the most of each enemy unit type seen at once (`Strength.counterFor`): 1 for each where nothing was seen */
	private counters(types: UnitTypeDef[]): Map<string, number> {
		const { ai } = this
		const result = new Map<string, number>()
		if (ai.def.knowledge === false) return result
		const seen: Record<string, number> = {}
		for (const [type, { most }] of Object.entries(ai.knowledge.enemy.typesSeen()))
			if (ai.registry.units.has(type) && ai.registry.unit(type).kind === 'unit') seen[type] = most
		if (!Object.keys(seen).length) return result
		for (const { def, score } of ai.view.strength.counterFor(seen, types)) result.set(def.id, score)
		return result
	}

	/** The unit wants the build plan holds that are to be trained now (their buildings up), most important first; the order's alone while it is followed */
	wanted(): Want[] {
		const { ai } = this
		const build = ai.plans.build
		const following = ai.plans.following
		return build
			.list()
			.filter((want) => {
				if (following && want.id !== 'order') return false
				if (!ai.registry.units.has(want.type) || ai.registry.unit(want.type).kind !== 'unit') return false
				const count = typeof want.count === 'function' ? want.count(ai) : (want.count ?? 1)
				return (
					build.have(want.type) + this.queued(want.type) < count &&
					build.next(want.type)?.how === 'train' &&
					build.next(want.type)?.type === want.type
				)
			})
			.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
	}

	/** The finished buildings of the player's that train a type, with room in their queue */
	private trainersOf(type: string): EntityState[] {
		const { view } = this.ai
		return view.mine
			.buildings()
			.finished()
			.filter((building) => !!view.def(building).trains?.includes(type) && queueOf(building).length < (this.options.queue ?? QUEUE))
	}

	/**
	 * The think, once a think: the unit wants first (each at a building that trains it, as many as wanted), then the
	 * composition's most urgent type at every building with room, as the supply, the queue and the purse allow; one
	 * more of what provides supply wanted when the next does not fit; then the research
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt === ai.tick) return
		this.thoughtAt = ai.tick
		this.hear()
		this.trained = []
		this.researched = []
		this.wantedNow = []
		this.weighed = []
		this.status = 'nothing to train'
		if (this.options.train !== false) {
			const { me } = ai.view
			const priority = this.options.priority ?? 0
			let short: UnitTypeDef | undefined
			let unpaid: UnitTypeDef | undefined
			let upkept: UnitTypeDef | undefined
			// the upkeep it holds at, while the money would not lie idle past it
			const upkeep = ai.purse.affords(undefined, this.options.upkeepSpare ?? UPKEEP_SPARE, priority) ? undefined : this.upkeepLimit()
			const queue = (type: UnitTypeDef, upTo: number, composition = false) => {
				let sent = 0
				for (const trainer of this.trainersOf(type.id)) {
					if (sent >= upTo) break
					const supply = supplyOf(type)
					if (supply > 0 && me.supplyUsed + supply > me.supplyCap) {
						short ??= type
						break
					}
					// the composition's soldiers go no further into upkeep than told
					if (composition && supply > 0 && upkeep !== undefined && me.supplyUsed + supply > upkeep) {
						upkept ??= type
						break
					}
					if (!ai.purse.affords(type.cost, 0, priority)) {
						unpaid ??= type
						break
					}
					if (!this.train(trainer, type, priority)) break
					this.trained.push(type.id)
					sent++
				}
				return sent
			}
			// what is wanted outright, most important first
			for (const want of this.wanted()) {
				this.wantedNow.push(want.id!)
				const count = typeof want.count === 'function' ? want.count(ai) : (want.count ?? 1)
				const type = ai.registry.unit(want.type)
				const sent = queue(type, count - ai.plans.build.have(want.type) - this.queued(want.type))
				if (sent)
					ai.decide(`trains ${sent === 1 ? an(type.id) : `${sent} ${type.id}`}: wanted${want.by ? ` by ${want.by}` : ''}`, { kind: 'production' })
			}
			// then the army as the composition wants it, the most urgent type at each building with room, while the
			// order is not being followed (what the game says to make first holds back what the computer would make)
			if (!ai.plans.following) {
				this.weighed = this.weigh()
				// a composition that wants nothing (`{}`: the waves', D2, whose groups are wanted outright) trains nothing
				const empty = this.weighed.every((entry) => entry.target <= 0)
				const ranked = empty ? [] : [...this.weighed].sort((a, b) => b.urge - a.urge)
				const pull = this.options.counters ?? 1
				for (const entry of ranked) {
					// what cannot hit what they field is not trained while they field it (where the counters count); what
					// is over its share waits while something is under its own
					if (pull > 0 && entry.counter <= 0) continue
					if (entry.urge <= 0 && ranked[0].urge > 0) continue
					const type = ai.registry.unit(entry.type)
					const before = unpaid
					const sent = queue(type, Infinity, true)
					if (sent) {
						ai.decide(
							`trains ${sent === 1 ? an(type.id) : `${sent} ${type.id}`}: ${entry.counter !== 1 ? `answers their army ${entry.counter.toFixed(2)}, ` : ''}${Math.round(entry.share * 100)}% of the army for ${Math.round(entry.target * 100)}% wanted`,
							{ kind: 'production' }
						)
						// what was sent changes the shares: the next type is weighed anew next think
						break
					}
					// nothing fits the supply: nothing else will; one it cannot pay for: the next it can may go, so that
					// an army is raised while the dearer type waits for its resource
					if (short || upkept) break
					if (unpaid && unpaid !== before) continue
				}
			}
			if (short) this.status = `${an(short.id)} does not fit the supply`
			else if (upkept) this.status = `holds at ${upkeep} supply: ${an(upkept.id)} would take it into upkeep`
			else if (unpaid) this.status = `waits for the money for ${an(unpaid.id)}`
			else if (this.trained.length) this.status = `trained ${this.trained.join(', ')}`
			// supply ahead of what comes next: what did not fit, else the most urgent
			const next = short ?? (this.weighed.length ? ai.registry.unit([...this.weighed].sort((a, b) => b.urge - a.urge)[0].type) : undefined)
			if (this.options.supplyAhead !== false) this.supplyAhead(next, upkeep)
		}
		this.runResearch()
	}

	/**
	 * The supply used the composition trains no further than for upkeep (`upkeepTier`): where the tier after the one it
	 * may be in begins. None in a game without upkeep, past its last tier, or with `upkeepTier: false`
	 */
	upkeepLimit(): number | undefined {
		const tier = this.options.upkeepTier ?? UPKEEP_TIER
		if (tier === false) return undefined
		return this.ai.registry.upkeep[tier]?.above
	}

	/**
	 * Supply kept ahead: when the type to train next does not fit (or the free supply is under the margin), one more of
	 * the cheapest building that provides supply is wanted of the build plan, unless the cap is the game's most or one
	 * is on its way already
	 */
	private supplyAhead(next: UnitTypeDef | undefined, upkeep?: number): void {
		const { ai } = this
		const { view } = ai
		const { me } = view
		const margin = this.options.supplyMargin ?? SUPPLY_MARGIN
		const need = (next ? supplyOf(next) : 0) + margin
		// no further than the upkeep it holds at: the margin up to it, not past
		const most = Math.min(ai.registry.settings.supply.max, upkeep ?? Infinity)
		if (me.supplyCap >= most || me.supplyCap - me.supplyUsed >= need) return
		const types = [...view.typesOf('supply')].sort((a, b) => (a.cost?.[ai.purse.money] ?? 0) - (b.cost?.[ai.purse.money] ?? 0))
		const type = types[0]
		if (!type) return
		this.wantSupply(type.id, need, most)
	}

	/**
	 * One at a time: what stands finished, and one more. A standing want, with what is needed in its condition: set
	 * again whenever the need changes
	 */
	private wantSupply(type: string, need: number, most: number): void {
		const { ai } = this
		this.supply = { type, need, most }
		ai.plans.build.want({
			id: SUPPLY_WANT,
			type,
			count: () => ai.view.mine.ofType(type).finished().length + 1,
			priority: 90,
			by: 'supply',
			keep: true,
			when: () => {
				const now = ai.view.me
				return now.supplyCap < most && now.supplyCap - now.supplyUsed < need
			}
		})
	}

	/** What it remembers, for a save: what the supply want was set with, while it stands */
	save(): ProductionPlanMemory | undefined {
		const { supply } = this
		if (!supply || !this.ai.plans.build.get(SUPPLY_WANT)) return undefined
		// no most but the game's (one without one): Infinity, which a save does not hold
		return { supply: { type: supply.type, need: supply.need, ...(Number.isFinite(supply.most) && { most: supply.most }) } }
	}

	/**
	 * Takes back what `save` gave, after the build plan's: the supply want is had again at once, before the first think,
	 * as the game saved from has it (the module sets it again only when supply runs short, after the build plan thinks)
	 */
	restore(memory: ProductionPlanMemory | undefined): void {
		const supply = memory?.supply
		this.supply = undefined
		if (!supply || typeof supply.type !== 'string' || !this.ai.registry.units.has(supply.type)) return
		this.wantSupply(supply.type, supply.need, supply.most ?? Infinity)
	}

	/**
	 * The upgrade to research next: the first of the list it can (`research` as a list), what the function gives, or,
	 * left to itself, the one the most of its units benefit from (`UpgradeEffect.units`), ties as the game lists them
	 */
	nextResearch(): UpgradeDef | undefined {
		const { ai } = this
		const { view, registry } = ai
		const { research } = this.options
		if (typeof research === 'function') {
			const id = research(ai)
			return id !== undefined && registry.upgrades.has(id) && this.researchable(registry.upgrade(id)) ? registry.upgrade(id) : undefined
		}
		const offered: UpgradeDef[] = []
		for (const building of view.mine.buildings().finished()) {
			for (const id of view.def(building).researches ?? []) {
				if (!registry.upgrades.has(id)) continue
				const def = registry.upgrade(id)
				if (!offered.includes(def) && this.researchable(def)) offered.push(def)
			}
		}
		if (research) {
			for (const id of research) {
				const found = offered.find((def) => def.id === id)
				if (found) return found
			}
			return undefined
		}
		let best: UpgradeDef | undefined
		let most = -1
		for (const def of offered) {
			const benefits = view.mine.units().filter((unit) => def.effects.some((effect) => effectApplies(effect.units, view.def(unit)))).length
			if (benefits > most) {
				most = benefits
				best = def
			}
		}
		return best
	}

	/** Research, with money to spare: the next upgrade at a finished building of the player's that researches it */
	private runResearch(): void {
		const { ai } = this
		const { view } = ai
		const next = this.nextResearch()
		if (!next) return
		const at = view.mine
			.buildings()
			.finished()
			.find((building) => !!view.def(building).researches?.includes(next.id) && queueOf(building).length < (this.options.queue ?? QUEUE))
		if (!at) return
		if (this.research(at, next, this.options.researchSpare ?? RESEARCH_SPARE)) {
			this.researched.push(next.id)
			ai.decide(`researches ${next.id}: money to spare`, { kind: 'research' })
		}
	}

	/** The composition as weighed, what was trained and researched this think, the wants trained towards, and the status */
	report(): ProductionPlanReport {
		return {
			composition: this.weighed.map((entry) => ({ ...entry })),
			trained: [...this.trained],
			researched: [...this.researched],
			wants: [...this.wantedNow],
			status: this.status
		}
	}
}

/** Whether an upgrade's effect applies to a unit type: everything the player owns when it names none */
function effectApplies(units: string[] | ((def: UnitTypeDef) => boolean) | undefined, def: UnitTypeDef): boolean {
	if (!units) return true
	if (typeof units === 'function') return units(def)
	return units.includes(def.id)
}

/**
 * The production module: runs the brain's production plan (`ai.plans.production.think()`) in its place among a
 * brain's modules, after the build plan (which puts up what a want needs) where a brain has both. With options for
 * the plan
 *
 * @beta
 */
export const production = (options: ProductionPlanOptions = {}): AiModuleDef =>
	defineModule({ id: 'production', make: (ai: Brain): AiModule => {
		ai.plans.production.configure(options)
		return {
			id: 'production',
			phase: 'plan',
			after: ['build'],
			think: () => ai.plans.production.think()
		}
	} })
