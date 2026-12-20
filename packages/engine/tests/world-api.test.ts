import { describe, expect, it } from 'vitest'
import { type Entity, LocalSession, morph, startDash, fighting, dashing } from '@v12-engine/engine'
import type { Terrain } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const testWorld = (terrain?: Terrain) => worldOf(fixtureGame(), { terrain })

describe('changing the world from outside the engine', () => {
	it('keeps read-only what the engine keeps in step', () => {
		// checked by the compiler: each line has to be an error, or the build fails
		const tryWrites = (entity: Entity) => {
			// @ts-expect-error through World.setOwner
			entity.owner = 2
			// @ts-expect-error through morph
			entity.def = entity.def
			// @ts-expect-error through World.place
			entity.pos.x = 1
			// @ts-expect-error through World.setHidden
			entity.hidden = true
			// @ts-expect-error through startDash
			entity.dash = null
			// @ts-expect-error through World.setLifetime
			entity.expires = 3
			// @ts-expect-error by dying
			entity.alive = false
			// what nothing else is worked out from stays open
			entity.health = 1
			entity.mana = 1
		}
		expect(tryWrites).toBeTypeOf('function')
	})

	it('hands a unit to another player, and calls off what it was doing', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		order(world, [soldier], { type: 'move', point: { x: 40, z: 10 } })
		run(world, 0.2)
		world.setOwner(soldier, ENEMY)
		expect(soldier.owner).toBe(ENEMY)
		expect(soldier.orders).toEqual([])
		expect(world.index.ownedBy(ENEMY).has(soldier)).toBe(true)
		expect(world.index.ownedBy(PLAYER).has(soldier)).toBe(false)

		// a tree that now belongs to someone counts for them: no longer scenery
		const tree = world.spawn('tree', NEUTRAL, { x: 20.5, z: 20.5 })
		world.setOwner(tree, PLAYER)
		expect(tree.scenery).toBe(false)
		expect(world.units.has(tree.id)).toBe(true)
		run(world, 0.1)
	})

	it('takes a unit out of the world and puts it back', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		const session = new LocalSession(world, ENEMY)
		run(world, 0.2)
		world.setHidden(soldier, true)
		run(world, 0.2)
		expect(world.spatial.query(10, 10, 2)).not.toContain(soldier)
		expect(session.snapshot().entities.some((entity) => entity.id === soldier.id)).toBe(false)
		expect(enemy.get(fighting)!.autoTarget).not.toBe(soldier.id)

		world.setHidden(soldier, false, { x: 30, z: 30 })
		run(world, 0.2)
		expect(soldier.pos.x).toBeCloseTo(30, 0)
		// it walks again: the navigation knows it
		order(world, [soldier], { type: 'move', point: { x: 34, z: 30 } })
		run(world, 3)
		expect(soldier.pos.x).toBeCloseTo(34, 0)

		const supply = world.spawn('supply', PLAYER, { x: 20, z: 20 })
		expect(() => world.setHidden(supply, true)).toThrow(/structure/)
		expect(() => world.place(supply, { x: 30, z: 20 })).toThrow(/structure/)
	})

	it('gives anything a time to last, scenery too', async () => {
		const world = await testWorld()
		const tree = world.spawn('tree', NEUTRAL, { x: 20.5, z: 20.5 })
		world.setLifetime(tree, 1)
		expect(tree.scenery).toBe(false)
		run(world, 1.2)
		expect(tree.alive).toBe(false)
	})

	it('sends a unit rushing somewhere, and not a structure', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		startDash(world, soldier, { x: 20, z: 10, speed: 20, ability: 'none', level: 1, effects: [] })
		run(world, 1)
		expect(soldier.get(dashing)).toBeUndefined()
		expect(soldier.pos.x).toBeCloseTo(20, 0)
		const supply = world.spawn('supply', PLAYER, { x: 30, z: 30 })
		expect(() => startDash(world, supply, { x: 20, z: 10, speed: 20, ability: 'none', level: 1, effects: [] })).toThrow(/structure/)
	})

	it('files a building again when it turns into something else', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		morph(world, hall, 'keep')
		expect(hall.def.id).toBe('keep')
		// the debug checks, on in tests, compare the lookups with the entities every tick
		run(world, 0.1)
	})
})
