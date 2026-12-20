/**
 * Talk outside the tick (RV14): a line of chat or a ping given between two ticks is carried out at once (its command's
 * `outsideTick`), so a paused game still hears it; it goes to the screens with no tick to wait for, in a batch of
 * events numbered apart from the ticks; and a replay of the game keeps it where it was given
 */
import { connect, LocalSession, loopback, recordCommands, runReplay, type SessionEvent, SessionHost } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { worldFingerprint } from '#engine/determinism'

const PLAYER = 1
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
const pings = (snapshots: readonly { events: readonly SessionEvent[] }[]) =>
	snapshots.flatMap((snapshot) => snapshot.events).filter((event) => event.type === 'ping')

describe('talk between two ticks', () => {
	it('reaches a screen across the wire while the game is paused, before it goes on, and the replay keeps it', async () => {
		const game = fixtureGame()
		const world = await testWorld(game)
		const recorder = recordCommands(world, { player: PLAYER })
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: game })
		for (let i = 0; i < 5; i++) {
			host.update(0.1)
			await settle()
			session.update(0.1)
		}
		// paused: no tick goes by, and the host sends nothing of its own
		host.speed = 0
		const paused = world.tick
		host.update(0.1)
		await settle()
		session.update(0.1)
		session.send({ type: 'ping', point: { x: 12, z: 14 }, kind: 'danger' })
		await settle()
		host.update(0.1)
		await settle()
		const heard = pings(session.update(0.1))
		expect(world.tick).toBe(paused)
		expect(heard).toEqual([expect.objectContaining({ type: 'ping', player: PLAYER, x: 12, z: 14, kind: 'danger' })])
		// sent again until the screen says it got it, but taken once
		host.update(0.1)
		await settle()
		expect(pings(session.update(0.1))).toEqual([])
		// on again: nothing more of it
		host.speed = 1
		for (let i = 0; i < 3; i++) {
			host.update(0.1)
			await settle()
			expect(pings(session.update(0.1))).toEqual([])
		}
		expect(world.tick).toBeGreaterThan(paused)

		// the replay: the ping where it was given, in the paused tick, and the same world out of it
		const replay = recorder.stop()
		expect(replay.commands.filter(([, command]) => (command as { type: string }).type === 'ping')).toEqual([
			[paused, expect.objectContaining({ type: 'ping', point: { x: 12, z: 14 } })]
		])
		const played = await runReplay(replay, { rules: game })
		expect(played.apart).toBeNull()
		expect(worldFingerprint(played.world)).toBe(worldFingerprint(world))
		played.world.dispose()
		host.dispose()
	})

	it('is carried out at once by a paused local game, and counts against no tick’s limit of commands', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER)
		session.update(1 / world.tickRate)
		session.speed = 0
		const tick = world.tick
		for (let i = 0; i < world.commandLimit + 5; i++) session.send({ type: 'chat', text: `line ${i}` })
		const lines = session
			.update(0.1)
			.flatMap((snapshot) => snapshot.events)
			.filter((event) => event.type === 'chat')
		expect(world.tick).toBe(tick)
		// as many as the talk's own rate lets through, none dropped for the tick's limit of commands
		expect(lines.length).toBeGreaterThan(0)
		expect(session.update(0.1)).toEqual([])
	})
})
