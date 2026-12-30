/**
 * Those Torrun has said nobody stops for: six riders of last night's, lying where they fell. Once Ilka has seen one of them move, whoever goes near
 * one has them on their feet, and leads them back to the camp. They go with whoever is on the way there, and with no army on its way to a fight
 */
import { applyBuff, type Mission, ping, type World } from '@v12-engine/engine'
import { raise } from 'folk'
import { PLAYER } from '../../../ids'
import { away, followers, followersFound, followersSafe, savedOf } from '../../lib/index'
import { DEAD, KIN } from './places'
import { lose } from './types'

const LIE = [
	{ x: 126, z: 112, who: 'gustcleaver' },
	{ x: 113, z: 120, who: 'kitelancer' },
	{ x: 131, z: 150, who: 'gustcleaver' },
	{ x: 168, z: 116, who: 'gustcleaver' },
	{ x: 174, z: 146, who: 'kitelancer' },
	{ x: 143, z: 160, who: 'gustcleaver' }
] as const
/** How many of them are enough to say that it was done */
const ENOUGH = 4
const groupOf = (i: number) => `wounded-${i}`

export function theWounded(mission: Mission) {
	const quest = mission.objective({ id: 'wounded', text: 'quest.stones.wounded', detail: 'quest.stones.wounded.detail', required: false })
	const lying = mission.component<number[]>({ id: 'lying', default: () => [] })
	const isOpen = (world: World) => world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open'
	const saved = (world: World) => LIE.reduce((sum, _, i) => sum + savedOf(world, groupOf(i)).saved, 0)
	const canStill = (world: World) => LIE.reduce((sum, _, i) => sum + savedOf(world, groupOf(i)).left, saved(world))

	mission.on(followersFound, (world, { group }) => {
		const one = world.get(world.state(lying)[LIE.findIndex((_, i) => groupOf(i) === group)])
		if (one?.alive) lose(world, one, 'lies-wounded')
	})
	mission.on(followersSafe, (world, { group, saved: came }) => {
		// (nobody is asked for what cannot be done any more)
		if (isOpen(world) && canStill(world) < ENOUGH) return world.objectives.fail(PLAYER, quest.id)
		const i = LIE.findIndex((_, nth) => groupOf(nth) === group)
		const one = world.get(world.state(lying)[i])
		if (i < 0 || !came || !one?.alive) return
		// (a night's sleep would be better; there is none)
		lose(world, one, 'wounded')
		world.setOwner(one, PLAYER)
		world.heal(one, one.maxHealth * 0.6)
		if (!isOpen(world)) return
		const count = saved(world)
		world.objectives.progress(PLAYER, quest.id, Math.min(count, ENOUGH), { max: ENOUGH })
		if (count >= ENOUGH) world.objectives.complete(PLAYER, quest.id)
	})

	return {
		quest,
		saved,
		settle(world: World): void {
			world.setState(
				lying,
				LIE.map(({ x, z, who }, i) => {
					const one = world.spawn(who, KIN, { x, z }, { facing: i * 2.1, ...(i === 0 && { name: 'marn' }) })
					applyBuff(world, one, 'lies-wounded')
					applyBuff(world, one, 'wounded')
					one.health = one.maxHealth * 0.25
					return one.id
				})
			)
		},
		/** Ilka has seen one of them move: where they all lie is shown, and from now on they get up */
		ask(world: World): void {
			if (world.objectives.has(PLAYER, quest.id)) return
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: ENOUGH } })
			world.hint(PLAYER, 'stones.hint.wounded', { seconds: 14 })
			for (const [i, id] of world.state(lying).entries()) {
				const one = world.get(id)
				if (!one?.alive) continue
				followers(world, [one], { group: groupOf(i), of: PLAYER, safe: 'camp-ground', stay: true, homeward: true })
				world.reveal(PLAYER, one.pos, 6, 12)
				ping(world, PLAYER, one.pos, 'look')
			}
		},
		/** Whether somebody of the player's has come near one */
		passed: (world: World) =>
			world.state(lying).some((id) => {
				const one = world.get(id)
				return !!one?.alive && world.find({ owner: PLAYER }).some((mine) => mine.alive && mine.isUnit && away(mine.pos, one.pos) < 13)
			}),
		/** The dead are up: who still lies there is one of them */
		left(world: World): void {
			for (const id of world.state(lying)) {
				const one = world.get(id)
				if (one?.alive && one.owner === KIN) raise(world, one, DEAD, { lasts: true })
			}
			if (isOpen(world)) world.objectives.fail(PLAYER, quest.id)
		}
	}
}
