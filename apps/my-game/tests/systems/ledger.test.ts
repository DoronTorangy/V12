/** The Ledger, tested with no page: names written on deaths, lives spared once each, carried from one mission to the next */
import { type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { carriedIn, carryLedger } from '../../src/game/carry'
import { hearthLight, lightHearth } from '../../src/game/systems/hearth'
import { ledgerOf, nameWritten, spare } from '../../src/game/systems/ledger'
import { flameHeight } from '../../src/look/hearth'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

describe('the Ledger', () => {
	it('writes every Aldar of the player’s who dies, a crowd as twenty, and no one else', async () => {
		world = await testWorld(rules, { size: 64 })
		const written: number[] = []
		world.events.on(nameWritten, ({ count }) => written.push(count))
		world.kill(world.spawn(UNIT.kinsman, PLAYER, { x: 10, z: 10 }))
		world.kill(world.spawn(UNIT.civilian, PLAYER, { x: 12, z: 10 }))
		world.kill(world.spawn(UNIT.warden, ENEMY, { x: 14, z: 10 }))
		run(world, 0.2)
		expect(ledgerOf(world).named).toBe(21)
		expect(written).toEqual([1, 20])
	})

	it('spares a foe Edrin treats, once however often he does', async () => {
		world = await testWorld(rules, { size: 64 })
		const edrin = world.spawn(UNIT.edrin, PLAYER, { x: 30, z: 30 })
		const { learn } = await import('@v12-engine/engine')
		learn(world, edrin, 'fieldDressing')
		edrin.mana = 1000
		const rider = world.spawn(UNIT.warden, ENEMY, { x: 31, z: 30 })
		rider.health = 10
		for (let i = 0; i < 2; i++) {
			order(world, [edrin], { type: 'cast', ability: 'fieldDressing', target: rider.id, point: rider.pos })
			run(world, 6)
		}
		expect(ledgerOf(world).spared).toBe(1)
		expect(spare(world, rider, 'held')).toBe(false)
		expect(spare(world, world.spawn(UNIT.warden, ENEMY, { x: 40, z: 40 }), 'held')).toBe(true)
		expect(ledgerOf(world).spared).toBe(2)
	})

	it('warms the Hearth: its light and its flame grow with the named', async () => {
		world = await testWorld(rules, { size: 96 })
		const hearth = lightHearth(world, PLAYER, { x: 48, z: 48 })
		carriedIn(world, { named: 100, spared: 3 })
		run(world, 1.1)
		expect(hearth.get(hearthLight)).toMatchObject({ named: 100, radius: 15 })
		expect(flameHeight(100)).toBeGreaterThan(flameHeight(0))
	})

	it('goes on to the next mission as it was left: carried out, carried in', async () => {
		world = await testWorld(rules, { size: 64 })
		carriedIn(world, { named: 3, spared: 1 })
		world.kill(world.spawn(UNIT.kinsman, PLAYER, { x: 10, z: 10 }))
		run(world, 0.2)
		const carried = carryLedger(world)
		expect(carried).toEqual({ named: 4, spared: 1 })
		world.dispose()
		world = await testWorld(rules, { size: 64 })
		carriedIn(world, carried)
		expect(ledgerOf(world)).toMatchObject({ named: 4, spared: 1 })
	})
})
