/**
 * The kit's `scout` task (design review B10): looks at places in turn: done `arrived` after the last
 */
import { distSq, type Vec2 } from '#engine/math'
import { CHURN_WINDOW } from '../checks'
import { defineTask } from '../task'
import { SCOUT_NEAR } from './shared'

/**
 * What the `scout` task is given
 *
 * @beta
 */
export type RoundData = {
	points: Vec2[]
}

/**
 * What the `scout` task remembers
 *
 * @beta
 */
export type RoundMemory = {
	/** The place of the round it is on */
	next?: number
	/** Times it was sent again to a place it stopped short of */
	tries?: number
}

/**
 * Looks at places in turn: done `arrived` after the last
 *
 * @beta
 */
export const SCOUT_TASK = defineTask<RoundData, RoundMemory>({ id: 'scout', fighting: false,
	start(ai, squad, state) {
		const points = state.data.points
		const next = state.memory.next ?? 0
		state.memory.next = next
		state.phase = 'going'
		state.phaseSince = ai.tick
		if (points[next]) squad.order({ type: 'move', point: points[next] })
	},
	think(ai, squad, state) {
		const points = state.data.points
		let next = state.memory.next ?? 0
		const knows = ai.def.knowledge !== false
		const at = points[next]
		if (!at) {
			squad.finish('arrived')
			return
		}
		// in sight now, or as near as the ground let it go: that is as looked at as it gets, and on to the next. Stopped
		// far from it (stuck on the way), it is sent again twice (once a few seconds have gone since it was last sent), then
		// the place is passed over, not counted as looked at
		const seen = knows && ai.knowledge.map.inSight(at)
		const stopped = ai.tick > state.phaseSince && squad.idleUnits().length === squad.data.units.length
		if (!seen && !stopped) return
		if (!seen) {
			const middle = squad.centre()
			const near = !!middle && distSq(middle, at) <= SCOUT_NEAR * SCOUT_NEAR
			if (!near) {
				const tries = (state.memory.tries ?? 0) + 1
				// not sooner than a unit may be told the same again without its stopping and starting (`AiStats.churn`)
				if (tries <= 2 && ai.tick - state.phaseSince <= CHURN_WINDOW * ai.session.tickRate) return
				state.memory.tries = tries
				if (tries <= 2) {
					state.phaseSince = ai.tick
					squad.order({ type: 'move', point: at })
					return
				}
			} else if (knows) ai.knowledge.map.look(at)
		}
		delete state.memory.tries
		next++
		state.memory.next = next
		if (next >= points.length) {
			squad.finish('arrived')
			return
		}
		state.phaseSince = ai.tick
		squad.order({ type: 'move', point: points[next] })
	},
	where: (_ai, _squad, state) => state.data.points[state.memory.next ?? 0],
	// it goes to look, not to fight: it does not turn back at the sight of them
	handles: ['regroup', 'retreat'] })
