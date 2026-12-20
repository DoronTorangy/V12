import type { Cut, Stop } from '#client/client/cinematics/api'
import type { Rgb } from '#client/client/render/kit'
import type { UnitFight } from './fightDef'

/** What a unit that is hit flashes unless the fight says */
const HURT: Rgb = [1, 0.25, 0.2]
/** How far a target that flees runs from the attacker, in cells */
const FLEES = 14
/** How long after `seconds` a kill waits for a blow to land it: then it is done without */
const BLOW_WITHIN = 3

/** A fight going on */
export interface Fighting {
	/** Ends it where it stands: a kill that has not landed is done now, so that the outcome holds; invulnerability let go of */
	stop: Stop
	/** Whether its outcome has come about (a kill has taken the target; the seconds are up for the others) */
	over(): boolean
}

/**
 * Stages a fight (see `UnitFight`): the commands go to the director. `direct` is the item's say over the game
 *
 * @internal
 */
export function startFight(
	cut: Cut,
	attacker: number,
	fight: UnitFight,
	direct: (action: string, fields?: Record<string, unknown>) => void
): Fighting {
	const { stage } = cut
	const target = cut.entity(fight.target)
	if (target === undefined) {
		cut.log.warn('cinematic', `no unit is called "${fight.target}" here`, { unit: fight.target })
		return { stop: () => {}, over: () => true }
	}
	const color = fight.flash ?? HURT
	const stops: Stop[] = []
	let ended = false
	let killedAt: number | undefined
	/** Seconds since it began, on the screen's time */
	let elapsed = 0
	/** Whether the blow of its clip is there to be linked to: the stage tells marks, and the model has a `hit` one (read as it is needed: the unit may not be drawn yet) */
	const linked = () => !!stage.marks && stage.swing?.(attacker) !== undefined
	/** The swing's length, read as it is needed too */
	const swing = () => stage.swing?.(attacker) ?? 0
	const armed = () => elapsed >= fight.seconds - swing()
	let stopped = false

	const released = new Set<number>()
	const release = (unit: number) => {
		if (released.has(unit)) return
		released.add(unit)
		direct('invulnerable', { unit, on: false })
	}
	/** Blows of the attacker's clip told so far */
	let blows = 0
	const kill = () => {
		if (killedAt !== undefined) return
		// no blow was told to flash on: it flashes as it falls
		if (blows === 0) stage.flash(target, color)
		// what is invulnerable is not killed: the director lets go first (the commands land in turn)
		release(target)
		direct('kill', { unit: target })
		killedAt = cut.watch.now()
		// nothing is left to hold the attacker off
		release(attacker)
	}
	/** A unit made to leave off what it does: sent to where it stands (the director's `stop` only interrupts, and a unit acquires its foe again at once: a move to where it is holds it) */
	const standDown = (unit: number) => {
		const at = stage.where(unit)
		if (at) direct('order', { unit, order: 'move', at: { x: at.x, z: at.z } })
	}
	/** The outcome, once: a flight or a draw at the seconds (or where the fight is ended before), a kill where it has not landed */
	const finish = () => {
		if (ended) return
		ended = true
		if (fight.outcome === 'kill') return kill()
		if (fight.outcome === 'flee') {
			const from = stage.where(attacker)
			const at = stage.where(target)
			if (at) {
				const dx = from ? at.x - from.x : 1
				const dz = from ? at.z - from.z : 0
				const far = Math.hypot(dx, dz) || 1
				direct('order', { unit: target, order: 'move', at: { x: at.x + (dx / far) * FLEES, z: at.z + (dz / far) * FLEES } })
			}
		} else standDown(target)
		standDown(attacker)
	}
	const hit = (who: number, by: number) => (mark: string) => {
		if (mark !== 'hit' || stopped) return
		stage.flash(who, color)
		if (by === attacker) blows++
		if (by === attacker && fight.outcome === 'kill' && armed()) kill()
	}

	direct('invulnerable', { unit: attacker, on: true })
	direct('invulnerable', { unit: target, on: true })
	direct('order', { unit: attacker, order: 'attack', target })
	if (fight.outcome === 'draw') direct('order', { unit: target, order: 'attack', target: attacker })

	if (stage.marks) {
		stops.push(stage.marks(attacker, hit(target, attacker)))
		if (fight.outcome === 'draw') stops.push(stage.marks(target, hit(attacker, target)))
	}
	const clock = cut.screenTimers.every(1 / 30, () => {
		elapsed += 1 / 30
		// no blow to be linked to (a model with no `hit` mark, a stage with none): the seconds are the blow, and the target flashes as it falls
		if (fight.outcome === 'kill' && blows === 0 && elapsed >= fight.seconds && !linked()) {
			kill()
		}
	})
	stops.push(() => cut.screenTimers.cancel(clock))
	if (fight.outcome === 'kill') {
		// a blow that never comes (the attacker cannot reach it): done without
		const within = cut.screenTimers.after(fight.seconds + BLOW_WITHIN, kill)
		stops.push(() => cut.screenTimers.cancel(within))
	} else {
		const up = cut.screenTimers.after(fight.seconds, finish)
		stops.push(() => cut.screenTimers.cancel(up))
	}

	return {
		over: () => (fight.outcome === 'kill' ? killedAt !== undefined && cut.watch.taken(target, killedAt) : ended),
		stop: () => {
			if (stopped) return
			// the outcome is fixed: what has not come about is done now
			finish()
			stopped = true
			for (const stop of stops) stop()
			release(attacker)
			if (fight.outcome !== 'kill') release(target)
		}
	}
}
