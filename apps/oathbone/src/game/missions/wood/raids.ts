/**
 * Who comes out of the trees. Bands along the ways, at the loggers first and now and then at the camp: the more of the hanging lamps
 * still burn, the more of them know where to come. And the lamps themselves
 */
import { type Entity, entityDied, type Mission, stance, type Vec2, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { away, type Band, byDifficulty, order, reinforce } from '../../lib/index'
import { ARCHER, CLEARINGS, DANCER, NEEDLE } from './places'

/** By clearing: the bands that come while it is cut, each from its own way, as so much of it is down */
export const BANDS: { at: number; from: string; units: Band }[][] = [
	[
		{ at: 0.3, from: 'raid-1a', units: { [NEEDLE]: 3 } },
		{ at: 0.7, from: 'raid-1b', units: { [NEEDLE]: 3, [ARCHER]: 1 } }
	],
	[
		{ at: 0.1, from: 'raid-2b', units: { [NEEDLE]: 3, [ARCHER]: 1 } },
		{ at: 0.45, from: 'raid-2a', units: { [NEEDLE]: 4, [ARCHER]: 1 } },
		{ at: 0.8, from: 'raid-2b', units: { [NEEDLE]: 4, [ARCHER]: 2 } }
	],
	[
		{ at: 0.1, from: 'raid-3a', units: { [NEEDLE]: 4, [ARCHER]: 2 } },
		{ at: 0.45, from: 'raid-3b', units: { [NEEDLE]: 5, [ARCHER]: 2 } },
		{ at: 0.8, from: 'raid-3a', units: { [NEEDLE]: 5, [ARCHER]: 2, [DANCER]: 1 } }
	],
	[
		{ at: 0.1, from: 'raid-4a', units: { [NEEDLE]: 5, [ARCHER]: 3 } },
		{ at: 0.45, from: 'raid-4b', units: { [NEEDLE]: 5, [ARCHER]: 3, [DANCER]: 1 } },
		{ at: 0.8, from: 'raid-4a', units: { [NEEDLE]: 6, [ARCHER]: 3, [DANCER]: 2 } }
	]
]
/** At the camp, from the second clearing on, each a little more */
const AT_CAMP: Band[] = [{ [NEEDLE]: 3 }, { [NEEDLE]: 3, [ARCHER]: 1 }, { [NEEDLE]: 4, [ARCHER]: 2 }, { [NEEDLE]: 4, [ARCHER]: 2, [DANCER]: 1 }]

/** For how many lamps that still burn one more of them comes */
const LAMPS = { easy: 9, normal: 8, hard: 3 }
/** How many fewer needles and dancers a large band has: whoever leads is in its middle, and their own soldiers stand in the way out */
const FEWER = { easy: 2, normal: 1, hard: 0 }

export function theRaids(mission: Mission) {
	const quest = mission.objective({ id: 'lamps', text: 'quest.wood.lamps', detail: 'quest.wood.lamps.detail', required: false })
	const camp = mission.component<number>({ id: 'campRaids', default: () => 0 })
	const lamps = (world: World) => world.find({ type: 'hanginglamp' }).filter((one) => one.alive)

	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.id !== 'hanginglamp' || !world.objectives.has(PLAYER, quest.id)) return
		const { progress, status } = world.objectives.get(PLAYER, quest.id)
		if (status !== 'open') return
		const most = progress?.max ?? 1
		world.objectives.progress(PLAYER, quest.id, most - lamps(world).length)
		if (!lamps(world).length) world.objectives.complete(PLAYER, quest.id)
	})

	/** One more needle for every few lamps that see */
	const seen = (world: World, units: Band): Band => ({
		...units,
		...((units[DANCER] ?? 0) > 1 && { [DANCER]: Math.max(units[DANCER]! - byDifficulty(world, FEWER), 1) }),
		[NEEDLE]:
			Math.max((units[NEEDLE] ?? 0) - ((units[NEEDLE] ?? 0) > 4 ? byDifficulty(world, FEWER) : 0), 0) +
			(world.objectives.has(PLAYER, quest.id) ? Math.floor(lamps(world).length / byDifficulty(world, LAMPS)) : 0)
	})

	/** Whoever has lost what they came for looks for the next */
	const hunts = mission.timer({
		id: 'hunts',
		run(world) {
			for (const one of world.find({ owner: ENEMY })) {
				if (!one.alive || !one.isUnit || one.def.ignored || one.currentOrder || one.get(stance) === 'defensive') continue
				const targets = world.find({ owner: PLAYER }).filter((each) => each.alive && !each.def.ignored)
				const [near] = targets.sort((a, b) => away(a.pos, one.pos) - away(b.pos, one.pos) || a.id - b.id)
				if (near) order(world, [one], { type: 'attackMove', point: { x: near.pos.x, z: near.pos.z } })
			}
		}
	})

	return {
		lampsQuest: quest,
		begin: (world: World) => void world.timers.every(3, hunts, {}),
		giveLamps(world: World): void {
			if (lamps(world).length) world.objectives.add(PLAYER, quest, { progress: { value: 0, max: lamps(world).length } })
		},
		/** The band of a clearing, by its number and the band's, both from 0 */
		send(world: World, clearing: number, nth: number): Entity[] {
			const { from, units } = BANDS[clearing][nth]
			const { x, z } = CLEARINGS[clearing]
			return reinforce(world, { player: ENEMY, units: seen(world, units), at: from, to: { x, z: z - 3 } })
		},
		atCamp(world: World): void {
			const nth = world.state(camp)
			world.setState(camp, nth + 1)
			reinforce(world, {
				player: ENEMY,
				units: seen(world, AT_CAMP[Math.min(nth, AT_CAMP.length - 1)]),
				at: nth % 2 ? 'raid-camp-east' : 'raid-camp-north',
				to: 'camp'
			})
		},
		band(world: World, units: Band, at: string, to?: string | Vec2): Entity[] {
			const made = reinforce(world, { player: ENEMY, units, at, to })
			if (!to) for (const one of made) one.set(stance, 'defensive')
			return made
		}
	}
}
export type Raids = ReturnType<typeof theRaids>
