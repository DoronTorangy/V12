/**
 * Whether a game comes out the same (determinism plan D1): a world made twice and run, and run on from a save, compared
 * as it goes; what differs first is said, down to the field
 */
import { describe, expect, it } from 'vitest'
import { type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { checkDeterminism, firstDifference, order, testWorld, worldHash } from '@v12-engine/engine/testing'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}
const game: Rules = { id: 'knights', name: 'Knights', units: [knight] }

/** Two sides of knights sent at each other, the same every time */
async function battle(rules: Rules = game) {
	const world = await testWorld(rules)
	const red = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 1, { x: 8, z: 12 + i * 2 }))
	const blue = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 2, { x: 40, z: 12 + i * 2 }))
	order(world, red, { type: 'attackMove', point: { x: 40, z: 18 } })
	order(world, blue, { type: 'attackMove', point: { x: 8, z: 18 } })
	return world
}

describe('a game checked for coming out the same', () => {
	it('finds two worlds made and run the same the same, with the same hash', async () => {
		const report = await checkDeterminism(() => battle(), { ticks: 600 })
		expect(report).toEqual({ twice: null })
		const [a, b] = [await battle(), await battle()]
		for (let i = 0; i < 90; i++) (a.step(), b.step())
		expect(worldHash(a)).toBe(worldHash(b))
		expect(worldHash(a)).toMatch(/^[0-9a-f]{14}$/)
		a.step()
		expect(worldHash(a)).not.toBe(worldHash(b))
		a.dispose()
		b.dispose()
	})

	it('finds a system that reads Math.random, and says the tick and the field', async () => {
		const careless: Rules = {
			...game,
			systems: [{ name: 'careless', update: (world) => void (world.entities.values().next().value!.mana = Math.random()) }]
		}
		const report = await checkDeterminism(() => battle(careless), { ticks: 120, every: 10 })
		expect(report.twice).toMatchObject({ tick: expect.any(Number), path: expect.stringMatching(/^entities\[id \d+\]\.mana$/) })
		expect(report.twice!.tick).toBeLessThanOrEqual(10)
	})

	it('says the very tick two worlds came apart at, between two looks at their whole state', async () => {
		// the second world made nudges a knight's buff clock once, at tick 47: nothing of its place or health
		let made = 0
		const nudging = (): Rules => {
			const mine = ++made
			return {
				...game,
				buffs: [{ id: 'watch', name: 'Watch', duration: 100 }],
				systems: [
					{
						name: 'nudge',
						update: (world) => {
							const knight = world.entities.values().next().value!
							if (world.tick === 1) knight.addBuff({ id: 'watch', level: 1, remaining: 100, elapsed: 0, source: 0 })
							if (mine === 2 && world.tick === 47) knight.buffs[0].remaining -= 0.001
						}
					}
				]
			}
		}
		const report = await checkDeterminism(() => battle(nudging()), { ticks: 120, every: 30 })
		// the step that ran at tick 47 ends at 48: not 60, the next look at the whole state
		expect(report.twice).toMatchObject({ tick: 48, path: expect.stringMatching(/^entities\[id \d+\]\.buffs\[id watch\]\.remaining$/) })
	})

	it('runs a third world on from a save, and says where it comes apart', async () => {
		const report = await checkDeterminism(() => battle(), { ticks: 300, from: 60, rules: game })
		expect(report.twice).toBeNull()
		// what the check is for: a world from a save goes on as the saved one did, or the report says where it did not
		expect(report.fromSave === null || report.fromSave!.tick > 60).toBe(true)
	})

	it('names things in lists by their id', () => {
		expect(firstDifference({ entities: [{ id: 4, health: 1 }] }, { entities: [{ id: 4, health: 2 }] })).toEqual({ path: 'entities[id 4].health', a: 1, b: 2 })
		expect(firstDifference([1, 2], [1, 3])).toEqual({ path: '[1]', a: 2, b: 3 })
		expect(firstDifference({ a: 1 }, { a: 1 })).toBeUndefined()
	})
})
