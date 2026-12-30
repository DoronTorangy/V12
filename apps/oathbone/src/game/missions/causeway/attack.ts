/**
 * What comes along the causeway until noon, and once over the planks in the south marsh. Whoever gets past the wall and through the camp is
 * on the road to the city: a few may, more lose the mission
 */
import { applyBuff, type Entity, type Mission, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { type Band, byDifficulty, order, reinforce, sendWave } from '../../lib/index'
import { rules } from '../../rules'
import { calls, type Fallen } from './heroes'
import { CAPTAIN, isIn, RIDER, THROWER } from './places'

/** How many may get through before the city is lost */
const MOST = { easy: 14, normal: 10, hard: 9 }

/** One by one, each a little more than the last; `captain` has the one who gives the orders behind it, `planks` comes round the south */
const WAVES = {
	first: { [RIDER]: 3 },
	second: { [RIDER]: 4, [THROWER]: 2 },
	captain: { [RIDER]: 4, [THROWER]: 2, [CAPTAIN]: 1 },
	fourth: { [RIDER]: 3, [THROWER]: 3 },
	planks: { [RIDER]: 3, [THROWER]: 1 },
	fifth: { [RIDER]: 5, [THROWER]: 3 },
	last: { [RIDER]: 6, [THROWER]: 4, [CAPTAIN]: 1 }
} satisfies Record<string, Band>
export type Wave = keyof typeof WAVES

/** Seconds in which whoever turns back at noon is out of sight */
const GOES = 12

/** Taken out of the world without having died */
export function gone(world: World, one: Entity | undefined): void {
	if (!one?.alive) return
	world.setHidden(one, true)
	world.kill(one, undefined, false, 'removed')
}

rules.buff({
	id: 'gives-orders',
	name: 'Gives the orders',
	description: 'The others ride where this one points',
	stats: { armor: 2 },
	percent: { health: 0.6 }
})

export function theAttack(mission: Mission, fallen: Fallen) {
	const out = mission.component<Partial<Record<Wave, number[]>>>({ id: 'waves', default: () => ({}) })
	const through = mission.component<number>({ id: 'through', default: () => 0 })

	const alive = (world: World, wave: Wave): Entity[] => (world.state(out)[wave] ?? []).flatMap((id) => world.get(id) ?? []).filter((one) => one.alive)

	const leaves = mission.timer<{ one: number }>({ id: 'leaves', run: (world, { one }) => gone(world, world.get(one)) })

	const watch = mission.timer({
		id: 'watch',
		run(world) {
			for (const one of world.find({ owner: ENEMY })) {
				if (!isIn(world, one, 'broken-through')) continue
				gone(world, one)
				const [count, most] = [world.state(through) + 1, byDifficulty(world, MOST)]
				world.setState(through, count)
				if (count === 1) calls(world, 'whalebane', 'causeway.through.harrow', 2.5)
				world.hint(PLAYER, { key: 'causeway.through', params: { count, most } }, { seconds: 6 })
				if (count === most) fallen.lost(world, 'causeway.defeat.road')
			}
		}
	})

	return {
		begin: (world: World) => void world.timers.every(0.5, watch, {}),
		send(world: World, wave: Wave): void {
			const units = sendWave(world, { player: ENEMY, path: wave === 'planks' ? 'planks' : 'causeway', then: 'broken-through' }, WAVES[wave])
			for (const id of units) {
				const one = world.get(id)!
				if (one.def.id !== CAPTAIN) continue
				applyBuff(world, one, 'gives-orders')
				world.heal(one, one.maxHealth)
			}
			world.setState(out, { ...world.state(out), [wave]: units })
		},
		alive,
		/** No more than so many of it are left */
		beaten:
			(wave: Wave, left = 0) =>
			(world: World): boolean =>
				!!world.state(out)[wave] && alive(world, wave).length <= left,
		/** Whether one of it has come as near as that to the wall */
		near:
			(wave: Wave, x = 104) =>
			(world: World): boolean =>
				!alive(world, wave).length || alive(world, wave).some(({ pos }) => pos.x > x),
		through: (world: World) => world.state(through),
		/** Noon: whoever is still on the road turns round, to go down to the fields with the others */
		turnBack(world: World): void {
			for (const wave of Object.keys(WAVES) as Wave[]) {
				const left = alive(world, wave)
				order(world, left, { type: 'move', point: world.map.point('far-west') })
				for (const one of left) world.timers.after(GOES, leaves, { one: one.id })
			}
		}
	}
}
export type Attack = ReturnType<typeof theAttack>

/** What the player has: half of them on the wall, half in the camp round the king */
export function eightHundred(world: World): void {
	const at = (x: number, z: number) => ({ x, z })
	const facing = -Math.PI / 2
	const more = byDifficulty(world, { easy: 2, normal: 1, hard: 0 })
	reinforce(world, { player: PLAYER, units: { shoalguard: 4 }, at: at(133, 64), facing, exact: true })
	reinforce(world, { player: PLAYER, units: { barbcaster: 3 }, at: at(135.6, 64), facing, exact: true })
	reinforce(world, {
		player: PLAYER,
		units: { shoalguard: 4 + more, barbcaster: 3, pearlseer: 1 + (more > 1 ? 1 : 0) },
		at: at(152.5, 63),
		facing,
		exact: true
	})
}

/** "The ones who can't stand" */
export function theWounded(world: World): void {
	const up = reinforce(world, { player: PLAYER, units: { shoalguard: 3, barbcaster: 2, reefpiker: 1 }, at: 'wounded', to: 'wall', exact: true })
	for (const one of up) one.health = one.maxHealth * 0.6
}
