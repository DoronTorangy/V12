/**
 * A kind of task a squad is on (design review B10): its definition (`TaskDef`, `defineTask`), typed by what it is given
 * (`TaskData`) and what it remembers (`TaskMemory`), and its state as the brain keeps it (`TaskState`). Apart from the
 * squads (`squads.ts`), so that the kit's tasks (`tasks/`) and a game's define theirs without loading the squads
 */
import type { Vec2 } from '#engine/math'
import type { Brain } from './brain'
import type { Squad } from './squads'

/**
 * How a task ended (`TaskState.done`): `arrived` where it was sent, `cleared` with nothing left to fight where it went,
 * `lost` its target (gone from sight: killed, or out of it), `retreated` home after a fight it was losing, `wiped`
 * with none of its units left; or a game's own word
 *
 * @beta
 */
export type TaskDone = 'arrived' | 'cleared' | 'lost' | 'retreated' | 'wiped' | (string & {})

/**
 * A task to give next (`then`): its kind (the kit's `attack`, a game's `defineTask` id) and what it is given
 *
 * @beta
 */
export interface TaskOrder {
	/** The kind of task: one of the kit's by its word or the id of a game's (`defineTask`) */
	kind: string
	/** What the task is given, beside its kind */
	data?: TaskData
}

/**
 * What any task may be given beside its own (`TaskState.data`): the task after it (`then`), and `regroup: false` for one
 * not stopped for its stragglers
 *
 * @beta
 */
export type TaskCommon = {
	then?: TaskOrder
	regroup?: boolean
}

/**
 * What a task is given, as plain data (`TaskState.data`): each task says its own shape (`defineTask<Data>`)
 *
 * @beta
 */
export type TaskData = Record<string, unknown>

/**
 * What a task remembers of its own, as plain data (`TaskState.memory`): each task says its own shape
 * (`defineTask<Data, Memory>`)
 *
 * @beta
 */
export type TaskMemory = Record<string, unknown>

/**
 * What a squad is doing, as plain data kept in the brain's memory: the kind of task, what it was given, where it is in
 * it (`phase`: `going`, `regrouping`, `fighting`, `gathering`, `holding`, the task's own words), since when, the last
 * order it sent, and how it ended
 *
 * @beta
 */
export interface TaskState<D extends object = TaskData, M extends object = TaskMemory> {
	/** The kind of task: the kit's (`attack`) or a game's (`defineTask`) */
	kind: string
	/** What it was given: a point (`at`), a target, a radius, what to do next (`then`). Plain data, of the task's shape */
	data: D & TaskCommon
	/** The tick it began at */
	since: number
	/** Where it is in it, in a word */
	phase: string
	/** The tick its phase began at */
	phaseSince: number
	/** The tick it last sent an order */
	sent?: number
	/** Where it last waited for its stragglers in vain: it does not stop for them again until it is well on from there */
	waited?: Vec2
	/** How it ended: none while it goes on */
	done?: TaskDone
	/** The tick it ended at */
	doneAt?: number
	/** What the task remembers of its own, plain data of the task's shape: the point of a scout's round it is at */
	memory: M
}

/**
 * A kind of task (`defineTask`): what it sends as it begins (`start`), what it looks at each think (`think`), and the
 * place it is about (`where`, for the squads module's regroup and reinforcements and for the report). The squads
 * module runs it with its own regroup, reinforce and retreat around it, but for what it `handles` itself
 *
 * @beta
 */
export interface TaskDef<D extends object = TaskData, M extends object = TaskMemory> {
	/** Unique among the brain's tasks: what a save names it by. The kit's are words (`attack`); a game's prefixed (`ctf.capture`) */
	id: string
	/**
	 * Sends what puts the squad on its way: called as the task is given, and again as the squad goes on after a regroup.
	 * Sets `state.phase`
	 */
	start(ai: Brain, squad: Squad, state: TaskState<D, M>): void
	/** Each think, after the squads module looked at the squad: watches how it goes, sends what was lost, `squad.finish(done)` when it is over */
	think(ai: Brain, squad: Squad, state: TaskState<D, M>): void
	/** Whether it is over, asked each think before `think`: how it ended, or nothing while it goes on */
	done?(ai: Brain, squad: Squad, state: TaskState<D, M>): TaskDone | undefined | false
	/** The place it is about: where reinforcements are sent, what the report shows. None for a task about no place */
	where?(ai: Brain, squad: Squad, state: TaskState<D, M>): Vec2 | undefined
	/** What the squads module leaves to it: a task that regroups in its own way, or retreats never */
	handles?: readonly ('retreat' | 'regroup' | 'reinforce')[]
	/**
	 * Whether it is a standing duty, going on as long as its squad has it (a hero walking a lane with its waves): never
	 * stuck, whatever its phase, for the `ends` invariant (`checkBrain`). No when left out
	 */
	standing?: boolean
	/**
	 * Whether a squad on it is in a fight it means to win, which the micro fights for (`ai.area(Micro)`): yes when left
	 * out. No for a task that goes somewhere, looks, stands, gathers or falls back (the kit's `move`, `scout`, `hold`,
	 * `gather`, `retreat`, and the micro's own `flee`)
	 */
	fighting?: boolean
}

/**
 * Defines a task: a kind of thing a squad can be told to do (`squad.task(def, data)`, its data typed by the task), the
 * kit's and a game's own. List a game's in the brain's `settings.squads.tasks`, so that a squad on it goes on after a
 * load
 *
 * @beta
 */
export function defineTask<D extends object = TaskData, M extends object = TaskMemory>(def: TaskDef<D, M>): TaskDef<D, M> {
	if (!def.id) throw new Error('A task needs an id')
	if (typeof def.start !== 'function' || typeof def.think !== 'function') throw new Error(`The task "${def.id}" needs a start and a think`)
	return def
}
