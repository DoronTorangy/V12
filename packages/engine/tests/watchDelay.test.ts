/**
 * A watcher shown the game behind it (RV86, `delayed`): what the host sends reaches them the delay later, the host is
 * answered at once on their behalf so it keeps nothing more for them, and their own lines go in as they say them
 */
import { describe, expect, it } from 'vitest'
import { connect, delayed, loopback, SessionHost } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('a watcher shown the game behind it', () => {
	it('sees it the delay late, and the host keeps no more frames for them than for one who keeps up', async () => {
		const world = await testWorld(fixtureGame())
		const host = new SessionHost(world, { sendRate: 30 })
		const [client, server] = loopback()
		host.connect(0, delayed(server, 0.3), { readOnly: true, observer: true, name: 'Ada' })
		const began = performance.now()
		const session = await connect(client, { rules: fixtureGame() })
		// the welcome came the delay late
		expect(performance.now() - began).toBeGreaterThanOrEqual(250)
		let last = performance.now()
		for (let i = 0; i < 40; i++) {
			await wait(20)
			const now = performance.now()
			host.update((now - last) / 1000)
			last = now
			session.update(1)
		}
		// about a third of a second behind: ten ticks at thirty a second, give or take a look
		const behind = world.tick - session.snapshot().tick
		expect(behind).toBeGreaterThanOrEqual(6)
		expect(behind).toBeLessThanOrEqual(16)
		// answered at once: what the host keeps for them is what it keeps for anyone
		expect(host.kept()[0].frames).toBeLessThanOrEqual(3)
		host.dispose()
	})
})
