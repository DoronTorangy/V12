/**
 * What the engine asks of an order is its behaviour's to say (design review E14): a game's own order that may not be
 * called away says so (`committed`), where it once had to know to set `state.locked`, which no type said
 */
import { describe, expect, it } from 'vitest'
import { type OrderBehavior, orderSays } from '@v12-engine/engine'
import { fixtureGame, order, testWorld } from '@v12-engine/engine/testing'

interface RitualState {
	begun?: boolean
}

/** A ritual: once begun, the unit sees it through */
const ritual: OrderBehavior<RitualState> = {
	type: 'test.ritual',
	accepts: () => true,
	start: (_world, _entity, given) => void (given.state.begun = true),
	update: () => 'running',
	committed: (given) => given.state.begun === true
}

describe('an order’s facts', () => {
	it('are what its behaviour says: a committed one is finished before what comes after', async () => {
		const world = await testWorld({ ...fixtureGame(), orders: [ritual] })
		const soldier = world.spawn('soldier', 1, { x: 10, z: 10 })
		order(world, [soldier], { type: 'test.ritual' })
		world.step()
		expect(orderSays(world, soldier, 'committed')).toBe(true)
		expect(orderSays(world, soldier, 'waiting')).toBe(false)
		// another order, not queued: the ritual is seen through first
		order(world, [soldier], { type: 'move', point: { x: 20, z: 20 } })
		world.step()
		expect(soldier.orders.map((each) => each.type)).toEqual(['test.ritual', 'move'])
		world.dispose()
	})
})
