import type { Vec2 } from '@v12-engine/engine'
import type { PingDef, ShownPing } from './pingDefs'

/**
 * What the pings need of the client
 *
 * @beta
 */
export interface PlayerPingsHost {
	/** Sends a ping as the player (the controller's `ping`: through `beforeSend` and the rules) */
	send(point: Vec2, kind: string, to: 'allies' | 'all'): void
	/** The kinds the engine's rules let go (`RuleSettings.talk.pings.kinds`) */
	allowed(): readonly string[]
	/** Says a def the rules do not let go, once */
	warn(message: string): void
	/** Seconds since the page started: the cooldowns' clock */
	now(): number
}

/**
 * The player's pings, in code (`client.pings`, indicators-plan P1): the defs of the kinds there are (`GameView.pings.kinds`),
 * changed while the game plays, and a ping sent as the player with each kind's audience and cooldown
 *
 * @beta
 */
export class PlayerPings {
	private readonly list: PingDef[] = []
	/** When each kind may be sent again, by its id */
	private readonly until = new Map<string, number>()
	private readonly warned = new Set<string>()
	private readonly changeListeners = new Set<() => void>()
	private readonly heardListeners = new Set<(ping: ShownPing) => void>()

	constructor(
		private readonly host: PlayerPingsHost,
		defs: readonly PingDef[] = []
	) {
		for (const def of defs) this.define(def)
	}

	/** Every kind there is, in the wheel's order */
	get defs(): readonly PingDef[] {
		return this.list
	}

	/** A kind's def, by its id */
	def(id: string): PingDef | undefined {
		return this.list.find((def) => def.id === id)
	}

	/** Adds a kind, or puts a def in place of the kind's of the same id */
	define(def: PingDef): void {
		const at = this.list.findIndex((other) => other.id === def.id)
		if (at >= 0) this.list[at] = def
		else this.list.push(def)
		this.check(def)
		for (const listener of this.changeListeners) listener()
	}

	/** Takes a kind away: not sent, not on the wheel, not drawn */
	remove(id: string): void {
		const at = this.list.findIndex((def) => def.id === id)
		if (at < 0) return
		this.list.splice(at, 1)
		for (const listener of this.changeListeners) listener()
	}

	/** Told when the kinds change (`define`, `remove`): what draws them, the wheel. Gives back the way to stop */
	onChange(listener: () => void): () => void {
		this.changeListeners.add(listener)
		return () => this.changeListeners.delete(listener)
	}

	/**
	 * Told of every ping shown on this screen (the player's, an ally's, or anyone's sent to all), with its def, who sent
	 * it and its colour: a game's own sound, a tutorial's step, a record. Gives back the way to stop
	 */
	onPing(listener: (ping: ShownPing) => void): () => void {
		this.heardListeners.add(listener)
		return () => this.heardListeners.delete(listener)
	}

	/** A ping shown: told to what hears them (`onPing`). The client's, as it shows one */
	heard(ping: ShownPing): void {
		for (const listener of this.heardListeners) listener(ping)
	}

	/** Seconds before the player may send a kind again (its `cooldown`): 0 when they may now */
	cooldownLeft(id: string): number {
		return Math.max((this.until.get(id) ?? 0) - this.host.now(), 0)
	}

	/** Whether the player may send a kind now: one there is, the rules let go, off its cooldown */
	canSend(id: string): boolean {
		return !!this.def(id) && this.host.allowed().includes(id) && this.cooldownLeft(id) === 0
	}

	/**
	 * Sends a ping of a kind at a spot as the player, to its audience (`PingDef.audience`) unless `to` says otherwise.
	 * False where it is not sent: a kind there is not, one the rules do not let go, one on its cooldown
	 */
	send(id: string, point: Vec2, to?: 'allies' | 'all'): boolean {
		const def = this.def(id)
		if (!def || !this.canSend(id)) return false
		if (def.cooldown) this.until.set(id, this.host.now() + def.cooldown)
		this.host.send(point, id, to ?? def.audience ?? 'allies')
		return true
	}

	/**
	 * The quick ping (the `ping` action, the minimap's): the first kind there is, to its audience; the engine's first
	 * kind where the game has none
	 */
	quick(point: Vec2): boolean {
		const first = this.list[0]
		if (!first) {
			this.host.send(point, this.host.allowed()[0] ?? 'look', 'allies')
			return true
		}
		return this.send(first.id, point)
	}

	/** Says once a kind the engine's rules do not let go: it would be refused every time */
	private check(def: PingDef): void {
		if (this.warned.has(def.id) || this.host.allowed().includes(def.id)) return
		this.warned.add(def.id)
		this.host.warn(`the ping "${def.id}" is not one of the rules' pingKinds: the engine refuses it (rules: pingKinds: pingKindsOf(pings))`)
	}
}
