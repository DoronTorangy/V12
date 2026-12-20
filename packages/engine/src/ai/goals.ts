import type { Cost } from '#engine/defs'
import type { AiArea } from './area'
import { exp } from '#engine/exactMath'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { considerationsLine } from './report'
import type { Squad, SquadOptions } from './squads'
import { UnitSet } from './view'

/*
 * Goals that score themselves (AI plan, B1): how a computer player decides what to do with what it has. The old way
 * was a ladder of ifs (`if (underAttack) defend() else if (ready) attack()`), and the first version of the melee
 * player's goals was a constant each (defend 1, attack 0.8): one ran, for the whole army, and nothing weighed "a small
 * raid at my expansion while my army is away" against "their army at my gate". This is the **utility** pattern,
 * written down once:
 *
 * - A **goal** is something the computer could do (`defineGoal`): defend, attack, creep, scout, raid their workers.
 * - It scores itself from **considerations**: each a question over what it sees that gives a number (how many enemies
 *   at my buildings; the strength of my idle army over my whole army; seconds since their base was looked at), passed
 *   through a **curve** that says how much that number matters, as 0..1 (`curve.linear`, `saturate`, `inverse`,
 *   `step`, `band`, `custom`). The goal's **score** is the product of its considerations times its `weight`: a product
 *   is a soft AND, so a goal that wants several things at once scores high only when it has them all, and a
 *   consideration at 0 vetoes it outright (no worker seen: no raid), which saves every goal an `if`.
 * - The **picker** (`Goals.think`, once a think) scores every goal, takes them best first, and gives each what it
 *   **claims**: units from the pool (what no goal holds) and money; the next goal sees what is left, until nothing
 *   scores above `min`. So several goals run at once on different units, and a goal that claims nothing of what it
 *   asked for is not picked.
 * - **Commitment**, or hysteresis: two goals at 0.61 and 0.60 would swap every think and the army would walk in
 *   circles. A picked goal keeps its claim for `commitment` seconds unless another scores more than it by `margin`;
 *   after that, anything that scores more may take from it. `urgent` goals (the melee player's defend, when the raid is
 *   stronger than what the army out holds) break any commitment the moment they score above the committed goal.
 * - **Who may move a unit, in one place.** A unit is held by one goal at a time (`holder`), taken from the pool when
 *   the goal is picked and given back when it stops; a rule (B2) or the defence (C4) that wants a unit takes it
 *   through `take`, and the goal that held it is told (`stop('told')`). Squads (C1) are made of what a goal holds.
 *
 * The report of it all (`report`: every goal's score, its considerations with their raw and curved values, what it
 * holds and why it was not picked) is what the debug tools show, so "why did it do that" is read, not guessed. What
 * is held is plain data kept in the brain's memory (`save`, `restore`), ticks and ids: a save keeps the army's goal
 */

/**
 * A response curve: a number (how many, how strong, how long) to how much it matters, 0..1
 *
 * @beta
 */
export type Curve = (x: number) => number

const clamp01 = (x: number) => (x > 1 ? 1 : x > 0 ? x : 0)

/**
 * The usual response curves, each a line (`consider(name, read, curve.saturate(6))`): how a raw number becomes "how
 * much do I care". A curve gives 0..1; what gives nonsense (NaN) counts as 0
 *
 * @beta
 */
export const curve = {
	/** A straight line from 0 at 0 to 1 at `max` (1 when left out: for a ratio), flat beyond: twice the units, twice the care, up to a point */
	linear:
		(max = 1): Curve =>
		(x) =>
			clamp01(x / max),
	/** 1 − e^(−x/k): rises fast, then levels off at 1 (0.63 at `k`, 0.86 at `2k`): the sixth worker seen matters less than the first */
	saturate:
		(k: number): Curve =>
		(x) =>
			x <= 0 ? 0 : 1 - exp(-x / k),
	/** k / (k + x): 1 at 0, falling to a half at `k` and towards 0: the less there is of it, the better (how held their base is) */
	inverse:
		(k: number): Curve =>
		(x) =>
			x <= 0 ? 1 : k / (k + x),
	/** 0 below `at`, 1 from it on: a threshold (a wave is ready at so many units), an on-off (any intruder at all: `step(1)`) */
	step:
		(at: number): Curve =>
		(x) =>
			x >= at ? 1 : 0,
	/** 1 between `low` and `high`, 0 outside: a window (an army of between 4 and 12) */
	band:
		(low: number, high: number): Curve =>
		(x) =>
			x >= low && x <= high ? 1 : 0,
	/** A shape of the game's own: whatever the function gives, kept to 0..1 */
	custom:
		(fn: (x: number) => number): Curve =>
		(x) =>
			clamp01(fn(x))
} as const

/**
 * One question a goal asks of what it sees, and how much the answer matters: `read` gives the raw number, `curve`
 * turns it into 0..1. The report keeps both
 *
 * @beta
 */
export interface Consideration {
	/** What it asks, for the report: "intruders at my buildings" */
	name: string
	/** The raw number, read from the brain each think: cheap, or cached for the think (`ai.cache`) */
	read: (ai: Brain) => number
	/** How much the number matters, 0..1 */
	curve: Curve
}

/**
 * A consideration: a question with a name, and the curve that says how much its answer matters (`curve.linear()`
 * when left out: the number is a ratio already)
 *
 * @beta
 */
export function consider(name: string, read: (ai: Brain) => number, shape: Curve = curve.linear()): Consideration {
	return { name, read, curve: shape }
}

/**
 * What a goal is about, and so what it competes with: `army` goals claim units, `economy` goals money, `squad` and
 * `hero` goals are about one of those (scored once each until squads (C1) and heroes (C2) score them apiece), or a
 * game's own word
 *
 * @beta
 */
export type GoalScope = 'army' | 'economy' | 'squad' | 'hero' | (string & {})

/**
 * Why a goal lost its claim (`GoalDef.stop`): `beaten` by one that scored more by the margin, `urgent` by an urgent
 * one, `done` as its own score fell to nothing, `told` by a rule or a module that took its units, `removed` from the
 * brain
 *
 * @beta
 */
export type StopReason = 'beaten' | 'urgent' | 'done' | 'told' | 'removed'

/**
 * What a goal claims to run: units from the pool and money from the purse. The picker gives each goal what it asks
 * of what is left, best goal first
 *
 * @beta
 */
export interface GoalClaims {
	/**
	 * The units it takes, chosen from what it may have (`available`: the pool, and what goals it may take from hold):
	 * the nearest six fighters, one scout, everything. A goal that asks for units and gets none is not picked
	 */
	units?: (ai: Brain, available: UnitSet) => Iterable<EntityState>
	/**
	 * The money it holds while it runs, in the game's money (`Registry.currency`) as a number, or as a cost by resource;
	 * a function for one that depends. Held against the purse (`Goals.reserved`), given back when the goal stops
	 */
	money?: number | Cost | ((ai: Brain) => number | Cost | undefined)
}

/**
 * What a picked goal was given (`GoalDef.run`): the units it holds this think (the dead and the lost dropped), the
 * money, when it was picked, and whether this is the first think it runs
 *
 * @beta
 */
export interface Claimed {
	/** The units it holds, as of this think's picture */
	units: UnitSet
	/** The money it holds, where it asked for any */
	money?: Cost
	/** The tick it was picked at */
	began: number
	/** Whether this is the first think it runs: when its orders are to be sent, once */
	first: boolean
	/**
	 * Makes a squad the goal owns (`ai.squads.make` with the goal as its `owner`): when the goal stops, its squads go.
	 * Called again for a name the goal has a squad of already (a run each think), it is that squad, kept as it is (its
	 * task, its `size`), the units given added to it and its options those given now
	 */
	squad(name: string, units: Iterable<EntityState | number>, options?: SquadOptions): Squad
}

/**
 * A goal: something the computer could do, scored by its considerations, run with what it claims (`defineGoal`)
 *
 * @beta
 */
export interface GoalDef {
	/** Unique among the brain's goals, prefixed as components are (the engine's `ai.defend`, a game's `mygame.raid`) */
	id: string
	/** What it is about: `army` when left out */
	scope?: GoalScope
	/** Its questions: the score is their product (a soft AND: one at 0 vetoes the goal), times the weight */
	considerations: Consideration[]
	/** What it is worth against the other goals at their best: 1 when left out */
	weight?: number
	/** The score under which it is not picked: the picker's (`PickingOptions.min`) when left out */
	min?: number
	/** What it takes to run: units, money. None: it runs on its score alone, holding nothing */
	claims?: GoalClaims
	/**
	 * Seconds it keeps its claim once picked, unless another scores more than it by the margin, or an urgent one scores
	 * more at all. The picker's default when left out. Hysteresis: without it two close goals swap every think
	 */
	commitment?: number
	/** How much more another goal must score to take from this one within its commitment: the picker's when left out */
	margin?: number
	/** Whether it may break another goal's commitment as soon as it scores more: a raid that cannot wait */
	urgent?: boolean | ((ai: Brain) => boolean)
	/** Seconds after it stops before it may be picked again */
	cooldown?: number
	/** What it does, each think it holds its claim: `claimed.first` on the first, where its orders are sent once and then watched */
	run(ai: Brain, claimed: Claimed): void
	/** Told when it loses its claim, and why: to let go of what it was doing */
	stop?(ai: Brain, why: StopReason, claimed: Claimed): void
}

/**
 * Defines a goal: checked, and given back as it is, for a brain's `goals`, `meleeBrain.with({ goals })`, or
 * `ai.goals.add`
 *
 * @beta
 */
export function defineGoal(def: GoalDef): GoalDef {
	if (!def.id) throw new Error('A goal needs an id')
	if (!Array.isArray(def.considerations)) throw new Error(`The goal "${def.id}" needs its considerations, as a list`)
	if (typeof def.run !== 'function') throw new Error(`The goal "${def.id}" needs a run`)
	return def
}

/**
 * How a brain picks among its goals, where a goal does not say for itself (`BrainDef.picking`)
 *
 * @beta
 */
export interface PickingOptions {
	/** The score under which a goal is not picked: 0.05 when left out */
	min?: number
	/** How much more a goal must score than a committed one to take from it: 0.15 when left out */
	margin?: number
	/** Seconds a picked goal keeps its claim: 5 when left out */
	commitment?: number
}

/**
 * What a goal holds while it runs: its units (ids, of the player's), its money, when it was picked and until when it
 * is committed. Plain data, kept in the brain's memory
 *
 * @beta
 */
export interface Hold {
	/** The units it holds, by id, in the picture's order */
	units: number[]
	/** The money it holds (`GoalClaims.money`) */
	money?: Cost
	/** The tick it was picked at */
	since: number
	/** The tick its commitment ends at: for a rule's or a module's hold (`take` with `by`), the tick it lets go at */
	until: number
	/** For a rule's or a module's hold: kept until let go of (`release`), whatever `until` says. A squad of one's own holds so */
	kept?: true
	/** What it scored when picked */
	score: number
}

/**
 * What the goals remember between thinks: what each holds, and until when each is on cooldown
 *
 * @beta
 */
export interface GoalsMemory {
	/** The version of this shape */
	v: 1
	/** What each goal holds, by goal id */
	holds: Record<string, Hold>
	/** The tick each goal on cooldown may be picked again at, by goal id */
	cooldowns: Record<string, number>
}

/**
 * One goal as the picker last saw it: for the debug tools, and for "why did it do that"
 *
 * @beta
 */
export interface GoalReport {
	/** The goal */
	id: string
	/** What it is about */
	scope: GoalScope
	/** Its score: the considerations' product, weighed */
	score: number
	/**
	 * Each question, its raw answer and how much that mattered. One after a question answered 0 is not asked (the goal
	 * is vetoed already): `asked: false`, its numbers 0
	 */
	considerations: { name: string; value: number; curved: number; asked?: false }[]
	/** Whether it ran this think */
	picked: boolean
	/** Whether it may break a commitment now */
	urgent: boolean
	/** What it holds: how many units (and which, `ids`), how strong together, the money, since when and until when (ticks) */
	held?: { units: number; ids: number[]; strength: number; money?: Cost; since: number; until: number }
	/** Why it did not run, where it scored enough: `cooldown`, `nothing to claim`, or what it lost its claim to */
	why?: string
}

/** Where a goal's definition is kept, with what the picker found of it this think */
interface Entry {
	def: GoalDef
	/** Its place in the order added: the tie-breaker among equal scores, so that two thinks pick alike */
	order: number
	score: number
	urgent: boolean
	considerations: GoalReport['considerations']
	picked: boolean
	why?: string
	/** Why it lost units this think, where it did: its stop reason once it has none left */
	lost?: StopReason
	/** The goal it lost units to this think, for the decision log */
	lostTo?: string
}

const MIN = 0.05
const MARGIN = 0.15
const COMMITMENT = 5

/**
 * The brain's goals and their picker (`ai.goals`): what the computer could do, scored each think, the best given what
 * they claim (`think`, once a think: run by the `goals()` module, or by a module of the brain's own in its place among
 * the others). What each holds is read here (`held`, `holds`, `holder`, `pool`), taken by a rule or a module
 * (`take`), and reported (`report`)
 *
 * @beta
 */
export class Goals implements AiArea {
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'goals'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers what the computer player’s goals held in a shape this brain does not read: they start afresh'

	/** How much each goal scored this think, by id: what the debug tools showed before the report */
	scores: Record<string, number> = {}
	/** The goal that scored highest above the minimum this think: what the army is on. None when nothing is worth doing */
	best: string | undefined
	private readonly entries = new Map<string, Entry>()
	private holds: Record<string, Hold> = {}
	private cooldowns: Record<string, number> = {}
	private added = 0
	private thoughtAt = -1
	private readonly min: number
	private readonly margin: number
	private readonly commitment: number

	constructor(
		/** The brain they are the goals of */
		readonly ai: Brain,
		options: PickingOptions = {}
	) {
		this.min = options.min ?? MIN
		this.margin = options.margin ?? MARGIN
		this.commitment = options.commitment ?? COMMITMENT
	}

	/** Adds goals to pick among: a brain's own (`BrainDef.goals`), the seat's (`AiOptions.goals`), a module's */
	add(...defs: GoalDef[]): void {
		for (const def of defs) {
			if (this.entries.has(def.id)) throw new Error(`The brain "${this.ai.def.id}" has two goals called "${def.id}"`)
			this.entries.set(def.id, { def, order: this.added++, score: 0, urgent: false, considerations: [], picked: false })
		}
	}

	/** Takes a goal out: what it held goes back to the pool, and it is told `removed`. Whether there was one */
	remove(id: string): boolean {
		const entry = this.entries.get(id)
		if (!entry) return false
		this.release(id, 'removed')
		this.entries.delete(id)
		return true
	}

	/** The goals, as added */
	list(): GoalDef[] {
		return [...this.entries.values()].map((entry) => entry.def)
	}

	/** A goal by id */
	get(id: string): GoalDef | undefined {
		return this.entries.get(id)?.def
	}

	/** What a goal holds, while it does */
	held(id: string): Hold | undefined {
		return this.holds[id]
	}

	/** What every goal holds, by goal id */
	all(): Readonly<Record<string, Hold>> {
		return this.holds
	}

	/** The goal that holds a unit, by the unit's id: none for a unit in the pool */
	holder(unit: number): string | undefined {
		for (const id in this.holds) if (this.holds[id].units.includes(unit)) return id
		return undefined
	}

	/** The player's units no goal holds, as of the think's picture: what a goal picked next may claim */
	pool(): UnitSet {
		const held = this.heldIds()
		const { mine } = this.ai.view
		return held.size ? mine.where((entity) => !held.has(entity.id)) : mine
	}

	/** The money the goals hold together (`GoalClaims.money`): held in the purse (`ai.purse`), which takes it off what is free */
	reserved(): Cost {
		const sum: Cost = {}
		for (const id in this.holds) {
			const { money } = this.holds[id]
			for (const kind in money) sum[kind] = (sum[kind] ?? 0) + money[kind]
		}
		return sum
	}

	/**
	 * Takes units from whatever goals hold them, for a rule (B2) or a module (the defence, C4) that wants them: a goal
	 * left with none is told why (`told` when left out). Those of them that were held, by id.
	 *
	 * With `by`, the units are then held by that rule or module itself (`by.id`, which names no goal: `rule:attack`),
	 * for `by.seconds` (30 when left out) or until `release(by.id)`: no goal may claim them meanwhile, for a rule goes
	 * before the goals (the one order of who may move a unit: goals, then rules take, then the defence; micro never
	 * retasks). Units taken again by the same id are added to what it holds, and its time starts again. `seconds:
	 * Infinity` holds them until let go of (`release`, `drop`): what a squad that is no goal's holds its units by
	 */
	take(units: Iterable<number>, why: StopReason = 'told', by?: { id: string; seconds?: number }): number[] {
		const wanted = new Set(units)
		const taken: number[] = []
		for (const id in this.holds) {
			if (id === by?.id) continue
			const hold = this.holds[id]
			const kept = hold.units.filter((unit) => !wanted.has(unit))
			if (kept.length === hold.units.length) continue
			taken.push(...hold.units.filter((unit) => wanted.has(unit)))
			hold.units = kept
			if (!kept.length) this.release(id, why)
		}
		if (by) {
			if (this.entries.has(by.id)) throw new Error(`"${by.id}" is a goal of the brain: what a rule holds needs a name of its own`)
			const { tick, session } = this.ai
			// what it held and is gone is let go of here: a brain with no goals has no picker to do it each think
			const kept = (this.holds[by.id]?.units ?? []).filter((unit) => this.ai.view.mine.has(unit))
			const all = [...kept, ...[...wanted].filter((unit) => !kept.includes(unit) && this.ai.view.mine.has(unit))]
			all.sort((a, b) => this.ai.view.indexOf(this.ai.view.byId(a)!) - this.ai.view.indexOf(this.ai.view.byId(b)!))
			const seconds = by.seconds ?? 30
			// for ever is no number a save can keep: such a hold is `kept`, and its `until` is when it was taken
			const forever = seconds === Infinity
			this.holds[by.id] = {
				units: all,
				since: this.holds[by.id]?.since ?? tick,
				until: forever ? tick : tick + Math.round(seconds * session.tickRate),
				score: 1,
				...(forever && { kept: true as const })
			}
		}
		return taken
	}

	/**
	 * Adds units from the pool (what nothing holds) to what a goal, a rule or a module holds: a squad's reinforcements
	 * (`Squad.reinforce`). What another holds is passed over: `take` is for that. Those given, by id
	 */
	give(id: string, units: Iterable<number>): number[] {
		const hold = this.holds[id]
		if (!hold) return []
		const { view } = this.ai
		const held = this.heldIds()
		const given: number[] = []
		for (const unit of units) if (!held.has(unit) && view.mine.has(unit) && !given.includes(unit)) given.push(unit)
		if (!given.length) return given
		hold.units = hold.units.filter((unit) => view.mine.has(unit))
		hold.units.push(...given)
		hold.units.sort((a, b) => view.indexOf(view.byId(a)!) - view.indexOf(view.byId(b)!))
		return given
	}

	/**
	 * Lets go of some of what a goal, a rule or a module holds: they go back to the pool. One left with none is released,
	 * told why (`done` when left out). Those let go of, by id
	 */
	drop(id: string, units: Iterable<number>, why: StopReason = 'done'): number[] {
		const hold = this.holds[id]
		if (!hold) return []
		const gone = new Set(units)
		const dropped = hold.units.filter((unit) => gone.has(unit))
		if (!dropped.length) return dropped
		hold.units = hold.units.filter((unit) => !gone.has(unit))
		if (!hold.units.length) this.release(id, why)
		return dropped
	}

	/** What rules and modules hold (`take` with `by`), by their id: not goals' */
	taken(): Record<string, Hold> {
		const result: Record<string, Hold> = {}
		for (const id in this.holds) if (!this.entries.has(id)) result[id] = this.holds[id]
		return result
	}

	/** Whether a unit is held by a rule or a module rather than by a goal (`take` with `by`): what nothing else is to give orders to */
	ruled(unit: number): boolean {
		for (const id in this.holds) if (!this.entries.has(id) && this.holds[id].units.includes(unit)) return true
		return false
	}

	/** Takes a goal's claim away, telling it why (`told` when left out): its units go back to the pool. Whether it held one */
	release(id: string, why: StopReason = 'told'): boolean {
		const hold = this.holds[id]
		if (!hold) return false
		delete this.holds[id]
		if (hold.money) this.ai.purse.release(id)
		const entry = this.entries.get(id)
		if (!entry) {
			this.ai.decide(`${id} lets go of ${hold.units.length === 1 ? '1 unit' : `${hold.units.length} units`}`, { kind: 'rule' })
			return true
		}
		this.ai.decide(`${id} stopped: ${stopped(why, entry.lostTo)}`, { kind: 'goal', goal: id })
		entry.def.stop?.(this.ai, why, this.claimedOf(id, hold, false))
		const cooldown = entry.def.cooldown ?? 0
		if (cooldown > 0) this.cooldowns[id] = this.ai.tick + Math.round(cooldown * this.ai.session.tickRate)
		return true
	}

	/**
	 * The think: every goal scored (its considerations read, curved, multiplied, weighed), the goals that hold a claim
	 * kept to it or beaten, the rest picked best first with what they claim, and each picked one run. Once a think: a
	 * second call in the same think does nothing
	 */
	think(): void {
		const { ai } = this
		const { tick, view } = ai
		if (this.thoughtAt === tick) return
		this.thoughtAt = tick

		// what is held and no longer mine (dead, given away) is let go of first
		for (const id in this.holds) {
			const hold = this.holds[id]
			const entry = this.entries.get(id)
			const alive = hold.units.filter((unit) => view.mine.has(unit))
			if (alive.length !== hold.units.length) hold.units = alive
			// what a rule holds is its own until its time is up, or nothing of it is left
			if (!entry) {
				if ((!hold.kept && tick >= hold.until) || !alive.length) this.release(id, 'done')
				continue
			}
			// a goal whose every unit died has nothing left to run with
			if (!alive.length && entry.def.claims?.units) this.release(id, 'done')
		}
		for (const id in this.cooldowns) if (this.cooldowns[id] <= tick) delete this.cooldowns[id]

		// every goal scored, whether or not it can run: the report says what each was worth
		const entries = [...this.entries.values()]
		this.scores = {}
		this.best = undefined
		let bestScore = this.min
		for (const entry of entries) {
			this.score(entry)
			this.scores[entry.def.id] = entry.score
			if (entry.score > bestScore) {
				bestScore = entry.score
				this.best = entry.def.id
			}
		}

		// a held goal whose score fell to nothing is done; one on cooldown or under the minimum is out of the running
		for (const entry of entries) {
			const { id } = entry.def
			if (this.holds[id] && entry.score <= (entry.def.min ?? this.min)) this.release(id, 'done')
		}

		// best first; among equals, as added, so that two thinks of one picture pick alike
		const ranked = entries.filter((entry) => entry.score > (entry.def.min ?? this.min)).sort((a, b) => b.score - a.score || a.order - b.order)
		const pool = new Set(this.pool().ids())
		for (let i = 0; i < ranked.length; i++) {
			const entry = ranked[i]
			const { def } = entry
			const { id } = def
			if (this.cooldowns[id] !== undefined) {
				entry.why = 'cooldown'
				continue
			}
			let hold: Hold | undefined = this.holds[id]
			let first = false
			if (hold) {
				// it keeps what it holds, less what the goals above it took: with nothing left of what it claimed, it is beaten
				if (!hold.units.length && def.claims?.units) {
					this.release(id, entry.lost ?? 'beaten')
					entry.why = entry.lost === 'urgent' ? 'taken by an urgent goal' : 'beaten'
					continue
				}
			} else {
				hold = this.claim(entry, ranked, i, pool)
				if (!hold) continue
				first = true
			}
			entry.picked = true
			const claimed = this.claimedOf(id, hold, first)
			if (first) this.decided(entry, claimed)
			def.run(ai, claimed)
		}
	}

	/**
	 * A goal's score this think: each consideration read and curved, their product, the weight, the game's say. Once a
	 * consideration answers 0 the goal is vetoed, and the ones after it are not asked: put the cheap questions first
	 */
	private score(entry: Entry): void {
		const { ai } = this
		const { def } = entry
		let product = 1
		entry.considerations = []
		for (const consideration of def.considerations) {
			if (product === 0) {
				entry.considerations.push({ name: consideration.name, value: 0, curved: 0, asked: false })
				continue
			}
			const value = finite(consideration.read(ai))
			const curved = positive(consideration.curve(value))
			entry.considerations.push({ name: consideration.name, value, curved })
			product *= curved
		}
		// its weight, and what the profile says it weighs (a personality's leanings: `{ attack: 1.3 }`)
		// a weight of the game's or the profile's that is no number scores nothing, as a consideration's does
		let score = positive(product * (def.weight ?? 1) * (ai.profile.weights?.[def.id] ?? 1))
		entry.score = score
		// whether it may break a commitment: asked only of a goal in the running
		entry.urgent = score > (def.min ?? this.min) && (typeof def.urgent === 'function' ? def.urgent(ai) : !!def.urgent)
		entry.picked = false
		entry.why = undefined
		entry.lost = undefined
		entry.lostTo = undefined
	}

	/** Writes down a goal picked anew, for the decision log: its score, what it holds, its considerations */
	private decided(entry: Entry, claimed: Claimed): void {
		const { def } = entry
		const units = def.claims?.units ? ` (${claimed.units.length === 1 ? '1 unit' : `${claimed.units.length} units`})` : ''
		const reasons = considerationsLine(entry)
		this.ai.decide(`${def.id} picked at ${entry.score.toFixed(2)}${units}${entry.urgent ? ', urgent' : ''}${reasons && `: ${reasons}`}`, {
			kind: 'goal',
			goal: def.id
		})
	}

	/**
	 * What a goal picked anew takes: the units it chooses from the pool and from the holds of goals ranked below it
	 * that it may take from (by the margin within their commitment, by any lead after it, and by any lead at all for an
	 * urgent goal), and the money it names. Nothing where it asked for units and chose none
	 */
	private claim(entry: Entry, ranked: Entry[], at: number, pool: Set<number>): Hold | undefined {
		const { ai } = this
		const { def } = entry
		const { view, tick } = ai
		const units: number[] = []
		if (def.claims?.units) {
			// what the goals run before it gave themselves since the pool was read (a squad reinforced) is no longer the pool's
			const held = this.heldIds()
			for (const unit of pool) if (held.has(unit)) pool.delete(unit)
			// whose units it may take, by the rules of commitment
			const preys: Entry[] = []
			for (let j = at + 1; j < ranked.length; j++) {
				const other = ranked[j]
				const hold = this.holds[other.def.id]
				if (!hold?.units.length) continue
				const committed = tick < hold.until
				const lead = committed && !entry.urgent ? (other.def.margin ?? this.margin) : 0
				if (entry.score > other.score + lead) preys.push(other)
			}
			const takeable = new Set(pool)
			for (const prey of preys) for (const unit of this.holds[prey.def.id].units) takeable.add(unit)
			const available = view.mine.where((unit) => takeable.has(unit.id))
			for (const chosen of def.claims.units(ai, available)) if (takeable.has(chosen.id) && !units.includes(chosen.id)) units.push(chosen.id)
			if (!units.length) {
				entry.why = 'nothing to claim'
				return undefined
			}
			units.sort((a, b) => view.indexOf(view.byId(a)!) - view.indexOf(view.byId(b)!))
			for (const unit of units) {
				if (pool.delete(unit)) continue
				for (const prey of preys) {
					const hold = this.holds[prey.def.id]
					const index = hold.units.indexOf(unit)
					if (index < 0) continue
					hold.units.splice(index, 1)
					prey.lost = entry.urgent ? 'urgent' : 'beaten'
					prey.lostTo = def.id
					break
				}
			}
		}
		const money = this.moneyOf(def)
		// held against the purse from now: nothing of the think spends what the goal holds
		if (money) ai.purse.reserve(def.id, money)
		const commitment = def.commitment ?? this.commitment
		const hold: Hold = {
			units,
			...(money && { money }),
			since: tick,
			until: tick + Math.round(commitment * ai.session.tickRate),
			score: entry.score
		}
		this.holds[def.id] = hold
		return hold
	}

	/** The money a goal names, as a cost: a number is in the game's money */
	private moneyOf(def: GoalDef): Cost | undefined {
		const { ai } = this
		const asked = typeof def.claims?.money === 'function' ? def.claims.money(ai) : def.claims?.money
		if (asked === undefined) return undefined
		if (typeof asked === 'number') {
			if (!(asked > 0)) return undefined
			const currency = ai.registry.currency ?? ai.registry.resources[0]?.id
			return currency === undefined ? undefined : { [currency]: asked }
		}
		return Object.keys(asked).length ? { ...asked } : undefined
	}

	/** What a goal holds, as it is handed to it */
	private claimedOf(goal: string, hold: Hold, first: boolean): Claimed {
		const { ai } = this
		const units = new UnitSet(
			ai.view,
			hold.units.map((id) => ai.view.byId(id)).filter((unit): unit is EntityState => !!unit)
		)
		// the goal's squad of that name, kept: called again (each think) it is the same squad, made up with what is given
		const squad = (name: string, of: Iterable<EntityState | number>, options: SquadOptions = {}) => {
			const kept = ai.squads.named(name)
			if (!kept || kept.owner !== goal) return ai.squads.make(name, of, { ...options, owner: goal })
			kept.data.options = { ...ai.squads.defaults, ...options }
			return kept.add(of)
		}
		return { units, ...(hold.money && { money: hold.money }), began: hold.since, first, squad }
	}

	private heldIds(): Set<number> {
		const held = new Set<number>()
		for (const id in this.holds) for (const unit of this.holds[id].units) held.add(unit)
		return held
	}

	/** Every goal as the picker last saw it: score, considerations, what it holds, why it did not run */
	report(): GoalReport[] {
		const { view } = this.ai
		return [...this.entries.values()].map((entry) => {
			const { def } = entry
			const hold = this.holds[def.id]
			return {
				id: def.id,
				scope: def.scope ?? 'army',
				score: entry.score,
				considerations: entry.considerations,
				picked: entry.picked,
				urgent: entry.urgent,
				...(hold && {
					held: {
						units: hold.units.length,
						ids: [...hold.units],
						strength: view.strength.sum(hold.units.map((id) => view.byId(id)).filter((unit): unit is EntityState => !!unit)),
						...(hold.money && { money: { ...hold.money } }),
						since: hold.since,
						until: hold.until
					}
				}),
				...(entry.why && { why: entry.why })
			}
		})
	}

	/** What is held and on cooldown, for a save */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.list().length > 0 || Object.keys(this.all()).length > 0
	}

	/** Gives what the goals remember, the holds and the rest, as plain data for a save of the brain */
	save(): GoalsMemory {
		const holds: Record<string, Hold> = {}
		for (const id in this.holds) {
			const hold = this.holds[id]
			holds[id] = { ...hold, units: [...hold.units], ...(hold.money && { money: { ...hold.money } }) }
		}
		return { v: 1, holds, cooldowns: { ...this.cooldowns } }
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as GoalsMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.holds = {}
		for (const id in given.holds ?? {}) {
			const hold = given.holds[id]
			this.holds[id] = { ...hold, units: [...(hold.units ?? [])], ...(hold.money && { money: { ...hold.money } }) }
		}
		this.cooldowns = { ...(given.cooldowns ?? {}) }
		return true
	}

	/** What the debug tools show: the report, the best, and the picker's numbers */
	inspect(): Record<string, unknown> {
		return { goals: this.report(), ...(this.best !== undefined && { goal: this.best }) }
	}
}

/** Why a goal stopped, in words, for the decision log */
function stopped(why: StopReason, by: string | undefined): string {
	switch (why) {
		case 'beaten':
			return by ? `beaten by ${by}` : 'beaten'
		case 'urgent':
			return by ? `its units taken by ${by}, urgent` : 'its units taken by an urgent goal'
		case 'done':
			return 'done, or nothing left to run with'
		case 'told':
			return 'its units taken by a rule or a module'
		case 'removed':
			return 'taken out of the brain'
	}
}

/** A number as it is, and 0 for what is none (NaN, infinite): the picker never picks on nonsense */
const finite = (x: number) => (Number.isFinite(x) ? x : 0)
/** A curved value or a score: finite, and nothing under 0 */
const positive = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0)

/**
 * The goals module: runs the brain's picker (`ai.goals.think`) in its place among the brain's modules, after what
 * reads the game and before what acts on orders. With goals of its own to add to the brain's
 *
 * @beta
 */
export const goals = (defs: GoalDef[] = []): AiModuleDef =>
	defineModule({ id: 'goals', make: (ai: Brain): AiModule => {
		ai.goals.add(...defs)
		return {
			id: 'goals',
			phase: 'act',
			think: () => ai.goals.think()
		}
	} })

declare module './area' {
	interface AreaMemories {
		goals?: GoalsMemory
	}
}
