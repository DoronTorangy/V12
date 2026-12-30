/**
 * The herds of Windhollow hold the camp: whoever goes up a mountain with all they have leaves a hall behind them, and both hosts know the
 * way to it. They stand before it on their own, and as they grow few, others come up the road behind. On hard there are few, and no others
 */
import { type Mission, stance, type World } from '@v12-engine/engine'
import { ALLY } from '../../../ids'
import { away, type Band, byDifficulty, isSomeone, order, reinforce } from '../../lib/index'
import { spot } from './places'

const BAND: Record<'easy' | 'normal' | 'hard', Band> = {
	easy: { gustcleaver: 6, kitelancer: 4, hawkflint: 3, drumcaller: 1, boltwain: 1 },
	normal: { gustcleaver: 6, kitelancer: 4, hawkflint: 2, drumcaller: 1, boltwain: 1 },
	hard: { gustcleaver: 3, kitelancer: 2 }
}
/** Seconds between two looks at how many are left, and at how few others come */
const LOOKS = { easy: 45, normal: 60, hard: 0 }
const FEW = 9
/** How far from their place they are let go after somebody before they are called back */
const STRAYS = 16

export function theHerds(mission: Mission) {
	const post = (world: World) => {
		const { x, z } = spot(world, 'camp')
		return { x, z: z + 12 }
	}
	const theirs = (world: World) => world.find({ owner: ALLY }).filter((one) => one.alive && isSomeone(one))
	const comes = (world: World) => {
		const at = post(world)
		for (const one of reinforce(world, { player: ALLY, units: byDifficulty(world, BAND), at, facing: 0 })) one.set(stance, 'defensive')
	}
	const looks = mission.timer({
		id: 'herds',
		run(world) {
			const at = post(world)
			if (theirs(world).length < FEW) comes(world)
			const strayed = theirs(world).filter((one) => away(one.pos, at) > STRAYS)
			order(world, strayed, { type: 'attackMove', point: at })
		}
	})

	return {
		stand(world: World): void {
			comes(world)
			const every = byDifficulty(world, LOOKS)
			if (every) world.timers.every(every, looks, {})
		}
	}
}
