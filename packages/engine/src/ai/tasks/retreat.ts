/**
 * The kit's `retreat` task (design review B10): falls back to a place: done `retreated`
 */
import type { Vec2 } from '#engine/math'
import { defineTask, type TaskMemory } from '../task'
import { arrive } from './shared'

/**
 * What the `retreat` task is given: where to (home when left out), and why, for the report
 *
 * @beta
 */
export type RetreatData = {
	at?: Vec2
	why?: string
}

/**
 * Falls back to a place: done `retreated`
 *
 * @beta
 */
export const RETREAT = defineTask<RetreatData, TaskMemory>({ id: 'retreat', fighting: false,
	start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		const at = state.data.at
		if (at) squad.order({ type: 'move', point: at })
	},
	think: arrive('retreated'),
	where: (_ai, _squad, state) => state.data.at,
	handles: ['retreat', 'regroup'] })
