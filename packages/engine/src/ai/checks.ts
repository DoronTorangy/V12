import type { PlayerId } from '#engine/entity'
import type { Vec2 } from '#engine/math'
import { isCommand, type PlayerCommand } from '#engine/session/protocol'
import type { Brain, BrainWatcher } from './brain'

/*
 * What must always hold of a computer player, checked after every think (AI plan, E3). A brain can play badly and
 * still be right; these are the things that, broken, make it wrong in a way no single game shows until much later: a
 * unit told two things at once, gold spent twice, a `NaN` that quietly picks a goal, a command about something it
 * could not see, an order sent again and again to a unit already carrying it out, a builder or a squad that never
 * finishes. Each is one rule below, named, with the failure it catches:
 *
 * | Invariant  | What must hold                                                                       | Catches                                    |
 * | ---------- | ------------------------------------------------------------------------------------ | ------------------------------------------ |
 * | `squads`   | A unit is in at most one squad, and held by at most one goal, rule or module         | Two orders a think, lost units             |
 * | `purse`    | What the think spent, with what builders on their way will pay, is what it had       | Spending twice, a plan that waits for ever |
 * | `finite`   | Every score, consideration, strength and odds is a finite number                     | `NaN` picking a goal silently              |
 * | `commands` | Every command names entities and points its picture of the game has                  | A fog leak, a stale target                 |
 * | `churn`    | An order is not sent again to a unit still carrying the same one out                 | Units that stop and start                  |
 * | `ends`     | A builder, a squad's task, a hold of money and a stuck want each end in time         | Builders, squads and plans stuck           |
 *
 * The seventh, that a game saved and loaded makes the same decisions from then on, needs two worlds: it is
 * `checkComputerSave` in `@v12-engine/engine/testing`. Nothing here decides anything or touches the world: the checks
 * read the brain's picture of the game and what it sent, through `Brain.watch`. They are on in a test that asks
 * (`watchComputer`, `checkBrain`), and in every brain while the engine's own checks are (`debugChecks.ai`).
 */

/**
 * The name of a rule every computer player keeps (`checkBrain`): see the table in `ai/checks.ts`
 *
 * @beta
 */
export type AiInvariant = 'squads' | 'purse' | 'finite' | 'commands' | 'churn' | 'ends'

/**
 * Every invariant, in the order they are checked
 *
 * @beta
 */
export const AI_INVARIANTS: readonly AiInvariant[] = ['squads', 'purse', 'finite', 'commands', 'churn', 'ends']

/**
 * A rule a computer player broke, at a think: which, whose, when, and what exactly, in words
 *
 * @beta
 */
export interface AiViolation {
	/** Which rule was broken */
	invariant: AiInvariant
	/** The computer player whose think broke the rule */
	player: PlayerId
	/** The tick of the think's picture of the game */
	tick: number
	/** What exactly went wrong, in words */
	message: string
}

/**
 * Seconds a thing may go on before the `ends` invariant says it is stuck (`AiCheckOptions.limits`)
 *
 * @beta
 */
export interface AiEndLimits {
	/** A worker on its way to build, not yet begun: 120 when left out (the build plan gives up on a site after 60) */
	builder?: number
	/** A squad's task in one phase (going, gathering, fighting): 300 when left out. A squad holding a place or going with a unit never times out */
	task?: number
	/** Money held under one name, think after think: 600 when left out */
	reservation?: number
	/**
	 * A want of the build plan that cannot be got to (a requirement out of reach), or one that does not stand finding no
	 * spot or builder: 600 when left out. A standing want waiting for room is no fault
	 */
	want?: number
}

/**
 * How a brain is checked (`checkBrain`, `watchComputer`)
 *
 * @beta
 */
export interface AiCheckOptions {
	/** The invariants to check: all of them when left out */
	invariants?: readonly AiInvariant[]
	/** How long a thing may go on before it counts as stuck (`ends`) */
	limits?: AiEndLimits
	/** Told of each broken rule as it is found. Where none is given, `checkBrain` throws at the first */
	onViolation?: (violation: AiViolation) => void
}

/** Seconds within which an order sent again for the same thing is churn: what `AiStats.churn` counts by too */
export const CHURN_WINDOW = 5

const LIMITS: Required<AiEndLimits> = { builder: 120, task: 300, reservation: 600, want: 600 }

/**
 * What an order to a unit is for, as a key: its kind, its target, its place to the cell. Two orders with the same key
 * are the same order. None for a command that is not an order to units (a train, a ping, a game's own)
 */
export function orderKey(command: PlayerCommand): string | undefined {
	if (isCommand(command, 'order')) {
		const { type, target, point } = command.order
		return `${type}:${target ?? ''}:${point ? `${Math.round(point.x)},${Math.round(point.z)}` : ''}`
	}
	if (isCommand(command, 'attack') && command.point)
		return `attack:${command.target ?? ''}:${Math.round(command.point.x)},${Math.round(command.point.z)}`
	return undefined
}

/** The kind of order a unit carries out for a command: an attack on a target, an attack-move, or the order's own */
function kindOf(command: PlayerCommand): string | undefined {
	if (isCommand(command, 'attack')) return command.target === undefined ? 'attackMove' : 'attack'
	return isCommand(command, 'order') ? command.order.type : undefined
}

/** Fields of the engine's commands that name an entity of the sender's own, one or a list (a hero apart: a dead one is in the player's list of heroes, not on the ground) */
const OWN_ONE = ['building', 'entity'] as const
const OWN_LIST = ['entities', 'buildings'] as const
/** Fields that name any entity the sender knows of: a target, a shop */
const KNOWN = ['target', 'shop'] as const

/**
 * Checks a brain against the invariants after each of its thinks, through what it is watched by (`Brain.watch`): what
 * `checkBrain` makes, and keeps the broken rules in `violations`
 *
 * @beta
 */
export class BrainChecks implements BrainWatcher {
	/** Every rule found broken, in the order found */
	readonly violations: AiViolation[] = []
	private readonly invariants: ReadonlySet<AiInvariant>
	private readonly limits: Required<AiEndLimits>
	/** What it sent since its last think ended */
	private commands: PlayerCommand[] = []
	/** The last order each unit was sent, with the tick of the think */
	private readonly orders = new Map<number, { key: string; tick: number }>()
	/** Since when each thing that has to end has been going on, by a key of what it is */
	private readonly since = new Map<string, number>()
	/** What was said stuck already: once a time it is stuck, not every think after */
	private readonly said = new Set<string>()

	constructor(
		/** The brain the checks watch */
		readonly brain: Brain,
		private readonly options: AiCheckOptions = {}
	) {
		this.invariants = new Set(options.invariants ?? AI_INVARIANTS)
		this.limits = { ...LIMITS, ...options.limits }
	}

	/** Records a command the brain sent in this think, for the checks of `commands` and `churn` at the end of it */
	sent(command: PlayerCommand): void {
		this.commands.push(command)
	}

	/** Ends a think: runs the checks that are on over what was sent and returns nothing; found violations are kept */
	thought(): void {
		const sent = this.commands
		this.commands = []
		const found: AiViolation[] = []
		const say = (invariant: AiInvariant, message: string) => found.push({ invariant, player: this.brain.playerId, tick: this.brain.tick, message })
		if (this.invariants.has('squads')) this.squads(say)
		if (this.invariants.has('purse')) this.purse(say)
		if (this.invariants.has('finite')) this.finite(say)
		if (this.invariants.has('commands')) for (const command of sent) this.command(command, say)
		if (this.invariants.has('churn')) this.churn(sent, say)
		if (this.invariants.has('ends')) this.ends(say)
		for (const violation of found) {
			this.violations.push(violation)
			if (this.options.onViolation) this.options.onViolation(violation)
			else throw new Error(`The computer player ${violation.player} broke "${violation.invariant}" at tick ${violation.tick}: ${violation.message}`)
		}
	}

	/** A unit in at most one squad and one hold: two would give it two orders a think */
	private squads(say: (invariant: AiInvariant, message: string) => void): void {
		const { squads, goals } = this.brain
		const inSquad = new Map<number, string>()
		for (const squad of squads.all())
			for (const id of squad.data.units) {
				const other = inSquad.get(id)
				if (other !== undefined) say('squads', `unit ${id} is in the squads ${other} and ${squad.name}`)
				else inSquad.set(id, squad.name)
			}
		const holder = new Map<number, string>()
		const holds = goals.all()
		for (const id in holds)
			for (const unit of holds[id].units) {
				const other = holder.get(unit)
				if (other !== undefined) say('squads', `unit ${unit} is held by ${other} and ${id}`)
				else holder.set(unit, id)
			}
	}

	/** What the think spent and what its builders will pay never more than what it had: else the same gold went twice */
	private purse(say: (invariant: AiInvariant, message: string) => void): void {
		const { purse, view } = this.brain
		const had = view.me.resources
		for (const kind of new Set([...Object.keys(purse.spent), ...Object.keys(purse.promised)])) {
			const owed = (purse.spent[kind] ?? 0) + (purse.promised[kind] ?? 0)
			if (owed > (had[kind] ?? 0))
				say('purse', `it spent ${purse.spent[kind] ?? 0} ${kind} and its builders will pay ${purse.promised[kind] ?? 0}, of ${had[kind] ?? 0}`)
		}
	}

	/** Every number a decision is made of is a number: a `NaN` compares false with everything and picks silently */
	private finite(say: (invariant: AiInvariant, message: string) => void): void {
		const { goals, squads, view } = this.brain
		for (const goal of goals.report()) {
			if (!Number.isFinite(goal.score)) say('finite', `the goal ${goal.id} scores ${goal.score}`)
			for (const each of goal.considerations)
				if (!Number.isFinite(each.value) || !Number.isFinite(each.curved))
					say('finite', `the goal ${goal.id}'s ${each.name} is ${each.value} (${each.curved} curved)`)
		}
		for (const squad of squads.all()) {
			const strength = squad.strength()
			if (!Number.isFinite(strength)) say('finite', `the squad ${squad.name} is ${strength} strong`)
		}
		const odds = view.strength.odds(view.mine.fighters(), view.enemies)
		if (!Number.isFinite(odds)) say('finite', `its odds against what it sees are ${odds}`)
	}

	/** A command about what its picture of the game has: its own units by theirs, anyone else's as seen, places on the map */
	private command(command: PlayerCommand, say: (invariant: AiInvariant, message: string) => void): void {
		const { view, session } = this.brain
		const fields = command as unknown as Record<string, unknown>
		const what = `its ${command.type} command`
		const own = (id: unknown, field: string) => {
			if (typeof id !== 'number') return
			if (!view.byId(id)) say('commands', `${what} names ${field} ${id}, which it does not see`)
			else if (!view.mine.has(id)) say('commands', `${what} names ${field} ${id}, which is not its own`)
		}
		const known = (id: unknown, field: string) => {
			if (typeof id === 'number' && !view.byId(id)) say('commands', `${what} names a ${field} ${id} it does not see`)
		}
		const place = (at: unknown, field: string) => {
			if (!at || typeof at !== 'object') return
			const { x, z } = at as Vec2
			const { width, depth } = session.terrain
			if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0 || x > width || z > depth)
				say('commands', `${what} sends ${field} to (${x}, ${z}), off the map`)
		}
		for (const field of OWN_ONE) own(fields[field], field)
		if (typeof fields.hero === 'number' && !view.me.heroes.some((hero) => hero.id === fields.hero)) own(fields.hero, 'hero')
		for (const field of OWN_LIST) if (Array.isArray(fields[field])) for (const id of fields[field] as unknown[]) own(id, 'unit')
		for (const field of KNOWN) known(fields[field], field)
		place(fields.point, 'its point')
		const order = fields.order as Record<string, unknown> | undefined
		if (order && typeof order === 'object') {
			known(order.target, 'target')
			place(order.point, `its ${String(order.type)}`)
		}
	}

	/** No order sent again for the same thing to a unit still at it: a unit told the same every think stops and starts */
	private churn(sent: readonly PlayerCommand[], say: (invariant: AiInvariant, message: string) => void): void {
		const { view, tick, session } = this.brain
		const window = CHURN_WINDOW * session.tickRate
		for (const command of sent) {
			const key = orderKey(command)
			if (key === undefined || (command as { queue?: boolean }).queue) continue
			for (const id of (command as { entities: readonly number[] }).entities) {
				const last = this.orders.get(id)
				// still at it: carrying out an order of that kind. One that stands idle lost it (its target fell, its path
				// ended), one doing something else was taken off it: telling it again is right
				const busy = view.byId(id)?.own?.order === kindOf(command)
				if (last && last.key === key && tick - last.tick <= window && busy)
					say('churn', `unit ${id} was sent ${key} again ${((tick - last.tick) / session.tickRate).toFixed(1)} s after, still at it`)
				this.orders.set(id, { key, tick })
			}
		}
		for (const [id, last] of this.orders) if (tick - last.tick > window) this.orders.delete(id)
	}

	/** Builders, tasks, holds of money and blocked wants each end in time */
	private ends(say: (invariant: AiInvariant, message: string) => void): void {
		const { view, squads, purse, plans, tick, session } = this.brain
		const going = new Map<string, { limit: number; what: string; from?: number }>()
		for (const unit of view.mine)
			if (unit.own?.build)
				going.set(`builder:${unit.id}:${unit.own.build}`, {
					limit: this.limits.builder,
					what: `worker ${unit.id} on its way to build a ${unit.own.build}`
				})
		for (const squad of squads.all()) {
			const task = squad.data.task
			// holding a place, or going with a unit (it follows as long as the unit lives): standing duties, never stuck; and
			// a task that says it is one (`TaskDef.standing`)
			if (
				!task ||
				task.done !== undefined ||
				task.phase === 'holding' ||
				task.kind === 'hold' ||
				(task.kind === 'escort' && task.phase === 'going') ||
				squads.taskDef(task.kind)?.standing
			)
				continue
			// the same units on the same task in the same phase: a squad whose units come and go (those fleeing) starts again
			going.set(`task:${squad.name}:${task.kind}:${task.since}:${task.phase}:${squad.data.units.join(',')}`, {
				limit: this.limits.task,
				what: `the squad ${squad.name} ${task.phase} on its ${task.kind}`,
				from: task.phaseSince
			})
		}
		for (const id in purse.holdings()) going.set(`hold:${id}`, { limit: this.limits.reservation, what: `money held for ${id}` })
		// a want that cannot be got to (its tech out of reach), or one that does not stand and finds no spot or builder: a
		// standing want (`keep`) waits for room as long as it takes, which is no fault
		for (const want of plans.build.report().wants) {
			const stuck = want.status.startsWith('blocked') || (!want.keep && /^no (spot|builder)/.test(want.status))
			if (stuck) going.set(`want:${want.id}:${want.status}`, { limit: this.limits.want, what: `the want ${want.id} (${want.status})` })
		}
		for (const key of [...this.since.keys()]) if (!going.has(key)) this.since.delete(key)
		for (const key of [...this.said]) if (!going.has(key)) this.said.delete(key)
		for (const [key, { limit, what, from }] of going) {
			if (!this.since.has(key)) this.since.set(key, from ?? tick)
			const seconds = (tick - this.since.get(key)!) / session.tickRate
			if (seconds > limit && !this.said.has(key)) {
				this.said.add(key)
				say('ends', `${what} for ${Math.round(seconds)} s, past ${limit}`)
			}
		}
	}
}

/**
 * Checks a brain against the invariants after each of its thinks from now on: throws at the first broken rule, or tells
 * `onViolation` of each. Returns the checks (their `violations`) and the way to stop: what `watchComputer` does for a
 * seat, and every brain does by itself while `debugChecks.ai` is on
 *
 *     const checks = checkBrain(brain, { onViolation: (each) => found.push(each) })
 *
 * @beta
 */
export function checkBrain(brain: Brain, options: AiCheckOptions = {}): { checks: BrainChecks; stop: () => void } {
	const checks = new BrainChecks(brain, options)
	return { checks, stop: brain.watch(checks) }
}
