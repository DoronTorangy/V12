/**
 * Low Haven, Saltmarsh and Eel End, which the king will not warn. Vaela goes by herself, and each has its own trouble: Low Haven wants to
 * know why; in Saltmarsh a boy runs for the bell, and an old woman will not get up; in Eel End the riders are in the sheds already
 */
import { entityDied, type Mission, stance, talk, type World } from '@v12-engine/engine'
import type { Townsfolk } from 'folk'
import { ALLY, ENEMY, PLAYER } from '../../../ids'
import { away, type Band, followers, followersFound, followersSafe, order, reinforce, savedOf, sendWave } from '../../lib/index'
import type { Village } from '../carried'
import { calls, says } from './heroes'
import { EEL_END, isIn, RIDER, THROWER, vaelaOf } from './places'

const WHO: Record<Village, Townsfolk[]> = {
	lowhaven: ['salt_villager_1', 'salt_villager_2', 'salt_villager_3', 'salt_villager_3', 'salt_villager_1'],
	saltmarsh: ['salt_villager_1', 'salt_villager_1', 'salt_villager_2', 'salt_villager_3'],
	eelend: ['salt_villager_1', 'salt_villager_3', 'salt_villager_1']
}
export const VILLAGES = Object.keys(WHO) as Village[]
const POINT = { lowhaven: 'low-haven', saltmarsh: 'saltmarsh', eelend: 'eel-end' } satisfies Record<Village, string>
const isVillage = (group: string): group is Village => Object.hasOwn(WHO, group)

export const isSaved = (world: World, village: Village) => savedOf(world, village).saved > 0
export const savedVillages = (world: World): Village[] => VILLAGES.filter((village) => isSaved(world, village))

/** Who goes with Vaela, who is in the sheds of Eel End, who hears the bell */
const HER_OWN: Band = { reefpiker: 2, barbcaster: 1 }
const LOOTERS: Band = { [RIDER]: 2 }
const HEARD: Band = { [RIDER]: 3, [THROWER]: 2 }
/** How near she has to be to the boy, and how long he pulls at the rope before it rings */
const CATCHES = 3.2
const PULLS = 5

export function theVillages(mission: Mission) {
	const quest = mission.objective({ id: 'villages', text: 'quest.causeway.villages', detail: 'quest.causeway.villages.detail', required: false })
	const bells = mission.objective({ id: 'bells', text: 'quest.causeway.bells', detail: 'quest.causeway.bells.detail', required: false })
	const boy = mission.component<{ id: number; does: 'waits' | 'runs' | 'over'; pulls: number }>({
		id: 'boy',
		default: () => ({ id: 0, does: 'waits', pulls: 0 })
	})
	const looters = mission.component<number[]>({ id: 'looters', default: () => [] })

	const leave = mission.sequence({
		id: 'leave',
		steps: [
			...talk<undefined>(PLAYER, [says('farmer', 'causeway.lowhaven.farmer', 3.5), says('krakenbride', 'causeway.lowhaven.vaela')]),
			(world) => world.hint(PLAYER, 'causeway.hint.families', { seconds: 12 })
		]
	})
	const notTheBell = mission.sequence({
		id: 'bell',
		steps: talk<undefined>(PLAYER, [says('boy', 'causeway.saltmarsh.boy', 2), says('krakenbride', 'causeway.saltmarsh.vaela', 2.5)])
	})

	const spawnFolk = (world: World, village: Village) => {
		const door = world.map.point(POINT[village])
		return WHO[village].map((type, i) => {
			const one = world.spawn(type, ALLY, { x: door.x + ((i % 3) - 1) * 1.4, z: door.z + 1.5 - Math.floor(i / 3) * 1.5 }, { facing: door.facing })
			one.set(stance, 'noAttack')
			return one
		})
	}

	const watch = mission.timer({
		id: 'villages',
		run(world) {
			const state = world.state(boy)
			const him = world.get(state.id)
			if (!him?.alive || state.does === 'over') return
			if (state.does === 'waits') {
				if (!isIn(world, vaelaOf(world), 'saltmarsh-near')) return
				world.setState(boy, { ...state, does: 'runs' })
				world.objectives.add(PLAYER, bells)
				order(world, [him], { type: 'move', point: world.map.point('bell') })
				world.sequences.start(notTheBell)
				return
			}
			const caught = world.query({ near: him, radius: CATCHES, owner: PLAYER, kinds: ['unit'] }).length > 0
			const pulls = state.pulls + (away(him.pos, world.map.point('bell')) < 1.6 ? 0.5 : 0)
			if (!caught && pulls < PULLS) return world.setState(boy, { ...state, pulls })
			world.setState(boy, { ...state, does: 'over' })
			world.objectives[caught ? 'complete' : 'fail'](PLAYER, bells.id)
			calls(world, 'krakenbride', caught ? 'causeway.saltmarsh.stopped' : 'causeway.saltmarsh.rung')
			if (!caught)
				order(
					world,
					sendWave(world, { player: ENEMY, path: 'army' }, HEARD).map((id) => world.get(id)!),
					{ type: 'attackMove', point: world.map.point('saltmarsh') }
				)
			followers(world, [him], { group: 'boy', of: PLAYER, safe: 'high-ground' })
		}
	})

	mission.on(followersFound, (world, { group }) => {
		if (group === 'lowhaven') world.sequences.start(leave)
		if (group === 'saltmarsh') calls(world, 'oldwoman', 'causeway.saltmarsh.woman', 4)
	})
	mission.on(followersSafe, (world, { group, saved }) => {
		if (!isVillage(group) || !saved || !world.objectives.has(PLAYER, quest.id)) return
		const count = savedVillages(world).length
		world.objectives.progress(PLAYER, quest.id, count, { max: VILLAGES.length })
		if (count === 1) calls(world, 'tidesworn', 'causeway.saved.orsen')
		if (count === VILLAGES.length && world.objectives.get(PLAYER, quest.id).status === 'open') world.objectives.complete(PLAYER, quest.id)
	})
	// the sheds: nobody comes out before the riders are dead
	mission.on(entityDied, (world, { entity }) => {
		const left = world.state(looters)
		if (!left.includes(entity.id)) return
		world.setState(
			looters,
			left.filter((id) => id !== entity.id)
		)
		if (left.length > 1) return
		calls(world, 'krakenbride', 'causeway.eelend.vaela', 2.5)
		followers(world, spawnFolk(world, 'eelend'), { group: 'eelend', of: PLAYER, safe: 'high-ground' })
	})

	const sheds = mission.timer({
		id: 'sheds',
		run(world) {
			if (isIn(world, vaelaOf(world), 'eel-end-near')) calls(world, 'farmer', 'causeway.eelend.farmer')
			else world.timers.after(0.5, sheds, {})
		}
	})

	return {
		quest,
		/** Everybody is at home, and knows nothing */
		live(world: World): void {
			followers(world, spawnFolk(world, 'lowhaven'), { group: 'lowhaven', of: PLAYER, safe: 'high-ground' })
			followers(world, spawnFolk(world, 'saltmarsh'), { group: 'saltmarsh', of: PLAYER, safe: 'high-ground' })
			const { x, z, facing } = world.map.point('old-woman')
			const her = world.spawn('salt_villager_2', ALLY, { x, z }, { facing, name: 'old-woman' })
			her.set(stance, 'noAttack')
			const street = world.map.point('saltmarsh')
			const him = world.spawn('salt_villager_3', ALLY, { x: street.x + 5, z: street.z - 1 }, { facing: 0, name: 'boy' })
			him.set(stance, 'noAttack')
			world.setState(boy, { id: him.id, does: 'waits', pulls: 0 })
		},
		/** She asks, and is the player's to send */
		ask(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: VILLAGES.length } })
			const her = vaelaOf(world)
			if (!her) return
			world.setOwner(her, PLAYER)
			reinforce(world, { player: PLAYER, units: HER_OWN, at: { x: her.pos.x + 1, z: her.pos.z + 2 }, exact: true })
			world.setState(
				looters,
				reinforce(world, { player: ENEMY, units: LOOTERS, at: { x: EEL_END.x, z: EEL_END.z + 2 }, facing: Math.PI }).map(({ id }) => id)
			)
			world.timers.every(0.5, watch, {})
			world.timers.after(0.5, sheds, {})
		},
		/** The gate is about to open: whoever is out is out */
		counted(world: World): void {
			for (const { id } of [quest, bells])
				if (world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open') world.objectives.fail(PLAYER, id)
		}
	}
}
