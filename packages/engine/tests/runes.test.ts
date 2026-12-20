/**
 * Runes (review RV95, `runesPack`): an item that is a power-up is used as it is picked up, by walking over it or by the
 * order, never carried; `usePowerUp` in code
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	createItem,
	dropOnGround,
	type Rules,
	gainedStats,
	type ItemDef,
	slotsOf,
	type UnitTypeDef,
	usePowerUp,
	runesPack,
	tomesPack
} from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const healing: AbilityDef = {
	id: 'runeHeal',
	name: 'Rune of Healing',
	target: 'none',
	effects: [{ type: 'heal', amount: 200, radius: 4, affects: 'allies' }]
}
const strength: AbilityDef = {
	id: 'readStrength',
	name: 'Tome of Strength',
	target: 'none',
	effects: [{ type: 'tome', gain: { stats: { armor: 1 } } }]
}
const items: ItemDef[] = [
	{ id: 'runeOfHealing', name: 'Rune of Healing', cost: {}, ability: 'runeHeal', powerUp: true },
	{ id: 'tomeOfArmor', name: 'Tome of Armor', cost: {}, charges: 1, ability: 'readStrength', powerUp: true },
	{ id: 'claws', name: 'Claws', cost: {}, bonus: { stats: { attackDamage: 3 } } }
]
const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.5,
	sight: 10,
	inventory: 2,
	stats: { health: 400, moveSpeed: 4 }
}
const game: Rules = {
	id: 'runes',
	name: 'Runes',
	units: [footman],
	abilities: [healing, strength],
	items,
	victory: null,
	packs: [tomesPack(), runesPack()]
}

describe('the runes pack', () => {
	it('uses a rune walked over: its ability cast where the unit stands, and it is gone', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		const friend = world.spawn('footman', 1, { x: 22, z: 12 })
		unit.health = friend.health = 100
		const rune = dropOnGround(world, createItem(world, 'runeOfHealing'), { x: 20, z: 10 })
		const claws = dropOnGround(world, createItem(world, 'claws'), { x: 15, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 25, z: 10 } })
		run(world, 6, () => !world.items.some((item) => item.id === rune.id))
		expect(world.items.map((item) => item.id)).toEqual([claws.id])
		expect(unit.health).toBe(300)
		expect(friend.health).toBe(300)
		// nothing carried: the rune, nor what is no rune walked over
		expect(slotsOf(unit)?.every((slot) => slot === null)).toBe(true)
		world.dispose()
	})

	it('uses a power-up told to be picked up, and gives it in code', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		const tome = dropOnGround(world, createItem(world, 'tomeOfArmor'), { x: 10.5, z: 10 })
		order(world, [unit], { type: 'pickUp', item: tome.id })
		run(world, 1)
		expect(unit.get(gainedStats)?.stats).toEqual({ armor: 1 })
		expect(slotsOf(unit)?.every((slot) => slot === null)).toBe(true)
		const another = dropOnGround(world, createItem(world, 'tomeOfArmor'), { x: 40, z: 40 })
		expect(usePowerUp(world, unit, another.id)).toBe(true)
		expect(usePowerUp(world, unit, another.id)).toBe(false)
		expect(unit.get(gainedStats)?.stats).toEqual({ armor: 2 })
		world.dispose()
	})

	it('is nothing in a game without it: a power-up walked over stays on the ground', async () => {
		const world = await testWorld({ ...game, packs: [tomesPack()] })
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		dropOnGround(world, createItem(world, 'runeOfHealing'), { x: 15, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 20, z: 10 } })
		run(world, 4)
		expect(world.items).toHaveLength(1)
		world.dispose()
	})
})
