/**
 * The kit's `drop` task: a squad carried by transports to a place it cannot walk to (an island, across a river, behind
 * the enemy's walls), let out on the land nearest it: done `landed`, its `then` after (an attack where it landed)
 */
import { type Vec2 } from '#engine/math'
import type { Squad } from '../squads'
import { defineTask } from '../task'

/**
 * What the `drop` task is given: where it lands, and the transports that carry it (the brain's units, not of the
 * squad: they are let go of once they have let it out)
 *
 * @beta
 */
export type DropData = {
	at: Vec2
	transports: number[]
}

/**
 * What the `drop` task remembers: since when it waits for its units to get in
 *
 * @beta
 */
export type DropMemory = {
	/** When it began to wait for its units to get in, in seconds of the game */
	waiting?: number
	/** When the transports were sent off, in seconds of the game */
	sailed?: number
}

/** Seconds it waits for its units to get in before it sails with those that did */
const BOARDING_WAIT = 20
/** Seconds after the transports are sent off before their having no order is taken for their having stopped */
const SEEN_AFTER = 2

/** The transports of the task that are still the brain's and afloat, with room or not */
const transportsOf = (squad: Squad, ids: readonly number[]) => {
	const { view } = squad.squads.ai
	return ids.filter((id) => view.mine.has(id) && (view.byId(id)?.health ?? 0) > 0)
}

/**
 * Carries the squad to a place by its transports: each unit told to get into one (shared out as they have room), the
 * transports sent off once all are in (or after `BOARDING_WAIT` seconds, with those that are), and told to let them out
 * on the land nearest the place. Done `landed` once they are all out; `lost` with no transport left to carry them
 *
 * @beta
 */
export const DROP = defineTask<DropData, DropMemory>({ id: 'drop', fighting: false,
	// aboard, the squad is nowhere to regroup at, nor to reinforce or retreat from
	handles: ['regroup', 'retreat', 'reinforce'],
	start(ai, squad, state) {
		state.phase = 'boarding'
		state.phaseSince = ai.tick
		state.memory.waiting = ai.time
		const transports = transportsOf(squad, state.data.transports)
		if (!transports.length) return
		// shared out in turn: the first to the first, the second to the second...
		squad.data.units.forEach((unit, i) => squad.order({ type: 'board', target: transports[i % transports.length] }, [unit]))
	},
	think(ai, squad, state) {
		const { view } = ai
		const transports = transportsOf(squad, state.data.transports)
		const units = [...squad.units()]
		const aboard = units.filter((unit) => unit.own?.hidden)
		if (!units.length) return
		if (state.phase === 'boarding') {
			if (!transports.length) return squad.finish('lost')
			const waited = ai.time - (state.memory.waiting ?? ai.time)
			if (aboard.length < units.length && waited < BOARDING_WAIT) return
			if (!aboard.length) return squad.finish('lost')
			state.phase = 'sailing'
			state.phaseSince = ai.tick
			state.memory.sailed = ai.time
			ai.send({ type: 'order', entities: transports, order: { type: 'unload', point: state.data.at } })
			return
		}
		// sailing: done once every unit that got in is out again
		if (!aboard.length) {
			squad.finish('landed')
			return
		}
		// (the order sent is seen a think or two later: not taken for one stopped short meanwhile)
		if (ai.time - (state.memory.sailed ?? ai.time) < SEEN_AFTER) return
		if (!transports.length || transports.every((id) => !view.byId(id)?.own?.order)) {
			// the transports stopped short of it (no land in reach there): let out wherever they are
			if (transports.length) ai.send({ type: 'order', entities: transports, order: { type: 'unload' } })
			else squad.finish('lost')
		}
	},
	where: (_ai, _squad, state) => state.data.at })
