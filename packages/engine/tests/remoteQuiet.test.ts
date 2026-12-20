/**
 * The screen of a session whose host has gone quiet comes to the newest snapshot it was sent: a replay taken to a
 * moment and held there (a seek's snapshots far apart in ticks, then none, the world standing still) shows that
 * moment, not one the delay behind it for good. Seen in replaySeek.spec under load: the end asked for, 2265, and the
 * screen stood at 2039 with 2265 in hand
 */
import { connect, loopback, SessionHost } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('a session whose host has gone quiet', () => {
	it('shows the last snapshot it was sent, after a seek’s far-apart ones', async () => {
		const world = await testWorld(fixtureGame())
		const host = new SessionHost(world, { sendRate: 10, dropSilentAfter: Infinity })
		const [client, server] = loopback()
		host.connect(0, server, { readOnly: true, observer: true })
		const session = await connect(client, { rules: fixtureGame() })
		let shown = 0
		const look = (dt: number) => {
			for (const snapshot of session.update(dt)) shown = snapshot.tick
		}
		// a seek run on in slices: a hundred ticks between two snapshots, sent as often as ever
		for (let slice = 0; slice < 12; slice++) {
			for (let i = 0; i < 100; i++) world.step()
			host.publish(0.1)
			await wait(30)
			look(0.03)
		}
		const end = world.tick
		expect(session.snapshot().tick).toBe(end)
		// held there: nothing more comes, and the screen goes on being drawn
		const began = performance.now()
		while (performance.now() - began < 1200) {
			await wait(30)
			host.publish(0.03)
			look(0.03)
		}
		expect(shown).toBe(end)
		expect(session.shownAt).toBe(end)
		host.dispose()
	})

	it('goes on from there when the world runs again, never shown back', async () => {
		const world = await testWorld(fixtureGame())
		const host = new SessionHost(world, { sendRate: 10, dropSilentAfter: Infinity })
		const [client, server] = loopback()
		host.connect(0, server, { readOnly: true, observer: true })
		const session = await connect(client, { rules: fixtureGame() })
		for (let slice = 0; slice < 12; slice++) {
			for (let i = 0; i < 100; i++) world.step()
			host.publish(0.1)
			await wait(30)
			session.update(0.03)
		}
		const began = performance.now()
		while (performance.now() - began < 800) {
			await wait(30)
			session.update(0.03)
		}
		// played on at its pace: three ticks a snapshot; where the screen is never goes back
		let at = session.shownAt
		for (let i = 0; i < 30; i++) {
			for (let step = 0; step < 3; step++) world.step()
			host.publish(0.1)
			await wait(30)
			session.update(0.1)
			expect(session.shownAt).toBeGreaterThanOrEqual(at)
			at = session.shownAt
		}
		expect(at).toBeGreaterThan(1200)
		host.dispose()
	})
})
