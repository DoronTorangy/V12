/** The camp before dark: food, soldiers, something that shoots. What counts is that they stand, not where */
import type { Mission, World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { byDifficulty, reinforce } from '../../lib/index'
import { CAMP } from './places'

/** One of each has to stand */
export const NEEDED = ['ashhall', 'cinderstore', 'slagpit', 'slagspout'] as const
const START = { easy: { gold: 700, lumber: 420 }, normal: { gold: 600, lumber: 340 }, hard: { gold: 500, lumber: 280 } }

export function theCamp(mission: Mission) {
	const quest = mission.objective({ id: 'camp', text: 'quest.wood.camp', detail: 'quest.wood.camp.detail' })
	const built = (world: World) => {
		const mine = world.find({ owner: PLAYER }).filter((one) => one.alive && one.isBuilding && one.operational)
		return NEEDED.filter((type) => mine.some((one) => one.def.id === type)).length
	}
	const counts = mission.timer({
		id: 'campCounts',
		run(world) {
			if (world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open')
				world.objectives.progress(PLAYER, quest.id, built(world))
		}
	})
	return {
		quest,
		built,
		stands: (world: World) => built(world) === NEEDED.length,
		/** The hall is up as it begins: the first thing that stands in this wood */
		settle(world: World): void {
			Object.assign(world.player(PLAYER).resources, byDifficulty(world, START))
			world.spawn('ashhall', PLAYER, CAMP)
			const { x, z } = CAMP
			reinforce(world, { player: PLAYER, units: { ashraker: 6 }, at: { x: x - 1, z: z + 5 }, exact: true, facing: 0 })
			reinforce(world, { player: PLAYER, units: { shardrunner: 4, slagbarrel: 2 }, at: { x: x + 7, z: z - 6 }, exact: true, facing: Math.PI / 2 })
			world.timers.every(1, counts, {})
		},
		give: (world: World) => world.objectives.add(PLAYER, quest, { progress: { value: built(world), max: NEEDED.length } })
	}
}
