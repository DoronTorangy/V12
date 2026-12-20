/**
 * The kit's `hold` task (design review B10): stands its ground (defensive where the game has stances), where it is or at a place
 */
import { type Vec2 } from '#engine/math'
import { defineTask, type TaskMemory } from '../task'

/**
 * What the `hold` task is given
 *
 * @beta
 */
export type HoldData = {
	/** Where it holds: where it stands when left out */
	at?: Vec2
}

/**
 * Stands its ground (defensive where the game has stances), where it is or at a place
 *
 * @beta
 */
export const HOLD = defineTask<HoldData, TaskMemory>({ id: 'hold', fighting: false,
	start(ai, squad, state) {
		const at = state.data.at
		state.phase = 'holding'
		state.phaseSince = ai.tick
		// where the game has stances, a squad that holds is defensive: it fires at what comes, and keeps its place
		squad.setStance('defensive')
		if (at) squad.order({ type: 'move', point: at })
		squad.order({ type: 'hold' }, squad.data.units, !!at)
	},
	think(_ai, squad, state) {
		// a hold that was lost (a unit pushed off and idle): held again where it stands
		const idle = squad.idleUnits()
		if (idle.length && squad.mayResend())
			squad.order(
				{ type: 'hold' },
				idle.map((unit) => unit.id)
			)
		void state
	},
	where: (_ai, _squad, state) => state.data.at,
	handles: ['regroup'] })
