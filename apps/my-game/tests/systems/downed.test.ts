/** Knocked down, held, captive, tested with no page */
import { hasBuff, learn, setHeroLevel, stance, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { DOWN_FOR, finished, heldCaptive, HOLD, isCaptive, isDown, knockDown, setDowning, surrenders } from '../../src/game/systems/downed'
import { ledgerOf } from '../../src/game/systems/ledger'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Three Wardens of the player's round a point, beside whoever lies there */
const round = (at: { x: number; z: number }) =>
	[0, 1, 2].map((i) =>
		world.spawn(UNIT.warden, PLAYER, { x: at.x + Math.cos((i / 3) * Math.PI * 2) * 1.4, z: at.z + Math.sin((i / 3) * Math.PI * 2) * 1.4 })
	)

describe('knocked down', () => {
	it('puts a Varrek rider down under a third of his health, where going down is on', async () => {
		world = await testWorld(rules)
		setDowning(world, true)
		const rider = world.spawn(UNIT.horseArcher, ENEMY, { x: 20, z: 20 })
		world.damage(rider, rider.maxHealth * 0.75)
		run(world, 0.2)
		expect(rider.alive).toBe(true)
		expect(isDown(rider)).toBe(true)
		// left alone, he gets up again
		run(world, DOWN_FOR + 1)
		expect(isDown(rider)).toBe(false)
	})

	it('has him held by three beside him for three seconds: a captive, and spared', async () => {
		world = await testWorld(rules)
		setDowning(world, true)
		const rider = world.spawn(UNIT.oathRider, ENEMY, { x: 20, z: 20 })
		knockDown(world, rider)
		const said: number[] = []
		world.events.on(heldCaptive, ({ entity }) => said.push(entity))
		round(rider.pos)
		run(world, HOLD.seconds + 1)
		expect(isCaptive(rider)).toBe(true)
		expect(said).toEqual([rider.id])
		expect(ledgerOf(world).spared).toBe(1)
	})

	it('says it when one down is finished instead', async () => {
		world = await testWorld(rules)
		const rider = world.spawn(UNIT.horseArcher, ENEMY, { x: 20, z: 20 })
		knockDown(world, rider)
		const said: boolean[] = []
		world.events.on(finished, ({ held }) => said.push(held))
		world.kill(rider, world.spawn(UNIT.warden, PLAYER, { x: 21, z: 20 }))
		run(world, 0.2)
		expect(said).toEqual([false])
	})

	it('holds one who surrenders standing, surrounded (I.6’s agents)', async () => {
		world = await testWorld(rules)
		const agent = world.spawn(UNIT.kinsman, ENEMY, { x: 20, z: 20 })
		agent.set(surrenders, true)
		// the Wardens round him do not strike: they mean to take him alive
		for (const warden of round(agent.pos)) warden.set(stance, 'noAttack')
		run(world, HOLD.seconds + 1)
		expect(isCaptive(agent)).toBe(true)
	})

	it('is what Tomas’s Boarding Charge does to who stands where it ends', async () => {
		world = await testWorld(rules)
		const tomas = world.spawn(UNIT.tomas, PLAYER, { x: 20, z: 20 })
		setHeroLevel(world, tomas, 6)
		learn(world, tomas, 'boardingCharge')
		tomas.mana = 500
		const rider = world.spawn(UNIT.oathRider, ENEMY, { x: 27, z: 20 })
		order(world, [tomas], { type: 'cast', ability: 'boardingCharge', point: rider.pos })
		run(world, 2, () => hasBuff(rider, 'downed'))
		expect(isDown(rider)).toBe(true)
	})
})
