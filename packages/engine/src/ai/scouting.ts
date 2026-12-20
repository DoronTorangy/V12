import { baseStats } from '#engine/defs'
import type { AiArea } from './area'
import type { AiReport } from './report'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { consider, curve, defineGoal, type GoalDef } from './goals'
import type { UnitSet } from './view'
import { heroOfState } from '#engine/hero'
import { pair, point, where } from './geometry'

/*
 * Scouting (AI plan, C3): going to look. What a computer knows of its rivals is what it saw (A3: their buildings stay
 * remembered, their army is where it was last seen), so a computer that looked once, early, plays the rest of the game
 * against a picture of minute two: it misses the expansion, the tech switch to flyers, the army gathering at the
 * corner. A player looks again and again; this is the computer doing the same:
 *
 * - **A plan of looks.** First their bases it was told of (the starts) and has not seen, one after the other, as the
 *   old melee player did. Then, every `lookEvery` seconds, each place worth a look again: their bases as remembered,
 *   the mines they would expand to (mines nobody of its own holds, nearer one of their bases than any of its own), and
 *   where their army was last seen. A place is due once it has been out of sight `lookEvery` seconds; nothing is due
 *   while it is in sight.
 * - **One scout.** The looks due go to one unit at a time, as a squad of one (`scout`) on a `scout` task over the
 *   places, nearest first: a flying unit where it has one idle (it sees over walls and is not stopped by them), else
 *   the fastest of its fighters with nothing to do that is no hero, else a worker. The same unit goes on to the next
 *   round while it lives.
 * - **What it saw** is the knowledge's: the scout's sight brings structures, workers, the army and the tech in as any
 *   unit's does, so scouting only has to be there.
 *
 * The plan is a goal on the brain's picker (`scout`, weight 0.3: anything more important takes the unit), so it never
 * fights the army for units. `scout: false` leaves it out (a mission's computer that knows where everything is), a
 * function says where to look (`scout: (ai) => points`). What it remembers (the scout, the rounds) is plain data in
 * the brain's memory (`BrainMemory.scouting`).
 */

/** How near one of their bases a mine is to be a likely expansion of theirs, and not its own way */
const EXPANSION_REACH = 60
/** How near a known building of theirs a start is seen: a base found where it was said to be */
const BASE_SEEN = 14
/** How many places one round takes a scout to at most: the rest wait for the next */
const ROUND = 4

/**
 * How a brain scouts (`BrainDef.scouting`, the seat's `AiOptions.scouting` over it, the `scouting()` module's own under
 * both). Data, but for the function form of `scout`
 *
 * @beta
 */
export interface ScoutingOptions {
	/** Seconds a place stays out of sight before it is worth a look again: 90 when left out */
	lookEvery?: number
	/**
	 * Where to look: `false` nowhere (the goal is left out), a function for places of the game's own each think (in place
	 * of the kit's plan). The kit's plan when left out
	 */
	scout?: false | ((ai: Brain) => Vec2[])
	/** Whether the mines they would expand to are looked at: yes when left out */
	expansions?: boolean
	/** Whether where their army was last seen is looked at again: yes when left out */
	army?: boolean
	/** Whether a flying unit with nothing to do goes before the fastest on foot: yes when left out */
	flyers?: boolean
	/** Seconds into the game before the first look: 15 when left out */
	from?: number
}

/**
 * What the scouting remembers between thinks, as a save keeps it
 *
 * @beta
 */
export interface ScoutingMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** The unit that scouts, while it lives: the same one goes on to the next round */
	scout?: number
	/** Rounds sent */
	rounds: number
	/** The places of the round the scout is on, while it is */
	round?: Vec2[]
	/**
	 * Places a scout was lost on the way to, and when: not due again for `lookEvery` seconds, as if looked at (a lost
	 * scout says as much: what guards it is there). Never the same unit sent to die at their towers over and over (AI1)
	 */
	lost?: { at: Vec2; tick: number }[]
}

/**
 * A place in the plan of looks: where, what kind of place it is, when it was last in sight
 *
 * @beta
 */
export interface Look {
	/** Where the place is, in cells */
	at: Vec2
	/** Their start not seen yet, their base, a mine they would expand to, where their army was, or a place the game names */
	kind: 'start' | 'base' | 'expansion' | 'army' | 'game'
	/** Seconds since it was last in sight: `Infinity` for never */
	since: number
	/** Whether it is worth a look now */
	due: boolean
}

/**
 * The scouting as the report shows it (`AiReport.scouting`): the plan of looks with how old each is, the scout, where
 * it goes
 *
 * @beta
 */
export interface ScoutingReport {
	/** The plan of looks, each with where, its kind, how many seconds ago it was seen and whether it is due */
	looks: { at: [number, number]; kind: Look['kind']; seen?: number; due: boolean }[]
	/** The entity id of the unit that scouts; nothing when there is none */
	scout?: number
	/** The places the scout is going to, in order, in cells */
	going?: [number, number][]
	/** How many rounds of looks were sent */
	rounds: number
}

/**
 * The id of the scouting's goal
 *
 * @beta
 */
export const SCOUT = 'scout'

/**
 * A brain's scouting (`ai.scouting`): its plan of looks (`looks`), the scout it sends (`scoutFor`), through the `scout`
 * goal the `scouting()` module puts on the picker. Kept in the brain's memory (`BrainMemory.scouting`)
 *
 * @internal
 */
export class Scouting implements AiArea {
	/** What finds it on a brain (`ai.area(Scouting)`): made the first time a module asks for it */
	static readonly id = 'scouting'
	/** Makes the scouting of a brain; what `ai.area(Scouting)` calls the first time a module asks for it */
	static make(ai: Brain): Scouting {
		return new Scouting(ai)
	}
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'scouting'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the computer player’s scouting in a shape this brain does not read: it starts afresh'

	/** Whether a `scouting()` module is in the brain: without one, nothing here runs, and the goal is not the brain's */
	enabled = false
	private memory: ScoutingMemory = { v: 1, rounds: 0 }
	private moduleOptions: ScoutingOptions = {}
	/** The goal it scouts through: added to the brain's picker by the module, unless told not to scout */
	readonly goal: GoalDef

	constructor(
		/** The brain it scouts for */
		readonly ai: Brain
	) {
		this.goal = this.makeGoal()
	}

	/** Puts the `scouting()` module's options under the brain's settings, and its goal on the picker */
	configure(options: ScoutingOptions): void {
		this.moduleOptions = options
		if (!this.enabled && this.options.scout !== false) this.ai.goals.add(this.goal)
		this.enabled = true
	}

	/** How it scouts: the module's options, the brain's settings over them (`ai.settings.scouting`) */
	get options(): ScoutingOptions {
		return this.ai.cache('scouting.options', () => ({ ...this.moduleOptions, ...this.ai.settings.scouting }))
	}

	/** Seconds a place stays out of sight before it is due again */
	get lookEvery(): number {
		return this.options.lookEvery ?? 90
	}

	/** The scout's unit, while it lives */
	get scout(): number | undefined {
		return this.memory.scout
	}

	/**
	 * Their starts it was told of (`AiOptions.enemyBases`) not seen yet: not looked at, and no building of theirs known
	 * near (a creep's hut is no base)
	 */
	unseenStarts(): Vec2[] {
		const { ai } = this
		const bases = ai.options.enemyBases ?? []
		const knows = ai.def.knowledge !== false
		if (!knows) return bases.map(point)
		const { map, enemy } = ai.knowledge
		const rivals = enemy.structures({ gone: true })
		const reach = BASE_SEEN * BASE_SEEN
		return bases.filter((base) => map.lastLooked(base) === undefined && !rivals.some((building) => distSq(building.at, base) < reach)).map(point)
	}

	/**
	 * The plan of looks, once a think: their starts not seen (due at once), then their bases as remembered, the mines they
	 * would expand to, where their army was last seen, each due once out of sight `lookEvery` seconds. A game's own
	 * places (`scout` as a function) in place of all of it
	 */
	looks(): Look[] {
		const { ai } = this
		return ai.cache('scouting.looks', () => {
			const options = this.options
			const every = this.lookEvery
			const knows = ai.def.knowledge !== false
			const lost = this.lostPlaces()
			const reach = BASE_SEEN * BASE_SEEN
			const since = (at: Vec2) => {
				const looked = knows ? ai.knowledge.map.sinceLooked(at) : Infinity
				let losing = Infinity
				for (const each of lost) if (distSq(each.at, at) < reach) losing = Math.min(losing, (ai.tick - each.tick) / ai.session.tickRate)
				return Math.min(looked, losing)
			}
			const look = (at: Vec2, kind: Look['kind']): Look => {
				const ago = since(at)
				return { at: point(at), kind, since: ago, due: ago >= every }
			}
			if (typeof options.scout === 'function') return options.scout(ai).map((at) => look(at, 'game'))
			const starts = this.unseenStarts()
			const looks: Look[] = starts.map((at) => ({ at, kind: 'start', since: Infinity, due: true }))
			if (!knows) return looks
			const { enemy } = ai.knowledge
			const theirs = enemy.bases().filter((base) => !base.gone)
			for (const base of theirs) looks.push(look(base.at, 'base'))
			const told = ai.options.enemyBases ?? []
			// a start that was seen, with nothing remembered there now, is worth looking at again: they may have come back
			for (const at of told)
				if (!starts.some((each) => each.x === at.x && each.z === at.z) && !theirs.some((base) => distSq(base.at, at) < BASE_SEEN * BASE_SEEN))
					looks.push(look(at, 'base'))
			if (options.expansions ?? true) {
				const mine = ai.view.bases()
				const near = (at: Vec2, of: readonly Vec2[]) => of.reduce((best, each) => Math.min(best, distSq(each, at)), Infinity)
				const centres = [...theirs.map((base) => base.at), ...told]
				const candidates = ai.view
					.mines()
					.filter((each) => {
						if (theirs.some((base) => distSq(base.at, each) < BASE_SEEN * BASE_SEEN)) return false
						const toThem = near(each, centres)
						return (
							toThem < EXPANSION_REACH * EXPANSION_REACH &&
							toThem <
								near(
									each,
									mine.map((base) => base.at)
								)
						)
					})
					.sort((a, b) => near(a, centres) - near(b, centres) || a.id - b.id)
				for (const each of candidates.slice(0, 3)) looks.push(look(each, 'expansion'))
			}
			if (options.army ?? true) {
				const army = enemy.armySeen()[0]
				if (army) looks.push(look(army.at, 'army'))
			}
			return looks
		})
	}

	/**
	 * The places scouts were lost on the way to, these `lookEvery` seconds: the round of a scout that died before it was
	 * over taken in, once, as it is found gone
	 */
	private lostPlaces(): readonly { at: Vec2; tick: number }[] {
		const { ai } = this
		const memory = this.memory
		if (memory.round && memory.scout !== undefined && !ai.view.mine.has(memory.scout)) {
			const lost = (memory.lost ??= [])
			for (const at of memory.round) lost.push({ at: point(at), tick: ai.tick })
			ai.decide(`lost its scout on the way to ${memory.round.map(where).join(', ')}: not sent there again for ${this.lookEvery} s`, {
				kind: 'scout',
				goal: SCOUT
			})
			delete memory.round
			delete memory.scout
		} else if (memory.round && !this.out()) delete memory.round
		const every = this.lookEvery * ai.session.tickRate
		if (memory.lost?.some((each) => ai.tick - each.tick >= every)) memory.lost = memory.lost.filter((each) => ai.tick - each.tick < every)
		return memory.lost ?? []
	}

	/** The looks due now, nearest a place first, each after the one before: the round a scout is sent on */
	round(from: Vec2): Vec2[] {
		const due = this.looks().filter((each) => each.due)
		// their starts first, in the order told; the rest a walk from one to the nearest next
		const starts = due.filter((each) => each.kind === 'start').map((each) => each.at)
		if (starts.length) return starts.slice(0, 1)
		const rest = due.map((each) => each.at)
		const round: Vec2[] = []
		let at = from
		while (rest.length && round.length < ROUND) {
			let best = 0
			for (let i = 1; i < rest.length; i++) if (distSq(rest[i], at) < distSq(rest[best], at)) best = i
			at = rest.splice(best, 1)[0]
			round.push(at)
		}
		return round
	}

	/**
	 * Who goes to look, of what it may have: the scout of the last round, while it is there; else a flying unit with
	 * nothing to do (`flyers`); else the fastest of its fighters with nothing to do that is no hero; else, only to find
	 * a start of theirs not seen yet, a worker. Looking again (their base, an expansion, their army) waits for a fighter:
	 * a worker sent into a base it knows is lost to its towers, and what chases it home comes into its own (AI1)
	 */
	scoutFor(available: UnitSet): EntityState | undefined {
		const { ai } = this
		const kept = available.find((unit) => unit.id === this.memory.scout)
		if (kept) return kept
		const { registry } = ai
		const speed = (unit: EntityState) => baseStats(ai.view.def(unit), registry).moveSpeed
		const fastest = (units: Iterable<EntityState>) => [...units].sort((a, b) => speed(b) - speed(a) || a.id - b.id)[0]
		const idle = available.fighters().where((unit) => !unit.own?.order && !heroOfState(unit))
		if (this.options.flyers ?? true) {
			const flyer = fastest(idle.withRole('air'))
			if (flyer) return flyer
		}
		const fighter = fastest(idle)
		if (fighter || !this.unseenStarts().length) return fighter
		// a worker inside a mine is not told to go anywhere until it is out: one outside, not building
		return fastest(available.workers().where((unit) => !unit.own?.hidden && unit.own?.order !== 'build' && unit.own?.order !== 'construct'))
	}

	/** The goal: worth 0.3 while a look is due, one unit claimed, a squad of one sent on the round */
	private makeGoal(): GoalDef {
		return defineGoal({
			id: SCOUT,
			weight: 0.3,
			considerations: [
				// while its scout is out on a round, the round goes on
				consider('looks due', () => (this.out() ? 1 : this.looks().filter((each) => each.due).length), curve.step(1)),
				consider('seconds into the game', (ai) => ai.time, curve.step(this.options.from ?? 15))
			],
			claims: {
				units: (_ai, available) => {
					const unit = this.scoutFor(available)
					return unit ? [unit] : []
				}
			},
			run: (_ai, claimed) => this.send(claimed.units.first())
		})
	}

	/** The scout's squad while it is on a round */
	private out(): boolean {
		const squad = this.ai.squads.named(SCOUT)
		return !!squad && squad.current?.kind === 'scout' && squad.done === undefined
	}

	/** Sends the scout on the round of looks due, unless it is on one */
	private send(unit: EntityState | undefined): void {
		const { ai } = this
		if (!unit || this.out()) return
		const round = this.round(unit)
		if (!round.length) return
		this.memory.scout = unit.id
		this.memory.round = round.map(point)
		this.memory.rounds++
		ai.squads.make(SCOUT, [unit], { micro: false, owner: this.goal.id }).scout(round)
		ai.decide(`sends ${unit.type} ${unit.id} to look at ${round.map(where).join(', ')}`, { kind: 'scout', goal: SCOUT })
	}

	/** The scouting as the report shows it */
	report(): ScoutingReport {
		const { ai } = this
		if (!this.enabled) return { looks: [], rounds: 0 }
		const squad = ai.squads.named(SCOUT)
		const points = squad?.current?.kind === 'scout' && squad.done === undefined ? (squad.current.data.points as Vec2[]) : undefined
		const next = (squad?.current?.memory.next as number | undefined) ?? 0
		return {
			looks: this.looks().map((each) => ({
				at: pair(each.at),
				kind: each.kind,
				...(Number.isFinite(each.since) && { seen: Math.round(each.since) }),
				due: each.due
			})),
			...(this.memory.scout !== undefined && ai.view.mine.has(this.memory.scout) && { scout: this.memory.scout }),
			...(points && { going: points.slice(next).map(pair) }),
			rounds: this.memory.rounds
		}
	}

	/** What it remembers, for a save: a copy */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.enabled
	}

	/** Its part of the brain's report */
	reportTo(report: AiReport): void {
		report.scouting = this.report()
	}

	/** Gives a copy of the scouting's memory, for a save of the brain */
	save(): ScoutingMemory {
		const { round, lost, ...rest } = this.memory
		return {
			...rest,
			...(round && { round: round.map(point) }),
			...(lost && { lost: lost.map((each) => ({ at: point(each.at), tick: each.tick })) })
		}
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as ScoutingMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.memory = {
			v: 1,
			rounds: given.rounds ?? 0,
			...(given.scout !== undefined && { scout: given.scout }),
			...(Array.isArray(given.round) && { round: given.round.map(point) }),
			...(Array.isArray(given.lost) && { lost: given.lost.map((each) => ({ at: point(each.at), tick: each.tick })) })
		}
		return true
	}

	/** Takes in the scout of a save from before the module (the melee player kept it) */
	adopt(scout: number | undefined): void {
		if (scout !== undefined && this.memory.scout === undefined) this.memory.scout = scout
	}
}

/**
 * The scouting module: puts the `scout` goal on the brain's picker, which sends one unit at a time to look at what is
 * due (`ai.scouting`). With how it scouts where the brain's definition and the seat's options say nothing
 * (`ScoutingOptions`)
 *
 * @beta
 */
export const scouting = (options: ScoutingOptions = {}): AiModuleDef =>
	defineModule({ id: 'scouting', make: (ai: Brain): AiModule => {
		ai.area(Scouting).configure(options)
		return { id: 'scouting', phase: 'act', think: () => undefined }
	} })

declare module './area' {
	interface AreaMemories {
		scouting?: ScoutingMemory
	}
}
