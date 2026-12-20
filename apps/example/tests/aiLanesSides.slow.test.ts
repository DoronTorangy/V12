/**
 * The lanes brain, more whole games (AI plan D5): a side of computers against heroes left standing, from either side;
 * the same twice and from a save. In a file of their own beside the long game's (master plan SD2)
 */
import { describe, expect, it } from 'vitest'
import type { World } from '@v12-engine/engine'
import { checkComputerSave, checkDeterminism } from '@v12-engine/engine/testing'
import { BLUE, lanesGame, lanesWorld, RED } from '#example/scenes/lanesGame'
import { run } from './helpers'

const towersOf = (world: World, team: number) =>
	[...world.entities.values()].filter((entity) => entity.alive && entity.def.id === 'tower' && world.player(entity.owner).team === team)

describe('the lanes brain, more games', () => {
	it('a side of computers beats heroes left standing, from either side', async () => {
		for (const [side, team] of [
			[BLUE, 1],
			[RED, 2]
		] as const) {
			const world = await lanesWorld({ computers: [...side] })
			run(world, 8 * 60, () => world.winner !== null)
			expect(world.winner).toBe(team)
			expect(towersOf(world, team)).toHaveLength(6)
		}
	}, 300_000)

	it('plays the same twice, and from a save', async () => {
		const game = lanesGame()
		const make = () => lanesWorld({ game, computers: [...BLUE, ...RED] })
		expect(await checkDeterminism(make, { ticks: 2400, from: 900, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkComputerSave(make, { from: 1200, ticks: 3000, rules: game })).toBeNull()
	}, 300_000)
})
