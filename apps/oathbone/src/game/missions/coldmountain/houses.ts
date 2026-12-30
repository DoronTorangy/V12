/**
 * The cold houses: Ashfoot froze so that the kiln above it could burn. Three hearths there want wood, and the player has wood. Whoever they
 * warm knocks at the great gate for them; and it is warm at a hearth for the player's own too
 */
import { type MapEnvironment, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { byDifficulty } from '../../lib/index'
import { ownNear, spot } from './places'

const HEARTHS = [1, 2, 3] as const
const WOOD = { easy: 60, normal: 100, hard: 140 }
const NEAR = 4.5
/** How much of their health those by a fire get back each second */
const WARMS = 0.02

/** The fires and lights of the map with these names put on or out */
export function kindled(environment: MapEnvironment | undefined, names: readonly string[], on: boolean): Partial<MapEnvironment> {
	const set = <T extends { name?: string }>(one: T): T => (one.name && names.includes(one.name) ? { ...one, on } : one)
	return { lights: environment?.lights?.map(set), fx: environment?.fx?.map(set) }
}

export function theHouses(mission: Mission) {
	const quest = mission.objective({ id: 'houses', text: 'quest.coldmountain.houses', detail: 'quest.coldmountain.houses.detail', required: false })
	const lit = mission.component<number[]>({ id: 'hearths', default: () => [] })

	const tended = mission.timer({
		id: 'hearths',
		run(world) {
			const burning = world.state(lit)
			for (const n of HEARTHS) {
				const at = spot(world, `hearth${n}`)
				const near = ownNear(world, at, NEAR)
				if (burning.includes(n)) {
					for (const one of near) if (one.health < one.maxHealth) world.heal(one, one.maxHealth * WARMS)
					continue
				}
				if (!near.length || !world.objectives.has(PLAYER, quest.id)) continue
				const lumber = byDifficulty(world, WOOD)
				const { resources } = world.player(PLAYER)
				if (resources.lumber < lumber) {
					world.hint(PLAYER, 'coldmountain.hint.wood', { seconds: 5 })
					continue
				}
				resources.lumber -= lumber
				kindle(world, n)
			}
		}
	})

	function kindle(world: World, n: number): void {
		const now = [...world.state(lit), n]
		world.setState(lit, now)
		world.setEnvironment(kindled(world.map.environment, [`hearthfire${n}`], true), { over: 1.5 })
		world.fx('embers', { at: spot(world, `hearth${n}`), params: { rate: 40, radius: 1.2, sound: 'lamp-lit' } })
		world.objectives.progress(PLAYER, quest.id, now.length)
		if (now.length === 1) world.dialog.say(PLAYER, { speaker: 'hearthmother', text: 'coldmountain.houses.first', seconds: 4 })
		if (now.length < HEARTHS.length) return
		world.objectives.complete(PLAYER, quest.id)
		world.dialog.say(PLAYER, { speaker: 'hearthmother', text: 'coldmountain.houses.all', seconds: 4 })
	}

	return {
		quest,
		give(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: HEARTHS.length } })
			world.timers.every(1, tended, {})
		},
		warm: (world: World) => world.state(lit).length === HEARTHS.length
	}
}
export type Houses = ReturnType<typeof theHouses>
