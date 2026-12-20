/**
 * What a world checks of itself is its own (design review E15): two worlds of one process, one made with the engine's
 * checks and the other without, each run as they were made
 */
import { describe, expect, it } from 'vitest'
import { type CreateWorldOptions, createWorld, defineComponent } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, TEST_PLAYERS } from '@v12-engine/engine/testing'

const listed = defineComponent<number>({ id: 'checks.listed', default: () => 0 })

const worldWith = (options: Partial<CreateWorldOptions>) =>
	createWorld({ terrain: flatTerrain(), rules: fixtureGame(), players: TEST_PLAYERS.map((player) => ({ ...player })), ...options })

describe('a world’s checks', () => {
	it('are what it was made with, each its own', async () => {
		const strict = await worldWith({ checks: { index: true }, components: [listed] })
		const easy = await worldWith({ checks: false, components: [listed] })
		expect(strict.checks.index).toBe(true)
		expect(easy.checks.index).toBe(false)
		const one = strict.spawn('soldier', 1, { x: 10, z: 10 })
		const other = easy.spawn('soldier', 1, { x: 10, z: 10 })
		one.set(listed, 1)
		other.set(listed, 1)
		strict.step()
		easy.step()
		expect(one.alive).toBe(true)
		strict.dispose()
		easy.dispose()
	})
})
