/**
 * Melee lists every component and event of its own it uses (L26): one it did not would throw (`UnlistedError`) while
 * the sandbox plays. Listing itself is the engine's tests (`packages/engine/tests/listed.test.ts`)
 */
import { describe, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from '#example/scenes/sandboxWorld'

describe('melee', () => {
	it('lists everything of its own it uses', async () => {
		const { world, human } = await sandboxWorld(melee)
		const session = new LocalSession(world, human)
		// the sandbox's armies at it: heroes, camps, a fight in the middle
		for (let i = 0; i < 30 * world.tickRate; i++) {
			world.step()
			if (i % 30 === 0) session.snapshot()
		}
		world.dispose()
	})
})
