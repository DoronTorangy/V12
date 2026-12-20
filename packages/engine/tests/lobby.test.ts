/**
 * A server's lobby apart from the sockets (design review E12): its seats and settings, who is ready, and when it
 * says the game starts
 */
import { describe, expect, it } from 'vitest'
import { rootLogger } from '@v12-engine/engine'
import { createMap } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type Connection, type GameMode, Lobby, mapMode } from '@v12-engine/engine/server'

const connection = () => ({ address: '1.2.3.4', close() {} }) as unknown as Connection

function lobby(over: { ai?: number[]; autoStart?: boolean; settings?: Record<string, string> } = {}) {
	const mode = {
		id: 'duel',
		name: 'Duel',
		rules: { id: 'test', server: { settings: { map: { label: 'Map', options: ['north', 'south'], default: 'north' } } } },
		seats: [
			{ player: 1, name: 'West' },
			{ player: 2, name: 'East', fixed: { side: 'b' } }
		],
		seatSettings: { side: { label: 'Side', options: ['a', 'b'], default: 'a' } }
	} as unknown as GameMode
	const told: unknown[] = []
	const server = {
		phase: 'lobby' as 'lobby' | 'game' | 'ended',
		options: { mode, ...over },
		logger: rootLogger,
		tellAll: (message: unknown) => void told.push(message),
		started: 0,
		startGame: () => void server.started++
	}
	return { server, told, lobby: new Lobby(server) }
}

describe('a server lobby', () => {
	it('starts with the settings asked for where the game offers them, and the seats with what the mode fixes', () => {
		expect(lobby({ settings: { map: 'south' } }).lobby.settings).toEqual({ map: 'south' })
		expect(lobby({ settings: { map: 'west' } }).lobby.settings).toEqual({ map: 'north' })
		const { lobby: seats } = lobby({ ai: [2] })
		expect(seats.seats.map((seat) => [seat.ai, seat.settings])).toEqual([
			[false, { side: 'a' }],
			[true, { side: 'b' }]
		])
	})

	it('starts the game once every seat is filled, unless it is back from one or told not to', () => {
		const { server, lobby: filled } = lobby({ ai: [2] })
		filled.seats[0].take(connection())
		filled.seated()
		expect(server.started).toBe(1)
		const again = lobby({ ai: [2] })
		again.lobby.again = true
		again.lobby.seats[0].take(connection())
		again.lobby.seated()
		expect(again.server.started).toBe(0)
		const manual = lobby({ ai: [2], autoStart: false })
		manual.lobby.seats[0].take(connection())
		manual.lobby.seated()
		expect(manual.server.started).toBe(0)
	})

	it('starts it once every player seated is ready, and tells everyone each change', () => {
		const { server, told, lobby: room } = lobby()
		const [west, east] = room.seats
		west.take(connection())
		east.take(connection())
		room.ready(west, true)
		expect(server.started).toBe(0)
		room.ready(east, true)
		expect(server.started).toBe(1)
		expect(told.at(-1)).toMatchObject({ type: 'lobby', seats: [{ ready: true }, { ready: true }] })
	})

	it('takes what a seated player chooses only where they may, and only in the lobby', () => {
		const { server, lobby: room } = lobby({ ai: [2] })
		const [west, east] = room.seats
		west.take(connection())
		room.set('map', 'south')
		room.set('map', 'nowhere')
		expect(room.settings).toEqual({ map: 'south' })
		room.setSeat(west, 1, 'side', 'b')
		// what the mode fixes stays
		room.setSeat(west, 2, 'side', 'a')
		expect([west.settings, east.settings]).toEqual([{ side: 'b' }, { side: 'b' }])
		room.rename(west, '  Ann  ')
		expect(west.name).toBe('Ann')
		server.phase = 'game'
		room.rename(west, 'Bob')
		room.set('map', 'north')
		expect([west.name, room.settings.map]).toEqual(['Ann', 'south'])
	})

	it('moves a player to a free seat, and frees the one they left', () => {
		const { lobby: room } = lobby()
		const [west, east] = room.seats
		const token = west.take(connection(), 'Ann')
		expect(room.move(west, 2)).toBe(east)
		expect([east.name, east.token, west.isFree]).toEqual(['Ann', token, true])
		expect(room.move(east, 9)).toBeUndefined()
	})

	it('gives the computer what nobody joined, and back from a game keeps who is still there', () => {
		const { lobby: room } = lobby()
		const [west, east] = room.seats
		const token = west.take(connection())
		room.fill()
		expect([west.ai, east.ai]).toEqual([false, true])
		west.drop()
		room.backFromGame(token)
		expect([room.again, west.token, east.ai]).toEqual([true, token, false])
		room.reset()
		expect([room.again, west.isFree, east.isFree]).toEqual([false, true, true])
	})

	it('of a map gives each seat a team and a colour, the map’s until chosen, no two the same colour, and the world plays them (RV86)', async () => {
		const map = createMap({ width: 32, depth: 32, players: 3 })
		map.players.forEach((player, i) => (player.start = { x: 4 + i * 10, z: 4 }))
		const mode = mapMode(fixtureGame(), map, { ai: null })
		expect(mode.seatSettings?.team.options).toEqual(['1', '2', '3'])
		expect(mode.seatSettings?.color.labels?.['2']).toBe('Red')
		const server = { phase: 'lobby' as const, options: { mode }, logger: rootLogger, tellAll: () => {}, startGame: () => {} }
		const room = new Lobby(server as never)
		const [first, second, third] = room.seats
		// as on the map: teams 1, 2 and 3, and the map's colours
		expect(room.seats.map((seat) => seat.settings?.team)).toEqual(['1', '2', '3'])
		expect(room.publicSeat(second).team).toBe(2)
		first.take(connection())
		// the first with the second, in yellow
		room.setSeat(first, 1, 'team', '2')
		room.setSeat(first, 1, 'color', '5')
		expect(first.settings).toMatchObject({ team: '2', color: '5' })
		expect(room.publicSeat(first).team).toBe(2)
		// the third's colour is not the first's to take while the third holds it
		room.setSeat(first, 1, 'color', third.settings!.color)
		expect(first.settings!.color).toBe('5')
		const world = await mode.makeWorld({}, { seats: Object.fromEntries(room.seats.map((seat) => [seat.player, { ...seat.settings }])) } as never)
		expect(world.player(1).team).toBe(2)
		expect(world.player(1).color).toEqual([0.95, 0.85, 0.15])
		// what was not chosen is as the map has it
		expect(world.player(3).team).toBe(map.players[2].team)
		expect(world.player(3).color).toEqual(map.players[2].color)
		expect(world.areAllies(1, 2)).toBe(true)
		world.dispose()
	})

	it('lets a seated player go once most of the others vote so, and says how the vote stands (RV86)', () => {
		const mode = {
			id: 'four',
			name: 'Four',
			rules: { id: 'test' },
			seats: [1, 2, 3, 4].map((player) => ({ player, name: `P${player}` }))
		} as unknown as GameMode
		const told: { seats: { player: number; kick?: { votes: number; needed: number } }[] }[] = []
		const server = { phase: 'lobby' as const, options: { mode }, logger: rootLogger, tellAll: (message: never) => void told.push(message), startGame: () => {} }
		const room = new Lobby(server as never)
		const [a, b, c, d] = room.seats
		for (const seat of [a, b, c, d]) seat.take(connection())
		// three others: two of them make most
		expect(room.voteKick(a, 4)).toBeUndefined()
		expect(told.at(-1)!.seats[3].kick).toEqual({ votes: 1, needed: 2 })
		// the same vote twice is one
		expect(room.voteKick(a, 4)).toBeUndefined()
		// one who leaves takes their vote with them
		room.left(a)
		expect(room.voteKick(b, 4)).toBeUndefined()
		expect(room.voteKick(c, 4)).toBe(d)
		// nobody votes on their own seat, an empty one, or the computer's
		expect(room.voteKick(b, 2)).toBeUndefined()
		expect(room.voteKick(b, 1)).toBeUndefined()
	})
})
