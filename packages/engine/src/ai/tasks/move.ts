/**
 * The kit's `move` task (design review B10): walks to a place: done `arrived`
 */
import { type Vec2 } from '#engine/math'
import { defineTask, type TaskMemory } from '../task'
import { arrive } from './shared'

/**
 * What the `move` task is given
 *
 * @beta
 */
export type MoveData = {
	at: Vec2
}

/**
 * Walks to a place: done `arrived`
 *
 * @beta
 */
export const MOVE = defineTask<MoveData, TaskMemory>({ id: 'move', fighting: false,
	start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		squad.order({ type: 'move', point: state.data.at })
	},
	think: arrive('arrived'),
	where: (_ai, _squad, state) => state.data.at })
