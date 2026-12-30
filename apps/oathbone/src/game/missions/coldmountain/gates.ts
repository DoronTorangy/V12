/**
 * The two gates across the road. The lower one is shut by those who stand at it, and opens as the last of them is gone. The great one no
 * ram gets through: Oma Glazemother opens it from inside, once she has a reason to. The people of Ashfoot knock for whoever warmed them;
 * or its guards are beaten; or somebody has come up another way, and she sees that it is over
 */
import { cameraFor, cinematic, isGateOpen, type Mission, setGate, waitUntil, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { PLAYER } from '../../../ids'
import { away, isSomeone, order, reinforce } from '../../lib/index'
import type { Houses } from './houses'
import { GUARD, peopleIn, spot } from './places'

const LOWER = 'lowerGate'
const GREAT = 'greatGate'
/** How far round a gate its guards count */
const GUARDS = 13

export function theGates(mission: Mission, { houses }: { houses: Houses }) {
	const where = (world: World, name: string) => {
		const { x, z } = world.map.doodads.find((one) => one.name === name)!
		return { x, z }
	}
	const guards = (world: World, name: string) => {
		const at = where(world, name)
		return world.find({ owner: GUARD }).filter((one) => one.alive && one.def.id !== 'kilnvent' && away(one.pos, at) < GUARDS)
	}
	const before = (world: World) => guards(world, GREAT).filter((one) => one.pos.z < where(world, GREAT).z)

	const lower = mission.sequence({
		id: 'lowerGate',
		steps: [
			// (the towers behind it shoot on: whoever goes through deals with those)
			waitUntil((world) => !guards(world, LOWER).some((one) => one.isUnit)),
			(world) => {
				setGate(world, LOWER, true)
				world.fx('dust', { at: where(world, LOWER), params: { size: 3, sound: 'gate-opens' } })
			},
			waitUntil((world) => peopleIn(world, PLAYER, 'ashfootGround').length > 0),
			(world) => world.dialog.say(PLAYER, { speaker: 'tidesworn', text: 'coldmountain.ashfoot.orsen', seconds: 3.5 }),
			(world) => houses.give(world)
		]
	})

	/** Who stands at it lets go of their weapons; Oma comes out with those who are hers */
	function opens(world: World): void {
		if (isGateOpen(world, GREAT)) return
		for (const one of guards(world, GREAT)) world.setOwner(one, PLAYER)
		setGate(world, GREAT, true)
		cameraFor(world, PLAYER, { pan: { ...where(world, GREAT), seconds: 0 } })
		world.fx('dust', { at: where(world, GREAT), params: { size: 4, sound: 'gate-opens' } })
		const from = spot(world, 'behindGate')
		const oma = world.spawn('glazemother', PLAYER, from, { facing: Math.PI, name: 'oma' })
		season(world, oma, 8)
		const band = reinforce(world, {
			player: PLAYER,
			units: { glazewarden: 3, slagbarrel: 3, emberwright: 1 },
			at: { x: from.x, z: from.z + 3 },
			facing: Math.PI
		})
		order(world, [oma, ...band], { type: 'move', point: { x: from.x, z: from.z - 2 } })
	}

	const great = mission.sequence({
		id: 'greatGate',
		steps: [
			waitUntil((world) => {
				if (peopleIn(world, PLAYER, 'yards').length > 2) return true
				const at = peopleIn(world, PLAYER, 'gateApproach').length > 0
				return at && (houses.warm(world) || !before(world).length)
			}),
			cinematic('coldmountain.gate', { hold: true, wait: 'ended' }),
			opens,
			(world) => world.checkpoint('coldmountain.checkpoint.gate')
		]
	})

	return {
		watch(world: World): void {
			world.sequences.start(lower)
			world.sequences.start(great)
		},
		isOpen: (world: World) => isGateOpen(world, GREAT),
		guards: (world: World) => world.find({ owner: GUARD }).filter(isSomeone)
	}
}
export type Gates = ReturnType<typeof theGates>
