/** The five vents the Black Furnace breathes through, one on each way up and one behind each camp: each broken gives the mountain time */
import { entityDied, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import type { Heat } from './heat'
import { GUARD, spot } from './places'

const VENTS = ['vent1', 'vent2', 'vent3', 'vent4', 'vent5'] as const

export function theVents(mission: Mission, { heat }: { heat: Heat }) {
	const quest = mission.objective({ id: 'vents', text: 'quest.coldmountain.vents', detail: 'quest.coldmountain.vents.detail', required: false })

	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.id !== 'kilnvent') return
		const at = { x: entity.pos.x, z: entity.pos.z }
		world.fx('explosion', { at, params: { size: 1.6, sound: 'kiln-stirs' } })
		world.fx('smoke', { at, params: { size: 2.4, darkness: 0.2, color: '#e8e4e4' } })
		if (!world.objectives.has(PLAYER, quest.id)) return
		const seconds = heat.choke(world)
		world.message(PLAYER, { key: 'coldmountain.vent.broken', params: { seconds } })
		const broken = VENTS.length - world.find({ type: 'kilnvent' }).filter((one) => one.alive && one !== entity).length
		world.objectives.progress(PLAYER, quest.id, broken)
		if (broken === 1) world.dialog.say(PLAYER, { speaker: 'stormshepherd', text: 'coldmountain.vent.first', seconds: 3.5 })
		if (broken === VENTS.length) world.objectives.complete(PLAYER, quest.id)
	})

	return {
		quest,
		stand(world: World): void {
			for (const name of VENTS) world.spawn('kilnvent', GUARD, spot(world, name), { facing: Math.PI, name: `kiln-${name}` })
		},
		give(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: VENTS.length } })
		},
		/** Where they are is no secret: they smoke */
		shown(world: World): void {
			for (const name of VENTS) world.reveal(1, spot(world, name), 4, 12)
		}
	}
}
export type Vents = ReturnType<typeof theVents>
