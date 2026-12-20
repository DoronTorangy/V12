/**
 * A player whose answers take longer than the frames a host keeps for it (RV11): its acks of frames already let go
 * count as heard, so it is not let go as silent, and it is not sent a whole snapshot every round meanwhile: one, then
 * nothing more of the kind until that one is answered
 */
import { connect, loopback, SessionHost, type Transport } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('a player slower to answer than the frames kept for it', () => {
	it('is heard, stays, and is sent whole snapshots only as it answers them', async () => {
		const world = await testWorld(fixtureGame())
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		// four frames kept, twenty sent a second: 0.2 s of them, where the answers take 0.6 s there and back
		const host = new SessionHost(world, { keptFrames: 4, dropSilentAfter: 1.5 })
		const [client, server] = loopback({ latency: 300 })
		let whole = 0
		let sent = 0
		const counting: Transport = {
			send: (message) => {
				if (message.startsWith('{"type":"delta"')) {
					sent++
					if (message.includes('"base":null')) whole++
				}
				server.send(message)
			},
			onMessage: (handler) => server.onMessage(handler),
			onClose: (handler) => server.onClose(handler),
			close: () => server.close()
		}
		host.connect(PLAYER, counting)
		const session = await connect(client, { rules: fixtureGame() })
		for (let i = 0; i < 50; i++) {
			host.update(0.05)
			session.update(0.05)
			await wait(50)
		}
		// 2.5 s, past the 1.5 s a silent player is let go after
		expect(host.players).toBe(1)
		expect(session.disconnected).toBe(false)
		// a whole one about each answer's time there and back, not one every round
		expect(sent).toBeGreaterThan(0)
		expect(whole).toBeLessThan(sent / 2)
		session.dispose()
		host.dispose()
	})
})
