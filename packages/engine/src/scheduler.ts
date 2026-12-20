import type { System, SystemPhase } from './registry'
import type { World } from './world'

/**
 * The parts of a tick, in the order they run. The player commands of the tick have been applied before any of them.
 * - `commands`: first, for what reacts to the commands, or adds some of its own
 * - `decide`: units choose and carry out what they do: abilities, orders
 * - `move`: everything that moves, moves
 * - `resolve`: what follows from where things ended up: attacks land, buildings go up, units are trained
 * - `cleanup`: bookkeeping once everything happened: what runs out, what each team sees, who won
 *
 * @beta
 */
export const PHASES: readonly SystemPhase[] = ['commands', 'decide', 'move', 'resolve', 'cleanup']

/** Where a system without a phase runs: after everything, like the systems of game modules always did */
const DEFAULT_PHASE: SystemPhase = 'cleanup'

/** How much of each new tick goes into the averaged time of a system. Small: the panel shows a steady number */
const SMOOTHING = 0.02

/**
 * What the scheduler measured of a system: milliseconds per tick, averaged, with the ticks it does not run counted as nothing
 *
 * @beta
 */
export interface SystemTiming {
	/** The system's name */
	name: string
	/** The phase the system runs in */
	phase: SystemPhase
	/** Averaged milliseconds the system takes per tick */
	ms: number
}

/**
 * Runs the systems of a world in their order, each as often as it asks. The order is worked out whenever a system
 * is added or taken out: by phase first, then by what each says it comes `before` or `after`, then in the order
 * they were added. Measures each one while `profiling` is on, for the stats panel.
 *
 * @beta
 */
export class Scheduler {
	private readonly added: System[] = []
	private ordered: System[] = []
	private readonly timings = new Map<string, number>()
	/** Whether to time each system. Costs two clock readings per system per tick, so it is off unless someone looks */
	profiling = false

	constructor(systems: System[]) {
		for (const system of systems) {
			this.check(system)
			this.added.push(system)
		}
		this.ordered = order(this.added).filter((system) => !this.off.has(system.name))
	}

	/** The systems, in the order they run */
	get systems(): readonly System[] {
		return this.ordered
	}

	/** Adds a system to a world that is already running, like a computer player */
	add(system: System): void {
		this.check(system)
		this.added.push(system)
		this.ordered = order(this.added).filter((system) => !this.off.has(system.name))
	}

	/** Takes a system out by name. False when there is none of that name */
	remove(name: string): boolean {
		const index = this.added.findIndex((system) => system.name === name)
		if (index < 0) return false
		this.added.splice(index, 1)
		this.ordered = order(this.added).filter((system) => !this.off.has(system.name))
		this.timings.delete(name)
		return true
	}

	/** Runs one tick of every system that is due. Each is given the time since it last ran */
	run(world: World): void {
		const { tick, dt } = world
		for (const system of this.ordered) {
			const every = system.every ?? 1
			const due = every === 1 || tick % every === (system.offset ?? 0) % every
			if (!this.profiling) {
				if (due) this.update(system, world, dt * every)
				continue
			}
			const start = performance.now()
			if (due) this.update(system, world, dt * every)
			const took = due ? performance.now() - start : 0
			const before = this.timings.get(system.name)
			this.timings.set(system.name, before === undefined ? took : before + (took - before) * SMOOTHING)
		}
	}

	/** Runs a system. One that throws comes to what the world says of errors (`World.caught`): switched off, where it says so */
	private update(system: System, world: World, dt: number): void {
		try {
			system.update?.(world, dt)
			if (system.each) runEach(system, world, dt)
		} catch (error) {
			world.caught(error, { kind: 'system', id: system.name })
			this.disable(system.name)
		}
	}

	private readonly off = new Set<string>()

	/** Switches a system off: it no longer runs, and stays off when others are added */
	disable(name: string): void {
		this.off.add(name)
		this.ordered = this.ordered.filter((system) => system.name !== name)
	}

	/** What each system takes, in the order they run. Empty until `profiling` has been on for a while */
	timing(): SystemTiming[] {
		return this.ordered.flatMap((system) => {
			const ms = this.timings.get(system.name)
			return ms === undefined ? [] : [{ name: system.name, phase: system.phase ?? DEFAULT_PHASE, ms }]
		})
	}

	private check(system: System): void {
		if (this.added.some((other) => other.name === system.name)) throw new Error(`There is a system called "${system.name}" already`)
		if (!system.update && !system.each) throw new Error(`System "${system.name}" has neither update nor each: nothing to run`)
		if (system.every !== undefined && (!Number.isInteger(system.every) || system.every < 1))
			throw new Error(`System "${system.name}" runs every ${system.every} ticks: that has to be a whole number, 1 or more`)
	}
}

/** Runs a system's `each` over what it says (`System.over`): the units, what has a component in the order of its id, or a test's */
function runEach(system: System, world: World, dt: number): void {
	const each = system.each!
	const { over } = system
	if (over === undefined || over === 'units') {
		for (const entity of world.units.values()) each.call(system, world, entity, dt)
	} else if (typeof over === 'function') {
		for (const entity of world.units.values()) if (over(entity, world)) each.call(system, world, entity, dt)
	} else {
		for (const entity of world.index.ordered(over)) each.call(system, world, entity, dt)
	}
}

/** What `order` sorts: a system, or anything else that runs in turn and says what it comes before and after (a brain's modules) */
export interface Ordered {
	name: string
	phase?: SystemPhase
	before?: string[]
	after?: string[]
}

/**
 * Sorts systems by phase, then by `before` and `after`, keeping the order they were given in where nothing says
 * otherwise. Names that are not among them are passed over: what they named may have been left out of the game.
 * The modules of a computer player's brain are put in their order by it too (`ai/brain.ts`)
 */
export function order<T extends Ordered>(systems: T[]): T[] {
	const phaseOf = (system: T) => PHASES.indexOf(system.phase ?? DEFAULT_PHASE)
	const byName = new Map(systems.map((system) => [system.name, system]))
	// for each system, the ones that have to run before it
	const needs = new Map<T, Set<T>>(systems.map((system) => [system, new Set()]))
	const rule = (first: T, then: T) => {
		if (phaseOf(first) > phaseOf(then))
			throw new Error(`System "${first.name}" cannot run before "${then.name}": it is in a later phase (${first.phase ?? DEFAULT_PHASE})`)
		needs.get(then)!.add(first)
	}
	for (const system of systems) {
		for (const name of system.before ?? []) if (byName.has(name)) rule(system, byName.get(name)!)
		for (const name of system.after ?? []) if (byName.has(name)) rule(byName.get(name)!, system)
	}

	const result: T[] = []
	const done = new Set<T>()
	// phase by phase, the first system in the given order that has nothing left to wait for
	const waiting = [...systems].sort((a, b) => phaseOf(a) - phaseOf(b))
	while (waiting.length) {
		const index = waiting.findIndex((system) => [...needs.get(system)!].every((first) => done.has(first)))
		if (index < 0) throw new Error(`Systems wait for each other in a circle: ${waiting.map((system) => system.name).join(', ')}`)
		const [next] = waiting.splice(index, 1)
		done.add(next)
		result.push(next)
	}
	return result
}
