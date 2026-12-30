/**
 * The kit's `defend` task (design review B10): holds a place against what comes within its radius, one foe at a time
 */
import { distSq, type Vec2 } from '#engine/math'
import type { Micro } from '../micro'
import { defineTask } from '../task'
import { foesNear } from './shared'

/** How far past the place a defender goes after a foe, as a share of the radius: past it, it comes back (AI1) */
const LEASH = 1.5

/** Seconds after a defender was hurt that it is still in its fight, and how near one its squad mates are in it with it */
const FIGHT_ON = 4
const FIGHT_NEAR = 9

/**
 * What the `defend` task is given
 *
 * @beta
 */
export type DefendData = {
	at: Vec2
	/** How far round the place it fights: 16 when left out */
	radius?: number
}

/**
 * What the `defend` task remembers
 *
 * @beta
 */
export type DefendMemory = {
	/** The foe the whole squad is on */
	foe?: number
	/** Of each defender past the leash: its health when last looked at, and the tick it was last seen to lose some */
	past?: Record<string, { health: number; hurt?: number }>
}

/**
 * Holds a place against what comes within its radius, one foe at a time
 *
 * @beta
 */
export const DEFEND_TASK = defineTask<DefendData, DefendMemory>({ id: 'defend', start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		squad.fight(state.data.at)
	},
	think(ai, squad, state) {
		const at = state.data.at
		const radius = state.data.radius ?? 16
		const foes = foesNear(ai, at, radius).units()
		const middle = squad.centre() ?? at
		// a defender that went after a foe past its leash, whatever it is on, comes back to the place: the foe runs home,
		// and the defender would follow it into their base (AI1)
		const leash = radius * LEASH
		const past = squad.units().filter((unit) => !unit.own?.hidden && distSq(unit, at) > leash * leash)
		// but not out of a fight: one that is being hit, and those beside it, stay and finish it. Walked home they would
		// be hit in the back, turn round, and be called home again
		const were = state.memory.past
		delete state.memory.past
		if (past.length) {
			const now: NonNullable<DefendMemory['past']> = (state.memory.past = {})
			for (const { id, health } of past) {
				const was = were?.[id]
				const hurt = was && health < was.health ? ai.tick : was?.hurt
				now[id] = { health, ...(hurt !== undefined && { hurt }) }
			}
		}
		const hit = past.filter(({ id }) => (state.memory.past![id].hurt ?? -Infinity) > ai.tick - FIGHT_ON * ai.session.tickRate)
		const busy = past.filter((unit) => hit.some((other) => distSq(unit, other) <= FIGHT_NEAR * FIGHT_NEAR)).map((unit) => unit.id)
		const gone = past.map((unit) => unit.id).filter((id) => !busy.includes(id))
		// (those on their way back already are left to it: told again, the order would only be the same)
		const back = squad
			.units()
			.filter((unit) => gone.includes(unit.id) && unit.own?.order !== 'move')
			.map((unit) => unit.id)
		if (back.length && squad.mayResend()) squad.order({ type: 'move', point: at }, back)
		const here = past.length ? squad.data.units.filter((id) => !gone.includes(id) && !busy.includes(id)) : squad.data.units
		if (foes.length) {
			state.phase = 'fighting'
			// one foe at a time for the whole squad: chosen again when it is gone, or what stands idle is sent again. With
			// the micro module fighting for the squad (C2), it is the one that chooses, and writes whom here
			const chosen = foes.find((foe) => foe.id === state.memory.foe)
			const idle = squad.idleUnits().filter((unit) => !gone.includes(unit.id) && !busy.includes(unit.id))
			if (chosen && !idle.length) return
			if (ai.made<Micro>('micro')?.manages(squad)) {
				if (idle.length && squad.mayResend())
					squad.fight(
						chosen ?? foes.nearest(middle)!,
						idle.map((unit) => unit.id),
						chosen?.id
					)
				return
			}
			const foe = chosen ?? foes.nearest(middle)!
			state.memory.foe = foe.id
			squad.fight(foe, chosen ? idle.map((unit) => unit.id) : here)
			return
		}
		state.phase = 'holding'
		delete state.memory.foe
		// nothing to fight: back to the place, for those that wandered off after it
		if (!squad.mayResend()) return
		const strayed = squad.units().filter((unit) => !unit.own?.order && distSq(unit, at) > (radius / 2) * (radius / 2))
		if (strayed.length)
			squad.fight(
				at,
				strayed.map((unit) => unit.id)
			)
	},
	where: (_ai, _squad, state) => state.data.at,
	handles: ['regroup'] })
