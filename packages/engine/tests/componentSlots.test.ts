/**
 * An entity's components by their numbers (OB6): `get` and `has` read a list by each component's `slot`, kept with the
 * record by id (`Entity.components`, what a save keeps) by `set` and `remove`, and made again from it as a save is
 * loaded. And the orders' state typed by their type (`OrderStates`)
 */
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
	decodeSave,
	defineComponent,
	encodeSave,
	type Rules,
	loadWorld,
	type OrderBehavior,
	type OrderInits,
	type PatrolState,
	saveWorld,
	type UnitTypeDef
} from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
}
const badge = defineComponent<string>({ id: 'slots-test.badge' })
const scars = defineComponent<number[]>({ id: 'slots-test.scars', replicate: 'owner' })
const game: Rules = { id: 'slots-test', name: 'Slots test', units: [knight], components: [badge, scars] }

describe('component slots', () => {
	it('gives each id a number of its own, the same for the same id defined again', () => {
		expect(badge.slot).not.toBe(scars.slot)
		expect(defineComponent<string>({ id: 'slots-test.badge' }).slot).toBe(badge.slot)
	})

	it('reads what was set, and nothing once it is taken away; the record by id the same', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('knight', 1, { x: 10, z: 10 })
		expect(unit.has(badge)).toBe(false)
		unit.set(badge, 'gold')
		unit.set(scars, [1, 2])
		expect(unit.get(badge)).toBe('gold')
		expect(unit.has(scars)).toBe(true)
		expect(unit.components).toMatchObject({ 'slots-test.badge': 'gold', 'slots-test.scars': [1, 2] })
		unit.remove(badge)
		expect(unit.get(badge)).toBeUndefined()
		expect(unit.has(badge)).toBe(false)
		expect('slots-test.badge' in unit.components).toBe(false)
		// undefined is no value: the same as taking it away
		unit.set(scars, undefined as unknown as number[])
		expect(unit.has(scars)).toBe(false)
		expect(world.index.with(scars).size).toBe(0)
		world.dispose()
	})

	it('has them again in a world loaded from a save, by their numbers, and saves no numbers', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('knight', 1, { x: 10, z: 10 })
		unit.set(badge, 'silver')
		const save = decodeSave(encodeSave(saveWorld(world)))
		expect(JSON.stringify(save)).not.toContain('"slots"')
		const loaded = await loadWorld(save, { rules: game })
		const again = loaded.get(unit.id)!
		expect(again.get(badge)).toBe('silver')
		expect(again.has(scars)).toBe(false)
		world.dispose()
		loaded.dispose()
	})

	it("types an order's state by its type", async () => {
		const world = await testWorld(game)
		expectTypeOf(world.registry.order('patrol')).toEqualTypeOf<OrderBehavior<PatrolState, OrderInits['patrol']>>()
		// a type the engine does not know keeps any plain data
		expectTypeOf(world.registry.order<'mygame.dig'>).returns.toEqualTypeOf<OrderBehavior<Record<string, any>>>()
		world.dispose()
	})
})
