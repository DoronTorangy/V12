/**
 * Those who have put down their weapons. Out of every quarter whose tower the player takes come people with their hands empty; where the
 * Dreadmarrow were first nobody comes. The Dreadmarrow go after them, and leave alone only whom one of the player's stands beside. The one way out
 * is the south door: it is opened from inside, and then they run for it by themselves
 */
import { applyBuff, hasBuff, type Entity, type Mission, stance, talk, type Vec2, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, byDifficulty, order } from '../../lib/index'
import { OUT, OUTER_Z, says, SOUTH_DOOR, SQUARE, TOWERS } from './places'
import type { Stone } from './stone'
import { TOWNSFOLK } from './town'
import { gone } from './types'

/** Each of them stands for two: eight out of a quarter are sixteen people */
const EACH = 2
const GROUP: readonly string[] = [
	'shoalguard',
	'salt_villager_1',
	'barbcaster',
	'salt_villager_2',
	'shoalguard',
	'salt_villager_3',
	'salt_villager_1',
	'barbcaster'
]
export const ALL = 120
/** So many out, and it was worth it */
const ENOUGH = { easy: 45, normal: 60, hard: 72 }
/** Seconds the inside of the door is held until it opens */
const HOLDS = 3
/** Seconds between two bands of hunters, and how many */
const HUNTS = { easy: 34, normal: 26, hard: 20 }
const HUNTERS = 3
/** How near somebody of the player's stands beside them, and is followed */
const BESIDE = 6
const FOLLOWS = 13

export function thePeople(mission: Mission, stone: Stone) {
	const quest = mission.objective({ id: 'door', text: 'quest.gallowmere.door', detail: 'quest.gallowmere.door.detail', required: false })
	const state = mission.component<{ out: number; came: number; open: boolean; held: number }>({
		id: 'people',
		default: () => ({ out: 0, came: TOWNSFOLK * EACH, open: false, held: 0 })
	})
	/** Whom each of the Dreadmarrow's hunters is after, by their ids; who has set out for the door */
	const hunts = mission.component<Record<number, number>>({ id: 'hunts', default: () => ({}) })
	const runs = mission.component<number[]>({ id: 'runs', default: () => [] })
	const inside = (): Vec2 => ({ x: SOUTH_DOOR.x, z: OUTER_Z + 8 })
	const theirs = (world: World) => world.find({ owner: RIVAL }).filter((one) => one.alive && one.isUnit)
	const isOpen = (world: World) => world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open'

	const thanks = mission.sequence({
		id: 'thanks',
		steps: talk<undefined>(PLAYER, [says('soldier', 'gallowmere.door.soldier', 3), says('glazemother', 'gallowmere.door.oma', 2.6)])
	})

	const live = mission.timer({
		id: 'peopleLive',
		run(world) {
			let now = world.state(state)
			if (!now.open) {
				const door = inside()
				const mine = world.query({ near: door, radius: 6, owner: PLAYER, kinds: ['unit'], limit: 1 }).length > 0
				const foes = world.query({ near: door, radius: 9, owner: ENEMY, kinds: ['unit'], limit: 1 }).length > 0
				const held = mine && !foes ? now.held + 0.5 : 0
				now = { ...now, held, open: held >= HOLDS }
				if (now.open) {
					stone.openDoor(world)
					world.sequences.start(thanks)
					world.hint(PLAYER, 'gallowmere.hint.open', { seconds: 12 })
				}
			}
			for (const one of theirs(world)) {
				if (hasBuff(one, 'at-home')) continue
				const beside = world.query({ near: one, radius: FOLLOWS, owner: PLAYER, kinds: ['unit'], sort: 'nearest', limit: 1 })[0]
				if (beside && away(beside.pos, one.pos) < BESIDE + 1) applyBuff(world, one, 'stood-by')
				if (now.open) {
					if (away(one.pos, OUT) < 7) {
						now = { ...now, out: Math.min(ALL, now.out + EACH) }
						gone(world, one)
						if (isOpen(world)) world.objectives.progress(PLAYER, quest.id, now.out, { max: ALL })
						world.hint(PLAYER, { key: 'gallowmere.hint.out', params: { count: now.out } }, { seconds: 4 })
						if (now.out >= byDifficulty(world, ENOUGH) && isOpen(world)) world.objectives.complete(PLAYER, quest.id)
					} else if (!world.state(runs).includes(one.id)) {
						world.setState(runs, [...world.state(runs), one.id])
						// (through the door, and not over the wall's bank)
						order(world, [one], { type: 'move', point: inside() })
						order(world, [one], { type: 'move', point: OUT }, true)
					}
				} else if (beside && away(beside.pos, one.pos) > 3) order(world, [one], { type: 'move', point: { x: beside.pos.x, z: beside.pos.z } })
			}
			world.setState(state, now)
		}
	})

	/** The Dreadmarrow smell them out, wherever they stand */
	const hunt = mission.timer({
		id: 'hunt',
		run(world) {
			const alone = theirs(world).filter(
				(one) => !hasBuff(one, 'at-home') && !world.query({ near: one, radius: BESIDE, owner: PLAYER, kinds: ['unit'], limit: 1 }).length
			)
			if (alone.length) {
				const prey = alone[world.rng.int(0, alone.length - 1)]
				const pack = world.query({ near: prey, radius: 90, owner: ALLY, type: ['fleshhook', 'spitejaw'], sort: 'nearest', limit: HUNTERS })
				world.setState(hunts, { ...world.state(hunts), ...Object.fromEntries(pack.map(({ id }) => [id, prey.id])) })
				order(world, pack, { type: 'attackMove', point: { x: prey.pos.x, z: prey.pos.z } })
			}
			// (who has lost them goes back to the others)
			world.setState(
				hunts,
				Object.fromEntries(Object.entries(world.state(hunts)).filter(([id, prey]) => world.get(Number(id))?.alive && world.get(prey)?.alive))
			)
			world.timers.after(byDifficulty(world, HUNTS), hunt, {})
		}
	})

	/** Eight of them, with their hands empty */
	function comeOut(world: World, near: Vec2): void {
		const now = world.state(state)
		if (now.came >= ALL) return
		const facing = Math.PI
		for (const [i, type] of GROUP.entries()) {
			const one = world.spawn(type as Folk, RIVAL, { x: near.x - 4.2 + (i % 4) * 2.8, z: near.z - Math.floor(i / 4) * 1.6 }, { facing })
			applyBuff(world, one, 'gave-up')
			one.set(stance, 'noAttack')
		}
		world.setState(state, { ...now, came: now.came + GROUP.length * EACH })
	}

	return {
		quest,
		hunting: (world: World, one: Entity) => one.id in world.state(hunts),
		ask(world: World): void {
			if (world.objectives.has(PLAYER, quest.id)) return
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: ALL } })
			world.hint(PLAYER, 'gallowmere.hint.door', { seconds: 14 })
		},
		fromTower: (world: World, tower: number) => comeOut(world, { x: TOWERS[tower].x + 7, z: TOWERS[tower].z - 6 }),
		fromWard: (world: World) => comeOut(world, { x: SQUARE.x + 9, z: SQUARE.z - 4 }),
		out: (world: World) => world.state(state).out,
		isOpen: (world: World) => world.state(state).open,
		settle(world: World): void {
			world.timers.every(0.5, live, {})
			world.timers.after(byDifficulty(world, HUNTS), hunt, {})
		},
		/** The siege is over: whoever is not out by now does not get out */
		over(world: World): void {
			if (isOpen(world)) world.objectives.fail(PLAYER, quest.id)
		}
	}
}
export type People = ReturnType<typeof thePeople>
