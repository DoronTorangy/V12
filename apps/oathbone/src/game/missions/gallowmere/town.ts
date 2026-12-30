/**
 * The town while it is still one: people in its streets who carry things, stand at the bell, go to the market, and do not look at the wall. When
 * the wall falls they run, all of them, for the one door there is
 */
import { applyBuff, type Entity, type Mission, stance, type Vec2, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { PLAYER, RIVAL } from '../../../ids'
import { order } from '../../lib/index'
import { at, BELL, GATE, OUTER_Z, SOUTH_DOOR } from './places'
import { lose } from './types'

/** How many of them there are in the streets */
export const TOWNSFOLK = 28
const WHO: readonly string[] = ['salt_villager_1', 'salt_villager_2', 'salt_villager_3']
/** Where somebody has something to do: doors, the market, the bell, the well, the camps under the inner wall */
const ERRANDS: readonly Vec2[] = [
	{ x: BELL.x + 1.6, z: BELL.z - 1.4 },
	...[
		[112, 126],
		[115, 121],
		[104, 131],
		[108, 104],
		[106, 113],
		[110, 141],
		[90, 122],
		[74, 123],
		[58, 122],
		[40, 122],
		[128, 123],
		[143, 122],
		[158, 123],
		[172, 122],
		[107, 147]
	].map(([x, z]) => at(x, z))
]
/** Seconds between one who sets out and the next */
const EVERY = 1.7

export function theTown(mission: Mission) {
	const folk = mission.component<number[]>({ id: 'townsfolk', default: () => [] })
	const living = (world: World) =>
		world
			.state(folk)
			.map((id) => world.get(id))
			.filter((one): one is Entity => !!one?.alive)

	/** One of them has something to do somewhere else */
	const errand = mission.timer({
		id: 'errand',
		run(world) {
			const all = living(world)
			if (!all.length) return
			const one = all[world.rng.int(0, all.length - 1)]
			const to = ERRANDS[world.rng.int(0, ERRANDS.length - 1)]
			order(world, [one], { type: 'move', point: { x: to.x + world.rng.int(-2, 2), z: to.z + world.rng.int(-1, 1) } })
			world.timers.after(EVERY, errand, {})
		}
	})
	/** What is behind them is told to nobody twice: they run */
	const run = mission.timer({
		id: 'townRuns',
		run(world) {
			const all = living(world)
			for (const one of all) lose(world, one, 'at-home')
			order(world, all, { type: 'move', point: { x: SOUTH_DOOR.x, z: OUTER_Z + 10 } })
			world.setState(folk, [])
			world.hint(PLAYER, 'gallowmere.hint.flee', { seconds: 12 })
		}
	})

	return {
		settle(world: World): void {
			const made = Array.from({ length: TOWNSFOLK }, (_, i) => {
				const { x, z } = ERRANDS[i % ERRANDS.length]
				const one = world.spawn(WHO[i % WHO.length] as Folk, RIVAL, { x: x + (i % 3) - 1, z: z + (i % 2) }, { facing: i * 1.7 })
				applyBuff(world, one, 'at-home')
				applyBuff(world, one, 'gave-up')
				one.set(stance, 'noAttack')
				return one.id
			})
			world.setState(folk, made)
			world.timers.after(EVERY, errand, {})
		},
		/** The wall is down */
		flee(world: World): void {
			// (a dust goes up at the gate, and for a breath nobody moves)
			world.fx('dust', { at: GATE, params: { size: 4 } })
			world.timers.after(3, run, {})
		}
	}
}
