/**
 * What a player is told of a world, written with what it tells of (design review E7): an event of the world becomes an
 * event on a player's screen by the rule beside the code that emits it (`replicateEvent`), and a part of the snapshot is
 * captured by the feature it is of (`SnapshotField`). A seat (`LocalSession`) runs what its game has of them
 * (`Registry.replications`, `Registry.snapshotFields`: the engine's, then the packs'), for what its player may know
 * (`SessionView`)
 */
import type { Entity, PlayerId } from './entity'
import type { EventKey } from './events'
import type { SessionEvent, SessionEvents, Snapshot } from './session/protocol'
import type { World } from './world'
import { type TeamMemory, teamMemory } from './session/memory'

/**
 * A seat's side of a world: whose it is, and what they may know of it now. What the rules that tell a player of the
 * world ask (`replicateEvent`, `SnapshotField`, an event of a game's own's `replicate`), and what a seat keeps for them
 * (`keep`)
 *
 * @beta
 */
export class SessionView {
	/** Who only watches, and sees everything (`LocalSession.observer`) */
	readonly observer: boolean
	/** Whether the seat is a computer player's, which is told only what a brain reads (`LocalSession.forComputer`) */
	readonly forComputer: boolean
	/** How many effects of the rules are kept for their stop to be told (`LocalSession` options' `mostEffects`) */
	readonly mostEffects: number
	/** What the seat was told since its last snapshot, for the next one */
	events: SessionEvent[] = []
	private readonly kept = new Map<object, unknown>()

	constructor(
		/** The world the session view is a seat's window onto */
		readonly world: World,
		/** The seat's player: from whose side it sees, an observer's too */
		readonly player: PlayerId,
		options: { observer?: boolean; forComputer?: boolean; mostEffects?: number } = {}
	) {
		this.observer = options.observer ?? false
		this.forComputer = options.forComputer ?? false
		this.mostEffects = options.mostEffects ?? 1024
	}

	/** The player's team: theirs now, as the rules may move them to another (`setTeam`) */
	get team(): number {
		return this.world.player(this.player).team
	}

	/** Whether an owner is the player or an ally of theirs: an observer's is everyone */
	readonly isAlly = (owner: PlayerId): boolean => this.observer || this.world.areAllies(owner, this.player)

	/** Whether the player's team sees a spot of the map right now: an observer sees all of it */
	readonly sees = (x: number, z: number): boolean => this.observer || this.world.fog.isVisible(this.team, x, z)

	/** Whether the player's team can see the entity right now: its side's always */
	readonly knows = (entity: Entity): boolean => this.isAlly(entity.owner) || (!entity.hidden && this.world.isVisibleTo(entity, this.team))

	/** An observer's own memory: it sees everything, which is no team's to remember */
	private readonly ownMemory: TeamMemory = { structures: {}, cleared: [] }

	/**
	 * What the player's team remembers of what it saw (`teamMemory`: the structures out of sight as last seen, the camps
	 * seen empty), or an observer's own. Looked up again each time: the player may have moved to another team since
	 */
	get memory(): TeamMemory {
		if (this.observer) return this.ownMemory
		const all = this.world.state(teamMemory)
		return (all[this.team] ??= { structures: {}, cleared: [] })
	}

	/** What the seat keeps under a key for what tells it things (the effects it was shown, the score last told): made the first time */
	keep<S>(key: object, make: () => S): S {
		let kept = this.kept.get(key) as S | undefined
		if (kept === undefined) this.kept.set(key, (kept = make()))
		return kept
	}

	/** Takes what the seat was told since the last snapshot */
	takeEvents(): SessionEvent[] {
		const events = this.events
		this.events = []
		return events
	}
}

/**
 * The event on a screen of a kind
 *
 * @beta
 */
export type SessionEventOf<K extends keyof SessionEvents> = SessionEvents[K]

/**
 * How an event of the world is told to a player (`replicateEvent`): what the seat hears it as, and what it says of it
 * to the player, if anything
 *
 * @beta
 */
export interface ReplicatedEvent {
	/** The kind of event on the screen: a computer's seat hears only the kinds a brain reads (`COMPUTER_EVENTS`) */
	readonly as: SessionEvent['type']
	/** The world's event it tells of: one of the engine's (`engineEvents`) or a game's own (`defineEvent`) */
	readonly event: EventKey<unknown>
	/** What the player is told of it: nothing for what they may not know */
	tell(payload: unknown, view: SessionView): SessionEvent | undefined
}

/**
 * How an event of the world is told to a player, written beside what emits it: `replicateEvent(healed, 'heal', (heal,
 * view) => view.knows(heal.target) ? { type: 'heal', ... } : undefined)`. Listed by the engine for its own, by a pack in
 * `GamePack.replications`
 *
 * @beta
 */
export function replicateEvent<T, A extends keyof SessionEvents>(
	event: EventKey<T>,
	as: A,
	tell: (payload: T, view: SessionView) => SessionEventOf<A> | undefined
): ReplicatedEvent {
	return { event: event as EventKey<unknown>, as, tell: tell as ReplicatedEvent['tell'] }
}

/**
 * A part of the snapshot a player is sent, captured by the feature it is of: the projectiles, the items on the
 * ground, the score. Before the entities (`head`) or after the players; left out of the snapshot where it gives
 * nothing (`undefined`). Listed by the engine for its own, by a pack in `GamePack.snapshotFields` (a key of its own
 * added to `Snapshot` by declaration merging)
 *
 * @beta
 */
export interface SnapshotField<K extends keyof Snapshot = keyof Snapshot> {
	/** The key of `Snapshot` this field fills */
	readonly key: K
	/** Before the entities and the players, where the tick's own facts are (the hour, the outcome) */
	readonly head?: boolean
	/** Reads this part of the snapshot for the seat's view; undefined leaves it out of the snapshot */
	capture(view: SessionView): Snapshot[K] | undefined
}

/**
 * A part of the snapshot, typed by its key
 *
 * @internal
 */
export function snapshotField<K extends keyof Snapshot>(
	key: K,
	capture: (view: SessionView) => Snapshot[K] | undefined,
	head?: boolean
): SnapshotField {
	return { key, capture, ...(head && { head }) } as SnapshotField
}

/** What the seat was told since its last snapshot (`Snapshot.events`) */
export const eventsPart = snapshotField('events', (view) => view.takeEvents())
