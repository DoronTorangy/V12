/** The great lamp: its keepers carry oil up it while the town is held, a third for each attack that is beaten. It falls, and the harbour with it */
import { damaged, entityDied, type Mission, ping, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { environments } from '../../../look/environments'
import { lampOf } from './places'

/** How much of a hundred may be up while that many attacks are beaten, and percent a second */
const SHARES = [33, 66, 99, 100] as const
const PACE = 0.12
const EVERY = 5
/** How much of what it can bear they put right after each attack */
const MENDED = 0.4

export function theLamp(mission: Mission, lose: (world: World, why: string) => void) {
	const quest = mission.objective({ id: 'light', text: 'quest.harbor.light', detail: 'quest.harbor.light.detail' })
	const oil = mission.component<{ up: number; beaten: number; warned: boolean }>({ id: 'oil', default: () => ({ up: 0, beaten: 0, warned: false }) })

	const carry = mission.timer({
		id: 'oil',
		run(world, _, timer) {
			const now = world.state(oil)
			const up = Math.min(SHARES[now.beaten], now.up + PACE * EVERY)
			world.setState(oil, { ...now, up })
			world.objectives.progress(PLAYER, quest.id, Math.floor(up), { max: 100 })
			if (up >= 100) world.timers.cancel(timer.id)
		}
	})

	mission.on(damaged, (world, { target }) => {
		const now = world.state(oil)
		if (target.def.id !== 'greatlamp' || now.warned || target.health > target.maxHealth * 0.6) return
		world.setState(oil, { ...now, warned: true })
		ping(world, PLAYER, target.pos)
		world.dialog.say(PLAYER, { speaker: 'warden', text: 'harbor.lamp.hurt', seconds: 3 })
	})
	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.id === 'greatlamp') lose(world, 'defeat.harbor.lamp')
	})

	return {
		quest,
		begin(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: 100 } })
			world.timers.every(EVERY, carry, {})
		},
		/** An attack is beaten: the keepers mend what was hit, and go on */
		on(world: World): void {
			const now = world.state(oil)
			world.setState(oil, { ...now, up: SHARES[now.beaten], beaten: Math.min(3, now.beaten + 1) })
			const lamp = lampOf(world)
			if (lamp) world.heal(lamp, lamp.maxHealth * MENDED)
		},
		/** Fire at last: the night is clear, and what it falls on can be seen from here */
		burn(world: World): void {
			const lamp = lampOf(world)
			if (!lamp) return
			lamp.look = 'lit'
			world.heal(lamp, lamp.maxHealth)
			world.setEnvironment(environments.harborNight, { over: 6 })
			world.objectives.progress(PLAYER, quest.id, 100)
			world.objectives.complete(PLAYER, quest.id)
			world.reveal(world.player(PLAYER).team, world.map.point('camp'), 26, 40)
		}
	}
}
export type Lamp = ReturnType<typeof theLamp>
