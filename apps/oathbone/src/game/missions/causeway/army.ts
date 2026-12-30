/** Four thousand riders on the low fields: at noon they come down from the west, tent by tent, and the whole of the plan can be seen from the dyke */
import { type Mission, stance, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { byDifficulty, order } from '../../lib/index'
import { RIDER, THROWER } from './places'

/** Where they make halt, some at each */
const HALTS = [
	[60, 138],
	[78, 128],
	[92, 142],
	[100, 124],
	[116, 138],
	[126, 124],
	[138, 144],
	[152, 136]
] as const
const EACH = { easy: 6, normal: 7, hard: 8 }
/** Seconds from one band to the next */
const APART = 2.2

export function theArmy(mission: Mission) {
	const comes = mission.timer<{ band: number }>({
		id: 'army',
		run(world, { band }) {
			const from = world.map.path('army').at(0)
			const [x, z] = HALTS[HALTS.length - 1 - band]
			const units = Array.from({ length: byDifficulty(world, EACH) }, (_, i) =>
				world.spawn(
					i % 4 === 3 ? THROWER : RIDER,
					ENEMY,
					{ x: from.x - Math.floor(i / 3) * 2.6, z: from.z + ((i % 3) - 1) * 2 },
					{ facing: from.facing }
				)
			)
			for (const [i, one] of units.entries()) {
				// (they strike at whoever is in their way, and do not go looking: there is nobody down there worth it)
				one.set(stance, 'defensive')
				order(world, [one], { type: 'move', point: { x: x + ((i % 3) - 1) * 2.4, z: z + (Math.floor(i / 3) - 1) * 2.2 } })
			}
		}
	})
	return {
		pour(world: World): void {
			HALTS.forEach((_, band) => world.timers.after(0.5 + band * APART, comes, { band }))
			world.reveal(world.player(PLAYER).team, { x: 106, z: 134 }, 56, 99_999, { quiet: true })
		}
	}
}
export type Army = ReturnType<typeof theArmy>
