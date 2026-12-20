/**
 * Friendly fire (`friendlyFirePack`): a unit told to attack one of its own side's does, as in classic RTS games; a right
 * click, a unit by itself and anything of a neutral player's never
 */
import { describe, expect, it } from 'vitest'
import { canAttack, type Rules, type UnitTypeDef, friendlyFirePack } from '@v12-engine/engine'
import { run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'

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
	stats: { health: 300 }
}
const game: Rules = { id: 'friendly', name: 'Friendly', units: [footman, rocks], victory: null, packs: [friendlyFirePack()] }
const PLAYER = 1
const ALLY = 3
const players = [...TEST_PLAYERS.map((player) => ({ ...player })), { id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] as [number, number, number] }]

describe('the friendly fire pack', () => {
	it('lets a unit attack its own side when told to with the attack command, never by a right click or by itself', async () => {
		const world = await testWorld(game, { players })
		const unit = world.spawn('footman', PLAYER, { x: 10, z: 10 })
		const own = world.spawn('footman', PLAYER, { x: 11.5, z: 10 })
		const ally = world.spawn('footman', ALLY, { x: 10, z: 11.5 })
		run(world, 3)
		expect(own.health).toBe(400)
		expect(ally.health).toBe(400)
		expect(canAttack(world, unit, own)).toBe(false)
		expect(canAttack(world, unit, own, true)).toBe(true)
		expect(canAttack(world, unit, ally, true)).toBe(true)

		world.issue({ type: 'smart', player: PLAYER, entities: [unit.id], point: own.pos, target: own.id })
		run(world, 3)
		expect(own.health).toBe(400)

		world.issue({ type: 'attack', player: PLAYER, entities: [unit.id], point: own.pos, target: own.id })
		run(world, 3)
		expect(own.health).toBeLessThan(400)
		// the one hit does not fight back at its own side
		expect(unit.health).toBe(400)

		world.issue({ type: 'attack', player: PLAYER, entities: [unit.id], point: ally.pos, target: ally.id })
		run(world, 3)
		expect(ally.health).toBeLessThan(400)
		world.dispose()
	})

	it('never makes a neutral rock a target, and is nothing in a game without it', async () => {
		const world = await testWorld(game, { players })
		const unit = world.spawn('footman', PLAYER, { x: 10, z: 10 })
		const stone = world.spawn('rocks', 0, { x: 13, z: 10 })
		expect(canAttack(world, unit, stone, true)).toBe(false)
		world.dispose()

		const plain = await testWorld({ ...game, packs: [] }, { players })
		const one = plain.spawn('footman', PLAYER, { x: 10, z: 10 })
		expect(canAttack(plain, one, plain.spawn('footman', PLAYER, { x: 11.5, z: 10 }), true)).toBe(false)
		plain.dispose()
	})
})
