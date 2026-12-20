/**
 * The kit's `capture` task (design review B10): takes a capture point of the game (`capturePack`): done `captured`, or `lost` where it is gone
 */
import { type Vec2 } from '#engine/math'
import { defineTask, type TaskMemory } from '../task'
import { capturePointsOf } from './shared'

/**
 * What the `capture` task is given
 *
 * @beta
 */
export type CaptureData = {
	/** The capture point, by id (`capturePack`) */
	point: string
	at?: Vec2
}

/**
 * Takes a capture point of the game (`capturePack`): done `captured`, or `lost` where it is gone
 *
 * @beta
 */
export const CAPTURE = defineTask<CaptureData, TaskMemory>({ id: 'capture', start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		const at = state.data.at
		if (at) squad.fight(at)
	},
	think(ai, squad, state) {
		const found = capturePointsOf(ai).find((each) => each.id === state.data.point)
		if (!found) return squad.finish('lost')
		if (found.owner === ai.playerId) return squad.finish('captured')
		state.data.at = { x: found.x, z: found.z }
		// what was pushed out, or stands idle short of it, is sent in again
		const idle = squad.idleUnits()
		if (idle.length && squad.mayResend())
			squad.fight(
				{ x: found.x, z: found.z },
				idle.map((unit) => unit.id)
			)
	},
	where: (_ai, _squad, state) => state.data.at,
	handles: ['regroup', 'reinforce'] })
