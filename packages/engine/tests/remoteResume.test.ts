/**
 * A session that takes up the same game over a new connection (`RemoteSession.resume`, RV8) starts its arrival clock
 * over: the snapshot after an outage is not a late one, and does not set the delay the screen is shown behind
 */
import { connect, loopback, SessionHost, type Transport } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1

describe('a session taken back', () => {
	it('starts the pacing it has of the line over', async () => {
		const world = await testWorld(fixtureGame())
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		for (let i = 0; i < 5; i++) {
			host.update(0.1)
			await new Promise((resolve) => setTimeout(resolve, 5))
			session.update(0.1)
		}
		// a line that stalled: what it measured of it is far from a clean one's
		session.pacing = { jitter: 5 }
		expect(session.pacing.jitter).toBe(5)

		const [again, serverAgain] = loopback()
		host.connect(PLAYER, serverAgain)
		await session.resume(again)
		expect(session.pacing).toEqual({ interval: 1, jitter: 0 })
		host.dispose()
	})
})

describe('a world something else steps, shared with a player whose whole frame is on its way', () => {
	it('tells it the last tick once it has answered, though the world has stood still since', async () => {
		const world = await testWorld(fixtureGame())
		const host = new SessionHost(world)
		const sent: { type: string; tick?: number }[] = []
		let answer: (text: string) => void = () => {}
		const transport: Transport = {
			send: (text) => void sent.push(JSON.parse(text)),
			onMessage: (handler) => (answer = handler),
			onClose: () => {},
			close: () => {}
		}
		host.connect(PLAYER, transport, { readOnly: true, observer: true })
		const deltas = () => sent.filter((message) => message.type === 'delta')
		// its welcome is the whole frame on its way. A replay run on to where it was asked and held there: this round holds it back
		for (let i = 0; i < 40; i++) world.step()
		host.publish(1)
		expect(deltas()).toEqual([])
		answer(JSON.stringify({ type: 'ack', tick: 0 }))
		host.publish(1)
		expect(deltas().map((message) => message.tick)).toEqual([world.tick])
		host.dispose()
	})
})
