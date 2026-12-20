/**
 * What a host sends the seats of one side (master plan FH3): one frame's entities between them, rounded and diffed once,
 * while what is one player's alone (control of an ally's units shared with them) is theirs
 */
import { describe, expect, it } from 'vitest'
import { connect, createWorld, type Frame, type Rules, loopback, type RemoteSession, SessionHost } from '@v12-engine/engine'
import { fixtureGame, flatTerrain } from '@v12-engine/engine/testing'

const game: Rules = fixtureGame()

/** The latest frame the host keeps for each seat, by player */
const latest = (host: SessionHost): Map<number, Frame> => {
	const seats = (host as unknown as { seats: Set<{ session: { playerId: number }; frames: Map<number, Frame> }> }).seats
	return new Map([...seats].map((seat) => [seat.session.playerId, [...seat.frames.values()].at(-1)!]))
}

async function hosted() {
	const world = await createWorld({
		terrain: flatTerrain(64),
		rules: game,
		seed: 7,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'One', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Enemy', team: 2, color: [1, 0, 0] },
			{ id: 3, name: 'Two', team: 1, color: [0, 1, 0] }
		]
	})
	for (const player of [1, 3]) for (let i = 0; i < 3; i++) world.spawn('soldier', player, { x: 20 + i * 2, z: 20 + player * 3 })
	world.spawn('soldier', 2, { x: 26, z: 26 })
	const host = new SessionHost(world, { ownsWorld: true })
	const sessions: RemoteSession[] = []
	for (const player of [1, 3, 2]) {
		const [client, server] = loopback()
		host.connect(player, server)
		sessions.push(await connect(client, { rules: game }))
	}
	const run = async (ticks: number) => {
		for (let i = 0; i < ticks; i++) {
			host.update(world.dt)
			await new Promise((resolve) => setTimeout(resolve, 0))
			for (const session of sessions) session.update(world.dt)
		}
	}
	return { world, host, sessions, run }
}

describe('the frames of a side', () => {
	it('are one list between its seats, the enemy’s its own, and a seat given control of an ally’s units is told so alone', async () => {
		const { world, host, sessions, run } = await hosted()
		await run(10)
		let frames = latest(host)
		expect(frames.get(1)!.snapshot.entities).toBe(frames.get(3)!.snapshot.entities)
		expect(frames.get(2)!.snapshot.entities).not.toBe(frames.get(1)!.snapshot.entities)

		world.sides.shareControl(1, 3)
		await run(10)
		frames = latest(host)
		const one = frames.get(1)!.snapshot.entities
		const two = frames.get(3)!.snapshot.entities
		expect(one).not.toBe(two)
		// what is not player 3's alone is told them both alike
		for (const [i, entity] of two.entries()) {
			if (entity.owner === 1) {
				expect(entity.own?.shared).toBe(true)
				expect(one[i].own?.shared).toBeUndefined()
			} else expect(entity).toEqual(one[i])
		}
		// and what player 3's screen has says so
		expect(sessions[1].snapshot().entities.find((each) => each.owner === 1)!.own?.shared).toBe(true)
		for (const session of sessions) session.dispose()
		host.dispose()
	})
})
