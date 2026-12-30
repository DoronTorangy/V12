/**
 * What sleeps in the old tunnels: embermaws curled up in the last warmth. A few people on their way past do not wake them; a host does.
 * They stir first, and that is the time to stand still or to be gone
 */
import { applyBuff, exactMath, hasBuff, type Mission, removeBuff, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { byDifficulty } from '../../lib/index'
import { DUSK, ownNear, spot } from './places'

const COUNT = { easy: 2, normal: 3, hard: 4 }
/** How many may be near without a sound, and how soon the rest are heard: 1 wakes them */
const QUIET = 7
const LOUD = 0.05
const HEARS = 9
const ASLEEP = 100000

export function theSleepers(mission: Mission) {
	const stirring = mission.component<number>({ id: 'stirring', default: () => 0 })
	const sleeping = (world: World) => world.find({ owner: DUSK, type: 'embermaw' }).filter((one) => one.alive && hasBuff(one, 'asleep'))

	const listen = mission.timer({
		id: 'sleepers',
		run(world, _data: undefined, timer) {
			const them = sleeping(world)
			if (!them.length) return world.timers.cancel(timer.id)
			const all = world.find({ owner: DUSK, type: 'embermaw' }).filter((one) => one.alive)
			const loud = ownNear(world, spot(world, 'sleepers'), HEARS).length - QUIET
			const was = world.state(stirring)
			// (one of them hurt wakes the rest)
			const now = all.length > them.length ? 1 : Math.max(0, was + (loud > 0 ? loud * LOUD : -0.15))
			world.setState(stirring, now)
			if (was < 0.4 && now >= 0.4 && now < 1) {
				world.message(PLAYER, 'coldmountain.sleepers.stir')
				for (const one of them) world.fx('embers', { on: one, params: { rate: 20 } })
			}
			if (now < 1) return
			for (const one of them) removeBuff(world, one, 'asleep')
		}
	})

	return {
		lieDown(world: World): void {
			const at = spot(world, 'sleepers')
			const count = byDifficulty(world, COUNT)
			for (let i = 0; i < count; i++) {
				const turn = 0.6 + i * 1.5
				const one = world.spawn('embermaw', DUSK, { x: at.x + exactMath.cos(turn) * 3.6, z: at.z + exactMath.sin(turn) * 3.6 }, { facing: turn })
				applyBuff(world, one, 'asleep', ASLEEP)
			}
			world.timers.every(1, listen, {})
		}
	}
}
export type Sleepers = ReturnType<typeof theSleepers>
