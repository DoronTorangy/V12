/**
 * The lanes brain, whole games (AI plan D5): two against two computers until a side wins. The longest test of the suite
 * (about a minute), in a file of its own so that it runs beside the others and not after them (master plan SD2)
 */
import { describe, expect, it } from 'vitest'
import { lastHitsOf } from '@v12-engine/engine'
import { brainOf } from '@v12-engine/engine/testing'
import { BLUE, lanesWorld, RED } from '#example/scenes/lanesGame'
import { run } from './helpers'

describe('the lanes brain, games', () => {
	it('two against two computers: a side wins', async () => {
		const world = await lanesWorld({ computers: [...BLUE, ...RED] })
		// (idle allies answering a hit, MF1, make the games a few minutes longer: a win by 12 minutes became one by 22)
		run(world, 30 * 60, () => world.winner !== null)
		expect(world.winner).not.toBeNull()
		// every computer took part: last hits, and commands with no churn to speak of
		for (const player of [...BLUE, ...RED]) {
			const ai = brainOf(world, player)!
			expect(lastHitsOf(world, player).lastHits).toBeGreaterThan(0)
			expect(ai.stats.churn).toBeLessThan(ai.stats.commands * 0.05)
		}
	}, 300_000)
})
