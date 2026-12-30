/**
 * Who lives in the street: a few of them are out in it from the beginning. As the queen's people come near they go in at the
 * nearest door, so that `turn` finds it empty; at dusk some are out again, and once the wood burns nobody is. Nobody can hurt them here: what becomes of them is told
 * at the end (`cinematics/wood/smoke.ts`)
 */
import type { Mission, Vec2, World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { away, order } from '../../lib/index'
import { gone } from './fell'
import { HALL, STREET } from './places'

const street = (x: number, z: number): Vec2 => ({ x: STREET.from.x + x, z: STREET.from.z + z })
/** The house that stands on the ground, and the hall */
const DOORS: readonly Vec2[] = [street(28.5, 9.4), { x: HALL.x, z: HALL.z - 5 }]
const WHO: readonly [type: string, place: Vec2, facing: number][] = [
	['woodmother', street(15.4, 4.2), 0.4],
	['woodchild', street(16.3, 4.4), 0.2],
	['woodelder', street(20.2, 4.4), -1.6],
	['woodsmall', street(25.2, 5.6), 2.6],
	['woodmother', street(26.1, 5.9), 3.4],
	['woodelder', street(36.4, 3.2), 1.2],
	['woodchild', street(38, 4.6), 4.2],
	['woodmother', street(46, 6.8), 5]
]
/** How near a soldier may come: near enough to see them go */
const FEARS = 10

export function theVillagers(mission: Mission) {
	const theirs = mission.component<{ ids: number[]; all: boolean; watched: boolean }>({
		id: 'villagers',
		default: () => ({ ids: [], all: false, watched: false })
	})
	const goes = mission.timer({
		id: 'villagersGo',
		run(world) {
			const { ids, all, watched } = world.state(theirs)
			if (!ids.length) return
			const comers = world.find({ owner: PLAYER }).filter((one) => one.alive && one.isUnit)
			const left = ids.filter((id) => {
				const one = world.get(id)
				if (!one?.alive) return false
				const [door] = [...DOORS].sort((a, b) => away(a, one.pos) - away(b, one.pos))
				if (one.currentOrder && away(one.pos, door) < 1.6) {
					gone(world, one)
					return false
				}
				if (!one.currentOrder && (all || comers.some((other) => away(other.pos, one.pos) < FEARS))) order(world, [one], { type: 'move', point: door })
				return true
			})
			if (left.length !== ids.length) world.setState(theirs, { ids: left, all, watched })
		}
	})
	/** Nobody is in the street: for a film that finds it so */
	const empty = (world: World): void => {
		for (const id of world.state(theirs).ids) {
			const one = world.get(id)
			if (one?.alive) gone(world, one)
		}
		world.setState(theirs, { ...world.state(theirs), ids: [] })
	}
	return {
		empty,
		/** They are out in the street (again) */
		begin(world: World): void {
			empty(world)
			const ids = WHO.map(([type, place, facing]) => world.spawn(type, ENEMY, place, { facing }).id)
			if (!world.state(theirs).watched) world.timers.every(0.5, goes, {})
			world.setState(theirs, { ids, all: false, watched: true })
		},
		/** The wood is on fire: all of them, wherever anybody is */
		inside: (world: World) => void world.setState(theirs, { ...world.state(theirs), all: true })
	}
}
