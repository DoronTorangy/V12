/**
 * A death that causes deaths (L4): a `death` hook that hurts what is around, as a unit that blows up does. Two of them
 * side by side each killed the other again, while each was still alive in its own hook, until the stack ran out
 */
import { entityDied } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { defineHook, type Entity } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

describe('a death that causes deaths', () => {
	it('kills each once, however the blasts go back and forth', async () => {
		const world = await testWorld(fixtureGame())
		const a = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const b = world.spawn('soldier', ENEMY, { x: 21, z: 20 })
		const c = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
		const died: Entity[] = []
		world.events.on(entityDied, ({ entity }) => died.push(entity))
		let blasts = 0
		world.hooks.add(
			defineHook({
				hook: 'death',
				id: 'test.blowUp',
				run: (world, { entity }) => {
					blasts++
					// still where it was in its own hook, and past saving
					expect(entity.alive).toBe(true)
					expect(world.life.isDying(entity)).toBe(true)
					for (const other of [a, b, c]) if (other !== entity) world.damage(other, 10_000, entity)
				}
			})
		)
		world.kill(a)
		expect(blasts).toBe(3)
		expect([a, b, c].map((unit) => unit.alive)).toEqual([false, false, false])
		world.step()
		expect(died.length).toBe(3)
		expect(world.life.isDying(a)).toBe(false)
	})

	it('takes neither damage nor healing while it dies', async () => {
		const world = await testWorld(fixtureGame())
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const seen: number[] = []
		world.hooks.add(
			defineHook({
				hook: 'death',
				id: 'test.lastWords',
				run: (world, { entity }) => {
					world.heal(entity, 100)
					world.damage(entity, 5)
					seen.push(entity.health)
				}
			})
		)
		const hp = unit.health
		world.kill(unit)
		expect(seen).toEqual([hp])
	})
})
