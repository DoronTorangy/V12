import { distSq, type Vec2 } from '#engine/math'
import type { AiArea } from './area'
import type { AiReport } from './report'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { consider, curve, defineGoal, type GoalDef } from './goals'
import type { Squad } from './squads'
import type { Base, UnitSet } from './view'
import { pair, point, where } from './geometry'

/*
 * Defence (AI plan, C4): what comes at the bases, and the answer to it. The old melee player sent the fighters
 * nearest any rival unit at its buildings, half again as strong, and nothing kept count: a raid at the mine every
 * minute was met the same way every minute, and the computer never thought of a tower there. This is what a player
 * does when the minimap flashes:
 *
 * - **Intruders** are the rivals' units within `radius` of one of its buildings (creeps are not: they camp, and are
 *   for creeping). They are taken base by base: a **raid** is the intruders at one base, with their strength.
 * - **The answer is sized to the raid.** For each raid, strongest first, the fighters nearest it that make the odds of
 *   the fight (`Strength.odds`, A4: Lanchester's square law, a number of the chance to win) at least `odds` (two in
 *   three): one footman for a peasant that came to look, five for a party of four, not the whole army for a scout.
 *   Each raid gets a squad of its own (`defence`, `defence 2`, …), sent to defend the place, which fights what comes
 *   within the radius and goes back once it is gone. What nothing holds goes first, so that the wave out goes on.
 * - **The army comes home** (`recall`) when a raid is more than what is at home can meet: the goal is urgent then,
 *   and as it scores past the wave (a raid over half the army's strength) it takes the squads out, whole.
 * - **Raids are counted** a base at a time: one is over once the base has stood clear `quiet` seconds. A base raided
 *   `towerAfter` times wants `towers` towers (the build plan builds them by the base, and anew when lost).
 * - **Help** from an ally is C5's (`defendUsers`): the team's requests.
 *
 * The defence is a goal on the brain's picker (`defend`, the `defence()` module adds it), so it competes with the
 * others for units as any goal does, and the one order of who may move a unit holds. What it remembers (the raids of
 * each base) is plain data in the brain's memory (`BrainMemory.defence`).
 */

/** The share of the army's strength a raid scores the whole point at: one as strong as the army is everything */
const SCORE_FROM = 0.6

/**
 * How a brain defends its bases (`BrainDef.defence`, the seat's `AiOptions.defence` over it, the `defence()` module's
 * own under both). Data, kept in a save
 *
 * @beta
 */
export interface DefenceOptions {
	/** How near one of its buildings a rival's unit is an intruder: the seat's `defendRadius`, else 16 */
	radius?: number
	/**
	 * The odds of the fight (`Strength.odds`) the defenders sent against a raid are to have: two in three when left out
	 * (about four tenths stronger than the raid)
	 */
	odds?: number
	/**
	 * Whether a raid more than what is at home can meet brings the army home (the goal is urgent: it takes squads out,
	 * whole, once it scores past what they are on): yes when left out
	 */
	recall?: boolean
	/** Towers a base wants once raided `towerAfter` times: 1 when left out. 0 for none */
	towers?: number
	/** Raids at one base before it wants towers: 2 when left out */
	towerAfter?: number
	/** The tower to build, by type id: the cheapest of the `tower` role its workers build when left out */
	tower?: string
	/** Seconds a base stands clear before a raid on it is over: 15 when left out */
	quiet?: number
}

/**
 * What the defence remembers between thinks, as a save keeps it: each base's raids
 *
 * @beta
 */
export interface DefenceMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** By base (the id of what it is around): where, how many raids, the one on now (since when), when last seen, the strongest */
	raids: Record<string, { at: Vec2; count: number; since?: number; last: number; most: number }>
}

/**
 * The intruders at one base, as the defence sees them this think (`ai.defence.raids()`)
 *
 * @beta
 */
export interface Raid {
	/** The base raided */
	base: Base
	/** What the defence remembers it by: the id of what the base is around */
	key: string
	/** The rivals' units there */
	intruders: UnitSet
	/** Their strength together (`Strength.of`) */
	strength: number
}

/**
 * The defence as the report shows it (`AiReport.defence`): the raids on now with what answers each, every base's raids
 * so far, the towers it wants
 *
 * @beta
 */
export interface DefenceReport {
	/** The raids on now, each with where it is, the enemy units in it, their strength, the squad that answers it and how many defend, since when and how many so far */
	raids: { at: [number, number]; intruders: number[]; strength: number; squad?: string; defenders: number; since: number; count: number }[]
	/** The bases raided, each with where it is, how many raids it had and the tick of the last */
	bases: { at: [number, number]; raids: number; last: number }[]
	/** The towers it wants, each with where, the type wanted and how far the want is along */
	towers: { at: [number, number]; want: string; status: string }[]
}

/**
 * The id of the defence's goal: what a game weighs it by (`AiOptions.weigh`)
 *
 * @beta
 */
export const DEFEND = 'defend'
/** The name of the squad that answers the strongest raid; the others are `defence 2`, `defence 3` */
const SQUAD = 'defence'
const squadName = (i: number) => (i === 0 ? SQUAD : `${SQUAD} ${i + 1}`)

/**
 * A brain's defence (`ai.defence`): the raids on its bases and the answer to each, through its goal (`defend`), and the
 * towers a raided base wants. Run by the `defence()` module each think; asked by whoever wants to know (`intruders`,
 * `raids`). Kept in the brain's memory (`BrainMemory.defence`)
 *
 * @internal
 */
export class Defence implements AiArea {
	/** What finds it on a brain (`ai.area(Defence)`): made the first time a module asks for it */
	static readonly id = 'defence'
	/** Makes the defence of a brain; what `ai.area(Defence)` calls the first time a module asks for it */
	static make(ai: Brain): Defence {
		return new Defence(ai)
	}
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'defence'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the raids on the computer player in a shape this brain does not read: it starts afresh'

	/** Whether a `defence()` module is in the brain: without one, nothing here runs, and the goal is not the brain's */
	enabled = false
	private memory: DefenceMemory = { v: 1, raids: {} }
	private moduleOptions: DefenceOptions = {}
	private thoughtAt = -1
	/** The goal it answers raids through: added to the brain's picker by the module */
	readonly goal: GoalDef

	constructor(
		/** The brain it defends for */
		readonly ai: Brain
	) {
		this.goal = this.makeGoal()
	}

	/** Puts the `defence()` module's options under the brain's settings, and its goal on the picker */
	configure(options: DefenceOptions): void {
		this.moduleOptions = options
		if (!this.enabled) this.ai.goals.add(this.goal)
		this.enabled = true
	}

	/** How it defends: the module's options, the brain's settings over them (`ai.settings.defence`) */
	get options(): DefenceOptions {
		return this.ai.cache('defence.options', () => ({ ...this.moduleOptions, ...this.ai.settings.defence }))
	}

	/** How near its buildings a rival's unit is an intruder */
	get radius(): number {
		return this.options.radius ?? 16
	}

	/** How much stronger than a raid the defenders sent are: from the odds asked, by the square law (two in three: √2) */
	get margin(): number {
		const odds = Math.min(0.95, Math.max(0.05, this.options.odds ?? 2 / 3))
		return Math.sqrt(odds / (1 - odds))
	}

	/** The rivals' units at its buildings, once a think: not creeps that camp near (they are for creeping) */
	intruders(): UnitSet {
		const { ai } = this
		return ai.cache('defence.intruders', () => {
			const { view } = ai
			const buildings = view.mine.buildings()
			const reach = this.radius * this.radius
			return view.enemies
				.units()
				.alive()
				.where((enemy) => buildings.some((building) => distSq(building, enemy) < reach))
		})
	}

	/** The intruders base by base (each at the base whose buildings it is nearest), strongest first, once a think */
	raids(): Raid[] {
		const { ai } = this
		return ai.cache('defence.raids', () => {
			const { view } = ai
			const intruders = this.intruders()
			if (!intruders.length) return []
			const bases = view.bases()
			const by = new Map<Base, EntityState[]>()
			for (const enemy of intruders) {
				let best: Base | undefined
				let bestDistance = Infinity
				for (const base of bases) {
					for (const building of base.buildings) {
						const d = distSq(building, enemy)
						if (d < bestDistance) {
							bestDistance = d
							best = base
						}
					}
				}
				if (best) (by.get(best) ?? by.set(best, []).get(best)!).push(enemy)
			}
			const raids: Raid[] = []
			for (const [base, enemies] of by) {
				const set = intruders.where((entity) => enemies.includes(entity))
				raids.push({ base, key: String(base.centre.id), intruders: set, strength: set.strength() })
			}
			return raids.sort((a, b) => b.strength - a.strength || a.base.centre.id - b.base.centre.id)
		})
	}

	/** Its fighters: what is gathering (a ghoul at the trees) is at work, not in the army */
	private army(units: UnitSet): UnitSet {
		return units.fighters().where((entity) => entity.own?.order !== 'harvest')
	}

	/**
	 * What is at home to meet a raid: the fighters nothing else holds (the pool) and what the defence holds already. What
	 * a raid is weighed against for the army to come home
	 */
	private atHome(): number {
		const { ai } = this
		return ai.cache('defence.home', () => {
			const { goals } = ai
			return this.army(ai.view.mine.where((unit) => !goals.holder(unit.id) || goals.holder(unit.id) === DEFEND)).strength()
		})
	}

	/** Whether the army is to come home: a raid more than what is at home can meet, where it may */
	private recalling(): boolean {
		if (this.options.recall === false) return false
		const strongest = this.raids()[0]
		return !!strongest && strongest.strength * this.margin > this.atHome()
	}

	/** The goal: scored on the raids against the army, urgent when the army is to come home, run with a squad a raid */
	private makeGoal(): GoalDef {
		return defineGoal({
			id: DEFEND,
			considerations: [
				consider('intruders at my buildings', () => this.intruders().length, curve.step(1)),
				// six tenths for any intruder, the whole point for a raid as strong as the army: a lone scout at home does not
				// call the wave back, a raid does
				consider(
					'the raid against my army',
					() => this.intruders().strength() / Math.max(1e-9, this.army(this.ai.view.mine).strength()),
					curve.custom((x) => SCORE_FROM + (1 - SCORE_FROM) * Math.min(1, x))
				)
			],
			// it may break what the army out is committed to when what is at home cannot meet the raid
			urgent: () => this.recalling(),
			claims: { units: (_ai, available) => this.claim(available) },
			commitment: 3,
			run: (_ai, claimed) => this.answer(claimed.units)
		})
	}

	/**
	 * What the goal claims as it is picked: for each raid, strongest first, the fighters nearest it that make it as much
	 * stronger as asked, out of what it may have: those nothing holds first, then (where the army is to come home) whole
	 * squads, the nearest first
	 */
	private claim(available: UnitSet): EntityState[] {
		const { ai } = this
		const { view } = ai
		const chosen: EntityState[] = []
		const taken = new Set<number>()
		const fighters = this.army(available)
		for (const raid of this.raids()) {
			const target = raid.intruders.first()!
			const need = raid.strength * this.margin
			let got = 0
			const free = fighters.items.filter((unit) => !taken.has(unit.id) && !ai.goals.holder(unit.id))
			free.sort((a, b) => distSq(a, target) - distSq(b, target) || a.id - b.id)
			for (const unit of free) {
				if (got >= need && chosen.length) break
				chosen.push(unit)
				taken.add(unit.id)
				got += view.strength.of(unit)
			}
			if (got >= need) continue
			// short: what others hold and it may take, a squad at a time
			const squads = new Map<Squad | undefined, EntityState[]>()
			for (const unit of fighters) {
				if (taken.has(unit.id) || !ai.goals.holder(unit.id)) continue
				const squad = ai.squads.squadOf(unit)
				;(squads.get(squad) ?? squads.set(squad, []).get(squad)!).push(unit)
			}
			const groups = [...squads.values()].sort((a, b) => distSq(a[0], target) - distSq(b[0], target) || a[0].id - b[0].id)
			for (const group of groups) {
				if (got >= need) break
				for (const unit of group) {
					chosen.push(unit)
					taken.add(unit.id)
					got += view.strength.of(unit)
				}
			}
		}
		return chosen
	}

	/**
	 * The goal's run, each think it holds its claim: a squad for each raid, strongest first. A squad keeps answering the
	 * raid at the base it was sent to while that goes on; what it lacks is made up from what the goal holds and no squad
	 * has, then from what nothing holds, the nearest first; and where the army is to come home, from the squads of other
	 * goals, whole
	 */
	private answer(held: UnitSet): void {
		const { ai } = this
		const { view } = ai
		const raids = this.raids()
		const radius = this.radius
		const margin = this.margin
		// the squads answering, each matched to the raid at the base it defends; a squad whose raid is over is let go of
		const mine = ai.squads.of(DEFEND).squads.filter((squad) => squad.name === SQUAD || squad.name.startsWith(`${SQUAD} `))
		const matched = new Map<Raid, Squad>()
		for (const squad of mine) {
			const at = squad.current?.data.at as Vec2 | undefined
			const raid =
				at && raids.find((each) => !matched.has(each) && each.base.buildings.some((building) => distSq(building, at) <= radius * radius * 4))
			if (raid) matched.set(raid, squad)
		}
		const inSquads = new Set(mine.filter((squad) => [...matched.values()].includes(squad)).flatMap((squad) => squad.data.units))
		const spare = this.army(held).where((unit) => !inSquads.has(unit.id))
		const used = new Set<number>()
		const recall = this.recalling()
		raids.forEach((raid, i) => {
			const target = raid.intruders.nearest(matched.get(raid)?.centre() ?? raid.base.at)!
			let squad = matched.get(raid)
			let got = squad ? squad.strength() : 0
			const need = raid.strength * margin
			const more: number[] = []
			const add = (units: Iterable<EntityState>) => {
				for (const unit of units) {
					if (got >= need && (squad?.length || more.length)) return
					if (used.has(unit.id) || inSquads.has(unit.id)) continue
					used.add(unit.id)
					more.push(unit.id)
					got += view.strength.of(unit)
				}
			}
			const byDistance = (units: readonly EntityState[]) => [...units].sort((a, b) => distSq(a, target) - distSq(b, target) || a.id - b.id)
			add(byDistance(spare.items))
			if (got < need) add(byDistance(this.army(ai.squads.pool()).idle().items))
			if (got < need && recall) {
				// the army home: other goals' squads, whole, the nearest first
				const others = ai.squads
					.all()
					.squads.filter((each) => each.owner !== DEFEND && ai.goals.get(each.owner) && each.length)
					.sort((a, b) => distSq(a.centre() ?? target, target) - distSq(b.centre() ?? target, target))
				for (const other of others) {
					if (got >= need) break
					// what the goal claimed of it already is its own: only the rest is taken
					const ids = other.data.units.filter((id) => ai.goals.holder(id) !== DEFEND && !used.has(id))
					if (!ids.length) continue
					// only what the raid needs of it: the rest stays with its goal (taken and left in the pool, its goal would
					// pick it up again, and its squad be made anew: orders sent twice)
					const before = more.length
					// its fighters: a worker on another goal's errand (a scout) goes on with it, and is not sent to a fight (AI1)
					add(this.army(view.mine.where((unit) => ids.includes(unit.id))).items)
					const called = more.slice(before)
					if (!called.length) continue
					ai.goals.take(called, 'urgent')
					ai.decide(
						`calls ${called.length === ids.length ? other.name : `${called.length} of ${other.name}`} home to meet a raid of ${raid.intruders.length} at ${where(raid.base.at)}`,
						{
							kind: 'defence',
							goal: DEFEND
						}
					)
				}
			}
			if (!squad) {
				if (!more.length) return
				squad = ai.squads.make(squadName(i), more, { retreatAt: false, owner: DEFEND })
				squad.defend(point(target), radius)
				ai.decide(
					`answers a raid of ${raid.intruders.length} at ${where(raid.base.at)} with ${more.length} (strength ${Math.round(got)} to ${Math.round(raid.strength)})`,
					{ kind: 'defence', goal: DEFEND }
				)
				return
			}
			if (more.length) squad.add(more, 'sent to meet the raid')
			// a squad that holds the place the raid is at, sent on to where it went next once that is out of its reach
			const at = squad.current?.data.at as Vec2 | undefined
			if (!at || squad.done !== undefined || distSq(at, target) > radius * radius) squad.defend(point(target), radius)
		})
		// the squads whose raid is over: let go of, their units back to the pool for the goal to give up
		for (const squad of mine) if (![...matched.values()].includes(squad) && squad.alive) ai.squads.disband(squad, 'its raid is over')
	}

	/**
	 * The think, once a think: the raids counted base by base (one begins as intruders come to a base that stood clear,
	 * and is over once it stood clear `quiet` seconds again), and the towers a base raided often enough wants
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt === ai.tick) return
		this.thoughtAt = ai.tick
		const { view } = ai
		const options = this.options
		const quiet = (options.quiet ?? 15) * ai.session.tickRate
		const raids = this.raids()
		const kept = this.memory.raids
		for (const raid of raids) {
			const record = (kept[raid.key] ??= { at: point(raid.base.at), count: 0, last: ai.tick, most: 0 })
			if (record.since === undefined) {
				record.count++
				record.since = ai.tick
				record.most = 0
				ai.decide(
					`raid ${record.count} on the base at ${where(raid.base.at)}: ${raid.intruders.length} of theirs, strength ${Math.round(raid.strength)}`,
					{
						kind: 'defence'
					}
				)
			}
			record.last = ai.tick
			record.most = Math.max(record.most, raid.strength)
		}
		const bases = new Set(view.bases().map((base) => String(base.centre.id)))
		for (const key in kept) {
			const record = kept[key]
			if (record.since !== undefined && ai.tick - record.last > quiet) delete record.since
			// a base that is no more is forgotten
			if (!bases.has(key)) {
				delete kept[key]
				ai.plans.build.drop(`defence.tower:${key}`)
			}
		}
		this.towers()
	}

	/** The tower it builds: the one named, or the cheapest of the `tower` role its workers build */
	towerType(): string | undefined {
		const { ai } = this
		const named = this.options.tower
		if (named) return ai.registry.units.has(named) ? named : undefined
		const { view, registry } = ai
		const builds = new Set(view.typesOf('worker').flatMap((def) => def.builds ?? []))
		const money = registry.currency ?? registry.resources[0]?.id ?? ''
		const towers = view.typesOf('tower').filter((def) => builds.has(def.id))
		return [...towers].sort((a, b) => (a.cost?.[money] ?? 0) - (b.cost?.[money] ?? 0))[0]?.id
	}

	/** The towers a base raided often enough wants: a standing want of the build plan, by the base */
	private towers(): void {
		const { ai } = this
		const options = this.options
		const wanted = options.towers ?? 1
		const after = options.towerAfter ?? 2
		const type = this.towerType()
		if (!type || wanted <= 0) return
		const { view } = ai
		for (const base of view.bases()) {
			const key = String(base.centre.id)
			const record = this.memory.raids[key]
			const id = `defence.tower:${key}`
			if (!record || record.count < after) continue
			const at = point(base.at)
			if (!ai.plans.build.get(id))
				ai.decide(`wants ${wanted === 1 ? 'a tower' : `${wanted} towers`} at the base at ${where(at)}: raided ${record.count} times`, {
					kind: 'defence'
				})
			ai.plans.build.want({
				id,
				type,
				// the towers elsewhere, and so many here
				count: (brain) => {
					const all = brain.view.mine.ofType(type)
					return all.length - all.near(at, 14).length + wanted
				},
				near: at,
				within: 12,
				priority: 45,
				keep: true,
				by: 'defence'
			})
		}
	}

	/** The defence as the report shows it */
	report(): DefenceReport {
		const { ai } = this
		if (!this.enabled) return { raids: [], bases: [], towers: [] }
		const squads = ai.squads.of(DEFEND).squads
		return {
			raids: this.raids().map((raid) => {
				const squad = squads.find((each) => {
					const at = each.current?.data.at as Vec2 | undefined
					return !!at && raid.base.buildings.some((building) => distSq(building, at) <= this.radius * this.radius * 4)
				})
				const record = this.memory.raids[raid.key]
				return {
					at: pair(raid.base.at),
					intruders: raid.intruders.map((unit) => unit.id),
					strength: Math.round(raid.strength),
					...(squad && { squad: squad.name }),
					defenders: squad?.length ?? 0,
					since: record?.since ?? ai.tick,
					count: record?.count ?? 1
				}
			}),
			bases: Object.values(this.memory.raids).map((record) => ({ at: pair(record.at), raids: record.count, last: record.last })),
			towers: ai.plans.build
				.list()
				.filter((want) => want.id?.startsWith('defence.tower:'))
				.map((want) => ({ at: pair(want.near as Vec2), want: want.id!, status: ai.plans.build.status(want.id!) ?? 'new' }))
		}
	}

	/** What it remembers, for a save: a copy */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.enabled
	}

	/** Its part of the brain's report */
	reportTo(report: AiReport): void {
		report.defence = this.report()
	}

	/** Gives a copy of the defence's memory, for a save of the brain */
	save(): DefenceMemory {
		return structuredClone(this.memory)
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as DefenceMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.memory = { v: 1, raids: structuredClone(given.raids ?? {}) }
		return true
	}
}

/**
 * The defence module: the raids on the bases counted each think, the towers a raided base wants (`ai.defence.think`),
 * and the `defend` goal put on the brain's picker, which answers each raid with a squad of its own. With how it defends
 * where the brain's definition and the seat's options say nothing (`DefenceOptions`)
 *
 * @beta
 */
export const defence = (options: DefenceOptions = {}): AiModuleDef =>
	defineModule({ id: 'defence', make: (ai: Brain): AiModule => {
		ai.area(Defence).configure(options)
		return {
			id: 'defence',
			// before the goals are picked: the raids are counted as the goal reads them
			phase: 'sense',
			think: () => ai.area(Defence).think()
		}
	} })

declare module './area' {
	interface AreaMemories {
		defence?: DefenceMemory
	}
}
