/**
 * What stands on the lanes, and in what order it falls: a lane's outer tower, its inner one, the one at the base's mouth, its gatehouse; with any gatehouse gone the core's own two
 * towers, and then the core. What stands behind another is not hurt at all. The outer ones are hard to hurt until their hour, and in the Long Night
 * everything that stands weakens
 */
import { defineHook, type Entity, type World } from '@v12-engine/engine'
import { CLOCK, LONG_NIGHT } from './numbers'
import { CORE, CORE_TOWER, GATEHOUSE, TOWER } from './units'

/** Until their hour, the part of a blow an outer tower takes */
const SHELTERED = 0.6

/** A lane's towers, in the order they fall */
const FALLS = ['outer', 'inner', 'base']

const standing = (world: World, owner: number, type: string): Entity[] =>
	[...world.entities.values()].filter((one) => one.alive && one.owner === owner && one.def.id === type)
/** Its lane and its place there, as the map names it: `sworn.salt.outer` */
const laneOf = (world: World, one: Entity) => world.nameOf(one)?.split('.').slice(1) ?? []

/** Whether something of the same side has to fall before this can be hurt */
export function sheltered(world: World, one: Entity): boolean {
	const { id } = one.def
	if (id === CORE) return standing(world, one.owner, CORE_TOWER).length > 0
	const [lane, place] = laneOf(world, one)
	const gates = () => standing(world, one.owner, GATEHOUSE)
	if (id === CORE_TOWER) return gates().length >= Math.max(gatesAtFirst(world), 1)
	if (!lane) return false
	const towers = () => standing(world, one.owner, TOWER).filter((tower) => laneOf(world, tower)[0] === lane)
	if (id === GATEHOUSE) return towers().length > 0
	const before = FALLS.slice(0, Math.max(0, FALLS.indexOf(place)))
	return before.length > 0 && towers().some((tower) => before.includes(laneOf(world, tower)[1]))
}

/** One gatehouse for every lane */
const gatesAtFirst = (world: World): number => world.map.paths.length

/** Whether a side's gatehouse on a lane is gone */
export const broken = (world: World, owner: number, lane: string): boolean =>
	!standing(world, owner, GATEHOUSE).some((gate) => laneOf(world, gate)[0] === lane)

export const standingHooks = [
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.standing',
		run(world, event) {
			const { target } = event
			if (!target.isStructure || event.cancelled) return
			if (sheltered(world, target)) return event.cancel()
			if (laneOf(world, target)[1] === 'outer' && world.time < CLOCK.outerTowers) event.amount *= SHELTERED
			const late = (world.time - LONG_NIGHT.from) / 60
			if (late > 0) event.amount *= 1 + LONG_NIGHT.weaker * late
		}
	})
]
