/**
 * A camp that walks: a Howling Mast comes up the coast road on its wain, to be pitched at a stone the player holds. It is the smallest building
 * there is to learn it with, and the one that is worth the most out there: round it nobody is ever alone, and everyone is faster
 */
import { type Mission, ping, type World } from '@v12-engine/engine'
import { PACKED } from 'folk'
import { PLAYER } from '../../../ids'
import { away, order, placeOf, reinforce, stonesOf } from '../../lib/index'

/** How near a held stone counts as by it: the reach of its wind */
const BY = 12

export function theCamp(mission: Mission) {
	const pitch = mission.objective({ id: 'pitch', text: 'quest.windsteads.pitch', detail: 'quest.windsteads.pitch.detail', required: false })
	const open = (world: World) => world.objectives.has(PLAYER, pitch.id) && world.objectives.get(PLAYER, pitch.id).status === 'open'

	return {
		/** The wain and its riders come in from the coast road */
		comes(world: World): void {
			const from = world.map.point('coastway')
			const wain = world.spawn('packwain', {
				at: { x: from.x, z: from.z },
				owner: PLAYER,
				facing: 0.8,
				data: { [PACKED.id]: { type: 'howlingmast', whole: 1 } }
			})
			const meet = world.map.point('gift')
			order(world, [wain], { type: 'move', point: { x: meet.x, z: meet.z } })
			reinforce(world, {
				player: PLAYER,
				units: { kitelancer: 2, hawkflint: 1 },
				at: { x: from.x + 2, z: from.z + 2 },
				to: { x: meet.x + 2, z: meet.z + 1 },
				exact: true
			})
			ping(world, PLAYER, meet, 'look')
			world.objectives.add(PLAYER, pitch)
			world.hint(PLAYER, 'windsteads.hint.pitch', { seconds: 16 })
		},
		/** Once a second */
		second(world: World): void {
			if (!open(world)) return
			const masts = world.find({ owner: PLAYER, type: 'howlingmast' })
			const pitched = masts.some((mast) => stonesOf(world, PLAYER).some((stone) => away(placeOf(world, stone), mast.pos) <= BY))
			if (!pitched) return
			world.objectives.complete(PLAYER, pitch.id)
			world.dialog.say(PLAYER, { speaker: 'skyquiver', text: 'windsteads.camp.ilka', seconds: 3 })
			world.hint(PLAYER, 'windsteads.hint.pack', { seconds: 14 })
		}
	}
}
