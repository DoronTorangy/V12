/** Arming and orders, tested with no page: a Kinsman arms and disarms, Rally arms them all, hold fire stands */
import { stance, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { arm, armedFrom, disarm } from '../../src/game/systems/arming'
import { HOLD_FIRE, holdFire, holdsFire, restraintOf } from '../../src/game/systems/orders'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

describe('arming', () => {
	it('arms a Kinsman as a Warden in a moment, his hurt kept, his work lost; and he puts the iron down again', async () => {
		world = await testWorld(rules)
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 10, z: 10 })
		kinsman.health = 40
		order(world, [kinsman], { type: 'cast', ability: 'arm', point: kinsman.pos })
		run(world, 3)
		expect(kinsman.def.id).toBe(UNIT.warden)
		expect(kinsman.maxHealth - kinsman.health).toBe(20)
		expect(kinsman.def.harvester).toBeUndefined()
		order(world, [kinsman], { type: 'cast', ability: 'disarm', point: kinsman.pos })
		run(world, 3)
		expect(kinsman.def.id).toBe(UNIT.kinsman)
		expect(kinsman.def.harvester).toBeDefined()
	})

	it('gives a Kinswoman back as a Kinswoman, and arms nobody else', async () => {
		world = await testWorld(rules)
		const kinswoman = world.spawn(UNIT.kinswoman, PLAYER, { x: 10, z: 10 })
		expect(arm(world, kinswoman)).toBe(true)
		expect(kinswoman.get(armedFrom)).toBe(UNIT.kinswoman)
		expect(disarm(world, kinswoman)).toBe(true)
		expect(kinswoman.def.id).toBe(UNIT.kinswoman)
		expect(arm(world, world.spawn(UNIT.dredger, PLAYER, { x: 12, z: 10 }))).toBe(false)
	})
})

describe('hold fire', () => {
	it('stands for every unit of the player’s and every one that comes after, and the restraint is counted', async () => {
		world = await testWorld(rules)
		const warden = world.spawn(UNIT.warden, PLAYER, { x: 10, z: 10 })
		holdFire(world, PLAYER, true)
		expect(holdsFire(world, PLAYER)).toBe(true)
		expect(warden.get(stance)).toBe(HOLD_FIRE)
		const later = world.spawn(UNIT.shieldward, PLAYER, { x: 11, z: 10 })
		expect(later.get(stance)).toBe(HOLD_FIRE)
		const rider = world.spawn(UNIT.horseArcher, ENEMY, { x: 14, z: 10 })
		rider.set(stance, 'noAttack')
		run(world, 3)
		// nobody fired: the rider is whole, and the restraint counted
		expect(rider.health).toBe(rider.maxHealth)
		expect(restraintOf(world, PLAYER)).toBeGreaterThanOrEqual(4)
		holdFire(world, PLAYER, false)
		expect(warden.get(stance)).toBeUndefined()
		run(world, 4)
		expect(rider.health).toBeLessThan(rider.maxHealth)
	})
})
