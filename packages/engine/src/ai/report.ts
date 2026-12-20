import type { PlayerId } from '#engine/entity'
import type { ComputerTiming } from './computer'
import type { ThinkBudgetOptions } from './budget'
import type { GoalReport } from './goals'
import type { PlansReport } from './plans/plans'
import type { SquadReport } from './squads'
import type { MicroReport } from './micro'
import type { DefenceReport } from './defence'
import type { EconomyReport } from './economy'
import type { ScoutingReport } from './scouting'
import type { TeamReport } from './team'
import type { AiProfile } from './profiles'
import type { WavesReport } from './waves'

/*
 * What a computer player is thinking, written down (AI plan, E1): the answer to "why did it do that", read rather than
 * guessed. Two things live here:
 *
 * - **The report** (`AiReport`): plain data, put together from the brain when someone looks (`Brain.report`, what
 *   `Brain.inspect` gives, and what the debug panel's AI tab draws). The brain writes its own parts (its goals with
 *   every consideration's raw and curved value, what it knows, its roles, what it was told), and each module writes
 *   its section: a module's `report` hook fills a part of the report the kit names (squads, plans, as those items
 *   come), its `inspect` goes under its id in `sections`. Plain data, so it crosses a worker and could cross a wire:
 *   the panel draws data, it never reaches a brain.
 * - **The decision log** (`Decisions`): the last fifty things it decided, as a line of text each, with the tick: "attack
 *   picked at 0.80: its time has come 1.00 · the wave is ready 1.00". The goals' picker writes a line when a goal
 *   starts or stops, and a module writes its own (`ai.decide`): a wave sent, a building put up. Each line goes to the
 *   world's log too (`debug`, category `ai`) where the logger's level lets it through. The log is kept in a save, so
 *   that a save sent with a bug report says what the computer had in mind.
 *
 * Nothing in here decides anything: the report is made only when asked, and the milliseconds in it are for reading.
 */

/**
 * One thing a computer player decided, as a line of text: what it did and the reason that weighed most
 *
 * @beta
 */
export interface AiDecision {
	/** The tick of the think it was decided at */
	tick: number
	/** What it is about: `goal` for the goals' picker, or the module's word (`army`, `build`, `research`, `hero`) */
	kind: string
	/** What was decided, in words: "attack picked at 0.80 (8 units): its time has come 1.00 · the wave is ready 1.00" */
	line: string
	/** The goal it is about, where it is about one */
	goal?: string
}

/**
 * What a computer player remembers of what it saw, in short, for the report: its rivals' bases and their army as last
 * seen, with how many seconds ago, and the tech seen
 *
 * @beta
 */
export interface KnowledgeReport {
	/** The enemy bases known, each with its owner, where, how many structures, how many seconds ago it was seen and whether it is gone */
	bases: { owner: PlayerId; at: [number, number]; structures: number; seen: number; gone?: true }[]
	/** The enemy armies as last seen, each with where, how many fighters and how many seconds ago */
	army: { at: [number, number]; count: number; seen: number }[]
	/** The enemy tech seen: the types of their finished buildings */
	tech: string[]
	/** How many of its own things were lost */
	lost: number
}

/**
 * What a computer player's play adds up to since it was seated (`Brain.stats`, `AiReport.stats`): the numbers
 * `simulate` reports beside who won, and a test reads to see that the squads send an order once and watch it. Counted,
 * never decided on
 *
 * @beta
 */
export interface AiStats {
	/** Commands sent */
	commands: number
	/** Commands held back past what a think may send (`AiProfile.commandsPerThink`) */
	held: number
	/** Commands the game refused (a unit that could not do it, a place it could not build at) */
	refused: number
	/** Seconds its fighters stood idle, summed over the fighters: ten footmen idle for a minute are six hundred */
	idleArmySeconds: number
	/** Orders sent to a unit again for the same thing within a few seconds: a unit told the same every think stops and starts */
	churn: number
	/** Seconds its building waited on money: a want saving up */
	blockedOnMoney: number
	/** Thinks counted */
	thinks: number
}

/**
 * The threat map as a computer player read it last think (`ThreatMap.cells`, on the ground, the enemy structures it
 * remembers counted): what the game view's AI overlay draws as heat over the ground. The size of a cell, the grid's
 * cells across and down, and each cell with something in it as `[col, row, friendly, enemy]`
 *
 * @beta
 */
export interface ThreatReport {
	/** The side of a grid cell, in cells of the map */
	cell: number
	/** How many grid cells across */
	cols: number
	/** How many grid cells down */
	rows: number
	/** Each grid cell with something in it as `[col, row, friendly, enemy]`, the strength of each side */
	cells: [col: number, row: number, friendly: number, enemy: number][]
}

/**
 * What a computer player is thinking, as plain data (`Brain.report`, `Brain.inspect`): what the debug panel's AI tab
 * draws, and what a test reads. Each module adds its section (`AiModule.report`, `AiModule.inspect`)
 *
 * @beta
 */
export interface AiReport {
	/** The version of this shape */
	v: 1
	/** The brain's id (`core.melee`) */
	brain: string
	/** The player it plays */
	player: PlayerId
	/** The tick of its last picture of the game */
	tick: number
	/** Seconds into the game, as of its last picture */
	time: number
	/** Ticks a second: what turns a decision's tick into the game's time */
	tickRate: number
	/** How many times it has thought */
	thinks: number
	/** Whether it sits still (`world.computers.pause`) */
	paused?: true
	/** What it was seated with: the data of its options (`AiOptions`: the difficulty, the numbers); code left out */
	profile: Record<string, unknown>
	/** What it plays by (`Brain.profile`): the profile resolved, layer over layer; code (a flag's function) left out */
	playing?: AiProfile
	/** The goal that scored highest above the minimum this think: what the army is on. None when nothing is worth doing */
	goal?: string
	/** Every goal as the picker last saw it: its score, each consideration's raw and curved value, what it holds, why not */
	goals: GoalReport[]
	/** What it remembers of the enemy: left out by a brain that keeps no knowledge */
	knowledge?: KnowledgeReport
	/** The roles it found among the types it can make: `{ worker: ['peasant'] }` */
	roles: Record<string, string[]>
	/**
	 * What it has to spend and how it comes in: its resources, its income a minute, its supply; and its economy's say
	 * (`EconomyReport`): each base with its workers on each resource against what it wants and what is served, the
	 * workers that fled a raid, the workers had against wanted, where the next hall stands
	 */
	economy: { resources: Record<string, number>; income: Record<string, number>; supply: [used: number, cap: number] } & Partial<EconomyReport>
	/** The raids on its bases with what answers each, every base's raids so far, the towers it wants (`DefenceReport`) */
	defence?: DefenceReport
	/** Its plan of looks with how long since each was in sight and whether it is due, its scout and where it goes (`ScoutingReport`) */
	scouting?: ScoutingReport
	/** Its team: the computers of it, the requests on its board, the plan of an attack together (`TeamReport`) */
	team?: TeamReport
	/** Its waves: the one whose turn it is, its group as it stands and when it may go, the waves sent (`WavesReport`) */
	waves?: WavesReport
	/** Its plans: the purse (what is free, promised, held), and every want of the build plan with what it waits for */
	plans: PlansReport
	/** Its squads: whose each is, its units and their strength, where it is, its task and how it goes, its last change */
	squads: SquadReport[]
	/** Where the strength is, as its threat map read it last think (`ThreatReport`): what the AI overlay draws as heat */
	threat?: ThreatReport
	/** Its fights: each squad in one and whom it hits, the units that fled, its heroes and what each learns next, who shops for what */
	micro?: MicroReport
	/** The words the game told it that no module has taken yet */
	told: { word: string; tick: number }[]
	/** Commands it sent its last think */
	sent: number
	/** Commands it would have sent its last think past what its profile lets a think send (`commandsPerThink`) */
	held?: number
	/** How much of a think one tick may do, where its budget slices it (`ThinkBudget`), and the ticks its last think took. Left out where a think is one tick */
	budget?: ThinkBudgetOptions & { ticks: number }
	/** What its play adds up to since it was seated (`AiStats`): commands, idle army seconds, churn, seconds blocked on money */
	stats: AiStats
	/**
	 * Milliseconds its thinks take, for reading only: the last, an average, the longest, and by module while the world
	 * profiles. Given by the seat (`inspect` of the player), which times the thinks
	 */
	timing?: ComputerTiming
	/** What it decided, the last fifty, oldest first */
	decisions: AiDecision[]
	/** What each module says of itself that the report has no part for (`AiModule.inspect`), under the module's id */
	sections: Record<string, unknown>
}

/**
 * How many decisions the log keeps
 *
 * @internal
 */
export const DECISIONS_KEPT = 50

/**
 * The last fifty things a computer player decided (`Brain.decisions`, written by `ai.decide`), oldest first: kept in a
 * save, plain data
 *
 * @beta
 */
export class Decisions {
	private lines: AiDecision[] = []

	constructor(private readonly limit = DECISIONS_KEPT) {}

	/** Writes one down: the oldest goes once there are more than the log keeps */
	add(decision: AiDecision): void {
		this.lines.push(decision)
		if (this.lines.length > this.limit) this.lines.splice(0, this.lines.length - this.limit)
	}

	/** What it decided, oldest first */
	list(): readonly AiDecision[] {
		return this.lines
	}

	/** The last decision about a goal, or of a kind */
	last(about: { goal?: string; kind?: string }): AiDecision | undefined {
		for (let i = this.lines.length - 1; i >= 0; i--) {
			const line = this.lines[i]
			if ((about.goal === undefined || line.goal === about.goal) && (about.kind === undefined || line.kind === about.kind)) return line
		}
		return undefined
	}

	/** For a save: a copy */
	save(): AiDecision[] {
		return this.lines.map((line) => ({ ...line }))
	}

	/** Takes back what `save` gave: what is not a decision is passed over */
	restore(lines: unknown): void {
		this.lines = Array.isArray(lines)
			? lines.filter((line): line is AiDecision => !!line && typeof line.line === 'string' && typeof line.tick === 'number').slice(-this.limit)
			: []
	}
}

/** A number as the report writes it: two places */
const fixed = (x: number) => x.toFixed(2)

/** A goal's considerations in one line: "its time has come 1.00 · the wave is ready 0.50", what was not asked left out */
export function considerationsLine(goal: Pick<GoalReport, 'considerations'>): string {
	return goal.considerations
		.filter((each) => each.asked !== false)
		.map((each) => `${each.name} ${fixed(each.curved)}`)
		.join(' · ')
}

/**
 * The consideration that held a goal back most: the one with the least curved value of those asked (a score is their
 * product, so the least is what kept it low), and none for a goal with no considerations
 */
export function weakest(goal: GoalReport): GoalReport['considerations'][number] | undefined {
	let least: GoalReport['considerations'][number] | undefined
	for (const each of goal.considerations) if (each.asked !== false && (!least || each.curved < least.curved)) least = each
	return least
}

/** A raw value as a sentence writes it: a whole number as it is, the rest to two places */
const raw = (x: number) => (Number.isInteger(x) ? String(x) : fixed(x))

/**
 * A goal's row of the report as a sentence (`Brain.explain`): its score, what each question answered and how much that
 * mattered, whether it runs and with what, or why not. `seconds` turns a tick into seconds of the game
 *
 * @internal
 */
export function explainGoal(goal: GoalReport, seconds: (tick: number) => number, now: number): string {
	const asked = goal.considerations.filter((each) => each.asked !== false)
	const unasked = goal.considerations.length - asked.length
	const questions = asked.length
		? `: ${asked.map((each) => `${each.name} is ${raw(each.value)} (${fixed(each.curved)})`).join(', ')}${unasked ? `; ${unasked} more not asked, the goal vetoed already` : ''}`
		: ''
	const score = `${goal.id} scores ${fixed(goal.score)}${questions}.`
	if (goal.picked && goal.held) {
		const left = Math.max(0, Math.round(seconds(goal.held.until) - now))
		const since = Math.max(0, Math.round(now - seconds(goal.held.since)))
		const units = goal.held.units === 1 ? '1 unit' : `${goal.held.units} units`
		return `${score} It runs with ${units} (strength ${Math.round(goal.held.strength)}), for ${since} s now${left ? `, committed for ${left} s more` : ''}${goal.urgent ? ', urgent' : ''}.`
	}
	if (goal.picked) return `${score} It runs.`
	if (goal.why) return `${score} It does not run: ${goal.why}.`
	const limit = weakest(goal)
	if (goal.score <= 0 && limit) return `${score} It does not run: ${limit.name} vetoes it.`
	return `${score} It does not run: it scores too little${limit ? `, held back most by ${limit.name}` : ''}.`
}
