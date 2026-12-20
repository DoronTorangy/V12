/**
 * The kit's `escort` task (design review B10): follows a unit and fights what comes near it: done `lost` with it gone
 */
import { point } from '../geometry'
import { FIGHT_REACH } from '../reach'
import { defineTask, type TaskMemory } from '../task'
import { foesNear } from './shared'

/**
 * What the `escort` task is given
 *
 * @beta
 */
export type EscortData = {
	/** Whom it follows */
	target: number
}

/**
 * Follows a unit and fights what comes near it: done `lost` with it gone
 *
 * @beta
 */
export const ESCORT = defineTask<EscortData, TaskMemory>({ id: 'escort', start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		squad.order({ type: 'follow', target: state.data.target })
	},
	think(ai, squad, state) {
		const target = ai.view.byId(state.data.target)
		if (!target || target.health <= 0) {
			squad.finish('lost')
			return
		}
		const foes = foesNear(ai, target, FIGHT_REACH)
		if (foes.length) {
			// what comes near it is fought; once gone, it is followed again
			if (state.phase !== 'fighting') {
				state.phase = 'fighting'
				state.phaseSince = ai.tick
				squad.fight(target)
			}
			return
		}
		const idle = squad.idleUnits()
		const fought = state.phase === 'fighting'
		if (fought || (idle.length && squad.mayResend())) {
			state.phase = 'going'
			state.phaseSince = ai.tick
			// after a fight, those not following it already (one that never left it is not told again); else those idle
			const off = fought ? squad.units().filter((unit) => unit.own?.order !== 'follow') : idle
			if (off.length)
				squad.order(
					{ type: 'follow', target: target.id },
					off.map((unit) => unit.id)
				)
		}
	},
	where: (ai, _squad, state) => {
		const target = ai.view.byId(state.data.target)
		return target && point(target)
	},
	handles: ['regroup'] })
