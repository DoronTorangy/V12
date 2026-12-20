/**
 * An attack's dead zone (`AttackDef.minRange`): what is nearer than it the attack does not hit. Left to itself a
 * catapult does not pick what is that near; told to attack it, it steps back out first; a second weapon takes over there
 */
import { damaged, edgeDistance } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { editableFields, pickAttack, tooNear, type Rules, type UnitTypeDef, type World, type WorldEvents } from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** A catapult: from afar, never what is at its feet */
const catapult: UnitTypeDef = {
	id: 'catapult',
	name: 'Catapult',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 500, attackDamage: 50, attackSpeed: 0.5, attackRange: 9, moveSpeed: 2 },
	sight: 12,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 10, projectileSpeed: 40, minRange: 3 }]
}
/** The catapult with a crew that fights back at its feet */
const crewed: UnitTypeDef = {
	...catapult,
	id: 'crewed',
	stats: { ...catapult.stats, crewDamage: 5, crewSpeed: 1, crewRange: 0.5 },
	attacks: [...catapult.attacks!, { damagePoint: 0.1, acquisitionRange: 4, stats: { damage: 'crewDamage', speed: 'crewSpeed', range: 'crewRange' } }]
}
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 50000 }, sight: 4 }

const game: Rules = {
	id: 'deadZone',
	name: 'Dead zone',
	units: [catapult, crewed, dummy],
	stats: [
		{ id: 'crewDamage', name: 'Crew damage' },
		{ id: 'crewSpeed', name: 'Crew speed', format: 'decimal' },
		{ id: 'crewRange', name: 'Crew range', format: 'decimal' }
	]
}

function blows(world: World): Map<number, number[]> {
	const taken = new Map<number, number[]>()
	world.events.on(damaged, (event: WorldEvents['damaged']) => taken.set(event.target.id, [...(taken.get(event.target.id) ?? []), event.amount]))
	return taken
}

describe('an attack with a dead zone', () => {
	it('left to itself, does not pick what is at its feet, and hits what is beyond', async () => {
		const world = await testWorld(game)
		const taken = blows(world)
		const unit = world.spawn('catapult', PLAYER, { x: 20, z: 20 })
		const near = world.spawn('dummy', ENEMY, { x: 21.5, z: 20 })
		const far = world.spawn('dummy', ENEMY, { x: 20, z: 27 })
		expect(tooNear(unit, near, 0)).toBe(true)
		expect(tooNear(unit, far, 0)).toBe(false)
		run(world, 5)
		expect(taken.get(near.id)).toBeUndefined()
		expect(taken.get(far.id)?.length).toBeGreaterThanOrEqual(2)
	})

	it('told to attack what is at its feet, steps back out of its dead zone, then hits it', async () => {
		const world = await testWorld(game)
		const taken = blows(world)
		const unit = world.spawn('catapult', PLAYER, { x: 20, z: 20 })
		const near = world.spawn('dummy', ENEMY, { x: 21.5, z: 20 })
		world.step()
		order(world, [unit], { type: 'attack', target: near.id })
		run(world, 8)
		expect(edgeDistance(unit, near)).toBeGreaterThanOrEqual(3)
		expect(taken.get(near.id)?.length).toBeGreaterThanOrEqual(1)
		expect(new Set(taken.get(near.id))).toEqual(new Set([50]))
	})

	it('gives way to a second weapon that reaches what is at its feet', async () => {
		const world = await testWorld(game)
		const taken = blows(world)
		const unit = world.spawn('crewed', PLAYER, { x: 20, z: 20 })
		const near = world.spawn('dummy', ENEMY, { x: 21.3, z: 20 })
		const far = world.spawn('dummy', ENEMY, { x: 20, z: 40 })
		expect(pickAttack(world, unit, near)).toBe(1)
		expect(pickAttack(world, unit, far)).toBe(0)
		run(world, 4)
		// the crew at its feet, five a blow, from where it stands
		expect(new Set(taken.get(near.id))).toEqual(new Set([5]))
		expect(unit.pos.x).toBeCloseTo(20, 5)
	})

	it('is a field of the attack in the editor where it is set', () => {
		const fields = editableFields({ editable: 'all' }, 'units', catapult)
		expect(fields.find((field) => field.path === 'attacks.0.minRange')).toMatchObject({ name: 'minRange', group: 'attacks 1' })
	})

	it('plays the same from the same start', async () => {
		const fight = async () => {
			const world = await testWorld(game)
			const unit = world.spawn('catapult', PLAYER, { x: 20, z: 20 })
			const near = world.spawn('dummy', ENEMY, { x: 21.5, z: 20 })
			world.step()
			order(world, [unit], { type: 'attack', target: near.id })
			return world
		}
		expect(await checkDeterminism(fight, { ticks: 200, from: 20, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
