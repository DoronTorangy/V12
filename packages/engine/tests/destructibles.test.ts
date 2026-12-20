/**
 * Destructibles (review RV95, `destructiblesPack`): rocks stand in the way until they are brought down, attacked when a
 * unit is told to and never of its own accord
 */
import { describe, expect, it } from 'vitest'
import { canAttack, type Rules, type UnitTypeDef, destructiblesPack } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.5,
	sight: 10,
	stats: { health: 400, attackDamage: 50, attackSpeed: 2, attackRange: 0.5, moveSpeed: 4 },
	attacks: [{ damagePoint: 0.1, acquisitionRange: 8 }]
}
const rocks: UnitTypeDef = {
	id: 'rocks',
	name: 'Rocks',
	kind: 'building',
	radius: 1,
	sight: 0,
	footprint: { w: 2, d: 2 },
	stats: { health: 300 },
	destructible: true
}
const game: Rules = { id: 'rocks', name: 'Rocks', units: [footman, rocks], victory: null, packs: [destructiblesPack()] }

describe('the destructibles pack', () => {
	it('lets a unit bring rocks down when told to, never of its own accord, and frees the way', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		const stone = world.spawn('rocks', 0, { x: 13, z: 10 })
		const cell = stone.cell!
		run(world, 3)
		expect(stone.health).toBe(300)
		expect(canAttack(world, unit, stone)).toBe(false)
		expect(canAttack(world, unit, stone, true)).toBe(true)
		expect(world.grid.isFree(cell.x, cell.z)).toBe(false)
		order(world, [unit], { type: 'attack', target: stone.id })
		run(world, 10, () => !stone.alive)
		expect(stone.alive).toBe(false)
		run(world, 0.1)
		expect(world.grid.isFree(cell.x, cell.z)).toBe(true)
		world.dispose()
	})

	it('is what the game says in code, and nothing in a game without it', async () => {
		const own = await testWorld({ ...game, packs: [destructiblesPack({ destructible: () => false })] })
		expect(canAttack(own, own.spawn('footman', 1, { x: 10, z: 10 }), own.spawn('rocks', 0, { x: 13, z: 10 }), true)).toBe(false)
		own.dispose()
		const plain = await testWorld({ ...game, packs: [] })
		expect(canAttack(plain, plain.spawn('footman', 1, { x: 10, z: 10 }), plain.spawn('rocks', 0, { x: 13, z: 10 }), true)).toBe(false)
		plain.dispose()
	})
})
