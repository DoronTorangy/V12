/**
 * Missiles thrown in an arc and missiles that bounce (campaign plan GP5): what is thrown flies over what is in its way
 * and hits where it comes down, its height for whoever draws it; what bounces springs on to the nearest it has not
 * hit, for less each time; and both kept by a save
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	decodeSave,
	effectFields,
	type EffectOf,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	saveWorld,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** Who throws: no attacks of its own to get in the way */
const thrower: UnitTypeDef = { id: 'thrower', name: 'Thrower', kind: 'unit', radius: 0.4, stats: { health: 500, moveSpeed: 0 }, sight: 20 }
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 1000 }, sight: 2 }

/** A grenade: thrown 2 high to the spot, in a second, hurting what is within 1.5 of where it lands */
const grenade: AbilityDef = {
	id: 'grenade',
	name: 'Grenade',
	target: 'point',
	range: 20,
	effects: [{ type: 'missile', toPoint: true, distance: 20, radius: 1.5, arc: { height: 2, time: 1 }, effects: [{ type: 'damage', amount: 100 }] }]
}
/** A glaive: after the one it was thrown at, then springs on twice, a half less each time */
const glaive: AbilityDef = {
	id: 'glaive',
	name: 'Glaive',
	target: 'unit',
	range: 20,
	effects: [
		{
			type: 'missile',
			homing: true,
			speed: 20,
			bounce: { count: 2, range: 5, falloff: 0.5 },
			effects: [{ type: 'damage', amount: 100, damageType: 'true' }]
		}
	]
}

const fixture = fixtureGame()
const game: Rules = { ...fixture, units: [...fixture.units, thrower, dummy], abilities: [...fixture.abilities!, grenade, glaive] }

const steps = (world: World, ticks: number) => {
	for (let i = 0; i < ticks; i++) world.step()
}

/** Sends an ability's missile from the caster, as its cast would */
function send(
	world: World,
	caster: ReturnType<World['spawn']>,
	id: string,
	aim: { point: { x: number; z: number }; target?: ReturnType<World['spawn']> }
) {
	const ability = world.registry.ability(id)
	const missile = ability.effects[0] as EffectOf<'missile'>
	world.registry.effect('missile')({ world, caster, ability, level: 1, point: aim.point, target: aim.target }, missile)
}

describe('a missile thrown in an arc', () => {
	it('flies over what is in its way, comes down in its time, and hits what is where it lands', async () => {
		const world = await testWorld(game, { size: 64 })
		const caster = world.spawn('thrower', PLAYER, { x: 10, z: 30 })
		const inTheWay = world.spawn('dummy', ENEMY, { x: 15, z: 30 })
		const there = world.spawn('dummy', ENEMY, { x: 20, z: 30 })
		send(world, caster, 'grenade', { point: { x: 20, z: 30 } })
		const missile = world.missiles[0]
		// ten units in the second it is said to take
		expect(missile.speed).toBeCloseTo(10)

		const heights: number[] = []
		while (world.missiles.length) {
			world.step()
			heights.push(world.missiles[0]?.height ?? 0)
		}
		expect(heights.length).toBeCloseTo(world.tickRate, -1)
		// up to its height halfway, and down again
		expect(Math.max(...heights)).toBeCloseTo(2, 1)
		expect(heights.indexOf(Math.max(...heights))).toBeCloseTo(heights.length / 2, -1)
		expect(inTheWay.health).toBe(inTheWay.maxHealth)
		expect(there.health).toBeLessThan(there.maxHealth)
	})

	it('tells the player how high it is', async () => {
		const world = await testWorld(game, { size: 64 })
		const caster = world.spawn('thrower', PLAYER, { x: 10, z: 30 })
		send(world, caster, 'grenade', { point: { x: 20, z: 30 } })
		const session = new LocalSession(world, PLAYER)
		steps(world, Math.round(world.tickRate / 2))
		const told = session.snapshot().missiles[0]
		expect(told.arc).toBeCloseTo(world.missiles[0].height)
		expect(told.arc).toBeGreaterThan(1.5)
	})
})

describe('a missile that bounces', () => {
	it('springs on to the nearest it has not hit, as many times as it may, for less each time', async () => {
		const world = await testWorld(game, { size: 64 })
		const caster = world.spawn('thrower', PLAYER, { x: 10, z: 30 })
		const first = world.spawn('dummy', ENEMY, { x: 20, z: 30 })
		const second = world.spawn('dummy', ENEMY, { x: 23, z: 30 })
		const third = world.spawn('dummy', ENEMY, { x: 26, z: 30 })
		// past the range of a spring from the third, and the last spring is spent by then
		const fourth = world.spawn('dummy', ENEMY, { x: 29, z: 30 })
		const ally = world.spawn('dummy', PLAYER, { x: 21, z: 31 })
		send(world, caster, 'glaive', { point: { x: 20, z: 30 }, target: first })
		steps(world, world.tickRate * 3)
		expect(world.missiles).toHaveLength(0)
		expect(first.maxHealth - first.health).toBeCloseTo(100)
		expect(second.maxHealth - second.health).toBeCloseTo(50)
		expect(third.maxHealth - third.health).toBeCloseTo(25)
		expect(fourth.health).toBe(fourth.maxHealth)
		expect(ally.health).toBe(ally.maxHealth)
	})

	it('goes on where it was, after a save', async () => {
		const world = await testWorld(game, { size: 64 })
		const caster = world.spawn('thrower', PLAYER, { x: 10, z: 30 })
		const first = world.spawn('dummy', ENEMY, { x: 20, z: 30 })
		world.spawn('dummy', ENEMY, { x: 23, z: 30 })
		world.spawn('dummy', ENEMY, { x: 26, z: 30 })
		send(world, caster, 'glaive', { point: { x: 20, z: 30 }, target: first })
		// past the first, on its way to the second
		steps(world, Math.round(world.tickRate * 0.6))
		expect(world.missiles[0].bounces).toBe(1)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(loaded.missiles[0]).toMatchObject({ bounces: 1, target: world.missiles[0].target })
		steps(world, world.tickRate * 2)
		steps(loaded, world.tickRate * 2)
		expect(JSON.parse(encodeSave(saveWorld(loaded)))).toEqual(JSON.parse(encodeSave(saveWorld(world))))
	})
})

describe('the Data panel', () => {
	it('offers a missile its arc and its bounce, field by field', () => {
		const paths = effectFields(game, 'missile').map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['arc.height', 'arc.time', 'bounce.count', 'bounce.range', 'bounce.falloff']))
	})
})
