/** The eleven who went for water. They hang by the spring in silk; one of them breathes, and has been asked questions */
import { changeScenery, type Mission, talk, type World } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../../ids'
import { order } from '../../lib/index'
import { says } from './heroes'
import { ARCHER, LOGGER, NEEDLE } from './places'
import type { Raids } from './raids'

const GOLD = 200

export function theMissing(mission: Mission, raids: Raids) {
	const quest = mission.objective({ id: 'missing', text: 'quest.wood.missing', detail: 'quest.wood.missing.detail', required: false })
	const found = mission.component<boolean>({ id: 'missingFound', default: () => false })

	const cutDown = mission.sequence({
		id: 'cutDown',
		steps: [
			...talk<undefined>(PLAYER, [says('cinderhart', 'wood.missing.ashka', 3)]),
			(world) => {
				const cocoon = world.map.doodads.find(({ name }) => name === 'breathing')
				if (cocoon) changeScenery(world, { remove: [cocoon.id], falls: { how: 'crumble' } })
				const at = cocoon ?? world.map.point('spring')
				const one = world.spawn(LOGGER, ALLY, { x: at.x, z: at.z - 1 }, { facing: Math.PI })
				one.health = one.maxHealth * 0.25
			},
			...talk<undefined>(PLAYER, [says('logger', 'wood.missing.logger', 6.5)]),
			(world) => {
				world.objectives.complete(PLAYER, quest.id)
				world.player(PLAYER).resources.gold += GOLD
				for (const one of world.find({ owner: ALLY, area: 'spring-near' })) order(world, [one], { type: 'move', point: world.map.point('camp') })
			}
		]
	})
	const looks = mission.timer({
		id: 'missingLooks',
		run(world) {
			if (world.state(found) || !world.objectives.has(PLAYER, quest.id)) return
			const here = world.find({ owner: PLAYER, area: 'spring-near' }).some((one) => one.alive && one.isUnit)
			const foes = world.query({ near: world.map.point('spring'), radius: 12, is: 'enemy', of: PLAYER, kinds: ['unit'] })
			if (!here || foes.length) return
			world.setState(found, true)
			world.sequences.start(cutDown)
		}
	})

	return {
		quest,
		ask(world: World): void {
			world.objectives.add(PLAYER, quest)
			raids.band(world, { [NEEDLE]: 2, [ARCHER]: 1 }, 'spring')
			world.timers.every(1, looks, {})
		},
		isFound: (world: World) => world.state(found)
	}
}
export type Missing = ReturnType<typeof theMissing>
