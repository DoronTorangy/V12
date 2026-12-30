/**
 * The surprise: Oma Glazemother comes down the mountain road herself, with old soldiers in fresh glaze, for the stone in the middle. She does
 * not die here: beaten, she counts whom she has left and takes them home. After her the mountain sends what it has, wave by wave
 */
import { applyBuff, type Mission, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, byDifficulty, order, placeOf, sendWave, stonesOf, wavesAlong } from '../../lib/index'
import { rules } from '../../rules'
import { nearestOf } from './places'

/** The part of her health she turns back at */
const TURNS_AT = 0.3
const LEVEL = { easy: 3, normal: 5, hard: 7 }

rules.buff({ id: 'uncracked', name: 'Not today', description: 'Turns for home before she breaks', duration: Infinity, minHealth: 1 })

export function theColumn(mission: Mission) {
	const quest = mission.objective({ id: 'oma', text: 'quest.windsteads.oma', detail: 'quest.windsteads.oma.detail', required: false })
	const column = mission.component<{ oma: number; units: number[]; home: boolean } | null>({ id: 'column', default: () => null })

	return {
		/** Down the road they come, fighting for the giant's stone */
		comes(world: World): void {
			const units = sendWave(
				world,
				{ player: RIVAL, path: 'warmroad', then: 'giant' },
				{ glazewarden: 2, kilnback: 2, shardrunner: 4, pyrecantor: 1 }
			)
			const { x, z } = world.map.path('warmroad').at(3)
			const oma = world.spawn('glazemother', RIVAL, { x, z }, { facing: 3.9, name: 'oma' })
			season(world, oma, byDifficulty(world, LEVEL))
			applyBuff(world, oma, 'uncracked')
			order(world, [oma], { type: 'attackMove', point: placeOf(world, 'giant') })
			world.setState(column, { oma: oma.id, units, home: false })
			world.objectives.add(PLAYER, quest)
		},
		/** Once a second */
		second(world: World): void {
			const now = world.state(column)
			const oma = now && world.get(now.oma)
			if (!now || !oma?.alive) return
			const road = world.map.path('warmroad').at(0)
			if (!now.home) {
				if (oma.health > oma.maxHealth * TURNS_AT) {
					// (she has taken what she came for: on to the next one)
					if (!oma.currentOrder)
						order(world, [oma], { type: 'attackMove', point: placeOf(world, nearestOf(world, stonesOf(world, PLAYER), oma.pos) ?? 'camp') })
					return
				}
				const left = now.units.flatMap((id) => world.get(id) ?? []).filter((one) => one.alive)
				world.setState(column, { ...now, home: true })
				order(world, [oma, ...left], { type: 'move', point: { x: road.x, z: road.z } })
				world.dialog.say(PLAYER, { speaker: 'glazemother', text: 'windsteads.oma.home', seconds: 3.5 })
				world.objectives.complete(PLAYER, quest.id)
				return
			}
			for (const id of [now.oma, ...now.units]) {
				const one = world.get(id)
				if (one?.alive && away(one.pos, road) < 5) world.kill(one, undefined, false, 'removed')
				else if (one?.alive && !one.currentOrder) order(world, [one], { type: 'move', point: { x: road.x, z: road.z } })
			}
		},
		/** Everything the mountain has, while the storm is held: by the road, for the stone in the middle and the camp behind it */
		everything(world: World): void {
			wavesAlong(world, {
				id: 'mountain',
				player: RIVAL,
				path: 'warmroad',
				then: 'camp',
				first: 6,
				every: 42,
				waves: [
					{ shardrunner: 5, slagbarrel: 2, emberwright: 1 },
					{ embermaw: 4, shardrunner: 3, slagdrifter: 1 },
					{ kilnback: 2, slagbarrel: 4, pyrecantor: 1 },
					{ shardrunner: 7, embermaw: 3, glazewarden: 1 },
					{ kilnback: 3, slagbarrel: 4, slagdrifter: 2 }
				]
			})
		},
		/** Now and then: the whole host, at the stone that is easiest to come at from their works */
		strikes(world: World): void {
			const stone = nearestOf(world, stonesOf(world, PLAYER), 'ashhall')
			if (stone) world.computers.tell(ENEMY, 'attack', { at: placeOf(world, stone), seconds: 45 })
		}
	}
}
