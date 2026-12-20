/**
 * The kit's `harass` task (design review B10): goes for the workers at a place, one at a time, round their army where told
 */
import { distSq } from '#engine/math'
import type { Micro } from '../micro'
import { FIGHT_REACH } from '../reach'
import { defineTask } from '../task'
import { type FightData, type FightMemory, goFight, placeOf, planRoute, watchFight } from './shared'

/**
 * Goes for the workers at a place, one at a time, round their army where told
 *
 * @beta
 */
export const HARASS = defineTask<FightData, FightMemory>({ id: 'harass', start(ai, squad, state) {
		planRoute(ai, squad, state)
		goFight(ai, squad, state)
	},
	think(ai, squad, state) {
		watchFight(ai, squad, state)
		if (squad.done !== undefined || state.phase === 'regrouping') return
		const at = placeOf(ai, state)!
		const middle = squad.centre()
		if (!middle || distSq(middle, at) > FIGHT_REACH * FIGHT_REACH) return
		// once there, the workers first: what keeps their economy going
		const workers = ai.view.enemies.units().alive().workers().near(at, FIGHT_REACH)
		const prey = state.memory.prey
		if (prey !== undefined && workers.has(prey)) return
		const next = workers.nearest(middle)
		if (!next) return
		state.memory.prey = next.id
		// the micro module fighting for the squad sends whom it hits, the prey first (`Micro.target`): told by both, the
		// units would be told the same twice. Without it, the task sends
		// fought by its units where the micro does not take the squad (or the brain has none)
		if (!ai.made<Micro>('micro')?.manages(squad)) squad.fight(next, squad.data.units, next.id)
	},
	where: (ai, _squad, state) => placeOf(ai, state) })
