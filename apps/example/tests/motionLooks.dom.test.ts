/**
 * Melee's undead buildings go up their own way: they rise out of the ground (`motion.construction`). How a building
 * going up shows is the client's own test (`packages/client/tests/motionLooks.dom.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { undeadLooks } from '#example/games/melee/view/undeadLooks'

describe('how a building going up shows', () => {
	it('is the game’s way for melee’s undead', () => {
		expect(typeof undeadLooks.crypt.motion?.construction).toBe('function')
	})
})
