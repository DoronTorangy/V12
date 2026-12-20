/**
 * What a player is told is written with what it tells of (design review E7): a pack tells of an event of the world in
 * its own way (`GamePack.replications`) and adds a part of its own to the snapshot (`GamePack.snapshotFields`), as the
 * engine's features do, and both reach the player: in the page, and through a delta as a server sends it
 */
import { healed } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { applyDelta, createWorld, diffFrames, type Frame, type GamePack, LocalSession, replicateEvent, snapshotField } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, TEST_PLAYERS } from '@v12-engine/engine/testing'

declare module '@v12-engine/engine' {
	interface Snapshot {
		/** The weather of the replication test's pack */
		'test.weather'?: { raining: boolean; tick: number }
	}
}

const PLAYER = 1
const ENEMY = 2

/** A pack that tells a unit's side of its healing as a message, and the weather to everyone */
const weather: GamePack = {
	id: 'test.weather',
	replications: [
		replicateEvent(healed, 'message', ({ target }, view) =>
			view.isAlly(target.owner) ? { type: 'message', message: { key: 'healed' }, kind: 'info' } : undefined
		)
	],
	snapshotFields: [snapshotField('test.weather', ({ world }) => ({ raining: world.tick % 20 < 10, tick: world.tick }))]
}

const frameOf = (session: LocalSession): Frame => ({
	snapshot: session.snapshot(),
	fog: { revealed: true, visible: [], explored: [] },
	camps: [],
	team: 1
})

describe('a pack’s replication', () => {
	it('tells its event to those it says, and its part of the snapshot travels in a delta', async () => {
		const fixture = fixtureGame()
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...fixture, packs: [...(fixture.packs ?? []), weather] },
			players: TEST_PLAYERS.map((player) => ({ ...player }))
		})
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.damage(soldier, 30)
		world.heal(soldier, 10)
		world.step()
		const told = (session: LocalSession) => session.snapshot().events.filter((event) => event.type === 'message')
		expect(told(mine)).toEqual([{ type: 'message', message: { key: 'healed' }, kind: 'info' }])
		expect(told(theirs)).toEqual([])
		const base = frameOf(mine)
		expect(base.snapshot['test.weather']).toEqual({ raining: true, tick: world.tick })
		for (let i = 0; i < 12; i++) world.step()
		const next = frameOf(mine)
		const delta = { ...diffFrames(base, next, world.registry), events: [] }
		expect(delta.rest['test.weather' as keyof typeof delta.rest]).toEqual({ raining: false, tick: world.tick })
		expect(applyDelta(base, JSON.parse(JSON.stringify(delta))).snapshot['test.weather']).toEqual({ raining: false, tick: world.tick })
		mine.dispose()
		theirs.dispose()
		world.dispose()
	})
})
