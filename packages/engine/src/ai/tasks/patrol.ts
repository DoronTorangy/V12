/**
 * The kit's `patrol` task (design review B10): walks a round of places for ever, fighting what it meets
 */
import { distSq } from '#engine/math'
import { defineTask } from '../task'
import { foesNear, PATROL_ARRIVE } from './shared'
import type { RoundData } from './scout'
import type { RoundMemory } from './scout'

/**
 * Walks a round of places for ever, fighting what it meets
 *
 * @beta
 */
export const PATROL = defineTask<RoundData, RoundMemory>({ id: 'patrol', start(ai, squad, state) {
		const points = state.data.points
		const next = state.memory.next ?? 0
		state.memory.next = next
		state.phase = 'going'
		state.phaseSince = ai.tick
		if (points[next]) squad.fight(points[next])
	},
	think(ai, squad, state) {
		const points = state.data.points
		if (!points.length) {
			squad.finish('lost')
			return
		}
		let next = state.memory.next ?? 0
		const middle = squad.centre()
		if (!middle) return
		const fighting = foesNear(ai, middle).length > 0
		if (state.phase !== 'regrouping') {
			const phase = fighting ? 'fighting' : 'going'
			if (phase !== state.phase) {
				state.phase = phase
				state.phaseSince = ai.tick
			}
		}
		if (state.phase === 'regrouping') return
		const at = points[next]
		// there, with nothing to fight: on to the next place of the round, the first after the last
		const there = PATROL_ARRIVE + Math.sqrt(squad.data.units.length)
		if (!fighting && distSq(middle, at) < there * there) {
			next = (next + 1) % points.length
			state.memory.next = next
			state.phaseSince = ai.tick
			squad.fight(points[next])
			return
		}
		// what stands idle short of it lost its order (a fight over, a path ended): on to the place again
		if (!squad.mayResend()) return
		const idle = squad.idleUnits().filter((unit) => distSq(unit, at) >= there * there)
		if (idle.length)
			squad.fight(
				at,
				idle.map((unit) => unit.id)
			)
	},
	where: (_ai, _squad, state) => state.data.points[state.memory.next ?? 0] })
