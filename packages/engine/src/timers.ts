import { defineComponent } from './components'
import { assertPlainData } from './debug'
import type { PlayerId } from './entity'
import { type Message, type MessageRef, toMessage } from './messages'
import type { System } from './registry'
import type { World } from './world'

/**
 * Something a game does after a while, or every so often: a wave coming, a spell wearing off, a line of dialog.
 * Made with `defineTimer` and given in `Rules.timers`, the way listeners are, so that a loaded save finds the
 * code by id: what is waiting in the world is data, which timer and with what, never a function
 *
 * @beta
 */
export interface TimerDef<T = any> {
	/** Shared by every game, like other ids: give it a prefix of the game's (`'td.waveComes'`) */
	readonly id: string
	/** What happens when the timer goes off: given the world, the data it was set with and which timer this is */
	run(world: World, data: T, timer: TimerInfo): void
}

/**
 * Typed help: `defineTimer<{ wave: number }>({ id: 'td.waveComes', run: (world, { wave }) => ... })`
 *
 * @public
 */
export function defineTimer<T = undefined>(def: { id: string; run: (world: World, data: T, timer: TimerInfo) => void }): TimerDef<T> {
	return def
}

/** A timer as it waits in the world. Plain data: it goes into a save */
interface Waiting {
	/** Unique in the world, for `cancel` and `left` */
	id: number
	timer: string
	data: unknown
	/** The tick it goes off at */
	at: number
	/** Ticks between two times, for one that repeats */
	every?: number
	/** How many times it still goes off, for one that repeats a number of times. Forever when left out */
	times?: number
}

/**
 * A timer as the debug tools show it: seconds until it goes off, and between two times
 *
 * @beta
 */
export interface WaitingTimer {
	/** The waiting timer's id in the world, for `cancel` and `left` */
	id: number
	/** The id of the `TimerDef` it runs */
	timer: string
	/** What it was set with, handed to the timer's `run` */
	data: unknown
	/** Seconds until it next goes off */
	left: number
	/** Seconds between two times, for one that repeats */
	every?: number
	/** How many more times it goes off, for one that repeats a number of times */
	times?: number
}

/**
 * How a timer repeats, and what it is given, for one whose handler takes something
 *
 * @beta
 */
export type EveryOptions<T> = { times?: number; first?: number } & (T extends undefined ? { data?: undefined } : { data: T })

/**
 * What a timer's handler is told about the time it went off
 *
 * @beta
 */
export interface TimerInfo {
	/** The id of the timer that went off, as `world.timers` gave it */
	id: number
	/** How many more times it goes off after this one: 0 for the last, undefined for one that repeats forever */
	left?: number
}

/**
 * A timer the rules show a player (`world.timers.show`): its words, and the tick it goes off at, for the screen to count
 * down to
 *
 * @beta
 */
export interface ShownTimer {
	/** The timer's id in the world */
	id: number
	/** The words shown for it */
	label: Message
	/** The tick it goes off at, which the screen counts down to */
	at: number
}

/** The timers each player is shown, by the id of each and its words: kept in the world, so that a save has them */
export const shownTimers = defineComponent<Record<number, { id: number; label: Message }[]>>({ id: 'core.shownTimers', default: () => ({}) })

/** The timers waiting in a world, kept in it so that a save has them */
export const waiting = defineComponent<{ next: number; list: Waiting[] }>({ id: 'core.timers', default: () => ({ next: 1, list: [] }) })

/** The timers waiting in the state of a save, by the id of their definition: what a game must still have to load it */
export const waitingTimers = (state: Record<string, unknown>): string[] =>
	((state[waiting.id] as { list?: Waiting[] } | undefined)?.list ?? []).map((due) => due.timer)

/** Whether `a` goes off before `b`: the one due first, then the one set first */
const before = (a: Waiting, b: Waiting): boolean => a.at < b.at || (a.at === b.at && a.id < b.id)

/** Moves the one at `index` up the heap to where nothing above it goes off later */
function rise(heap: Waiting[], index: number): void {
	const entry = heap[index]
	while (index > 0) {
		const parent = (index - 1) >> 1
		if (!before(entry, heap[parent])) break
		heap[index] = heap[parent]
		index = parent
	}
	heap[index] = entry
}

/** Moves the one at `index` down the heap to where nothing below it goes off sooner */
function sink(heap: Waiting[], index: number): void {
	const entry = heap[index]
	const size = heap.length
	for (;;) {
		let child = 2 * index + 1
		if (child >= size) break
		if (child + 1 < size && before(heap[child + 1], heap[child])) child++
		if (!before(heap[child], entry)) break
		heap[index] = heap[child]
		index = child
	}
	heap[index] = entry
}

/**
 * The timers of a world. Time is counted in ticks, which every machine counts the same, never with the clock:
 * a timer goes off at the start of the tick it is due, after the players' commands and before anything else, in the
 * order they are due and then the order they were set
 *
 * @beta
 */
export class Timers {
	private readonly defs = new Map<string, TimerDef>()
	/** Those waiting as a binary heap, the first due on top (`heap`), and the list it was made of */
	private due: Waiting[] = []
	private heapOf: Waiting[] | undefined

	constructor(
		private readonly world: World,
		defs: readonly TimerDef[]
	) {
		for (const def of defs) {
			if (this.defs.has(def.id)) throw new Error(`Timer "${def.id}" is there twice`)
			this.defs.set(def.id, def)
		}
	}

	/** Goes off once, `seconds` from now. Returns its id, for `cancel` and `left` */
	after<T>(seconds: number, timer: TimerDef<T>, ...data: T extends undefined ? [] : [T]): number {
		return this.add(timer, data[0], this.ticks(seconds))
	}

	/**
	 * Goes off every `seconds`: the first time `seconds` from now, or after `first` seconds; `times` times, or until
	 * cancelled. Returns its id
	 */
	every<T>(seconds: number, timer: TimerDef<T>, options: EveryOptions<T>): number {
		const every = Math.max(1, this.ticks(seconds))
		if (options.times !== undefined && options.times < 1) return 0
		return this.add(timer, options.data, options.first === undefined ? every : this.ticks(options.first), every, options.times)
	}

	/** Stops a timer from going off again. Whether it was still waiting */
	cancel(id: number): boolean {
		const state = this.state()
		const index = state.list.findIndex((entry) => entry.id === id)
		if (index < 0) return false
		const heap = this.heap(state)
		const [gone] = state.list.splice(index, 1)
		this.take(heap, heap.indexOf(gone))
		return true
	}

	/**
	 * Shows a player a timer (campaign plan CP5): its words and when it goes off, counted down on their screen (the HUD's
	 * timers) for as long as it waits. A timer that repeats is shown to each time it next goes off
	 */
	show(player: PlayerId, id: number, options: { label: MessageRef }): void {
		const all = { ...this.world.state(shownTimers) }
		all[player] = [...(all[player] ?? []).filter((shown) => shown.id !== id), { id, label: toMessage(options.label) }]
		this.world.setState(shownTimers, all)
	}

	/** Shows a player a timer no more */
	hide(player: PlayerId, id: number): void {
		const all = { ...this.world.state(shownTimers) }
		if (!all[player]) return
		all[player] = all[player].filter((shown) => shown.id !== id)
		this.world.setState(shownTimers, all)
	}

	/** The timers a player is shown that still wait, with the tick each goes off at next */
	shownTo(player: PlayerId): ShownTimer[] {
		const shown = this.world.states.has(shownTimers) ? this.world.state(shownTimers)[player] : undefined
		if (!shown?.length) return []
		const { list } = this.state()
		return shown.flatMap(({ id, label }) => {
			const entry = list.find((candidate) => candidate.id === id)
			return entry ? [{ id, label, at: entry.at }] : []
		})
	}

	/** Seconds until the timer next goes off, or undefined when it is not waiting any more */
	left(id: number): number | undefined {
		const entry = this.state().list.find((candidate) => candidate.id === id)
		return entry && (entry.at - this.world.tick) / this.world.tickRate
	}

	/** Whether the timer is still waiting */
	has(id: number): boolean {
		return this.state().list.some((entry) => entry.id === id)
	}

	/** What is waiting, in the order it was set: a copy, for the debug tools */
	list(): WaitingTimer[] {
		const { tickRate, tick } = this.world
		return this.state().list.map((entry) => ({
			id: entry.id,
			timer: entry.timer,
			data: structuredClone(entry.data),
			left: (entry.at - tick) / tickRate,
			every: entry.every === undefined ? undefined : entry.every / tickRate,
			times: entry.times
		}))
	}

	/** Sets off what is due. The `timers` system calls it at the start of every tick */
	update(): void {
		const state = this.state()
		const now = this.world.tick
		// one at a time, the first due of those waiting each time: a timer that goes off may set or cancel others
		for (;;) {
			const heap = this.heap(state)
			const due = heap[0]
			if (!due || due.at > now) return
			const def = this.defs.get(due.timer)
			if (!def) throw new Error(`Timer "${due.timer}" went off, and the game has no such timer: give it in Rules.timers`)
			const last = due.times === 1 || due.every === undefined
			if (last) {
				state.list.splice(state.list.indexOf(due), 1)
				this.take(heap, 0)
			} else {
				due.at += due.every!
				if (due.times !== undefined) due.times--
				sink(heap, 0)
			}
			// one switched off for having thrown (`World.caught`) no longer goes off: what was set is let go
			if (this.world.disabled.has(`timer:${due.timer}`)) continue
			try {
				def.run(this.world, due.data, { id: due.id, left: last ? 0 : due.times })
			} catch (error) {
				this.world.caught(error, { kind: 'timer', id: due.timer })
			}
		}
	}

	private add(timer: TimerDef, data: unknown, after: number, every?: number, times?: number): number {
		if (!this.defs.has(timer.id)) throw new Error(`Timer "${timer.id}" is not the game's: give it in Rules.timers, so that a save can find it`)
		if (this.world.checks.events) assertPlainData(data, `Timer "${timer.id}"`)
		const state = this.state()
		const id = state.next++
		// due at the start of a later tick: never the one that is going on
		const entry: Waiting = { id, timer: timer.id, data, at: this.world.tick + Math.max(1, after), every, times }
		const heap = this.heap(state)
		state.list.push(entry)
		heap.push(entry)
		rise(heap, heap.length - 1)
		return id
	}

	/**
	 * Those waiting as a heap, the first due on top: what `update` looks at, so that a tick with nothing due costs one
	 * look whatever waits. Worked out from the world's list, never saved, and made again when the list is another's (a
	 * loaded save, a state set whole)
	 */
	private heap(state: { list: Waiting[] }): Waiting[] {
		if (this.heapOf !== state.list || this.due.length !== state.list.length) {
			// sorted is a heap already
			this.due = [...state.list].sort((a, b) => (before(a, b) ? -1 : 1))
			this.heapOf = state.list
		}
		return this.due
	}

	/** Takes the one at `index` out of the heap */
	private take(heap: Waiting[], index: number): void {
		const moved = heap.pop()!
		if (index >= heap.length) return
		heap[index] = moved
		rise(heap, index)
		sink(heap, index)
	}

	private ticks(seconds: number): number {
		return Math.round(seconds * this.world.tickRate)
	}

	private state() {
		return this.world.state(waiting)
	}
}

/** Sets off the timers that are due, at the start of the tick, after the players' commands */
export const timerSystem: System = {
	name: 'timers',
	phase: 'commands',
	update(world) {
		world.timers.update()
	}
}
