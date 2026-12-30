/**
 * Patience: a tortoise as big as a cart, with a lamp on her back, who carries those who cannot walk the road. She plods along it behind Orsen,
 * never past him nor past where the mission has got to, and stands while there are enemies about. She is slow, and the sea is not. Only through
 * the harbour gate she goes ahead of everybody (`goesIn`): wherever Orsen stands then, she is not kept waiting for him
 */
import { type Entity, type Mission, stance, type World } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../../ids'
import { order } from '../../lib/index'
import { orsenOf, patienceOf } from './places'

/** How far behind Orsen she keeps, how near an enemy has to be for her to stop, and how far she is told to go at once */
const BEHIND = 4
const FEARS = 8
const STRIDE = 9

export function thePatience(mission: Mission) {
	/** How far along the road she may come, and whether she goes there by herself */
	const leave = mission.component<{ until: number; alone: boolean }>({ id: 'patience', default: () => ({ until: 0, alone: false }) })
	const alongOf = (world: World, one: Entity) => world.map.path('road').nearest(one.pos).along

	const plods = mission.timer({
		id: 'patience',
		run(world) {
			const [her, orsen] = [patienceOf(world), orsenOf(world)]
			if (!her?.alive || !orsen) return
			const at = alongOf(world, her)
			const { until, alone } = world.state(leave)
			const goal = alone ? until : Math.min(until, alongOf(world, orsen) - BEHIND)
			const afraid =
				!alone &&
				world.query({ near: her, radius: FEARS, is: 'enemy', of: PLAYER, kinds: ['unit'] }).some((foe) => foe.def.attacks?.length && !foe.def.ignored)
			if (afraid || goal - at < 1) {
				if (her.currentOrder?.type === 'move') world.issue({ type: 'stop', player: her.owner, entities: [her.id] })
			} else order(world, [her], { type: 'move', point: world.map.path('road').at(Math.min(goal, at + STRIDE)) })
		}
	})

	const allow = (world: World, point: string, alone: boolean) =>
		world.setState(leave, { until: world.map.path('road').nearest(world.map.point(point)).along, alone })

	return {
		comes(world: World): void {
			const { x, z, facing } = world.map.point('patience')
			// (she snaps at who comes near, and chases nobody)
			world.spawn('harborshell', ALLY, { x, z }, { facing, name: 'patience' }).set(stance, 'defensive')
			world.timers.every(1, plods, {})
		},
		/** She may come as far as a place beside the road */
		upTo: (world: World, point: string) => allow(world, point, false),
		/** The gate is open, and she needs nobody to show her the way */
		goesIn: (world: World) => allow(world, 'gate', true)
	}
}
export type Tortoise = ReturnType<typeof thePatience>
