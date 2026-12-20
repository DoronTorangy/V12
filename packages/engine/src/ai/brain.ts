import type { PlayerId } from '#engine/entity'
import { type Logger, rootLogger } from '#engine/log'
import { AI_PHASES, type AiModule, type AiModuleDef, type ModuleKey } from './module'
import type { AiArea, AreaKey, AreaMemories } from './area'
import type { Registry } from '#engine/registry'
import { plainParts } from '#engine/plain'
import { Rng } from '#engine/rng'
import { order } from '#engine/scheduler'
import type { GameSession, PlayerCommand, PlayerState, SessionEvent, Snapshot } from '#engine/session/protocol'
import type { AiOptions } from './options'
import type { BrainSeat } from '#engine/computers'
import { ThinkBudget, type ThinkBudgetOptions } from './budget'
import type { ComputerPlayer } from './computer'
import { type GoalDef, Goals, type PickingOptions } from './goals'
import { Knowledge, type KnowledgeOptions } from './knowledge'
import { Plans } from './plans/plans'
import { Purse } from './plans/purse'
import { type AiProfile, resolveProfile } from './profiles'
import { type AiDecision, type AiReport, type AiStats, Decisions, explainGoal, type KnowledgeReport, type ThreatReport } from './report'
import type { AiConditionTest, AiRule } from './rules'
import { CHURN_WINDOW, checkBrain, orderKey } from './checks'
import { debugChecks } from '#engine/debug'
import { type AiSettings, resolveSettings } from './settings'
import { Squads } from './squads'
import type { TeamBoard } from './team'
import type { Strength, StrengthFormula } from './strength'
import type { ThreatMap } from './threat'
import { AiView } from './view'

/*
 * A brain is what a computer player is made of (AI plan, A1). It sits in a seat (`computer.ts` gives it a session of
 * its own: it sees what that player sees, and nothing else), and once in a while it thinks: it takes one picture of the
 * game (the seat's snapshot), and runs its modules over it, in order. A module is one part of a think with a name: the
 * economy, the army, a mission's rules. Each reads the picture and acts by sending commands, as a mouse would, through
 * the brain's `send`. What a module remembers between thinks is plain data kept under its id in the brain's memory,
 * which a save keeps and a load gives back (`save`, `restore`); the brain's own numbers (`rng`, seeded from the world's
 * seed and the player) are in it too, so a game loaded from a save goes on exactly as it would have.
 *
 * A brain is defined once (`defineBrain`: its id, its modules) and made once for each seat (`createBrain`), as a
 * system is made for each world: two brains of one definition never share state. A brain has its view of the game
 * (A2), its knowledge (A3), its strength and its threat map (A4), its goals (B1), its purse and its plans (B3), its
 * squads (C1), its micro (C2), its economy and its defence (C4), its scouting (C3), its team (C5), its waves (D2): each of them is a field on the brain that the modules
 * reach through the `ai` they are handed.
 *
 * A think may be sliced over ticks by its budget (`budget.ts`, F2): so many modules a tick, so many units looked at a
 * tick as the modules say, counted in work and never in milliseconds, so that the game is the same on every machine.
 * The think's picture is taken once and every tick of it reads the same one; what ran so far is kept as passes (the
 * module, the units the tick had looked at before it), which is how a save taken in the middle of a think is run on
 * from in a loaded game (`BrainMemory.thinking`).
 */

/** A module definition's id, where it is known before the module is made: an object's, or a `defineModule`'s */
const idOf = (def: AiModuleDef): string | undefined => (typeof def === 'function' ? def.id : def.id)

/**
 * What a computer player is made of, defined once (`defineBrain`) and seated as often as wanted
 * (`world.computers.seat`). A game lists the brains it seats in `Rules.brains`, so that a save that remembers a
 * seat by its brain's id finds it again when loaded
 *
 * @beta
 */
export interface BrainDef {
	/** Unique among the brains of a game, prefixed as components are (the engine's `core.melee`, a game's `mygame.raiders`): what a save remembers a seat by */
	id: string
	/** The parts of a think, in the order they run where `before` and `after` say nothing */
	modules: AiModuleDef[]
	/**
	 * Modules of the list left out, by id (`meleeBrain.with({ without: ['scouting', 'melee.heroes'] })`): a variant of a
	 * brain with a part fewer. A module whose id is not known before it is made (a plain function, not `defineModule`)
	 * cannot be left out by name
	 */
	without?: string[]
	/**
	 * Rules of its own (`when(…).do(…)`, B2), checked each think by its `rules()` module: the melee brain's reads them
	 * (`meleeBrain.with({ rules: [...] })`); a brain of one's own gives them to its `rules()` module itself. Code,
	 * registered again with the brain
	 */
	rules?: AiRule[]
	/**
	 * Seconds between thinks, where the seat's options say none (`AiOptions.every`): 1 when left out. A function of the
	 * seat's options, for a brain that thinks faster on a harder difficulty
	 */
	every?: number | ((options: AiOptions) => number)
	/**
	 * What its picture of the game carries (`ComputerSeatOptions.snapshot`): `lean` when left out, what the kit reads (the
	 * entities, the players, the items, the deaths, damage, healing, pings, chat and the game's own events) and none of
	 * what a screen needs, which is cheaper. `full` for a brain of a game's own that reads the rest (projectiles, corpses,
	 * reveals, the other events)
	 */
	snapshot?: 'lean' | 'full'
	/**
	 * How it is seated at a player (`world.computers.seat`): what `defineBrain` gives it, the seat of the engine's kit
	 * (`createBrainSystem`, with what the map says of the player under the options). The engine's core seats a brain
	 * through it, and loads nothing of the kit for it
	 */
	seat?: BrainSeat
	/**
	 * How it remembers what it saw (`Brain.knowledge`): how long, how much, what counts as the enemy's army. `false` for
	 * a brain that remembers nothing between thinks and would rather not pay for it (a tower defense's waves)
	 */
	knowledge?: KnowledgeOptions | false
	/**
	 * How strong a unit is, in place of the kit's formula (`defaultStrength`): what `odds`, the threat map and
	 * `UnitSet.strength()` are made of. The seat's `AiOptions.strength` goes over it; this one is code the game registers
	 * again, so it is there after a load
	 */
	strength?: StrengthFormula
	/** Conditions of its own, by id, for the data form (`{ is: id, args }`): over the game's of the same id (`GameAi.conditions`) */
	conditions?: Record<string, AiConditionTest>
	/**
	 * What it could do, scored each think and run with what each claims (`defineGoal`, `ai.goals`): picked by the
	 * `goals()` module in its place among the modules, or by a module of the brain's own. Code, registered again with
	 * the brain: there after a load, where a goal in the seat's options is not
	 */
	goals?: GoalDef[]
	/** How it picks among its goals where a goal does not say for itself: the least score, the margin, the commitment */
	picking?: PickingOptions
	/**
	 * Its own settings (`AiSettings`, keyed by area: how it plans, how its squads go and the tasks they may be on, how it
	 * fights, runs its economy, defends, scouts, plays with its team, its waves): the bottom layer, under the game's
	 * defaults, the difficulty, the personality, the map's and the seat's (`resolveProfile`); what its modules were made
	 * with under all of them. Code, registered again with the brain
	 */
	settings?: AiSettings
	/**
	 * This brain and more: goals, modules, rules and `without` added to its own, its settings layered over its own,
	 * anything else in place of its own (`meleeBrain.with({ goals: [raid] })`, `meleeBrain.with({ id: 'mygame.camp', rules, without: ['scouting'] })`).
	 * Given by `defineBrain`
	 */
	with?(more: BrainExtension): BrainDef
}

/**
 * What `BrainDef.with` adds to a brain: goals, modules, rules and modules left out beside its own, settings over its
 * own, the rest in place of its own
 *
 * @beta
 */
export type BrainExtension = Partial<Omit<BrainDef, 'with'>>

/**
 * A word the game told a computer player (`world.computers.tell`), waiting for a module to take it
 *
 * @beta
 */
export interface Told {
	/** The word: what the game and the brain agreed on (`'raid'`) */
	word: string
	/** What came with it: plain data */
	data?: unknown
	/** The tick it was told at */
	tick: number
}

/**
 * What a brain remembers between thinks, as a save keeps it: its own numbers, each module's memory with its version,
 * the words it was told and not yet taken
 *
 * @beta
 */
export interface BrainMemory {
	/** The version of this shape */
	v: 2
	/** Where the brain's own numbers are in their sequence (`Rng.save`) */
	rng: number
	/** How many times it has thought: what `AiModule.everyThinks` counts in */
	thinks: number
	/** Whether it sits still (`world.computers.pause`) */
	paused?: boolean
	/** The words it was told and no module has taken yet */
	told: Told[]
	/** What each module remembers, under its id, with the version it was saved as */
	modules: Record<string, { v: number; data: unknown }>
	/**
	 * What each of its areas remembers, by the area's id (`AiArea`): its knowledge, goals, plans and squads, its economy,
	 * scouting and the rest of the kit's, a game's own. Left out by an area with nothing to remember
	 */
	areas?: AreaMemories
	/** What it decided last (`Brain.decisions`): the last fifty lines, for whoever reads a save */
	decisions?: AiDecision[]
	/**
	 * The orders it sent lately (`Brain.sentTo`), by unit: what keeps it from telling a unit again what it is doing, in a
	 * game loaded from the save too. Left out while there are none
	 */
	orders?: { unit: number; key: string; tick: number }[]
	/**
	 * What its seat heard since it last thought (`GameSession.pendingEvents`): the damage, deaths and pings its next think
	 * reads, which a game loaded from the save would not have heard otherwise
	 */
	heard?: SessionEvent[]
	/**
	 * A think under way across ticks as the game was saved (`BrainContext.budget`): the rest of this memory is the brain
	 * as that think began, and this is how far it had got, over what picture: each pass run so far, as the module (its
	 * index), the units the tick had looked at before it (`ThinkBudget.units`) and how many words it had been told by then
	 * (`told`). A game loaded from the save runs the
	 * same passes again under the same budget over the same picture, sending nothing (their commands are in the game
	 * already), and goes on from there as the saved game did. `slice` is the form before passes: so many modules run once each
	 */
	thinking?: { snapshot: Snapshot; passes?: [module: number, units: number, heard: number][]; slice?: number }
}

/**
 * What follows a brain's play from outside it (`Brain.watch`): the commands it sends, its thinks as each ends, what it
 * decides. For tests and tools (`watchComputer`, `recordDecisions`, the invariants of `ai/checks.ts`): a watcher reads,
 * it never changes what the brain does
 *
 * @beta
 */
export interface BrainWatcher {
	/** A command it sent, as it goes (`Brain.send`): not one held back past its profile's cap */
	sent?(command: PlayerCommand, brain: Brain): void
	/** A think ended, all its ticks where it was sliced: the picture it read is still `brain.view` */
	thought?(brain: Brain): void
	/** It wrote a decision down (`Brain.decide`) */
	decided?(decision: AiDecision, brain: Brain): void
}

/**
 * What a seat hands a brain as it is made, besides its session and its options (`createComputerSystem`'s `make`)
 *
 * @beta
 */
export interface BrainContext {
	/** What the brain's own numbers start from: the world's seed and the player, as the seat works it out */
	seed?: number
	/**
	 * How much of a think one tick may do (`ThinkBudgetOptions`: modules a tick, units looked at a tick, the milliseconds a
	 * module is warned over), or the modules a tick as a number. A think with more goes on at the next tick, over the same
	 * picture of the game, so that no tick does all of it. Everything in one tick when left out
	 */
	budget?: number | ThinkBudgetOptions
	/** Whether to time each module this think: on while the world's scheduler profiles. Timing never decides anything */
	profiling?: () => boolean
	/**
	 * The board of its team (`TeamBoard`), shared by the computers of one team and kept by the world (`core.ai.teams`):
	 * read anew each time, for a load replaces it. A brain with none plays alone
	 */
	team?: () => TeamBoard
	/**
	 * Whether every think is checked against the invariants (`checkBrain`): its world's (`world.checks.ai`), as its seat
	 * says. The process's (`debugChecks.ai`) for a brain made by hand
	 */
	checks?: boolean
}

/**
 * What of what its seat heard since it last thought a save keeps (`BrainMemory.heard`): the facts a brain reads (deaths,
 * damage, healing, pings, chat, the game's own events). What is for the screen is left out: a builder's hammer blow
 * comes of a timer no save keeps, and the answers to its own commands name the seat's numbering of them, which a loaded
 * game's seat starts afresh
 */
const HEARD: ReadonlySet<SessionEvent['type']> = new Set(['death', 'damage', 'heal', 'ping', 'chat', 'game'])

/** How much of each new think goes into a module's averaged time. Small: the panel shows a steady number */
const SMOOTHING = 0.1

/** A timing averaged over thinks, the new one weighed in: the first stands as it is */
const averaged = (before: number | undefined, took: number): number => (before === undefined ? took : before + (took - before) * SMOOTHING)

/**
 * A computer player made of modules (`defineBrain`), seated at a world (`world.computers.seat`). What
 * a module is handed as it thinks (`ai`): the picture of the game (`snapshot`), the seat it plays through (`session`),
 * its options, its numbers (`rng`), its log, and `send` for its commands. A brain is a `ComputerPlayer`: `think`, and
 * `save` and `restore` for what it remembers
 *
 * @beta
 */
export class Brain implements ComputerPlayer {
	/** Its modules, in the order they run */
	readonly modules: readonly AiModule[]
	/**
	 * Its own numbers, for whatever it leaves to chance (which base to scout first): seeded from the world's and the
	 * player's, kept in its memory, so that the same game plays the same way. Never `Math.random`
	 */
	readonly rng: Rng
	/** Where it says what it does: the world's log, with the player it plays and its brain on each line */
	readonly log: Logger
	/** Whether it sits still (`world.computers.pause`). Kept in a save */
	paused = false
	/**
	 * What it sees, as of its last think: the snapshot of its seat, plain data, and the only input a brain has. Taken once
	 * a think: every module of the think reads the same picture
	 */
	snapshot: Snapshot
	/**
	 * Its reading of the picture (`AiView`): the snapshot indexed once a think and asked as sets (`view.mine.idle()`,
	 * `view.enemies.near(home, 20)`), with what unit types are for (`view.roles`) and the map's facts. What a module
	 * reads the game through
	 */
	view: AiView
	/**
	 * What it remembers of the enemy, the map and itself, with when (`Knowledge`): their bases and army as last seen,
	 * when each place was last looked at, its own losses and income. Brought up to date as each think begins, after the
	 * view; kept in a save
	 */
	readonly knowledge: Knowledge
	/**
	 * What it could do (`Goals`): its goals scored each think from their considerations, the best given what they
	 * claim of its units and money, each run while it holds its claim. Its definition's goals and the seat's; a module
	 * adds its own (`ai.goals.add`). Picked by the `goals()` module, or by one of the brain's own in its place
	 */
	readonly goals: Goals
	/**
	 * What it has to spend this think (`Purse`): its resources less what builders on their way will pay and what is
	 * held (a goal's money claim, a want saving up), rebuilt from the picture as each think begins. The one ledger:
	 * everything that spends, spends through it. `view.me.purse` is what is free
	 */
	readonly purse: Purse
	/**
	 * Its plans (`Plans`): the build plan (`plans.build`: wants, the steps to each through the tech tree, spots,
	 * builders, saving up), the production plan (`plans.production`: the composition, counters, supply ahead,
	 * research), the game's build order over both, and `plans.want` to add to them. Run by the `build()` and
	 * `production()` modules, or by one of the brain's own
	 */
	readonly plans: Plans
	/**
	 * Its squads (`Squads`): named groups of its units, each with a task (attack there, defend here, gather and go), made
	 * by its goals, rules and modules out of what they hold, and watched by the `squads()` module think after think:
	 * orders sent once and watched, regroups, retreats on the odds, reinforcements. Kept in a save
	 */
	readonly squads: Squads
	/**
	 * How it plays (`AiProfile`), resolved (`resolveProfile`): how well it plays (the engine's, the game's, the
	 * difficulty's, the personality's, the seat's `every` and `budget`) and its settings, the brain's, the game's, the
	 * difficulty's, the personality's, the map's and the seat's each over the one before (a flag's function left out)
	 */
	readonly profile: AiProfile
	/** Its settings' layers, lowest first (`ResolvedProfile.layers`): what `settings` is worked out from */
	private readonly layers: readonly AiSettings[]
	/** How many times it has thought */
	thinks = 0
	/**
	 * What it decided, the last fifty (`decide`): the goals picked and stopped, with the reason that weighed most, and
	 * what its modules write down. Kept in a save
	 */
	readonly decisions = new Decisions()
	/** The board of its team, shared by its team's computers: what its seat was given (`BrainContext.team`), for its team play */
	readonly teamBoard: BrainContext['team']
	/** Its areas, in the order they were made (`area`) */
	private readonly areaList: AiArea[] = []
	/** What a save remembered of areas not made yet, by id: taken by each as a module first asks for it */
	private waiting: AreaMemories = {}
	/** What was worked out for this think, by key (`cache`): thrown away with the picture */
	private readonly memo = new Map<string, unknown>()

	/**
	 * How strong things are (`Strength`): a unit, a group, one force against another (`odds`), what answers what
	 * (`counterFor`). The view's: the kit's formula unless the brain or the seat was given one
	 */
	get strength(): Strength {
		return this.view.strength
	}

	/**
	 * Where the strength is (`ThreatMap`): the friendly and the enemy strength that reaches each cell of a coarse grid
	 * over the map, by layer. Made from the think's picture when first asked; `threat.at(undefined)` is all zeros
	 */
	get threat(): ThreatMap {
		return this.view.threat
	}
	/** Commands it sent this think */
	sent = 0
	/** Commands it would have sent this think past what its profile lets a think send (`commandsPerThink`): not sent */
	held = 0
	/**
	 * What its play adds up to since it was seated (`AiStats`): commands sent, held and refused, seconds its fighters
	 * stood idle, orders sent again for the same thing, seconds its building waited on money. For the report and
	 * `simulate`, never for a decision; not kept in a save
	 */
	readonly stats: AiStats = { commands: 0, held: 0, refused: 0, idleArmySeconds: 0, churn: 0, blockedOnMoney: 0, thinks: 0 }
	/** The tick of the think before, for what is counted by the seconds between thinks */
	private lastThink: number | undefined
	/** The last order each unit was sent, with the tick: what an order sent again for the same thing is counted against (`AiStats.churn`) */
	private readonly lastOrders = new Map<number, { key: string; tick: number }>()
	/** The tick each unit was last told to cast: an order told again after a cast between is not counted as churn */
	private readonly castAt = new Map<number, number>()
	/**
	 * How much of a think one tick may do (`ThinkBudget`): so many modules, so many units looked at as the modules say
	 * (`budget.spent(n)`), the think going on at the next tick from where it stopped (`budget.later()`). Counted in work,
	 * never in milliseconds, so that the game is the same on every machine. What the seat was given (`BrainContext.budget`)
	 */
	readonly budget: ThinkBudget
	/** Milliseconds each module took, averaged over thinks, by id: while the world profiles (`BrainContext.profiling`) */
	readonly moduleTiming: Record<string, number> = {}
	/** The most milliseconds each module took in one pass, by id: always, as the warning (`ThinkBudgetOptions.warnAfterMs`) is */
	readonly moduleLongest: Record<string, number> = {}
	/** Milliseconds taking the picture of the game took (the seat's `snapshot()`), averaged: while the world profiles */
	snapshotTiming: number | undefined
	/** Milliseconds reading the picture into the view took (`AiView`, the ledger with it), averaged: while the world profiles */
	viewTiming: number | undefined
	/** Milliseconds bringing the knowledge up to date took, averaged: while the world profiles */
	knowledgeTiming: number | undefined
	/** Ticks the last think took, all its passes: 1 unless its budget sliced it */
	thinkTicks = 0
	/** Ticks of the think under way so far */
	private ticksSoFar = 0
	/** The modules the log has warned of taking over `warnAfterMs`, once each */
	private readonly warned = new Set<string>()
	/**
	 * The passes of the think under way: each module run, with the units the tick had looked at before it. What a save in
	 * the middle of the think keeps (`BrainMemory.thinking`), kept only where the budget may slice
	 */
	private passes: [module: number, units: number, heard: number][] = []
	private heard: Told[] = []
	/** Who follows its play from outside (`watch`): none in a game, so nothing is paid for it there */
	private watchers: BrainWatcher[] = []
	/** The module a think under way goes on from, at the next tick: none between thinks (`budget`) */
	private slice: number | undefined
	/**
	 * What it remembered as the think under way began, for a think sliced across ticks: what a save taken before the
	 * think ends keeps, with how far it got (`BrainMemory.thinking`)
	 */
	private began: BrainMemory | undefined
	/** The words told it since the think under way began: a save taken before it ends keeps them beside what it began with */
	private toldDuring: Told[] = []
	/** A think a save was taken in the middle of: run again to where it was, then on, at the next tick (`restore`) */
	private resume: { passes: [module: number, units: number, heard: number][]; snapshot: Snapshot } | undefined
	/** While the modules a loaded game had run already are run again: nothing is sent, said or watched */
	private replaying = false
	/** While a pass is run again: how many of the words it was told the pass had heard then, the rest told it after */
	private replayHeard: number | undefined
	private readonly profiling: () => boolean

	constructor(
		/** What it was made from */
		readonly def: BrainDef,
		/** The seat it plays through: the snapshots it sees, the commands it sends */
		readonly session: GameSession,
		/** What it was seated with: a brain's own options read theirs from it */
		readonly options: AiOptions,
		context: BrainContext = {}
	) {
		this.rng = new Rng(context.seed ?? 1)
		this.log = (session.log ?? rootLogger).child(() => ({ fields: { ai: session.playerId, brain: def.id } }))
		this.snapshot = session.snapshot()
		// the race it plays as it is seated: the game's layer for it (`GameAi.races`)
		const race = this.snapshot.players.find((player) => player.id === session.playerId)?.race
		const { profile, layers, unknown } = resolveProfile(options, session.registry, def.settings, race)
		this.profile = profile
		this.layers = layers
		if (unknown.length)
			this.log.warn('ai', `the computer player is seated with a ${unknown.join(' and a ')} the game does not have: the defaults stand in`)
		this.budget = new ThinkBudget(context.budget)
		this.profiling = context.profiling ?? (() => false)
		this.view = new AiView(this.snapshot, session, { roles: options.roles, strength: options.strength ?? def.strength })
		this.knowledge = new Knowledge(def.knowledge || {}, session.terrain, def.knowledge !== false)
		this.goals = new Goals(this, def.picking)
		this.goals.add(...(def.goals ?? []))
		this.purse = new Purse(session.registry)
		this.purse.begin(this.view)
		this.plans = new Plans(this, profile.plans ?? {})
		this.squads = new Squads(this, profile.squads?.tasks)
		this.teamBoard = context.team
		// what every module shares, kept and reported as every area is: its other areas are made as a module asks (`area`)
		for (const area of [this.knowledge, this.goals, this.plans, this.squads]) this.register(area)
		// the seat's goals, beside its definition's
		this.goals.add(...(options.goals ?? []))
		// the modules left out by name (`without`) are never made: a module made configures the brain as it is made
		const left = new Set(def.without ?? [])
		const kept = def.modules.filter((module) => {
			const id = idOf(module)
			return id === undefined || !left.has(id)
		})
		for (const id of left)
			if (!def.modules.some((module) => idOf(module) === id))
				this.log.warn('ai', `the brain "${def.id}" leaves out a module "${id}" it does not have`)
		const made = kept.map((module) => (typeof module === 'function' ? module(this) : module))
		const ids = new Set<string>()
		for (const module of made) {
			if (ids.has(module.id)) throw new Error(`The brain "${def.id}" has two modules called "${module.id}"`)
			ids.add(module.id)
		}
		// in their order: phase by phase (one with none in the phase of the one listed before it), as listed within each,
		// then by what each says it comes before and after
		let phase = 0
		const phased = made.map((module, listed) => {
			if (module.phase) phase = AI_PHASES.indexOf(module.phase)
			return { module, phase, listed }
		})
		phased.sort((a, b) => a.phase - b.phase || a.listed - b.listed)
		this.modules = order(phased.map(({ module }) => ({ name: module.id, before: module.before, after: module.after, module }))).map(
			(each) => each.module
		)
		// the engine's own checks on (tests, development): every think checked against the invariants, the first broken one thrown
		if (context.checks ?? debugChecks.ai) checkBrain(this)
	}

	/**
	 * An area of its (`AiArea`): its economy (`ai.area(Economy)`), its scouting, a game's own (`defineArea`), made the
	 * first time it is asked for, with what a save remembered of it. What its modules share beyond what every module
	 * does (`knowledge`, `goals`, `plans`, `squads`, `purse`)
	 */
	area<T extends AiArea>(key: AreaKey<T>): T {
		const known = this.areaList.find((area) => area.id === key.id)
		if (known) return known as T
		const made = key.make(this)
		if (made.id !== key.id) throw new Error(`The area "${key.id}" made an area called "${made.id}"`)
		this.register(made)
		return made
	}

	/**
	 * An area made already, by id: none where no module has asked for it. For a part of the kit that reads another's
	 * area where there is one and needs nothing of it where there is none (whether a squad's fights are the micro's)
	 */
	made<T extends AiArea>(id: string): T | undefined {
		return this.areaList.find((area) => area.id === id) as T | undefined
	}

	/** Its areas, in the order they were made: what its memory and its report are made of */
	areas(): readonly AiArea[] {
		return this.areaList
	}

	/** Puts an area among its own, with what a save remembered of it */
	private register(area: AiArea): void {
		this.areaList.push(area)
		if (!(area.id in this.waiting)) return
		const memory = this.waiting[area.id]
		delete this.waiting[area.id]
		if (!area.restore(memory))
			this.log.info('ai', area.afresh ?? `the save remembers the computer player's ${area.id} in a shape this brain does not read: it starts afresh`)
	}

	/**
	 * Follows its play from outside (`BrainWatcher`): the commands it sends, its thinks as each ends, what it decides.
	 * Returns the way to stop. What `watchComputer` and `recordDecisions` of `@v12-engine/engine/testing` stand on
	 */
	watch(watcher: BrainWatcher): () => void {
		this.watchers = [...this.watchers, watcher]
		return () => {
			this.watchers = this.watchers.filter((each) => each !== watcher)
		}
	}

	/** The player it plays */
	get playerId(): PlayerId {
		return this.session.playerId
	}

	/** The game's definitions, as the seat has them */
	get registry(): Registry {
		return this.session.registry
	}

	/** The tick of its picture of the game */
	get tick(): number {
		return this.snapshot.tick
	}

	/** Seconds into the game, as of its picture of it */
	get time(): number {
		return this.snapshot.tick / this.session.tickRate
	}

	/** The player it plays, as its picture shows them: resources, supply, tech (`own`). Nothing once out of the game. `view.me` is the same, never nothing */
	get me(): PlayerState | undefined {
		return this.view.player(this.session.playerId)
	}

	/** A module of its, by key with its shape (`MELEE_ARMY`, `moduleKey`), or by id */
	module<M extends AiModule>(key: ModuleKey<M>): M | undefined
	/** Finds one of the brain's modules by id, or nothing when it has none of that id */
	module(id: string): AiModule | undefined
	module(key: string | ModuleKey<AiModule>): AiModule | undefined {
		const id = typeof key === 'string' ? key : key.id
		return this.modules.find((module) => module.id === id)
	}

	/**
	 * What its areas play by this think (`AiSettings`): its settings' layers worked out, a flag that is a function of the
	 * brain asked now. Each area reads its own (`ai.settings.economy`), over what its module was made with
	 */
	get settings(): AiSettings {
		return this.cache('settings', () => resolveSettings(this.layers, this))
	}

	/**
	 * What was worked out once for this think, by key: a consideration asked by several goals, a set a few modules
	 * read (`ai.cache('intruders', () => ...)`). Thrown away as the next think takes its picture
	 */
	cache<T>(key: string, compute: () => T): T {
		if (this.memo.has(key)) return this.memo.get(key) as T
		const value = compute()
		this.memo.set(key, value)
		return value
	}

	/** Whether a think is under way across ticks (`budget`): the seat asks it to think on at the next tick */
	get busy(): boolean {
		return this.slice !== undefined || this.resume !== undefined
	}

	/**
	 * One think, or one tick of it. A new picture of the game is taken, and the modules run over it in their order, as
	 * many a tick as the budget allows (`budget`): so many modules, so many units looked at as they say. A module's error
	 * is the seat's to catch, as a system's is
	 */
	think(): void {
		if (this.paused) return
		const resume = this.resume
		this.resume = undefined
		if (this.slice === undefined) {
			const timed = this.profiling()
			const start = timed ? performance.now() : 0
			// the one picture of the game this think reads: what the seat's session cuts to its fog. Timed apart, for
			// it is the part of a think the brain does not choose (F1); a think a loaded game resumes reads the picture it began with
			const snapshot = resume?.snapshot ?? this.session.snapshot()
			const taken = timed ? performance.now() : 0
			if (timed) this.snapshotTiming = averaged(this.snapshotTiming, taken - start)
			if (snapshot.outcome !== 'playing') return
			this.snapshot = snapshot
			this.memo.clear()
			// the picture read once, for every module: what cost and did not change (the roles) comes over from the last
			const before = this.view
			this.view = new AiView(snapshot, this.session, { before, roles: this.options.roles, strength: this.options.strength ?? this.def.strength })
			const read = timed ? performance.now() : 0
			// and remembered: what the picture before says of this one's dead, what is out of sight now and was not. A think a
			// loaded game goes on with remembered its picture already: its knowledge is as the saved game's was, with the picture read
			if (this.def.knowledge !== false) {
				if (resume) this.knowledge.resume(this.view)
				else this.knowledge.update(this.view, before)
				this.view.me.income = this.knowledge.own.incomes()
			}
			const remembered = timed ? performance.now() : 0
			if (timed && this.def.knowledge !== false) this.knowledgeTiming = averaged(this.knowledgeTiming, remembered - read)
			// the ledger of the think: what is free, less what the goals hold from the think before
			this.purse.begin(this.view)
			const holds = this.goals.all()
			for (const id in holds) if (holds[id].money) this.purse.reserve(id, holds[id].money!)
			this.view.me.purse = this.purse.free
			// a think a loaded game goes on with was counted by the saved game
			if (!resume) {
				this.thinks++
				this.count()
			}
			this.sent = 0
			this.held = 0
			this.slice = 0
			this.passes = []
			this.ticksSoFar = 0
			if (timed) this.viewTiming = averaged(this.viewTiming, read - taken + (performance.now() - remembered))
			// a think its budget may slice over ticks remembers how it began, for a save taken before it ends: the brain as it
			// stands here, its picture read and remembered and nothing run yet, which is what the passes are run again over
			if (this.budget.slices) {
				this.began = this.memory()
				this.toldDuring = []
			}
			if (resume) {
				// the passes the saved game had run this think, again, over the same picture, memory and budget, each hearing the
				// words it heard then: what they sent is in the game already, and what they wrote down in the save's log; so
				// nothing goes out, and they leave the brain as they did
				this.replaying = true
				try {
					for (const [module, units, heard] of resume.passes) {
						this.slice = module
						this.budget.begin(units)
						this.replayHeard = heard
						this.pass(module)
					}
				} finally {
					this.replaying = false
					this.replayHeard = undefined
				}
			}
		}
		this.ticksSoFar++
		this.budget.begin()
		let ran = 0
		let at = this.slice as number
		while (at < this.modules.length && ran < this.budget.modulesPerTick && this.budget.room) {
			const module = this.modules[at]
			const every = module.everyThinks ?? 1
			// `thinks` counts this one already: the first think is round 0. A module not run this think costs the budget nothing
			if (every !== 1 && (this.thinks - 1) % every !== (module.offset ?? 0) % every) {
				at++
				continue
			}
			ran++
			// a module that stops for the tick ends it: it goes on first at the next
			const more = this.pass(at)
			at = this.slice as number
			if (!more) break
		}
		this.slice = at
		if (at >= this.modules.length) {
			this.slice = undefined
			this.began = undefined
			this.passes = []
			this.thinkTicks = this.ticksSoFar
			// what the think came to: the seconds since the last one spent waiting on money, where its building was
			if (this.plans.build.savingFor !== undefined) this.stats.blockedOnMoney += this.sinceLastThink()
			this.lastThink = this.tick
			for (const watcher of this.watchers) watcher.thought?.(this)
		}
	}

	/**
	 * One pass of a module: run once, timed, and the think moved on past it, unless it stopped for the tick with more to
	 * do (`budget.later()`), in which case it is where the think goes on at the next tick. Gives whether the think may go
	 * on this tick
	 */
	private pass(index: number): boolean {
		const module = this.modules[index]
		const { budget } = this
		const before = budget.units
		if (budget.slices) this.passes.push([index, before, this.heard.length])
		budget.deferred = false
		const start = performance.now()
		module.think(this)
		const took = performance.now() - start
		if (!(took <= (this.moduleLongest[module.id] ?? 0))) this.moduleLongest[module.id] = took
		if (this.profiling()) this.moduleTiming[module.id] = averaged(this.moduleTiming[module.id], took)
		// a module over its time is said once, and never cut: the budget is work, so that the game is the same everywhere
		if (budget.warnAfterMs !== undefined && took > budget.warnAfterMs && !this.warned.has(module.id) && !this.replaying) {
			this.warned.add(module.id)
			this.log.warn('ai', `the module "${module.id}" took ${took.toFixed(1)} ms, over ${budget.warnAfterMs}: said once`, {
				module: module.id,
				ms: Math.round(took * 100) / 100
			})
		}
		if (budget.deferred) {
			// honoured where it looked at something this tick: one that did not and asks to go on would never end
			if (budget.units > before) return false
			if (!this.replaying && !this.warned.has(`later:${module.id}`)) {
				this.warned.add(`later:${module.id}`)
				this.log.warn('ai', `the module "${module.id}" asked to go on at the next tick having looked at nothing: taken to be done, said once`, {
					module: module.id
				})
			}
		}
		this.slice = index + 1
		return budget.room
	}

	/** Seconds between the think before and this one's picture: 0 for the first think */
	private sinceLastThink(): number {
		return this.lastThink === undefined ? 0 : (this.tick - this.lastThink) / this.session.tickRate
	}

	/**
	 * Counts, as a think begins, what its play adds up to (`stats`): the fighters that stood idle since the last think,
	 * the commands the game refused since, and the orders it no longer needs to remember for the churn
	 */
	private count(): void {
		const { stats, view } = this
		stats.thinks++
		const seconds = this.sinceLastThink()
		if (seconds > 0) stats.idleArmySeconds += view.mine.fighters().idle().length * seconds
		for (const event of view.events.of('command')) if (event.refusal) stats.refused++
		const forgotten = this.tick - CHURN_WINDOW * this.session.tickRate
		for (const [id, last] of this.lastOrders) if (last.tick < forgotten || !view.mine.has(id)) this.lastOrders.delete(id)
		for (const [id, tick] of this.castAt) if (tick < forgotten || !view.mine.has(id)) this.castAt.delete(id)
	}

	/**
	 * Sends a command, as the player would: counted (`sent`), carried out at the next tick. Returns the command's number;
	 * -1 for one past what its profile lets a think send (`commandsPerThink`, a person's hands), which is not sent
	 */
	send(command: PlayerCommand): number {
		// run again in a loaded game: what it sent is in the game already, and what it remembers of it (`sentTo`) is remembered again
		if (this.replaying) {
			this.sent++
			this.churn(command)
			return -1
		}
		const cap = this.profile.commandsPerThink
		if (cap !== undefined && this.sent >= cap) {
			this.held++
			this.stats.held++
			return -1
		}
		this.sent++
		this.stats.commands++
		this.churn(command)
		for (const watcher of this.watchers) watcher.sent?.(command, this)
		return this.session.send(command)
	}

	/**
	 * Counts an order sent to a unit for the same thing as its last within a few seconds (`AiStats.churn`): a unit told
	 * to attack-move there every think never arrives, it stops and starts. The squads send an order once and watch it;
	 * this is how a test or `simulate` sees that they do
	 */
	private churn(command: PlayerCommand): void {
		const key = orderKey(command)
		// a queued order is what comes after, not what the unit is told to do now
		if ((command as { queue?: boolean }).queue) return
		if (key === undefined) {
			// a spell cast in between: the order before it is over, and the same told again after is no repeat
			if (command.type === 'cast') for (const id of (command as { entities: readonly number[] }).entities) this.castAt.set(id, this.tick)
			return
		}
		const window = CHURN_WINDOW * this.session.tickRate
		for (const id of (command as { entities: readonly number[] }).entities) {
			const last = this.lastOrders.get(id)
			const cast = this.castAt.get(id)
			if (last && last.key === key && this.tick - last.tick <= window && !(cast !== undefined && cast >= last.tick)) this.stats.churn++
			this.lastOrders.set(id, { key, tick: this.tick })
		}
	}

	/**
	 * The last order it sent a unit lately (within a few seconds), as a key (`orderKey`: its kind, its target, its
	 * place to the cell) with the tick: what keeps a module from telling a unit again what it is already doing, when the
	 * unit changed hands (a squad of another goal) since. None for a unit told nothing lately
	 */
	sentTo(unit: number): { key: string; tick: number } | undefined {
		const last = this.lastOrders.get(unit)
		return last && this.tick - last.tick <= CHURN_WINDOW * this.session.tickRate ? last : undefined
	}

	/**
	 * The words the game told it and no module has taken yet (`world.computers.tell`), oldest first; those of one word
	 * where given. Reading them takes nothing: `takeTold` does, as a told rule (`when.told`) does when it fires
	 */
	told(word?: string): readonly Told[] {
		const heard = this.replayHeard === undefined ? this.heard : this.heard.slice(0, this.replayHeard)
		return word === undefined ? heard : heard.filter((told) => told.word === word)
	}

	/**
	 * Writes down a decision (`decisions`), with the reason that weighed most, in words: what the report's log and the
	 * debug panel show, and the world's log at its `debug` level. `kind` says what it is about (`army`, `build`)
	 */
	decide(line: string, about: { kind?: string; goal?: string } = {}): void {
		// run again in a loaded game: the save's log has it already
		if (this.replaying) return
		const decision: AiDecision = { tick: this.tick, kind: about.kind ?? 'other', line, ...(about.goal !== undefined && { goal: about.goal }) }
		this.decisions.add(decision)
		for (const watcher of this.watchers) watcher.decided?.(decision, this)
		if (this.log.says('debug'))
			this.log.debug('ai', line, { player: this.playerId, kind: decision.kind, ...(about.goal !== undefined && { goal: about.goal }) })
	}

	/**
	 * What it is thinking, as plain data (`AiReport`): its goals with their considerations, what it knows, its roles,
	 * its economy, what it was told, what it decided, and each module's section. Made when asked: nothing in a think
	 * waits for it. What `inspect` gives, and the debug panel's AI tab draws
	 */
	report(): AiReport {
		const { view } = this
		const me = view.me
		const sections: Record<string, unknown> = {}
		const report: AiReport = {
			v: 1,
			brain: this.def.id,
			player: this.playerId,
			tick: this.tick,
			time: this.time,
			tickRate: this.session.tickRate,
			thinks: this.thinks,
			...(this.paused && { paused: true as const }),
			profile: plainParts(this.options).kept as Record<string, unknown>,
			playing: plainParts(this.profile).kept as AiProfile,
			...(this.goals.best !== undefined && { goal: this.goals.best }),
			goals: this.goals.report(),
			...(this.def.knowledge !== false && { knowledge: this.knowledge.inspect() as unknown as KnowledgeReport }),
			roles: view.inspect().roles as Record<string, string[]>,
			economy: { resources: { ...me.resources }, income: { ...(me.income ?? {}) }, supply: [me.supplyUsed, me.supplyCap] },
			plans: this.plans.report(),
			squads: this.squads.report(),
			threat: threatOf(view.threat),
			told: this.heard.map((told) => ({ word: told.word, tick: told.tick })),
			sent: this.sent,
			...(this.held && { held: this.held }),
			...(this.budget.slices && { budget: { ...this.budget.report(), ticks: this.thinkTicks } }),
			stats: { ...this.stats },
			decisions: this.decisions.save(),
			sections
		}
		// what each area of its own says beside (its economy, its scouting, a game's own)
		for (const area of this.areaList) area.reportTo?.(report)
		for (const module of this.modules) {
			module.report?.(report)
			const what = module.inspect?.()
			if (what !== undefined) sections[module.id] = what
		}
		return report
	}

	/**
	 * A goal's row of the report as a sentence: what it scored and why, whether it runs and with what, or what kept it
	 * from running. Nothing for a goal the brain does not have
	 */
	explain(goal: string): string | undefined {
		const row = this.goals.report().find((each) => each.id === goal)
		return row && explainGoal(row, (tick) => tick / this.session.tickRate, this.time)
	}

	/** Takes in a word from the game: a module takes it with `takeTold`. What the seat calls for `world.computers.tell` */
	tell(word: string, data: unknown, tick: number): void {
		// a paused brain thinks of nothing, so nothing of it would hear this one: it is answered here and now
		if (word === 'resume' && this.paused) {
			this.paused = false
			this.decide('resumes: told to', { kind: 'word' })
			return
		}
		this.heard.push({ word, ...(data !== undefined && { data }), tick })
		if (this.slice !== undefined && this.began) this.toldDuring.push({ word, ...(data !== undefined && { data }), tick })
	}

	/** Takes the words of one kind out of what it was told, oldest first, as many as `count` (all when left out): they are heard no more */
	takeTold(word: string, count = Infinity): Told[] {
		const taken: Told[] = []
		// a pass run again takes among the words it had heard then, not those told after it
		const among = this.replayHeard ?? Infinity
		this.heard = this.heard.filter((told, index) => {
			if (index >= among || told.word !== word || taken.length >= count) return true
			taken.push(told)
			return false
		})
		if (this.replayHeard !== undefined) this.replayHeard -= taken.length
		return taken
	}

	/**
	 * What it remembers, for a save: its numbers, each module's memory with its version, what it was told. A think under
	 * way (`budget`) is kept as it began, with how far it got and its picture (`BrainMemory.thinking`): the game loaded
	 * from the save runs it on to its end as the saved game does
	 */
	save(): BrainMemory {
		const heard = this.session.can.computer?.pendingEvents().filter((event) => HEARD.has(event.type))
		// a think under way: the brain as it began, with how far it got over what picture, for a loaded game to run on
		if (this.slice !== undefined && this.began)
			return {
				...this.began,
				told: [...this.began.told, ...this.toldDuring.map((told) => ({ ...told }))],
				...(heard?.length && { heard }),
				// what the passes so far decided is in the log already; run again, they write nothing down
				...(this.decisions.list().length > 0 && { decisions: this.decisions.save() }),
				thinking: { snapshot: this.snapshot, passes: this.passes.map((pass) => [...pass] as [number, number, number]) }
			}
		return { ...this.memory(), ...(heard?.length && { heard }) }
	}

	/** What its areas remember, by id: those that remember anything, and what a save had of areas not made since */
	private areaMemories(): AreaMemories {
		const areas: AreaMemories = { ...this.waiting }
		for (const area of this.areaList) if (area.remembers()) areas[area.id] = area.save()
		return areas
	}

	/** What it remembers, but what its seat heard since it last thought */
	private memory(): BrainMemory {
		const modules: BrainMemory['modules'] = {}
		for (const module of this.modules) {
			const data = module.save?.()
			if (data !== undefined) modules[module.id] = { v: module.version ?? 1, data }
		}
		return {
			v: 2,
			rng: this.rng.save(),
			thinks: this.thinks,
			...(this.paused && { paused: true }),
			told: this.heard.map((told) => ({ ...told })),
			modules,
			areas: this.areaMemories(),
			...(this.decisions.list().length > 0 && { decisions: this.decisions.save() }),
			...(this.lastOrders.size > 0 && { orders: [...this.lastOrders].map(([unit, last]) => ({ unit, ...last })) })
		}
	}

	/**
	 * Takes back what `save` gave. A module's memory of another version goes through its `migrate`; without one, or with
	 * nothing in the save for it, the module starts afresh, and the log says so once. Memory of a module the brain no
	 * longer has is dropped, said too
	 */
	restore(memory: BrainMemory): void {
		if (!memory || typeof memory !== 'object' || memory.v !== 2) {
			this.log.warn('ai', 'the save remembers the computer player in a shape this brain does not read: it starts afresh', { brain: this.def.id })
			return
		}
		this.rng.restore(memory.rng)
		this.thinks = memory.thinks ?? 0
		// a think the save was taken in the middle of: at the next tick, run again to where it was and on
		this.resume = memory.thinking && {
			snapshot: memory.thinking.snapshot,
			// the form before passes: so many modules run once each, the tick having looked at nothing before each
			passes:
				memory.thinking.passes ??
				Array.from({ length: memory.thinking.slice ?? 0 }, (_, module) => [module, 0, (memory.told ?? []).length] as [number, number, number])
		}
		this.paused = !!memory.paused
		this.heard = (memory.told ?? []).map((told) => ({ ...told }))
		this.decisions.restore(memory.decisions)
		this.lastOrders.clear()
		for (const order of memory.orders ?? []) this.lastOrders.set(order.unit, { key: order.key, tick: order.tick })
		if (memory.heard?.length) this.session.can.computer?.restoreEvents(memory.heard)
		// before the modules: a module's own memory of an older shape may be brought into it (the melee player's `seen`). An
		// area not made yet takes its memory as a module first asks for it
		this.waiting = { ...memory.areas }
		for (const area of [...this.areaList]) {
			if (!(area.id in this.waiting)) continue
			const kept = this.waiting[area.id]
			delete this.waiting[area.id]
			if (!area.restore(kept))
				this.log.info(
					'ai',
					area.afresh ?? `the save remembers the computer player's ${area.id} in a shape this brain does not read: it starts afresh`
				)
		}
		const read = new Set<string>()
		for (const module of this.modules) {
			// under its id, or under one it was called before (`wasCalled`): a save made then
			let kept = memory.modules?.[module.id]
			if (kept) read.add(module.id)
			else
				for (const was of module.wasCalled ?? []) {
					kept = memory.modules?.[was]
					if (!kept) continue
					read.add(was)
					this.log.info('ai', `the module "${module.id}" reads what the save kept as "${was}"`, { module: module.id, was })
					break
				}
			if (!kept) {
				if (module.save) this.log.info('ai', `the save has nothing for the module "${module.id}": it starts afresh`, { module: module.id })
				continue
			}
			const version = module.version ?? 1
			let data = kept.data
			if (kept.v !== version) {
				data = module.migrate?.(kept.data, kept.v)
				if (data === undefined) {
					this.log.info('ai', `the module "${module.id}" saved version ${kept.v} and reads ${version}: it starts afresh`, {
						module: module.id,
						from: kept.v
					})
					continue
				}
			}
			module.restore?.(data)
		}
		for (const id of Object.keys(memory.modules ?? {}))
			if (!this.module(id) && !read.has(id))
				this.log.info('ai', `the save remembers a module "${id}" this brain does not have: dropped`, { module: id })
	}

	/** What it is thinking, for the debug tools: its report (`report`) */
	inspect(): AiReport {
		return this.report()
	}

	/** Lets its modules go of what they hold outside the brain */
	dispose(): void {
		for (const module of this.modules) module.dispose?.()
	}
}

/**
 * Makes a brain from its definition for a seat: the session it plays through, the options it is seated with. What
 * a brain's seat does (`createBrainSystem`); for a seat made another way (`createComputerSystem`'s `make`)
 *
 * @beta
 */
export function createBrain(def: BrainDef, session: GameSession, options: AiOptions, context: BrainContext = {}): Brain {
	return new Brain(def, session, options, context)
}

/** The threat map as the report has it: its cells with something in them, on the ground, what it remembers counted */
function threatOf(map: ThreatMap): ThreatReport {
	const round = (x: number) => Math.round(x * 10) / 10
	return {
		cell: map.cell,
		cols: map.cols,
		rows: map.rows,
		cells: map.cells({ remembered: true }).map((cell) => [cell.col, cell.row, round(cell.friendly), round(cell.enemy)])
	}
}
