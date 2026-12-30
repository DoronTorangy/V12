/**
 * The three families along the road, who may be saved. They keep indoors until somebody has come and there is no raider at their door; then they follow whoever fetches them to Patience and climb onto her. Who has saved the
 * fishers of the weir or of the net loft has their grown children beside them from there on; the third family are Coldforge (`yard.ts`)
 */
import { type Mission, stance, type World } from '@v12-engine/engine'
import type { Townsfolk } from 'folk'
import { ALLY, PLAYER } from '../../../ids'
import { away, type Band, followers, followersFound, followersSafe, order, reinforce, savedOf, tideBehind } from '../../lib/index'
import type { Family } from '../carried'
import { orsenOf, patienceOf } from './places'

interface Household {
	who: Townsfolk[]
	/** Those of them who can fight, and come along */
	join?: Band
}
const HOUSEHOLDS: Record<Family, Household> = {
	weir: { who: ['salt_villager_1', 'salt_villager_2', 'salt_villager_3'], join: { shoalguard: 2 } },
	loft: { who: ['salt_villager_3', 'salt_villager_1'], join: { barbcaster: 2 } },
	kiln: { who: ['kiln_mother', 'kiln_child_1', 'kiln_child_2', 'kiln_child_3'] }
}
export const FAMILIES = Object.keys(HOUSEHOLDS) as Family[]
const isFamily = (group: string): group is Family => Object.hasOwn(HOUSEHOLDS, group)

export const isSaved = (world: World, family: Family) => savedOf(world, family).saved > 0
/** Who came through the gate, for the missions after this one */
export const savedFamilies = (world: World): Family[] => FAMILIES.filter((family) => isSaved(world, family))

/** Where each of a household stands about their door */
const DOOR = [
	{ x: 0, z: 0 },
	{ x: 1.3, z: -0.6 },
	{ x: -1.1, z: -0.9 },
	{ x: 0.4, z: -1.5 }
]

/** How near Orsen has to be for them to open, and how far off the raiders; how far past a house the sea is when it is under */
const KNOCKS = 11
const CLEAR = 8
const UNDER = -8
const pointOf = (family: Family) => (family === 'kiln' ? 'hut' : family)

export function theFamilies(mission: Mission) {
	/** Who is still behind their door */
	const indoors = mission.component<Partial<Record<Family, true>>>({ id: 'indoors', default: () => ({}) })
	const quest = mission.objective({ id: 'families', text: 'quest.drowned.families', detail: 'quest.drowned.families.detail', required: false })

	const count = (world: World) => FAMILIES.reduce((sum, family) => sum + (isSaved(world, family) ? 1 : 0), 0)

	mission.on(followersFound, (world, { group }) => {
		if (isFamily(group)) world.dialog.say(PLAYER, { speaker: group === 'kiln' ? 'dama' : 'pell', text: `drowned.${group}.found`, seconds: 3.5 })
	})
	mission.on(followersSafe, (world, { group, saved }) => {
		if (!isFamily(group) || !world.objectives.has(PLAYER, quest.id)) return
		if (saved) {
			world.objectives.progress(PLAYER, quest.id, count(world), { max: FAMILIES.length })
			world.dialog.say(PLAYER, { speaker: group === 'kiln' ? 'dama' : 'pell', text: `drowned.${group}.saved`, seconds: 3.5 })
			const { join } = HOUSEHOLDS[group]
			const [orsen, her] = [orsenOf(world), patienceOf(world)]
			if (join && orsen && her)
				order(world, reinforce(world, { player: PLAYER, units: join, at: her.pos, exact: true }), {
					type: 'attackMove',
					point: { x: orsen.pos.x, z: orsen.pos.z }
				})
		} else world.dialog.say(PLAYER, { speaker: 'tidesworn', text: 'drowned.lost', seconds: 3.5 })
		if (count(world) === FAMILIES.length) world.objectives.complete(PLAYER, quest.id)
	})

	function comeOut(world: World, family: Family): void {
		const door = world.map.point(pointOf(family))
		const units = HOUSEHOLDS[family].who.map((type, i) =>
			world.spawn(type, ALLY, { x: door.x + DOOR[i].x, z: door.z + DOOR[i].z }, { facing: door.facing })
		)
		for (const one of units) one.set(stance, 'noAttack')
		followers(world, units, { group: family, of: PLAYER, safe: 'patience' })
	}

	const doors = mission.timer({
		id: 'doors',
		run(world) {
			const orsen = orsenOf(world)
			const left = world.state(indoors)
			for (const family of FAMILIES) {
				if (!left[family]) continue
				const door = world.map.point(pointOf(family))
				const under = (tideBehind(world, door) ?? 0) < UNDER
				const clear = !world.query({ near: door, radius: CLEAR, is: 'enemy', of: PLAYER, kinds: ['unit'] }).some((foe) => !foe.def.ignored)
				if (!under && !(orsen && away(orsen.pos, door) < KNOCKS && clear)) continue
				const { [family]: _, ...rest } = world.state(indoors)
				world.setState(indoors, rest)
				if (!under) comeOut(world, family)
				else if (world.objectives.has(PLAYER, quest.id)) world.dialog.say(PLAYER, { speaker: 'tidesworn', text: 'drowned.lost', seconds: 3.5 })
			}
		}
	})

	return {
		quest,
		waits(world: World): void {
			world.setState(indoors, { weir: true, loft: true, kiln: true })
			world.timers.every(1, doors, {})
		},
		give(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: count(world), max: FAMILIES.length } })
		},
		/** At the gate it is known who came and who did not */
		counted(world: World): void {
			if (world.objectives.get(PLAYER, quest.id).status === 'open') world.objectives[count(world) ? 'complete' : 'fail'](PLAYER, quest.id)
		}
	}
}
export type Families = ReturnType<typeof theFamilies>
