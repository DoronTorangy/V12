/**
 * The kit's `attack` task (design review B10): attacks a place or a target, by a way round where told: done `cleared` with nothing left to fight there, `lost` with its target gone
 */
import { defineTask } from '../task'
import { type FightData, type FightMemory, goFight, placeOf, planRoute, watchFight } from './shared'

/**
 * Attacks a place or a target, by a way round where told: done `cleared` with nothing left to fight there, `lost` with its target gone
 *
 * @beta
 */
export const ATTACK = defineTask<FightData, FightMemory>({ id: 'attack', start(ai, squad, state) {
		planRoute(ai, squad, state)
		goFight(ai, squad, state)
	},
	think: watchFight,
	where: (ai, _squad, state) => placeOf(ai, state) })
