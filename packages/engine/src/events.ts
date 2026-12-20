import type { SessionView } from './replication'
import type { World } from './world'

type Handler<T> = (payload: T) => void

/**
 * Who of the players gets an event of a game's own on their screen (see `defineEvent`): everyone, or those a
 * function picks, from what the event says and what the seat may know (`SessionView`: its player, `knows`, `sees`)
 *
 * @beta
 */
export type EventAudience<T> = 'everyone' | ((payload: T, view: SessionView) => boolean)

/**
 * A typed key for an event of a game's own, made with `defineEvent`
 *
 * @beta
 */
export interface EventKey<T> {
	/** The event's id, unique among the game's events */
	readonly id: string
	/** Sent to the screens of these players, in their snapshots. Only to whoever listens in the world when left out */
	readonly replicate?: EventAudience<T>
	/** Only there for the type of the payload */
	readonly payload?: T
}

/**
 * Every event defined in the process by id, the last of an id winning (`defineEvent`). No world reads an event's
 * definition here: a server may hold rooms of different games, a game be reloaded, a mod define events of its own, so
 * one id may be defined more than one way. A world finds its game's own in its registry (`Rules.events`), and the
 * engine's in `engines`; this only says whether an id is one of a game's (`isGameEvent`), and what is deprecated (E7)
 */
const defined = new Map<string, EventKey<unknown>>()

/** The engine's own events by id (`defineEngineEvent`): the first of an id, as the engine defined it. What every world finds them by */
const engines = new Map<string, EventKey<unknown>>()

/**
 * An event of a game's own: `const through = defineEvent<{ unit: string }>({ id: 'td.invaderThrough', replicate: 'everyone' })`.
 * Emitted on `world.events` like the engine's (`world.events.emit(through, { unit })`), held to the end of the tick
 * like them, and listened to with `defineListener`. Ids are shared by every game: give them a prefix of the game's.
 *
 * A replicated event goes to the players' screens, where `GameView.on` and the renderers get it: what it says has
 * to be plain data then (numbers, text, lists, plain objects), with entities by id, as it may cross a network
 *
 * @public
 */
export function defineEvent<T>(def: { id: string; replicate?: EventAudience<T> }): EventKey<T> {
	const { id } = def
	const key: EventKey<T> = { ...def }
	// the last of an id, of the process: no world is told by it (see `defined`)
	defined.set(id, key as EventKey<unknown>)
	return key
}

/**
 * One of the engine's own events that goes through the world as a game's own does (`core.captured`): `defineEvent`,
 * and kept as the engine's, which every world finds (`Registry.event`) whatever else in the process defines its id
 *
 * @internal
 */
export function defineEngineEvent<T>(def: { id: string; replicate?: EventAudience<T> }): EventKey<T> {
	const key = defineEvent(def)
	if (!engines.has(def.id)) engines.set(def.id, key as EventKey<unknown>)
	return key
}

/**
 * The engine's own event of this id (`defineEngineEvent`), as the engine defined it, if any
 *
 * @internal
 */
export const engineEventById = (id: string): EventKey<unknown> | undefined => engines.get(id)

/**
 * One of the engine's events (`engineEvents.ts`): a key as a game's own is, but not one of a game's (`isGameEvent`),
 * and told to the players only by what replicates it (`replicateEvent`)
 *
 * @internal
 */
export const engineEvent = <T>(id: string): EventKey<T> => ({ id })

/**
 * The event defined last with this id, in this process, if any: of whichever game or mod defined it last
 *
 * @deprecated A process may have more than one definition of an id (rooms of different games on one server, a
 * game reloaded, a mod): ask the world's registry, `world.registry.event(id)`, which finds its own game's
 *
 * @internal
 */
export const eventById = (id: string): EventKey<unknown> | undefined => defined.get(id)

/** Whether an event is one of a game's own, rather than one of the engine's */
export const isGameEvent = (id: PropertyKey): boolean => typeof id === 'string' && defined.has(id)

/**
 * The events that go to the screen, of every game of the process, each as defined last
 *
 * @deprecated Of every game of the process, the last definition of an id winning: what goes to a world's players is
 * what its game lists (`Rules.events`) and the engine's, found by `world.registry.event(id)`
 *
 * @internal
 */
export const replicatedEvents = (): EventKey<unknown>[] => [...defined.values()].filter((key) => key.replicate)

/**
 * How a game reacts to an event: the engine's (`'entityDied'`, `'enteredArea'`) or one of its own. Listeners are
 * given in `Rules.listeners`, and the world subscribes them when it is made, in their order: a new game, a
 * loaded save and every player's machine get the same ones. They run at the end of the tick, once everything in it
 * is settled, and may change the world: what happens then is part of that tick. One with the id of another takes
 * its place, in a mod
 *
 * @beta
 */
export interface ListenerDef {
	/** The listener's id; a listener of another with the same id takes its place */
	id: string
	/** The event it reacts to */
	event: EventKey<any>
	/** Reacts to one occurrence of the event, with the world and the event's payload */
	run(world: World, payload: any): void
}

/**
 * Typed help for writing a listener: `defineListener({ event: enteredArea, id: 'td.gate', run(world, { area, entity }) { ... } })`
 *
 * @public
 */
export function defineListener<T>(def: { id: string; event: EventKey<T>; run(world: World, payload: T): void }): ListenerDef {
	return def
}

/**
 * Minimal typed event emitter: each event by its key (`EventKey`), which types what it says.
 *
 * While held (`hold`), what is emitted waits in a queue and goes out on `release`, in the order it happened.
 * The world holds its events for the length of a tick, so that whoever listens sees how things stand once
 * the tick is over, and cannot change anything halfway through it.
 */
export class Emitter {
	private handlers = new Map<PropertyKey, Set<Handler<any>>>()
	private held = false
	/** What waits while held: the type of each, then what it says, so that an event held makes no object to hold it in */
	private queue: unknown[] = []
	/** True while what was held back goes out (`release`) */
	releasing = false
	private readonly taps = new Set<(type: PropertyKey, payload: unknown) => void>()
	private readonly watchers = new Set<(type: PropertyKey, payload: unknown) => void>()

	/**
	 * Calls back for every event as it goes out, before whoever listens to it: the event log of the debug tools, a
	 * logger. Any number of them. Returns what stops it
	 */
	tap(listener: (type: PropertyKey, payload: unknown) => void): () => void {
		this.taps.add(listener)
		return () => this.taps.delete(listener)
	}

	/**
	 * Calls back for every event as it goes out, whatever it is, after whoever listens to it by name: for what cannot
	 * know ahead which events there will be, as a player's seat that passes on a game's own. Returns what stops it
	 */
	watch(watcher: (type: PropertyKey, payload: unknown) => void): () => void {
		this.watchers.add(watcher)
		return () => this.watchers.delete(watcher)
	}

	/** Listens to an event, the engine's (`engineEvents.ts`) or a game's own. Returns what stops it */
	on<T>(key: EventKey<T>, handler: Handler<T>): () => void {
		const { id } = key
		let set = this.handlers.get(id)
		if (!set) this.handlers.set(id, (set = new Set()))
		set.add(handler)
		return () => set.delete(handler)
	}

	emit<T>(key: EventKey<T>, payload: T): void {
		const { id } = key
		if (this.held) {
			this.queue.push(id, payload)
			return
		}
		this.deliver(id, payload)
	}

	/** Holds back what is emitted from now on, until `release` */
	hold(): void {
		this.held = true
	}

	/** Sends out everything held back, and stops holding */
	release(): void {
		this.held = false
		// what a listener emits while this goes on is sent at once, after what it is reacting to
		const queue = this.queue
		this.queue = []
		this.releasing = true
		try {
			for (let i = 0; i < queue.length; i += 2) this.deliver(queue[i] as PropertyKey, queue[i + 1])
		} finally {
			this.releasing = false
		}
	}

	private deliver(type: PropertyKey, payload: unknown): void {
		for (const tap of this.taps) tap(type, payload)
		const set = this.handlers.get(type)
		if (set) for (const handler of set) handler(payload)
		for (const watcher of this.watchers) watcher(type, payload)
	}

	clear(): void {
		this.handlers.clear()
		this.watchers.clear()
		this.queue = []
	}
}
