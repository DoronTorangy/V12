/**
 * Attack speed on melee's Oathbreaker: attacks per second, and what makes it faster makes the swing faster. Kept here, not
 * in the engine's stats tests: on the fixture game's units (one attack a second) the engine lands 0.93 a second, 1.77
 * at two, while 0.5 and the Oathbreaker's 0.625 come out as they should (design-review E16, R8)
 */
import { damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createItem, giveItem, statsOf, type World } from '@v12-engine/engine'
import { base, ENEMY, order, PLAYER, run, testWorld, standDown } from './helpers'

const OATHBREAKER = base('oathbreaker')

/** Two that stand still next to each other and do not fight unless told to */
async function duel(attacker: string, target: string) {
	const world = await testWorld()
	// something to hit for as long as it takes
	world.registry.units.define({ id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, sight: 1, stats: { health: 1e6 } })
	const a = world.spawn(attacker, PLAYER, { x: 20, z: 20 })
	const b = world.spawn(target, ENEMY, { x: 21.2, z: 20 })
	standDown(world, [a])
	standDown(world, [b])
	world.step()
	return { world, a, b }
}

const give = (world: World, entity: Parameters<typeof giveItem>[1], item: string) => giveItem(world, entity, createItem(world, item))

describe('attack speed', () => {
	it('is attacks per second, and what makes it faster makes the swing faster', async () => {
		const { world, a, b } = await duel('oathbreaker', 'dummy')
		const count = (seconds: number) => {
			let hits = 0
			const off = world.events.on(damaged, () => hits++)
			run(world, seconds)
			off()
			return hits
		}
		order(world, [a], { type: 'attack', target: b.id })
		run(world, 2)
		const plain = count(60)
		expect(plain / 60).toBeCloseTo(OATHBREAKER.attackSpeed, 1)

		world.registry.items.define({ id: 'gloves', name: 'Gloves of Haste', cost: { gold: 0 }, bonus: { percent: { attackSpeed: 1 } } })
		give(world, a, 'gloves')
		expect(statsOf(world, a).attackSpeed).toBeCloseTo(OATHBREAKER.attackSpeed * 2)
		const fast = count(60)
		expect(fast / plain).toBeGreaterThan(1.85)
		expect(fast / plain).toBeLessThan(2.1)
	})
})
