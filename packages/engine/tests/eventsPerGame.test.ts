/**
 * Who is told of an event is the world's own game's to say (E7): `defineEvent` keeps every event of the process by id,
 * last one wins, and a server may hold rooms of different games (`RoomServer`), a game may be reloaded while it runs
 * and a mod may define events of its own. A world finds a game's own events in its registry (`Rules.events`), the
 * engine's in the engine's list: whatever else in the process defines an event of the same id changes nothing for it
 */
import { describe, expect, it } from 'vitest'
import { captured, createWorld, defineEvent, LocalSession, type Rules, ruleFired, UnlistedError, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const players = [
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]
const worldOf = (game: Rules) => createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players })

/** What of a game's own events a player's screen is told of, as the world emits these in a tick */
function told(world: World, player: number, emit: (world: World) => void): string[] {
	const session = new LocalSession(world, player)
	emit(world)
	world.step()
	const events = session.snapshot().events.flatMap((event) => (event.type === 'game' ? [event.event] : []))
	session.dispose()
	return events
}

describe("events of the engine's own", () => {
	it('are told to whom the engine says, whatever else in the process defines an event of their id', async () => {
		const world = await worldOf({ ...fixtureGame(), id: 'room-a' })
		const emit = (world: World) => {
			world.events.emit(ruleFired, { rule: 'secret-objective' })
			world.events.emit(captured, { id: 'mine', owner: PLAYER, from: null })
		}
		expect(told(world, ENEMY, emit)).toEqual(['core.captured'])
		// another room's game (or a mod) defines events of the same ids its own way, later in the same process
		defineEvent<{ rule: string }>({ id: 'core.ruleFired', replicate: 'everyone' })
		defineEvent<{ id: string }>({ id: 'core.captured' })
		expect(told(world, ENEMY, emit)).toEqual(['core.captured'])
		// and a world made after it is told as the engine says too
		expect(told(await worldOf({ ...fixtureGame(), id: 'room-b' }), ENEMY, emit)).toEqual(['core.captured'])
	})

	it('of an id the engine does not have are an error unless listed, as any of a game own', async () => {
		const posing = defineEvent<{ n: number }>({ id: 'core.notTheEngines', replicate: 'everyone' })
		const world = await worldOf({ ...fixtureGame(), id: 'poser' })
		expect(() => world.events.emit(posing, { n: 1 })).toThrow(UnlistedError)
		const listing = await worldOf({ ...fixtureGame(), id: 'lister', events: [posing] })
		expect(told(listing, ENEMY, (world) => world.events.emit(posing, { n: 1 }))).toEqual(['core.notTheEngines'])
	})
})

describe("events of a game's own, of the same id in two games of one process", () => {
	it("are told as each world's own game says", async () => {
		// two rooms of a server, each game with an event of the same id, the later defined telling everyone
		const toOwner = defineEvent<{ owner: number }>({ id: 'shared.found', replicate: (payload, view) => payload.owner === view.player })
		const toAll = defineEvent<{ owner: number }>({ id: 'shared.found', replicate: 'everyone' })
		const quiet = await worldOf({ ...fixtureGame(), id: 'quiet', events: [toOwner] })
		const loud = await worldOf({ ...fixtureGame(), id: 'loud', events: [toAll] })
		const found = (key: typeof toOwner) => (world: World) => world.events.emit(key, { owner: PLAYER })
		expect(told(quiet, ENEMY, found(toOwner))).toEqual([])
		expect(told(quiet, PLAYER, found(toOwner))).toEqual(['shared.found'])
		expect(told(loud, ENEMY, found(toAll))).toEqual(['shared.found'])
		// the quiet game's world is told as its game says, even of the other's key emitted in it
		expect(told(quiet, ENEMY, found(toAll))).toEqual([])
	})
})
