/**
 * The kit's `gather` task (design review B10): gathers at a rally: done `arrived` once enough are there, or the time is up
 */
import { distSq, type Vec2 } from '#engine/math'
import { defineTask, type TaskMemory } from '../task'

/**
 * What the `gather` task is given
 *
 * @beta
 */
export type GatherData = {
	at: Vec2
	/** The share of the squad there that is enough: all when left out */
	minForces?: number
	/** Seconds it waits at most */
	seconds?: number
}

/**
 * Gathers at a rally: done `arrived` once enough are there, or the time is up
 *
 * @beta
 */
export const GATHER = defineTask<GatherData, TaskMemory>({ id: 'gather', fighting: false,
	start(ai, squad, state) {
		state.phase = 'gathering'
		state.phaseSince = ai.tick
		squad.order({ type: 'move', point: state.data.at })
	},
	think(ai, squad, state) {
		const at = state.data.at
		const units = squad.units()
		const spread = squad.spread()
		const there = units.filter((unit) => distSq(unit, at) <= spread * spread).length
		const share = state.data.minForces ?? 1
		const seconds = state.data.seconds
		const ready = there >= Math.max(1, Math.ceil(squad.data.size * share))
		const waited = seconds !== undefined && ai.tick - state.since >= seconds * ai.session.tickRate
		if (ready || waited) {
			squad.finish('arrived')
			return
		}
		// those that came in since, or stood idle elsewhere: to the rally
		const lost = squad.idleUnits().filter((unit) => distSq(unit, at) > spread * spread)
		if (lost.length && squad.mayResend())
			squad.order(
				{ type: 'move', point: at },
				lost.map((unit) => unit.id)
			)
	},
	where: (_ai, _squad, state) => state.data.at,
	handles: ['regroup'] })
