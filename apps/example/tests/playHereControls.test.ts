/**
 * Play here's pause and step (S30): a game played in the page held at speed 0 goes no further however long it waits,
 * and moves on by exactly the ticks it is stepped, at its next update; running, the ticks asked for come on top
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { sandboxWorld } from '#example/scenes/sandboxWorld'

describe('a paused game played here', () => {
	it('goes nowhere while paused, and moves on by the ticks it is stepped', async () => {
		const { world, human } = await sandboxWorld()
		const session = new LocalSession(world, human)
		session.speed = 0
		const at = world.tick
		session.update(5)
		expect(world.tick).toBe(at)
		session.advance()
		expect(session.update(1)).toHaveLength(1)
		expect(world.tick).toBe(at + 1)
		session.advance(3)
		session.update(0)
		expect(world.tick).toBe(at + 4)
		// nothing asked, nothing more
		session.update(1)
		expect(world.tick).toBe(at + 4)
	})

	it('takes the ticks asked for on top of its pace while it runs', async () => {
		const { world, human } = await sandboxWorld()
		const session = new LocalSession(world, human)
		const at = world.tick
		session.advance(2)
		session.update(world.dt)
		expect(world.tick).toBe(at + 3)
	})
})
