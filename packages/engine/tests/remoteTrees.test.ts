/**
 * A remote seat's navigation has the trees and mines the host's has (RV10): its path preview and `findPath` go round
 * a forest as the host's units do, not through it
 */
import { connect, loopback, SessionHost } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1

const length = (path: { x: number; z: number }[]) => path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0)

describe('a remote seat finding a way', () => {
	it('goes round trees as the host does', async () => {
		const world = await testWorld(fixtureGame())
		// a wall of trees in the sight of the start, across the straight way
		for (let z = 4.5; z < 20; z++) world.spawn('tree', 0, { x: 18.5, z })
		// a soldier to see them
		world.spawn('soldier', PLAYER, { x: 14, z: 12 })
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		for (let i = 0; i < 20; i++) {
			host.update(0.1)
			await new Promise((resolve) => setTimeout(resolve, 5))
			session.update(0.1)
		}
		const from = { x: 14, z: 12 }
		const to = { x: 23, z: 12 }
		const there = world.nav.findPath(from, to)!
		const here = session.findPath(from, to)!
		expect(length(there)).toBeGreaterThan(Math.hypot(9, 0) + 4)
		expect(length(here)).toBeCloseTo(length(there), 0)
		host.dispose()
		session.dispose()
		world.dispose()
	})
})
