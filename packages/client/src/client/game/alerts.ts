import type { EntityView } from '#client/client/GameState'

/**
 * Telling the player that something of theirs is hit where they are not looking, as classic RTS games do: "Your base is
 * under attack". Worked out from the damage the session tells of, on the player's side, so it works the same over a
 * wire. Not for what is on the screen, and not again for the same kind of thing near the same place for a while
 */

/**
 * What was hit: a building, a hero, or any other unit
 *
 * @beta
 */
export type AlertKind = 'base' | 'hero' | 'forces'

/**
 * Something of the player's under attack
 *
 * @beta
 */
export interface Alert {
	/** What was hit: `base` for a building, `hero` for a hero, `forces` for any other unit */
	kind: AlertKind
	/** What was hit */
	entity: EntityView
	/** Where the hit was, x in cells */
	x: number
	/** Where the hit was, z in cells */
	z: number
	/** When, `performance.now()` */
	at: number
}

/**
 * How an alert shows, decided by the game's view (`GameView.hud.alertFor`): its words, its sound and its colour on the
 * minimap. Null from the view for no alert at all
 *
 * @beta
 */
export interface AlertLook {
	/** The words shown to the player; the client's words for the kind (`alertWords`) when left out */
	message?: string
	/** The sound played, by name; the client's own when left out */
	sound?: string
	/** CSS colour of the ping on the minimap */
	color?: string
}

/**
 * The client's words for each kind of alert, shown when the view gives none
 *
 * @internal
 */
export const alertWords: Record<AlertKind, string> = {
	base: 'Your base is under attack',
	hero: 'Your hero is under attack',
	forces: 'Your forces are under attack'
}

/** Seconds before another alert of the same kind near the same place, and how near that is, in cells: the classic RTS numbers */
export const ALERT_QUIET = 20
export const ALERT_NEAR = 20

/**
 * Tracks attacks on the player's things: the alert to give, how often, and the last one
 *
 * @beta
 */
export class UnderAttack {
	/** The last alert given, for the key that takes the view there */
	last?: Alert
	private readonly recent: Alert[] = []

	constructor(
		/** Whether an entity is the player's own */
		private readonly mine: (entity: EntityView) => boolean,
		/** Whether a point of the world is on the screen now */
		private readonly onScreen: (x: number, z: number) => boolean,
		/** How long it keeps quiet near the same place, and how near that is (see `GameView.hud.alertTiming`) */
		private readonly timing: { seconds?: number; cells?: number } = {}
	) {}

	/** An entity was hit: the alert to give, if any */
	damaged(entity: EntityView, now = performance.now()): Alert | undefined {
		if (!this.mine(entity) || !(entity.isUnit || entity.isBuilding)) return undefined
		const { x, z } = entity.pos
		if (this.onScreen(x, z)) return undefined
		const kind: AlertKind = entity.isBuilding ? 'base' : entity.def.hero ? 'hero' : 'forces'
		const quiet = this.timing.seconds ?? ALERT_QUIET
		const near = this.timing.cells ?? ALERT_NEAR
		// what is long over is forgotten
		while (this.recent.length && now - this.recent[0].at > quiet * 1000) this.recent.shift()
		if (this.recent.some((alert) => alert.kind === kind && Math.hypot(alert.x - x, alert.z - z) < near)) return undefined
		const alert: Alert = { kind, entity, x, z, at: now }
		this.recent.push(alert)
		this.last = alert
		return alert
	}
}
