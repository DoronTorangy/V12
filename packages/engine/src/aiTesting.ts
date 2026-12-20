/**
 * Testing a computer player (AI plan, E3): what a game's tests of its brains are written with, in
 * `@v12-engine/engine/testing` beside `testWorld` and `run`. A brain is tested as it plays, through the world it sits in:
 *
 *     const world = await testWorld(myGame)
 *     world.computers.seat(ENEMY, { enemyBases: [home], brain: myBrain })
 *     const watch = watchComputer(world, ENEMY)        // its invariants, every think
 *     run(world, 120)
 *     expectDecision(thinkOnce(world, ENEMY), 'ai.attack')
 *     watch.assert()                                     // no rule broken
 *
 * `thinkOnce` has a seated brain think now and gives its report; `expectDecision` says a goal runs, or why not in
 * words; `watchComputer` checks the invariants of `ai/checks.ts` after every think (a unit in one squad, gold spent
 * once, finite numbers, commands about what it sees, no churn, nothing stuck) and keeps what it decided; `fairPlay` is
 * the one about seeing; `recordDecisions` keeps every computer's decisions for a replay's side file; `checkComputerSave`
 * is the seventh invariant: a game saved and loaded decides the same from then on. These take the world, which a test
 * may: the brains under test never do.
 */
import { type AiCheckOptions, type AiViolation, checkBrain } from './ai/checks'
import { Brain } from './ai/brain'
import type { GoalReport } from './ai/goals'
import { type AiDecision, type AiReport, explainGoal } from './ai/report'
import type { PlayerId } from './entity'
import { type Rules, loadWorld } from './game'
import { decodeSave, encodeSave, saveWorld } from './save'
import { LocalSession } from './session/local'
import type { PlayerCommand, Snapshot } from './session/protocol'
import type { World } from './world'

/**
 * The brain that plays a player, where one is seated (`world.computers.seat`): none where nobody is, or where what is
 * seated is not a brain (`defineComputer`)
 *
 * @beta
 */
export function brainOf(world: World, player: PlayerId): Brain | undefined {
	const computer = world.computers.get(player)?.computer
	return computer instanceof Brain ? computer : undefined
}

/** The brain at a player, or an error that says what is seated there instead */
function seated(world: World, player: PlayerId): Brain {
	const brain = brainOf(world, player)
	if (brain) return brain
	const system = world.computers.get(player)
	throw new Error(
		system ? `The computer player at ${player} is not a brain (defineBrain): it has no report` : `No computer player is seated at ${player}`
	)
}

/**
 * Has the brain at a player think now, all of it (a think its budget slices over ticks is run to its end), over a new
 * picture of the game, and gives its report: what a test reads after setting a scene. Its commands land at the next
 * tick, as a think's do. A think the seat would have had is not skipped: this one is beside them
 *
 * @beta
 */
export function thinkOnce(world: World, player: PlayerId): AiReport {
	const brain = seated(world, player)
	do brain.think()
	while (brain.busy)
	return brain.report()
}

/**
 * Says that a goal runs, as of a report (`thinkOnce`, `Brain.report`): it is picked and holds what it claimed. Throws
 * where it does not, with its row in words (`Brain.explain`): what each consideration answered and what kept it out.
 * Gives the goal's row. With `picked: false`, says it does not run
 *
 *     expectDecision(thinkOnce(world, ENEMY), 'ai.defend')
 *
 * @beta
 */
export function expectDecision(report: AiReport, goal: string, options: { picked?: boolean } = {}): GoalReport {
	const wanted = options.picked ?? true
	const row = report.goals.find((each) => each.id === goal)
	if (!row)
		throw new Error(`The brain ${report.brain} has no goal "${goal}": its goals are ${report.goals.map((each) => each.id).join(', ') || 'none'}`)
	if (row.picked === wanted) return row
	const seconds = (tick: number) => tick / report.tickRate
	throw new Error(
		`Expected ${goal} ${wanted ? 'to run' : 'not to run'} at ${report.time.toFixed(1)} s, and it ${wanted ? 'does not' : 'does'}. ${explainGoal(row, seconds, report.time)}${
			report.goal && report.goal !== goal ? ` The best goal is ${report.goal}.` : ''
		}`
	)
}

/**
 * A computer player followed over a run (`watchComputer`): the rules it broke, what it decided and sent, and, where
 * asked, what an observer saw at each of its thinks
 *
 * @beta
 */
export interface ComputerWatch {
	/** The brain watched */
	readonly brain: Brain
	/** Every invariant it broke, in the order found (`ai/checks.ts`) */
	readonly violations: readonly AiViolation[]
	/** What it decided while watched, oldest first: every line, not only the last fifty its log keeps */
	readonly decisions: readonly AiDecision[]
	/** Its thinks while watched */
	readonly thinks: number
	/** Commands it sent while watched */
	readonly commands: number
	/** Throws, listing them, where it broke any rule */
	assert(): void
	/** Stops watching */
	stop(): void
}

/**
 * How a computer player is watched (`watchComputer`): which invariants and how long things may go on (`AiCheckOptions`),
 * and what to be shown at each think
 *
 * @beta
 */
export interface WatchOptions extends AiCheckOptions {
	/**
	 * Shown, at the end of each of its thinks, the game as an observer sees it (everything, no fog) and the brain: for a
	 * look at what it does (a test that writes frames, a page that draws them). An observer's seat is made only when given
	 */
	observe?: (snapshot: Snapshot, brain: Brain) => void
	/** Each command as it sends it */
	sent?: (command: PlayerCommand, brain: Brain) => void
}

/**
 * Follows the brain at a player from now on: after every think, the invariants of `ai/checks.ts` (a unit in one squad
 * and one hold, gold spent once, finite numbers, commands about what it sees, no order sent again to a unit still at
 * it, builders, tasks, holds and wants that end), with what it decided and sent. A broken rule is kept, not thrown,
 * unless `onViolation` throws: `assert` at the end says them all
 *
 * @beta
 */
export function watchComputer(world: World, player: PlayerId, options: WatchOptions = {}): ComputerWatch {
	const brain = seated(world, player)
	const violations: AiViolation[] = []
	const decisions: AiDecision[] = []
	let thinks = 0
	let commands = 0
	const { stop: unchecked } = checkBrain(brain, {
		...options,
		onViolation: (violation) => {
			violations.push(violation)
			options.onViolation?.(violation)
		}
	})
	const observer = options.observe ? new LocalSession(world, player, { observer: true }) : undefined
	const unwatched = brain.watch({
		sent: (command) => {
			commands++
			options.sent?.(command, brain)
		},
		decided: (decision) => void decisions.push(decision),
		thought: () => {
			thinks++
			if (observer) options.observe!(observer.snapshot(), brain)
		}
	})
	return {
		brain,
		violations,
		decisions,
		get thinks() {
			return thinks
		},
		get commands() {
			return commands
		},
		assert() {
			if (!violations.length) return
			const lines = violations.slice(0, 20).map((each) => `  ${each.invariant} at tick ${each.tick}: ${each.message}`)
			const more = violations.length > 20 ? `\n  and ${violations.length - 20} more` : ''
			throw new Error(
				`The computer player at ${player} broke ${violations.length} rule${violations.length === 1 ? '' : 's'}:\n${lines.join('\n')}${more}`
			)
		},
		stop() {
			unchecked()
			unwatched()
			observer?.dispose()
		}
	}
}

/**
 * Whether a computer player played fair over a run (`fairPlay`): every command it sent named what its own snapshot
 * had, and how many the game refused
 *
 * @beta
 */
export interface FairPlay {
	/** Commands that named an entity it did not see, or a place off the map */
	readonly unfair: readonly AiViolation[]
	/** Commands the game refused while watched (a unit that could not do it, a place it could not build at) */
	readonly refused: number
	/** Throws where it sent any command about what it did not see */
	assert(): void
	/** Stops watching the brain; the violations found so far stay */
	stop(): void
}

/**
 * Follows the brain at a player from now on for fair play: that it never sends a command about an entity its snapshot
 * did not have (a fog leak: its seat's session would drop the command, so a game shows nothing; this says it), and
 * counts what the game refused
 *
 * @beta
 */
export function fairPlay(world: World, player: PlayerId): FairPlay {
	const watch = watchComputer(world, player, { invariants: ['commands'] })
	const brain = watch.brain
	const refusedBefore = brain.stats.refused
	return {
		get unfair() {
			return watch.violations
		},
		get refused() {
			return brain.stats.refused - refusedBefore
		},
		assert: () => watch.assert(),
		stop: () => watch.stop()
	}
}

/**
 * One thing a computer player decided, with whose: a line of a replay's side file (`recordDecisions`)
 *
 * @beta
 */
export interface RecordedDecision extends AiDecision {
	/** The player whose computer made the decision */
	player: PlayerId
	/** The brain's id */
	brain: string
}

/**
 * The decisions of every computer of a world, as they are made (`recordDecisions`): plain data, for a side file beside a
 * replay of commands, read back by whoever wonders why the computer did what the replay shows
 *
 * @beta
 */
export interface DecisionRecorder {
	/** Every decision so far, in the order made */
	readonly decisions: readonly RecordedDecision[]
	/** Stops recording; the decisions so far stay */
	stop(): void
}

/** How many recorders were made: each one's system a name of its own */
let recorders = 0

/**
 * Keeps the decisions of every brain seated at a world, from now on, those seated later included (looked for at each
 * tick, by a system of its own that keeps nothing in a save)
 *
 * @beta
 */
export function recordDecisions(world: World): DecisionRecorder {
	const decisions: RecordedDecision[] = []
	const watched = new Map<Brain, () => void>()
	const look = () => {
		for (const player of world.computers.list()) {
			const brain = brainOf(world, player)
			if (!brain || watched.has(brain)) continue
			watched.set(brain, brain.watch({ decided: (decision) => void decisions.push({ ...decision, player: brain.playerId, brain: brain.def.id }) }))
		}
	}
	look()
	const name = `core.ai.recordDecisions.${++recorders}`
	world.addSystem({ name, update: look })
	return {
		decisions,
		stop() {
			world.removeSystem(name)
			for (const unwatch of watched.values()) unwatch()
			watched.clear()
		}
	}
}

/**
 * Where a game saved and loaded first decided otherwise than the game it was saved from (`checkComputerSave`): the
 * decision each made at that place in their logs. `null` where they decided alike to the end
 *
 * @beta
 */
export interface DecisionsApart {
	/** How many decisions since the save they shared before this one */
	index: number
	/** The game that went on from the save */
	saved?: RecordedDecision
	/** The game loaded from it */
	loaded?: RecordedDecision
}

/**
 * The seventh invariant of a computer player: a game saved at tick `from` and loaded makes the same decisions from then
 * on as the game it was saved from, under the same commands. Makes the world with `make` (its computers seated, as a
 * game seats them), runs it to `from`, saves it as a file would keep it and loads that with `game`, then runs both to
 * `ticks` and compares what every computer decided. What lost rng, tasks or memory in a restore shows as
 *
 *     expect(await checkComputerSave(() => duel(), { from: 600, ticks: 2400, rules: melee })).toBeNull()
 *
 * @beta
 */
export async function checkComputerSave(
	make: () => World | Promise<World>,
	options: { from: number; ticks: number; rules: Rules }
): Promise<DecisionsApart | null> {
	const saved = await make()
	let loaded: World | undefined
	try {
		while (saved.tick < options.from) saved.step()
		loaded = await loadWorld(decodeSave(encodeSave(saveWorld(saved))), { rules: options.rules })
		const before = recordDecisions(saved)
		const after = recordDecisions(loaded)
		while (saved.tick < options.ticks) {
			saved.step()
			loaded.step()
		}
		before.stop()
		after.stop()
		const a = before.decisions
		const b = after.decisions
		for (let i = 0; i < Math.max(a.length, b.length); i++)
			if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) return { index: i, ...(a[i] && { saved: a[i] }), ...(b[i] && { loaded: b[i] }) }
		return null
	} finally {
		saved.dispose()
		loaded?.dispose()
	}
}
