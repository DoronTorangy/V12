/**
 * A seat over a transport that loses nothing and keeps the order (`SessionHost.connect`'s `inOrder`, a worker's game):
 * each frame is the base of the next with no answer waited for, the diff passes over what is the very object it was,
 * and the player's copy of the map takes in only what came and went. What the player has after every round is what the
 * host's world says, rounded as the wire rounds it, entity for entity and cell for cell, while units die in the middle
 * of the list, towers go up and come down, and trees are cut
 */
import { connect, LocalSession, loopback, quantize, SessionHost, type EntityState } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1
const ENEMY = 2

const byId = (list: readonly EntityState[]) => [...list].sort((a, b) => a.id - b.id)

describe('a seat whose transport keeps the order', () => {
	it('has what the world says after every round, its structures on its grid as the host has them', async () => {
		const world = await testWorld(fixtureGame(), { size: 96 })
		world.fog.setRevealed(1, true)
		for (let i = 0; i < 40; i++) {
			world.spawn('soldier', PLAYER, { x: 30 + (i % 8) * 1.2, z: 30 + Math.floor(i / 8) * 1.2 })
			world.spawn('soldier', ENEMY, { x: 46 + (i % 8) * 1.2, z: 30 + Math.floor(i / 8) * 1.2 })
		}
		const trees = Array.from({ length: 12 }, (_, i) => world.spawn('tree', 0, { x: 10.5 + i, z: 70.5 }))
		const side = (owner: number) =>
			[...world.entities.values()].filter((entity) => entity.owner === owner && entity.isUnit).map((entity) => entity.id)
		world.issue({ type: 'attack', player: PLAYER, entities: side(PLAYER), point: { x: 50, z: 34 } })
		world.issue({ type: 'attack', player: ENEMY, entities: side(ENEMY), point: { x: 30, z: 34 } })

		const host = new SessionHost(world, { sendRate: world.tickRate })
		const [client, server] = loopback()
		host.connect(PLAYER, server, { inOrder: true })
		const session = await connect(client, { rules: fixtureGame() })
		const truth = new LocalSession(world, PLAYER)
		const grid = (session as unknown as { map: { grid: { occupantAt(x: number, z: number): number } } }).map.grid
		const towers: number[] = []
		let deathsInTheMiddle = 0
		for (let round = 0; round < 300; round++) {
			const before = truth.snapshot().entities.map((entity) => entity.id)
			// a tower goes up every few rounds, and an older one comes down; a tree is cut now and then
			if (round % 6 === 0) towers.push(world.spawn('tower', PLAYER, { x: 12 + (round % 36), z: 12 }).id)
			if (round % 9 === 4 && towers.length > 1) world.kill(world.get(towers.shift()!)!)
			if (round % 10 === 5 && trees.length) world.kill(trees.shift()!)
			host.update(world.dt)
			await new Promise((resolve) => setTimeout(resolve, 0))
			session.update(world.dt)
			const now = truth.snapshot().entities
			const gone = before.filter((id) => !now.some((entity) => entity.id === id))
			if (gone.some((id) => before.indexOf(id) < before.length - 1)) deathsInTheMiddle++

			expect(session.snapshot().tick).toBe(world.tick)
			expect(byId(session.snapshot().entities)).toEqual(byId(now.map(quantize)))
			for (let z = 0; z < world.terrain.depth; z += 1)
				for (let x = 0; x < world.terrain.width; x += 1) {
					const here = grid.occupantAt(x, z)
					if (here !== world.grid.occupantAt(x, z))
						throw new Error(`cell ${x},${z}: the player's grid has ${here}, the host's ${world.grid.occupantAt(x, z)} (round ${round})`)
				}
		}
		// what it was made to look at: units gone from the middle of the list, towers and trees down
		expect(deathsInTheMiddle).toBeGreaterThan(3)
		expect(trees.length).toBeLessThan(12)
		host.dispose()
		session.dispose()
		world.dispose()
	})
})
