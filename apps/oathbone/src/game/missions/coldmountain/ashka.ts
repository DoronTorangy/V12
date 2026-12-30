/**
 * Ashka Cinderhart before the kiln: she has the children behind her, and nobody has told her who wore the mask. She does not die here. As
 * she has had enough, Sylie holds up her lamp, and in its light somebody stands who has been there all along
 */
import { applyBuff, cinematic, type Mission, stance, waitUntil, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { reinforce } from '../../lib/index'
import { boss, neverBelow } from './bosses'
import { ashkaOf, GUARD, partOf, peopleIn, spot, TEAM } from './places'

/** What is left of her as she stops */
const ENOUGH = 0.3
/** Her own come to her as she is hurt: at so much of her health */
const CALLS = [0.8, 0.55]

export function theCinderhart(mission: Mission) {
	const quest = mission.objective({ id: 'ashka', text: 'quest.coldmountain.ashka' })

	neverBelow(mission, (world, one) => (one.owner === GUARD && one === ashkaOf(world) ? ENOUGH * 0.9 : undefined))

	const calls = (part: number) => [
		waitUntil((world) => partOf(ashkaOf(world)) < part),
		(world: World) => {
			reinforce(world, { player: GUARD, units: { shardrunner: 4, slagbarrel: 3, emberwright: 1 }, at: 'kilnMouth', to: 'shelf' })
		}
	]

	return {
		quest,
		stand(world: World): void {
			const at = spot(world, 'shelf')
			boss(world, { type: 'cinderhart', name: 'ashka', owner: GUARD, at: { x: at.x, z: at.z + 5 }, fifths: 18 })
			const band = reinforce(world, {
				player: GUARD,
				units: { glazewarden: 3, shardrunner: 5, slagbarrel: 5, pyrecantor: 2 },
				at: { x: at.x, z: at.z + 9 },
				facing: Math.PI
			})
			for (const one of band) one.set(stance, 'defensive')
		},
		fight: [
			waitUntil((world: World) => peopleIn(world, PLAYER, 'kilnApproach').length > 0),
			(world: World) => {
				world.checkpoint('coldmountain.checkpoint.ashka')
				world.objectives.add(PLAYER, quest)
				world.dialog.say(PLAYER, { speaker: 'cinderhart', text: 'coldmountain.ashka.stops', seconds: 4 })
			},
			...CALLS.flatMap(calls),
			waitUntil((world: World) => partOf(ashkaOf(world)) <= ENOUGH),
			(world: World) => {
				// nobody goes on hitting anybody while it is shown
				for (const one of [...peopleIn(world, PLAYER, 'shelf'), ...peopleIn(world, GUARD, 'shelf')]) applyBuff(world, one, 'stunned', 0.5)
				world.reveal(TEAM.player, spot(world, 'shelf'), 26, 2)
			},
			...cinematic('coldmountain.mask', { hold: true, wait: 'ended' })
		]
	}
}
export type Cinderhart = ReturnType<typeof theCinderhart>
