/**
 * Lumber in melee: the computer player puts workers on it. Lumber itself (chopping, carrying, felling, the mill, what it
 * pays for, upkeep) is the engine's tests (`packages/engine/tests/lumber.test.ts`)
 */
import { harvesterOf } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { ENEMY, flatTerrain, NEUTRAL, run, testWorld } from './helpers'

const forest = (world: Awaited<ReturnType<typeof testWorld>>, x: number, z: number, columns: number, rows: number) => {
	const trees = []
	for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) trees.push(world.spawn('tree', NEUTRAL, { x: x + i + 0.5, z: z + j + 0.5 }))
	return trees
}

describe('lumber', () => {
	it('the computer player puts workers on it', async () => {
		const world = await testWorld(flatTerrain(96))
		world.spawn('townhall', ENEMY, { x: 70, z: 70 })
		world.spawn('goldmine', NEUTRAL, { x: 82, z: 70 })
		forest(world, 60, 78, 6, 4)
		for (let i = 0; i < 5; i++) world.spawn('peasant', ENEMY, { x: 72 + i * 1.3, z: 75 })
		const player = world.player(ENEMY)
		player.resources.gold = 500
		player.resources.lumber = 0
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 150)
		const buildings = [...world.entities.values()].filter((e) => e.owner === ENEMY && e.isBuilding).map((e) => e.def.id)
		// none of which it could have paid for without
		expect(buildings).toContain('farm')
		expect(buildings).toContain('barracks')
		const workers = [...world.entities.values()].filter((e) => e.owner === ENEMY && harvesterOf(e))
		expect(workers.filter((w) => harvesterOf(w)!.kind === 'lumber' || w.orders[0]?.state.kind === 'lumber').length).toBeGreaterThanOrEqual(2)
		expect(workers.filter((w) => w.orders[0]?.state.kind === 'gold').length).toBeGreaterThanOrEqual(4)
	})
})
