/**
 * The world's sugar (AP5): `world.spawn(type, { at, owner })` and `entity.order(type, aim)`, each the same as what it
 * stands for (`world.spawn(type, owner, position, options)`, the `order` command through `world.issue`), to the hash
 */
import { describe, expect, it } from 'vitest'
import { type Rules, type UnitTypeDef, type World } from '@v12-engine/engine'
import { order, run, testWorld, worldHash } from '@v12-engine/engine/testing'

const fighter: UnitTypeDef = {
	id: 'fighter',
	name: 'Fighter',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 200, attackDamage: 10, attackSpeed: 2, attackRange: 0.6, moveSpeed: 6 },
	sight: 12,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 8 }]
}
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 60, moveSpeed: 0 }, sight: 1 }
const hall: UnitTypeDef = { id: 'hall', name: 'Hall', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 2 }
const game: Rules = { id: 'sugar', name: 'Sugar', units: [fighter, dummy, hall] }

const world = (): Promise<World> => testWorld(game, { size: 64 })

describe('world.spawn(type, { at, owner })', () => {
	it('puts down what the positional form does, with the same options', async () => {
		const a = await world()
		const b = await world()
		const one = a.spawn('fighter', { at: { x: 10, z: 12 }, owner: 1, facing: 1.5, name: 'captain', lifetime: 30 })
		const two = b.spawn('fighter', 1, { x: 10, z: 12 }, { facing: 1.5, name: 'captain', lifetime: 30 })
		expect([one.pos, one.owner, one.facing, one.expires]).toEqual([two.pos, two.owner, two.facing, two.expires])
		expect(a.named('captain')).toBe(one)
		const hallA = a.spawn('hall', { at: { x: 20.3, z: 20.7 }, owner: 2 })
		const hallB = b.spawn('hall', 2, { x: 20.3, z: 20.7 })
		expect(hallA.cell).toEqual(hallB.cell)
		run(a, 1)
		run(b, 1)
		expect(worldHash(a)).toBe(worldHash(b))
		a.dispose()
		b.dispose()
	})

	it('throws for a type the game does not have, as the positional form does', async () => {
		const w = await world()
		expect(() => w.spawn('dragon', { at: { x: 5, z: 5 }, owner: 1 })).toThrow()
		w.dispose()
	})
})

describe('entity.order(type, aim)', () => {
	it('sends a unit to a point', async () => {
		const w = await world()
		const unit = w.spawn('fighter', { at: { x: 10, z: 10 }, owner: 1 })
		unit.order('move', { x: 30, z: 10 })
		expect(unit.orders).toEqual([]) // a command: taken up at the next tick
		run(w, 10, () => unit.pos.x > 29.5 && unit.orders.length === 0)
		expect(unit.pos.x).toBeCloseTo(30, 0)
		w.dispose()
	})

	it('takes a point with more to it as the point: a map’s, with its facing', async () => {
		const w = await world()
		const unit = w.spawn('fighter', { at: { x: 10, z: 10 }, owner: 1 })
		unit.order('move', { x: 20, z: 10, facing: 1, name: 'gate' } as { x: number; z: number })
		w.step()
		expect(unit.orders[0]?.init.point).toEqual({ x: 20, z: 10 })
		w.dispose()
	})

	it('aims at an entity, takes the order’s fields, and queues', async () => {
		const w = await world()
		const unit = w.spawn('fighter', { at: { x: 10, z: 10 }, owner: 1 })
		const enemy = w.spawn('dummy', { at: { x: 20, z: 10 }, owner: 2 }) // in sight: an order on what its owner does not see is turned away
		w.step() // its owner sees it from now
		unit.order('move', { point: { x: 12, z: 10 }, facing: 0 })
		unit.order('attack', enemy, { queue: true })
		w.step()
		expect(unit.orders.map((each) => [each.type, each.init.target ?? each.init.point])).toEqual([
			['move', { x: 12, z: 10 }],
			['attack', enemy.id]
		])
		run(w, 30, () => !enemy.alive)
		expect(enemy.alive).toBe(false)
		w.dispose()
	})

	it('is turned away as its owner’s command would be: an order its type does not take', async () => {
		const w = await world()
		const hall = w.spawn('hall', { at: { x: 20, z: 20 }, owner: 1 })
		hall.order('move', { x: 30, z: 30 })
		w.step()
		expect(hall.orders.map((each) => each.type)).not.toContain('move')
		w.dispose()
	})

	it('plays to the hash of the order command it stands for, and is kept as a player’s command', async () => {
		const a = await world()
		const b = await world()
		const unitA = a.spawn('fighter', { at: { x: 10, z: 10 }, owner: 1 })
		const unitB = b.spawn('fighter', 1, { x: 10, z: 10 })
		const targetA = a.spawn('dummy', { at: { x: 20, z: 14 }, owner: 2 })
		const targetB = b.spawn('dummy', 2, { x: 20, z: 14 })
		unitA.order('move', { x: 14, z: 18 })
		order(b, [unitB], { type: 'move', point: { x: 14, z: 18 } })
		run(a, 2)
		run(b, 2)
		unitA.order('attack', targetA, { queue: true })
		order(b, [unitB], { type: 'attack', target: targetB.id }, true)
		run(a, 8)
		run(b, 8)
		expect(worldHash(a)).toBe(worldHash(b))
		a.dispose()
		b.dispose()
	})

	it('throws for an entity taken out of its world', async () => {
		const w = await world()
		const unit = w.spawn('dummy', { at: { x: 10, z: 10 }, owner: 1 })
		w.kill(unit)
		run(w, 1)
		expect(() => unit.order('move', { x: 5, z: 5 })).toThrow(/in no world/)
		w.dispose()
	})
})
