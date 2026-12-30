/**
 * A way too far for the crowd to find at once: units set out along it from the first, however many go and however often
 * they are told, and none runs to the wall nearest the goal meanwhile
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const players = [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] }]
/** Beyond the wall from where they stand, and the only way there is by its far end */
const START = { x: 60, z: 110 }
const GOAL = { x: 84, z: 110 }
const WALL_X = 72

/** A wall down the middle of a wooded map, open at its far end */
async function walled(): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(128), rules: fixtureGame(), seed: 1, players })
	let key = 1_000_000
	for (let z = 20; z < 128; z += 8) world.nav.addObstacle(key++, { x: WALL_X, z, hw: 1, hd: 4 })
	for (let x = 6; x < 128; x += 6)
		for (let z = 6; z < 104; z += 6) if (Math.abs(x - WALL_X) > 3) world.nav.addObstacle(key++, { x: x + (z % 4), z, hw: 0.5, hd: 0.5 })
	return world
}

const army = (world: World, count: number) =>
	Array.from({ length: count }, (_, i) => world.spawn('soldier', PLAYER, { x: START.x + (i % 6) - 3, z: START.z + Math.floor(i / 6) }))

describe('a way too far to find at once', () => {
	it.each([
		['told once', Infinity],
		['told again every two seconds', 2]
	])('is walked from the first, %s', async (_, every) => {
		const world = await walled()
		const units = army(world, 30)
		const go = () => order(world, units, { type: 'move', point: GOAL })
		go()
		for (let second = 1; second <= 10; second++) {
			run(world, 1)
			if (second % every === 0) go()
		}
		// all are on their way to the wall's far end: none went to stand at the wall across from the goal
		for (const unit of units) expect(unit.pos.z).toBeLessThan(START.z - 12)
	})

	it('is planned anew where something was built across it meanwhile', async () => {
		const world = await walled()
		const [unit] = army(world, 1)
		order(world, [unit], { type: 'move', point: GOAL })
		run(world, 5)
		// the way it was on shut from the wall to the wood's edge, but for a gap further out
		for (let i = 0; i < 4; i++) world.nav.addObstacle(2_000_000 + i, { x: WALL_X - 5 - i * 8, z: 40, hw: 4, hd: 1 })
		run(world, 60)
		expect(Math.hypot(unit.pos.x - GOAL.x, unit.pos.z - GOAL.z)).toBeLessThan(1)
	})
})
