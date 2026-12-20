/**
 * The kit's `creep` task (design review B10): takes a camp of creeps: done `cleared` once the map says the camp is
 */
import { distSq } from '#engine/math'
import type { Vec2 } from '#engine/math'
import { defineTask } from '../task'
import { type FightMemory, goFight, watchFight } from './shared'

/**
 * What the `creep` task is given: the camp
 *
 * @beta
 */
export type CreepData = {
	at: Vec2
}

/**
 * Takes a camp of creeps: done `cleared` once the map says the camp is
 *
 * @beta
 */
export const CREEP = defineTask<CreepData, FightMemory>({ id: 'creep', start: goFight,
	think(ai, squad, state) {
		const at = state.data.at
		// cleared, as the map's camps say: the creeps gone, whatever stands about
		const camp = ai.view.camps().find((each) => distSq(each, at) < 4 * 4)
		if (camp?.cleared) {
			squad.finish('cleared')
			return
		}
		watchFight(ai, squad, state)
	},
	where: (_ai, _squad, state) => state.data.at })
