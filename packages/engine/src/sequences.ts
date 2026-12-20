import { defineComponent } from './components'
import { assertPlainData } from './debug'
import { type EventKey, type ListenerDef, defineListener } from './events'
import type { System } from './registry'
import { defineTimer, type TimerDef } from './timers'
import type { World } from './world'

/** An event a step can wait for: one of the engine's by name, or a game's own */
type AnyEvent = EventKey<any>

/** Doing something: runs, and the sequence goes on to the next step at once. `run` is the id of the sequence running it */
type Act<D> = (world: World, data: D, run: number) => void

/** Waiting a number of seconds */
interface Wait {
	kind: 'wait'
	seconds: number
}

/** Waiting for an event, and for what it says to pass a test when there is one */
interface WaitFor<D> {
	kind: 'waitFor'
	event: AnyEvent
	/**
	 * `run` is the id of the sequence waiting, as an `Act` has it. Not called `test`, as `WaitUntil`'s is: a step's type
	 * would be inferred from the other's then (`waitFor` in a sequence of data had its data typed `never`)
	 */
	passes?: (world: World, payload: any, data: D, run: number) => boolean
}

/** Waiting until something holds. Asked every tick, so keep it cheap */
interface WaitUntil<D> {
	kind: 'waitUntil'
	/** `run` is the id of the sequence waiting, as an `Act` has it */
	test: (world: World, data: D, run: number) => boolean
}

/**
 * One step of a sequence
 *
 * @beta
 */
export type Step<D> = Act<D> | Wait | WaitFor<D> | WaitUntil<D>

/**
 * Waits `seconds` before the next step
 *
 * @public
 */
export const wait = (seconds: number): Wait => ({ kind: 'wait', seconds })

/**
 * Waits for an event, the engine's (`'constructionFinished'`) or a game's own, and for `test` to pass on what it
 * says when there is one. Heard at the end of the tick, like listeners hear events
 *
 * @public
 */
export function waitFor<T, D = any>(event: EventKey<T>, test?: (world: World, payload: T, data: D, run: number) => boolean): WaitFor<D> {
	return { kind: 'waitFor', event, passes: test }
}

/**
 * Waits until `test` holds: asked at the end of every tick
 *
 * @beta
 */
export const waitUntil = <D = any>(test: (world: World, data: D, run: number) => boolean): WaitUntil<D> => ({ kind: 'waitUntil', test })

/**
 * What a mission or a cutscene is mostly made of: do this, wait two seconds, then that, then wait until the gate
 * holds five invaders. Made with `defineSequence` and given in `Rules.sequences`, so that a save finds the steps
 * by id: what is kept in the world of a running sequence is which one, which step, and its data, never a function.
 * That is why it is not an `async` function: one of those cannot be saved halfway through
 *
 * @beta
 */
export interface SequenceDef<D = any> {
	/** Shared by every game, like other ids: give it a prefix of the game's (`'td.briefing'`) */
	readonly id: string
	/** The steps in order: functions, waits and wait-fors, run one after the other */
	readonly steps: readonly Step<D>[]
}

/**
 * Typed help: `defineSequence<{ hero: number }>({ id: 'td.briefing', steps: [(world) => ..., wait(3), waitFor(constructionFinished)] })`.
 * A helper that is several steps (`talk`, `cinematic(id, { wait })`) may be given as its list, spread or not
 *
 * @public
 */
export function defineSequence<D = undefined>(def: { id: string; steps: (Step<D> | readonly Step<D>[])[] }): SequenceDef<D> {
	return { id: def.id, steps: def.steps.flat() as Step<D>[] }
}

/** A sequence as it runs in the world. Plain data: it goes into a save */
interface Running {
	id: number
	sequence: string
	/** The step it is at: the one it waits on, while it waits */
	step: number
	data: unknown
	/** The timer it waits for, on a `wait` step */
	timer?: number
}

export const running = defineComponent<{ next: number; list: Running[] }>({ id: 'core.sequences', default: () => ({ next: 1, list: [] }) })

/** The sequences running in the state of a save, by the id of their definition: what a game must still have to load it */
export const runningSequences = (state: Record<string, unknown>): string[] =>
	((state[running.id] as { list?: Running[] } | undefined)?.list ?? []).map((run) => run.sequence)

/** Takes a sequence that waited out its seconds on to its next step */
const resume = defineTimer<{ run: number }>({ id: 'core.sequenceResume', run: (world, { run }) => world.sequences.resume(run) })

/** The engine's timers, which every world has next to its game's */
export const coreTimers: TimerDef[] = [resume]

/**
 * The sequences of a world
 *
 * @beta
 */
export class Sequences {
	private readonly defs = new Map<string, SequenceDef>()

	constructor(
		private readonly world: World,
		defs: readonly SequenceDef[]
	) {
		for (const def of defs) {
			if (this.defs.has(def.id)) throw new Error(`Sequence "${def.id}" is there twice`)
			this.defs.set(def.id, def)
		}
	}

	/**
	 * Listeners for the events the sequences of a game wait for, one for each event: the world subscribes them with
	 * the game's own
	 */
	static listenersFor(defs: readonly SequenceDef[]): ListenerDef[] {
		const events = new Map<string, AnyEvent>()
		for (const def of defs) {
			for (const step of def.steps) {
				if (typeof step === 'function' || step.kind !== 'waitFor') continue
				events.set(step.event.id, step.event)
			}
		}
		return [...events].map(([id, event]) =>
			defineListener({ id: `core.sequences:${id}`, event, run: (world, payload) => world.sequences.heard(id, payload) })
		)
	}

	/** Starts a sequence: its first steps run at once, up to the first that waits. Returns its id, for `stop` */
	start<D>(sequence: SequenceDef<D>, ...data: D extends undefined ? [] : [D]): number {
		if (!this.defs.has(sequence.id))
			throw new Error(`Sequence "${sequence.id}" is not the game's: give it in Rules.sequences, so that a save can find it`)
		if (this.world.checks.events) assertPlainData(data[0], `Sequence "${sequence.id}"`)
		const state = this.state()
		const run: Running = { id: state.next++, sequence: sequence.id, step: 0, data: data[0] }
		state.list.push(run)
		this.advance(run)
		return run.id
	}

	/** Stops a sequence where it is. Whether it was running */
	stop(id: number): boolean {
		const { list } = this.state()
		const index = list.findIndex((run) => run.id === id)
		if (index < 0) return false
		const [run] = list.splice(index, 1)
		if (run.timer !== undefined) this.world.timers.cancel(run.timer)
		return true
	}

	/** Whether a sequence is still running */
	running(id: number): boolean {
		return this.state().list.some((run) => run.id === id)
	}

	/** Cuts the `wait` a sequence is on short, and takes it on at once: a line of dialog skipped. Whether it was waiting */
	hurry(id: number): boolean {
		const run = this.state().list.find((candidate) => candidate.id === id)
		if (run?.timer === undefined) return false
		this.world.timers.cancel(run.timer)
		this.resume(id)
		return true
	}

	/** Takes a sequence whose `wait` is over on. For the engine's timer */
	resume(id: number): void {
		const run = this.state().list.find((candidate) => candidate.id === id)
		if (!run) return
		run.timer = undefined
		run.step++
		this.advance(run)
	}

	/** An event that sequences may wait for went off. For the engine's listeners */
	heard(event: string, payload: unknown): void {
		for (const run of [...this.state().list]) {
			const step = this.stepOf(run)
			if (typeof step === 'function' || step?.kind !== 'waitFor') continue
			if (step.event.id !== event) continue
			if (step.passes && !step.passes(this.world, payload, run.data, run.id)) continue
			run.step++
			this.advance(run)
		}
	}

	/** Asks the sequences waiting until something holds whether it does. The `sequences` system does, every tick */
	update(): void {
		for (const run of [...this.state().list]) {
			const step = this.stepOf(run)
			if (typeof step === 'function' || step?.kind !== 'waitUntil' || !step.test(this.world, run.data, run.id)) continue
			run.step++
			this.advance(run)
		}
	}

	/** Runs the steps from where the sequence is, up to the next one that waits, or the end */
	private advance(run: Running): void {
		const def = this.defOf(run)
		while (run.step < def.steps.length) {
			if (!this.running(run.id)) return
			const step = def.steps[run.step]
			if (typeof step === 'function') {
				step(this.world, run.data, run.id)
				run.step++
				continue
			}
			if (step.kind === 'wait') {
				run.timer = this.world.timers.after(step.seconds, resume, { run: run.id })
				return
			}
			if (step.kind === 'waitUntil' && step.test(this.world, run.data, run.id)) {
				run.step++
				continue
			}
			// waiting: for an event, or until something holds
			return
		}
		this.stop(run.id)
	}

	private stepOf(run: Running): Step<unknown> | undefined {
		return this.defOf(run).steps[run.step]
	}

	private defOf(run: Running): SequenceDef {
		const def = this.defs.get(run.sequence)
		if (!def) throw new Error(`Sequence "${run.sequence}" is running, and the game has no such sequence: give it in Rules.sequences`)
		return def
	}

	private state() {
		return this.world.state(running)
	}
}

/** Asks the sequences that wait until something holds, at the end of every tick */
export const sequenceSystem: System = {
	name: 'sequences',
	phase: 'cleanup',
	update(world) {
		world.sequences.update()
	}
}
