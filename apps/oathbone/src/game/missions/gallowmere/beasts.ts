/** The four kilnbacks: the last there are. Nobody trains another, and one of them lost is a promise broken */
import { type Entity, entityDied, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { CAMP } from './places'

export const hasTag = (one: Entity, tag: string): boolean => !!one.def.tags?.includes(tag)

export function theKilnbacks(mission: Mission) {
	const quest = mission.objective({
		id: 'kilnbacks',
		text: 'quest.gallowmere.kilnbacks',
		detail: 'quest.gallowmere.kilnbacks.detail',
		required: false
	})

	mission.before('available', (_, asked) => {
		if (asked.player === PLAYER && (asked.id === 'kilnback' || asked.id === 'giantmould' || asked.id === 'pyreofnames')) asked.available = false
	})
	const isOpen = (world: World) => world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open'
	mission.on(entityDied, (world, { entity, reason }) => {
		if (entity.def.id === 'kilnback' && entity.owner === PLAYER && reason !== 'removed' && isOpen(world)) world.objectives.fail(PLAYER, quest.id)
	})

	return {
		quest,
		living: (world: World) => world.find({ owner: PLAYER, type: 'kilnback' }).filter((one) => one.alive),
		settle(world: World): void {
			for (const [k, dx] of [-6, -2, 2, 6].entries())
				world.spawn('kilnback', PLAYER, { x: CAMP.x + 10 + dx, z: CAMP.z + 15 }, { facing: 0, name: `kilnback-${k + 1}` })
		},
		over(world: World): void {
			if (isOpen(world)) world.objectives.complete(PLAYER, quest.id)
		}
	}
}
