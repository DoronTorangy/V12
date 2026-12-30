/** What is off the way, and worth it: the net-menders' island, the wreck under the cliff, and the kilns on the hill */
import { earn, type Mission, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { type Band, placeOf, reinforce } from '../../lib/index'
import { RAID, visited } from './places'

/** Who holds each, until somebody comes */
const GUARDS: Record<'island' | 'wreck', Band> = { island: { shardrunner: 3, slagbarrel: 1 }, wreck: { shardrunner: 2, embermaw: 1, slagbarrel: 1 } }
/** What was in the last ship's hold */
const HOLD = { gold: 500, lumber: 120 }
/** Who was made to mend nets for the wrong people */
const MENDERS: Folk[] = ['netmender', 'netmender', 'netmender', 'barbcaster', 'barbcaster']

type Aside = 'menders' | 'wreck' | 'upper'

/** Whether a camp still has a hall, of any tier */
export const hasHall = (world: World, player: typeof ENEMY | typeof RIVAL): boolean => {
	for (const one of world.index.ownedBy(player)) if (one.alive && one.def.tags?.includes('hall')) return true
	return false
}

export function theAsides(mission: Mission) {
	const quests = {
		menders: mission.objective({ id: 'menders', text: 'quest.harbor.menders', required: false }),
		wreck: mission.objective({ id: 'wreck', text: 'quest.harbor.wreck', required: false }),
		upper: mission.objective({ id: 'upper', text: 'quest.harbor.upper', required: false })
	}
	const guards = mission.component<Record<string, number[]>>({ id: 'guards', default: () => ({}) })
	const statusOf = (world: World, aside: Aside) => world.objectives.of(PLAYER).find(({ id }) => id === quests[aside].id)?.status
	const guarded = (world: World, place: 'island' | 'wreck') => (world.state(guards)[place] ?? []).some((id) => world.get(id)?.alive)

	function give(world: World, aside: Aside): void {
		if (!statusOf(world, aside)) world.objectives.add(PLAYER, quests[aside])
	}

	const look = mission.timer({
		id: 'asides',
		run(world) {
			if (statusOf(world, 'menders') !== 'done' && visited(world, 'island', 9) && !guarded(world, 'island')) {
				give(world, 'menders')
				world.objectives.complete(PLAYER, quests.menders.id)
				const { x, z } = placeOf(world, 'island')
				for (const [i, type] of MENDERS.entries()) world.spawn(type, PLAYER, { x: x - 3 + i * 1.4, z: z - 2 }, { facing: 0 })
				world.dialog.say(PLAYER, { speaker: 'pell', text: 'harbor.menders.free', seconds: 3 })
			}
			if (visited(world, 'wreck', 12)) give(world, 'wreck')
			if (statusOf(world, 'wreck') === 'open' && visited(world, 'wreck', 5) && !guarded(world, 'wreck')) {
				world.objectives.complete(PLAYER, quests.wreck.id)
				for (const [kind, amount] of Object.entries(HOLD)) earn(world.player(PLAYER).resources, kind, amount)
				world.dialog.say(PLAYER, { speaker: 'whalebane', text: 'harbor.wreck.found', seconds: 3 })
			}
			if (statusOf(world, 'upper') === 'open' && !hasHall(world, ENEMY)) world.objectives.complete(PLAYER, quests.upper.id)
		}
	})

	return {
		quests,
		give,
		begin(world: World): void {
			const held = Object.entries(GUARDS).map(([place, units]) => [place, reinforce(world, { player: RAID, units, at: place }).map(({ id }) => id)])
			world.setState(guards, Object.fromEntries(held))
			world.timers.every(1, look, {})
		},
		/** At the end nothing is left open: what was not done was not done */
		close(world: World): void {
			for (const aside of Object.keys(quests) as Aside[]) if (statusOf(world, aside) === 'open') world.objectives.fail(PLAYER, quests[aside].id)
		}
	}
}
