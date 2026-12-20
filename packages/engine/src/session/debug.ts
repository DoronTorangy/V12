import { EventLog, inspect, type Inspection, type InspectTarget, listWorld, type LoggedEvent, setInspected, type WorldListing } from '#engine/inspect'
import type { World } from '#engine/world'
import { isFiniteNumber, type SessionDebug } from './protocol'
import type { DebugAsk } from './wire'

/** Milliseconds between two words of the debug tools' view of a world elsewhere: a server's, a worker's */
export const DEBUG_EVERY = 100

/** Ticks between two lists of everything in the world: thousands of trees need not be listed every tick */
const LIST_EVERY = 10

/**
 * The debug tools' view of a world running in the same page. What it hands out is worked out again whenever a
 * snapshot is, and at once when the client asks for something else: a remote one would wait for the answer instead
 */
export class LocalDebug implements SessionDebug {
	inspection: Inspection | null = null
	world: WorldListing | null = null
	private target: InspectTarget | null = null
	private listedAt = -Infinity
	private readonly events = new EventLog()

	constructor(private readonly simulation: World) {}

	inspect(target: InspectTarget | null): void {
		this.target = target
		this.refresh()
	}

	set(path: (string | number)[], value: number | boolean): void {
		if (!this.target) return
		setInspected(this.simulation, this.target, path, value)
		this.refresh()
	}

	get listing(): boolean {
		return this.world !== null
	}

	set listing(on: boolean) {
		this.listedAt = -Infinity
		this.world = on ? listWorld(this.simulation) : null
	}

	get logging(): boolean {
		return this.events.attached
	}

	set logging(on: boolean) {
		if (on === this.logging) return
		if (on) this.events.attach(this.simulation)
		else this.events.detach()
	}

	log(): readonly LoggedEvent[] {
		return this.events.entries
	}

	clearLog(): void {
		this.events.clear()
	}

	/** Works what is handed out again. The session does when a tick went by */
	refresh(): void {
		const world = this.simulation
		this.inspection = this.target && inspect(world, this.target)
		if (this.world && world.tick - this.listedAt >= LIST_EVERY) {
			this.world = listWorld(world)
			this.listedAt = world.tick
		}
	}

	dispose(): void {
		this.events.detach()
	}
}

/** What is followed, as the wire says it: an entity, a player or the world, or nothing; anything else is not */
function targetOf(value: unknown): InspectTarget | null | undefined {
	if (value === null) return null
	if (typeof value !== 'object') return undefined
	const target = value as Record<string, unknown>
	if (isFiniteNumber(target.entity)) return { entity: target.entity }
	if (isFiniteNumber(target.player)) return { player: target.player }
	if (target.world === true) return { world: true }
	return undefined
}

/**
 * Does what the debug tools of a screen asked of a world here (`DebugAsk`), each field checked first: it comes from
 * anyone who can send anything
 */
export function askDebug(view: SessionDebug, ask: Record<string, unknown>): void {
	const target = targetOf(ask.inspect)
	if (target !== undefined) view.inspect(target)
	const set = ask.set as { path?: unknown; value?: unknown } | undefined
	if (
		set &&
		Array.isArray(set.path) &&
		set.path.every((key) => typeof key === 'string' || isFiniteNumber(key)) &&
		(isFiniteNumber(set.value) || typeof set.value === 'boolean')
	)
		view.set(set.path as (string | number)[], set.value)
	if (typeof ask.listing === 'boolean') view.listing = ask.listing
	if (typeof ask.logging === 'boolean') view.logging = ask.logging
	if (ask.clearLog === true) view.clearLog()
}

/**
 * The debug tools' view of a world elsewhere, a server's or a worker's: what it asked to follow, said over the wire
 * (`DebugAsk`), and what came back last (`take`)
 */
export class RemoteDebug implements SessionDebug {
	inspection: Inspection | null = null
	world: WorldListing | null = null
	private listed = false
	private logged = false
	private target: InspectTarget | null = null
	private events: readonly LoggedEvent[] = []

	constructor(private readonly ask: (ask: DebugAsk) => void) {}

	inspect(target: InspectTarget | null): void {
		this.target = target
		if (!target) this.inspection = null
		this.ask({ inspect: target })
	}

	/** Asks again for all it follows: of a world it is served from anew (a session resumed, a replay gone back) */
	askAgain(): void {
		if (this.target || this.listed || this.logged) this.ask({ inspect: this.target, listing: this.listed, logging: this.logged })
	}

	set(path: (string | number)[], value: number | boolean): void {
		this.ask({ set: { path, value } })
	}

	get listing(): boolean {
		return this.listed
	}

	set listing(on: boolean) {
		this.listed = on
		if (!on) this.world = null
		this.ask({ listing: on })
	}

	get logging(): boolean {
		return this.logged
	}

	set logging(on: boolean) {
		this.logged = on
		this.ask({ logging: on })
	}

	log(): readonly LoggedEvent[] {
		return this.events
	}

	clearLog(): void {
		this.events = []
		this.ask({ clearLog: true })
	}

	/** What the world's side said of what is followed */
	take(said: { inspection: Inspection | null; world: WorldListing | null; log: readonly LoggedEvent[] }): void {
		this.inspection = said.inspection
		this.world = this.listed ? said.world : null
		if (this.logged) this.events = said.log
	}
}
