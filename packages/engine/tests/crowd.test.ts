/**
 * The crowd that walks the ground (L3): it was made for 512 agents, and the 513th unit of a world was put in it with
 * nothing said, and never moved. Now a full crowd makes room, and everyone walks
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const PLAYER = 1

const players = [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] }]

describe('the crowd', () => {
	it('makes room when it is full, and every unit walks', async () => {
		// room for 4 at first, as a world made for 512 had: the fifth and after once stood still for good
		const world = await createWorld({ terrain: flatTerrain(64), rules: fixtureGame(), seed: 1, players, navigation: { maxAgents: 4 } })
		const units = Array.from({ length: 20 }, (_, i) => world.spawn('soldier', PLAYER, { x: 8 + (i % 5) * 2, z: 8 + Math.floor(i / 5) * 2 }))
		const start = units.map((unit) => ({ ...unit.pos }))
		order(world, units, { type: 'move', point: { x: 48, z: 48 } })
		run(world, 5)
		// closer to where they were sent, every one: one left out of the crowd stood at 0,0, further than it started
		const away = (p: { x: number; z: number }) => Math.hypot(48 - p.x, 48 - p.z)
		const moved = units.filter((unit, i) => away(start[i]) - away(unit.pos) > 5)
		expect(moved.length).toBe(units.length)
	})

	it('starts with the room the game says, under what the world is made with', async () => {
		const game: Rules = { ...fixtureGame(), navigation: { maxAgents: 2048 } }
		const fromGame = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players })
		const fromWorld = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players, navigation: { maxAgents: 64 } })
		const capacity = (world: typeof fromGame) => (world.nav as unknown as { ground: { capacity: number } }).ground.capacity
		expect([capacity(fromGame), capacity(fromWorld)]).toEqual([2048, 64])
	})
})
