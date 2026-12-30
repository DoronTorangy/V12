/**
 * The way to the sea gate and the house on it: outriders on the high road and on the crown, Hessa who knows the king when she sees him, and
 * then his own guard, who have shut the door. They are not killed: whoever of them has had enough lays down his arms
 */
import { applyBuff, damaged, type Entity, entityDied, type Mission, stance, type UnitTypeDef, type World } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, type Band, order, reinforce } from '../../lib/index'
import { rules } from '../../rules'
import { calls } from './heroes'
import { CAPTAIN, HESSA, HOUSE, orsenOf, RIDER, THROWER } from './places'

const BANDS = {
	'outriders-1': { [RIDER]: 2, [THROWER]: 1 },
	'outriders-2': { [RIDER]: 2, [THROWER]: 2 },
	hessa: { [RIDER]: 2, [THROWER]: 1, [CAPTAIN]: 1 }
} satisfies Record<string, Band>
type Outriders = keyof typeof BANDS
const GUARD: Band = { shoalguard: 6, barbcaster: 4 }

/** The door of the gate house, for whoever breaks it: what is seen of it is the house's own (`gate_house.glb`) */
const DOOR: UnitTypeDef = {
	id: 'gatedoor',
	name: 'The door of the gate house',
	description: 'Oak and iron. It was made against the sea',
	kind: 'unit',
	radius: 1.2,
	tags: ['thing'],
	stats: { health: 1400, moveSpeed: 0, armor: 4 },
	sight: 2,
	ignored: true
}
rules.unit(DOOR)
/** They fight as ordered, and nobody has to die of it */
rules.buff({ id: 'own-guard', name: 'The king’s own guard', description: 'Lays down its arms before it dies', minHealth: 1 })
/** The part of a guard's health at which it is enough */
const ENOUGH = 0.22

export const doorOf = (world: World): Entity | undefined => world.named('gate-door')
export const hessaOf = (world: World): Entity | undefined => world.named('hessa')

export function theHeadland(mission: Mission) {
	const bands = mission.component<Partial<Record<Outriders, number[]>>>({ id: 'outriders', default: () => ({}) })
	const guards = mission.component<number[]>({ id: 'guards', default: () => [] })
	/** How many of them there were */
	const all = mission.component<number>({ id: 'allGuards', default: () => 0 })

	const watch = mission.timer({
		id: 'hessa',
		run(world) {
			const [her, king] = [hessaOf(world), orsenOf(world)]
			if (!her?.alive || !king?.alive) return
			if (away(her.pos, king.pos) > 17) return void world.timers.after(0.5, watch, {})
			calls(world, 'hessa', 'causeway.hessa.captain', 4)
			const band = [her, ...(world.state(bands).hessa ?? []).flatMap((id) => world.get(id) ?? [])]
			order(world, band, { type: 'attackMove', point: king.pos })
		}
	})

	mission.on(entityDied, (world, { entity }) => {
		if (world.nameOf(entity) === 'hessa') calls(world, 'hessa', 'causeway.hessa.falls', 3.5)
	})

	mission.on(damaged, (world, { target }) => {
		if (target.owner !== RIVAL || !target.alive || target.health > target.maxHealth * ENOUGH) return
		const left = world.state(guards)
		if (!left.includes(target.id)) return
		if (left.length === world.state(all)) calls(world, 'guard', 'causeway.house.yields', 4)
		world.setState(
			guards,
			left.filter((id) => id !== target.id)
		)
		world.setOwner(target, ALLY)
		target.set(stance, 'noAttack')
		const side = target.pos.x < HOUSE.x ? -1 : 1
		order(world, [target], { type: 'move', point: { x: HOUSE.x + side * 9.5, z: HOUSE.z - 9 - (left.length % 3) * 1.4 } })
	})

	return {
		/** On the high road and the crown, from the moment the army is down */
		stand(world: World): void {
			const made = Object.entries(BANDS).map(([name, units]) => {
				const { x, z, facing } = world.map.point(name)
				return [name, reinforce(world, { player: ENEMY, units, at: { x, z }, facing }).map(({ id }) => id)]
			})
			world.setState(bands, Object.fromEntries(made))
			const { x, z, facing } = world.map.point('hessa')
			world.spawn(HESSA, ENEMY, { x: x + 2, z }, { facing, name: 'hessa' })
			world.timers.after(0.5, watch, {})
		},
		/** Their shields before the door */
		bar(world: World): void {
			const yard = world.map.point('door')
			world.sides.setRelation(PLAYER, RIVAL, 'enemy')
			const units = reinforce(world, { player: RIVAL, units: GUARD, at: { x: yard.x, z: yard.z - 1.5 }, facing: Math.PI, exact: true })
			for (const one of units) applyBuff(world, one, 'own-guard')
			world.setState(
				guards,
				units.map(({ id }) => id)
			)
			world.setState(all, units.length)
			world.spawn('gatedoor', RIVAL, { x: yard.x, z: yard.z + 0.2 }, { facing: Math.PI, name: 'gate-door' })
		},
		yielded: (world: World): boolean => !world.state(guards).length,
		broken: (world: World): boolean => !!world.state(all) && !doorOf(world)?.alive
	}
}
export type Headland = ReturnType<typeof theHeadland>
