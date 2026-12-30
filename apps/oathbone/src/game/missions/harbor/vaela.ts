/**
 * Orsen's daughter, who went to live under the sea, and was right to. She comes when the sea gate is opened for her, and he has to do that
 * himself. Asked before the third attack she has time: the arms of what lives down there lie along the wall as the rafts come. Asked only
 * once the wall is down, she comes all the same, and saves less
 */
import { type Entity, type Mission, setGate, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { ALLY, PLAYER } from '../../../ids'
import { byDifficulty, placeOf } from '../../lib/index'
import { isBy, orsenOf, vaelaOf } from './places'

/** Where the arms lie, along the wall: beside where each pair of rafts has to pass */
const LANE = 110.4
const ALONG = [70, 75, 86, 91, 96, 101, 106] as const
/** How near the gate he has to stand */
const AT_GATE = 4

export function theDaughter(mission: Mission) {
	const quest = mission.objective({ id: 'daughter', text: 'quest.harbor.daughter', detail: 'quest.harbor.daughter.detail', required: false })
	const asked = mission.component<'no' | 'offered' | 'here'>({ id: 'daughter', default: () => 'no' })

	return {
		quest,
		isHere: (world: World) => world.state(asked) === 'here',
		offer(world: World): void {
			world.setState(asked, 'offered')
			world.objectives.add(PLAYER, quest)
		},
		/** Orsen stands before the gate, and nobody else will do */
		isAsked: (world: World): boolean => world.state(asked) === 'offered' && isBy(world, orsenOf(world), 'seaGate', AT_GATE),
		open: (world: World) => setGate(world, 'sea-gate', true),
		/** The gate is open, and she is through it */
		come(world: World): Entity {
			world.setState(asked, 'here')
			if (world.objectives.has(PLAYER, quest.id)) world.objectives.complete(PLAYER, quest.id)
			const her = vaelaOf(world) ?? world.spawn('krakenbride', PLAYER, placeOf(world, 'vaela'), { facing: -Math.PI / 2, name: 'vaela' })
			season(world, her, 4)
			return her
		},
		/** What lives under the sea, come for the rafts: gone down again after a while */
		call(world: World, arms: readonly number[] = ALONG): void {
			const seconds = byDifficulty(world, { easy: 120, normal: 90, hard: 75 })
			for (const z of arms) {
				const arm = world.spawn('seaarm', ALLY, { x: LANE, z }, { facing: Math.PI / 2 })
				world.setLifetime(arm, seconds)
				world.fx('krakenrise', { at: { x: arm.pos.x, z: arm.pos.z } })
			}
		}
	}
}
