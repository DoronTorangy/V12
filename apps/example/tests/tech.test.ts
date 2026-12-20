/**
 * The melee computer player through the tech tree (the tree itself is the engine's tests', `packages/engine/tests/tech.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { meleeBrain } from '@v12-engine/engine/ai'
import { ENEMY, flatTerrain, NEUTRAL, run, testWorld } from './helpers'

describe('tech tree', () => {
	it('the computer player works its way up', async () => {
		const world = await testWorld(flatTerrain(96))
		const hall = world.spawn('townhall', ENEMY, { x: 70, z: 70 })
		world.spawn('goldmine', NEUTRAL, { x: 82, z: 70 })
		for (let i = 0; i < 5; i++) world.spawn('peasant', ENEMY, { x: 72 + i * 1.3, z: 75 })
		// money is not the point here: the second tier's units cost lumber too (a priest 10), and the castle and the
		// research the computer buys on its way there would use the thousand of the test world up
		world.player(ENEMY).resources.gold = 4000
		world.player(ENEMY).resources.lumber = 4000
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 300, () => hall.def.id !== 'townhall')
		expect(hall.def.id).toBe('keep')
		// and it did not mistake its keep for a missing town hall
		expect([...world.entities.values()].filter((e) => e.owner === ENEMY && e.def.dropOff)).toHaveLength(1)
		run(world, 60)
		const types = new Set([...world.entities.values()].filter((e) => e.owner === ENEMY && e.isUnit).map((e) => e.def.id))
		expect(types.has('priest') || types.has('sorceress')).toBe(true)
	})
})
