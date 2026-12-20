/**
 * A unit that becomes another unit type is told to the navigation as that one (RV2): the crowd's speed follows, and a
 * boat is a boat to it (`agentParamsOf`)
 */
import { morph, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const fixture = fixtureGame()
const soldier = fixture.units.find((def) => def.id === 'soldier')!
const quick: UnitTypeDef = { ...soldier, id: 'quick', name: 'Quick', stats: { ...soldier.stats, moveSpeed: 9 } }
const boat: UnitTypeDef = { ...soldier, id: 'boat', name: 'Boat', naval: true }
const game: Rules = { ...fixture, units: [...fixture.units, quick, boat] }

describe('a unit morphed into another unit type', () => {
	it('moves at the new speed in the crowd, not the old', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('soldier', 1, { x: 10, z: 10 })
		expect(world.nav.saveAgent(unit.id)!.speed).toBe(4)
		morph(world, unit, 'quick')
		expect(unit.def.radius).toBe(soldier.radius)
		expect(world.nav.saveAgent(unit.id)!.speed).toBe(9)
		world.dispose()
	})

	it('is a naval agent in the crowd once it is a boat', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('soldier', 1, { x: 10, z: 10 })
		expect(world.nav.saveAgent(unit.id)!.naval).toBeUndefined()
		morph(world, unit, 'boat')
		expect(world.nav.saveAgent(unit.id)!.naval).toBe(true)
		morph(world, unit, 'soldier')
		expect(world.nav.saveAgent(unit.id)!.naval).toBeUndefined()
		world.dispose()
	})
})
