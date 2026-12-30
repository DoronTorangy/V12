/**
 * The bell on its skerry, off the road: the old kings rang it, and the sea stopped to listen. Whoever rings it has the sea stand still for most of
 * a minute, and one of those who live in it comes up to see who that was, and stays. And for as long as it is quiet, they get their breath back
 */
import { cinematic, type Mission, waitUntil, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { byDifficulty, order, reinforce } from '../../lib/index'
import { rest } from './heroes'
import { orsenOf, reached } from './places'
import type { Raiders } from './raiders'
import type { Tides } from './sea'

const LISTENS = { easy: 75, normal: 55, hard: 40 }
/** How long the bar stays dry once the village is theirs */
const DRY = { easy: 90, normal: 60, hard: 35 }

export function theBell(mission: Mission, { sea, raiders }: { sea: Tides; raiders: Raiders }) {
	const quest = mission.objective({ id: 'bell', text: 'quest.drowned.bell', detail: 'quest.drowned.bell.detail', required: false })

	const open = (world: World) => world.objectives.of(PLAYER).some(({ id, status }) => id === quest.id && status === 'open')

	const ringing = mission.sequence({
		id: 'bell',
		steps: [
			waitUntil((world) => open(world) && reached('bellNear')(world) && raiders.beaten('bell')(world)),
			(world) => {
				sea.holdsAt(world, undefined)
				sea.hush(world, byDifficulty(world, LISTENS))
				world.objectives.complete(PLAYER, quest.id)
				rest(world, 0.6)
			},
			cinematic('drowned.bell', { to: PLAYER, hold: true, wait: 'ended' }),
			(world) => {
				const shore = world.map.point('claw')
				const [claw] = reinforce(world, { player: PLAYER, units: { clawtide: 1 }, at: shore, facing: shore.facing, exact: true })
				world.fx('undertow', { at: { x: shore.x, z: shore.z } })
				const orsen = orsenOf(world)
				if (orsen) order(world, [claw], { type: 'move', point: { x: orsen.pos.x, z: orsen.pos.z } })
				world.dialog.say(PLAYER, { speaker: 'tidesworn', text: 'drowned.bell.claw', seconds: 3.5 })
			}
		]
	})

	/** The sea is over the bar, and there is no more going there */
	function missed(world: World): void {
		if (!open(world)) return
		world.objectives.fail(PLAYER, quest.id)
		sea.holdsAt(world, undefined)
	}
	/** Its time is up, unless Orsen is on his way over */
	const covered = mission.timer({
		id: 'bar',
		run(world) {
			if (!['barNear', 'skerry'].some((region) => reached(region)(world))) missed(world)
		}
	})

	return {
		quest,
		give(world: World): void {
			world.objectives.add(PLAYER, quest)
			sea.holdsAt(world, 'bar')
			world.sequences.start(ringing)
		},
		/** Nothing keeps them from it any more but the time */
		hurry: (world: World) => world.timers.after(byDifficulty(world, DRY), covered, {}),
		/** The road has gone on without it */
		missed
	}
}
export type Bell = ReturnType<typeof theBell>
