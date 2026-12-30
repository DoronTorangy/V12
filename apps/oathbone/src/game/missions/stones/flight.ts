/**
 * Eight herds and one ford. A herd goes ahead of whoever rides near it, along the way that leads from where it grazes to the north, and
 * stands still, lowing, when nobody does. It is over once some of it are; with four lost there are not five left to save
 */
import type { Entity, Mission, ObjectiveDef, Vec2, World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { away, order } from '../../lib/index'
import type { Fallen } from './heroes'
import type { Grass } from './grass'
import { FLIGHT, FORD } from './places'
import { gone, lose } from './types'

export const NEEDED = 5
/** How near somebody has to ride for a herd to go, and how far off they may fall behind */
const DRIVES = 11
const STOPS = 17
/** On the far bank, out of the water */
const ACROSS = FORD.z + 13

interface Driven {
	/** The next of its way's points */
	next: number
	goes: boolean
	is: 'here' | 'over' | 'lost'
}

export function theFlight(mission: Mission, { herds }: Grass, quest: ObjectiveDef, fallen: Fallen) {
	const driven = mission.component<Driven[]>({ id: 'driven', default: () => [] })
	/** Nobody has to drive them any more: they have smelt what comes */
	const bolted = mission.component<boolean>({ id: 'bolted', default: () => false })
	const count = (world: World, is: Driven['is']) => world.state(driven).filter((one) => one.is === is).length

	const watch = mission.timer({
		id: 'flight',
		run(world) {
			const riders = world.find({ owner: PLAYER }).filter((one) => one.alive && one.isUnit && !!one.def.attacks?.length)
			const before = world.state(driven)
			const after = world.state(herds).map((herd, i): Driven => {
				const now = before[i]
				if (now.is !== 'here') {
					// (who is still in the water comes out of it too)
					for (const cow of cowsOf(world, herd.cows)) if (cow.pos.z > ACROSS + 5) gone(world, cow)
					return now
				}
				const cows = cowsOf(world, herd.cows)
				if (!cows.length) return { ...now, is: 'lost' }
				if (cows.some(({ pos }) => pos.z > ACROSS)) {
					go(world, cows, { x: FORD.x, z: ACROSS + 11 })
					return { ...now, is: 'over' }
				}
				const middle = { x: mean(cows, ({ pos }) => pos.x), z: mean(cows, ({ pos }) => pos.z) }
				const near = riders.some((one) => away(one.pos, middle) < (now.goes ? STOPS : DRIVES))
				const goes = near || world.state(bolted)
				if (!goes) {
					if (now.goes) for (const cow of cows) world.issue({ type: 'stop', player: cow.owner, entities: [cow.id] })
					return { ...now, goes }
				}
				const way = FLIGHT[herd.at]
				const next = away(middle, way[now.next]) < 6 ? Math.min(now.next + 1, way.length - 1) : now.next
				if (next !== now.next || !now.goes) go(world, cows, way[next])
				else
					go(
						world,
						cows.filter((cow) => !cow.currentOrder),
						way[next]
					)
				return { ...now, next, goes }
			})
			world.setState(driven, after)
			tell(world, before, after)
		}
	})

	function tell(world: World, before: readonly Driven[], after: readonly Driven[]): void {
		const is = (all: readonly Driven[], what: Driven['is']) => all.filter((one) => one.is === what).length
		const [over, lost] = [is(after, 'over'), is(after, 'lost')]
		const open = world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open'
		if (over !== is(before, 'over')) {
			world.hint(PLAYER, { key: 'stones.hint.across', params: { count: over, most: NEEDED } }, { seconds: 6 })
			if (open) world.objectives.progress(PLAYER, quest.id, Math.min(over, NEEDED))
		}
		if (lost === is(before, 'lost')) return
		world.hint(PLAYER, { key: 'stones.hint.lost', params: { left: after.length - lost } }, { seconds: 6 })
		if (open && after.length - lost < NEEDED) fallen.lost(world, 'stones.defeat.herds')
	}

	return {
		begin(world: World): void {
			world.setState(
				driven,
				world.state(herds).map(() => ({ next: 0, goes: false, is: 'here' as const }))
			)
			for (const { cows } of world.state(herds)) for (const cow of cowsOf(world, cows)) lose(world, cow, 'grazing')
			world.timers.every(0.5, watch, {})
		},
		over: (world: World) => count(world, 'over'),
		left: (world: World) => count(world, 'here'),
		/** The last of them run by themselves */
		bolt: (world: World) => world.setState(bolted, true)
	}
}

const cowsOf = (world: World, ids: readonly number[]): Entity[] => ids.flatMap((id) => world.get(id) ?? []).filter((one) => one.alive)
const mean = (all: readonly Entity[], of: (one: Entity) => number) => all.reduce((sum, one) => sum + of(one), 0) / all.length
function go(world: World, cows: readonly Entity[], to: Vec2): void {
	cows.forEach((cow, i) => order(world, [cow], { type: 'move', point: { x: to.x + ((i % 2) - 0.5) * 3.2, z: to.z + (Math.floor(i / 2) - 0.5) * 3 } }))
}
