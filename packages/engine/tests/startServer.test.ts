/**
 * A server of a game, started (L25): `startServer({ rules: game, map })` runs a game for players who connect, where the
 * server's entry and its modes (melee and a tower defense), and a game of one's own meant copying both
 */
import { afterEach, describe, expect, it } from 'vitest'
import { connect, createGame, createMap, saveWorld, type LogEntry, Logger, openSocket, type GameMap, type RemoteSession } from '@v12-engine/engine'
import { type GameServer, mapMode, type SeatRequest, seatsOf, startServer } from '@v12-engine/engine/server'
import { Brain, defineBrain, meleeBrain } from '@v12-engine/engine/ai'
import type { Terrain } from '@v12-engine/engine'
import { fixtureGame, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
/** The fixture game, its computer players the engine's melee brain, by the engine's profiles (`ai: {}`) */
const fixture = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const testWorld = (terrain?: Terrain) => worldOf(fixture, { terrain })

let server: GameServer | undefined
afterEach(async () => {
	await server?.close()
	server = undefined
})

async function join(port: number, game = fixture): Promise<RemoteSession> {
	const transport = await openSocket(`ws://localhost:${port}`)
	const session = connect(transport, { rules: game })
	transport.send(JSON.stringify({ type: 'join' }))
	return session
}

/** A small map of the fixture game for two, each with a start */
function duel(): GameMap {
	const map = createMap({ width: 48, depth: 48, game: fixture.id })
	map.name = 'Duel'
	map.players = [
		{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], start: { x: 10, z: 24 } },
		{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], start: { x: 38, z: 24 } }
	]
	return map
}

describe('a server started', () => {
	it('runs a game on a map of it, with what the game starts on each world', async () => {
		const started: number[] = []
		server = await startServer({
			rules: fixture,
			map: duel(),
			seats: [{ player: PLAYER, name: 'West' }],
			onStart: (world) => void started.push(world.tick),
			// nobody on the other side: no computer player
			computer: null,
			port: 0
		})
		const session = await join(server.port)
		expect(session.playerId).toBe(PLAYER)
		expect(session.registry.game).toBe('fixture')
		expect(server.phase).toBe('game')
		expect(started).toEqual([0])
	})

	it('runs a game made with createGame on its first map, with its own start, where nothing else is said (AP4)', async () => {
		const started: string[] = []
		const game = createGame(fixture)
			.maps({ duel: duel() })
			.onStart((world, { map }) => void started.push(`${map?.name} at ${world.tick}`))
		server = await startServer({ game, seats: [{ player: PLAYER, name: 'West' }], computer: null, port: 0 })
		const session = await join(server.port)
		expect(session.playerId).toBe(PLAYER)
		expect(server.options.mode.name).toBe('Duel')
		expect(started).toEqual(['Duel at 0'])
		await expect(startServer({ port: 0 })).rejects.toThrow(/say the game/)
	})

	it('seats the players a map has a start for, and has the computer play the seats nobody took', async () => {
		const map = duel()
		expect(seatsOf(map).map((seat) => [seat.player, seat.name])).toEqual([
			[PLAYER, 'West'],
			[ENEMY, 'East']
		])
		server = await startServer({ rules: fixture, map, ai: [ENEMY], port: 0 })
		expect(server.options.mode.name).toBe('Duel')
		const session = await join(server.port, fixture)
		expect(session.playerId).toBe(PLAYER)
		expect(server.world!.systems.some((system) => system.name === `ai-${ENEMY}`)).toBe(true)
		// the same mode, put together by hand
		expect(mapMode(fixture, map).seats).toHaveLength(2)
	})

	it('has the computer play its seats with the brain it is given, remembered by the world for a save (AI plan G1)', async () => {
		const idle = defineBrain({ id: 'test.idle', modules: [] })
		server = await startServer({ rules: fixture, map: duel(), ai: [ENEMY], computer: idle, port: 0 })
		await join(server.port, fixture)
		const seat = server.world!.computers.get(ENEMY)
		expect(seat?.computer).toBeInstanceOf(Brain)
		expect((seat!.computer as Brain).def.id).toBe('test.idle')
		// against everyone else's base, as hard as the lobby chose (its defaults here), as when no brain is said
		expect(server.world!.computers.list()).toEqual([ENEMY])
		expect(saveWorld(server.world!).state['core.computers']).toEqual({
			[ENEMY]: { brain: 'test.idle', options: { enemyBases: [{ x: 10, z: 24 }], difficulty: 'normal', personality: 'balanced' } }
		})
	})

	it('has a mode choose the brain by seat, by id, with what the lobby chose for it', async () => {
		const asked: Record<string, string>[] = []
		const mode = mapMode(fixture, duel(), {
			brain: (_seat, _seats, settings) => {
				asked.push({ ...settings })
				return 'core.melee'
			}
		})
		server = await startServer({ rules: fixture, mode, ai: [ENEMY], port: 0 })
		await join(server.port, fixture)
		expect(asked).toHaveLength(1)
		expect((server.world!.computers.get(ENEMY)!.computer as Brain).def.id).toBe('core.melee')
	})

	it('makes a mode of a map with what the game starts on each world, on a copy of the map', async () => {
		const map = duel()
		const started: { map: GameMap; settings: Record<string, string> }[] = []
		const mode = mapMode(fixture, map, { onStart: (_world, context) => void started.push(context) })
		const world = await mode.makeWorld({ speed: 'fast' })
		expect(started).toHaveLength(1)
		expect(started[0].settings).toEqual({ speed: 'fast' })
		expect(started[0].map).not.toBe(map)
		expect(started[0].map.name).toBe('Duel')
		world.dispose()
		const failing = mapMode(fixture, map, {
			onStart: () => {
				throw new Error('no start')
			}
		})
		await expect(failing.makeWorld({})).rejects.toThrow('no start')
	})

	it('runs a world made in code, for the seats said', async () => {
		server = await startServer({
			rules: fixture,
			makeWorld: () => testWorld(),
			seats: [{ player: PLAYER, name: 'Solo' }],
			computer: null,
			port: 0
		})
		const session = await join(server.port, fixture)
		expect(session.playerId).toBe(PLAYER)
	})

	it('says what it does in a log: as entries with what they are about, or as lines of text (S1)', async () => {
		const entries: LogEntry[] = []
		const logger = new Logger()
		logger.to((entry) => entries.push(entry))
		server = await startServer({ rules: fixture, map: duel(), ai: [ENEMY], port: 0, log: logger })
		const session = await join(server.port, fixture)
		const took = entries.find((entry) => entry.message.includes('took seat'))
		expect(took).toMatchObject({ level: 'info', category: 'server', fields: { player: PLAYER } })
		// its game is under it: what the world says is heard where the server's log is, with the game and the tick
		server.world!.log.warn('game', 'said by the game')
		expect(entries.at(-1)).toMatchObject({ category: 'game', game: fixture.id, message: 'said by the game' })
		expect(typeof entries.at(-1)!.tick).toBe('number')
		session.dispose()
		await server.close()

		// as it was: a function that takes lines
		const lines: string[] = []
		server = await startServer({ rules: fixture, map: duel(), ai: [ENEMY], port: 0, log: (line) => lines.push(line) })
		expect(lines[0]).toMatch(/^Duel \(fixture\) on port \d+, 2 seats$/)
		server.world?.log.warn('game', 'a warning')
		server.logger.warn('server', 'slow', { ms: 40 })
		expect(lines.at(-1)).toBe('warn [server] slow {"ms":40}')
	})

	it('says what it is missing', async () => {
		await expect(startServer({ rules: fixture, port: 0 })).rejects.toThrow(/needs a map of the game, or a makeWorld/)
		await expect(startServer({ rules: fixture, makeWorld: () => testWorld(), port: 0 })).rejects.toThrow(/say the seats/)
		const empty = createMap({ width: 32, depth: 32, game: fixture.id })
		empty.players = []
		await expect(startServer({ rules: fixture, map: empty, port: 0 })).rejects.toThrow(/no player with a start/)
	})
})

describe('who sits where (S6)', () => {
	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
	async function until(ready: () => boolean, ms = 5000): Promise<void> {
		const end = Date.now() + ms
		while (!ready()) {
			if (Date.now() > end) throw new Error('waited too long')
			await wait(10)
		}
	}

	/** One who joins with what they bring, and all the server tells them */
	async function joiner(port: number, join: Record<string, unknown>) {
		const transport = await openSocket(`ws://localhost:${port}`)
		const told: ({ type: string } & Record<string, unknown>)[] = []
		// the session is let go when the connection closes before a game: the one way to hear of it, as `connect` listens
		let closed = false
		const session = connect(transport, { rules: fixture, onServer: (message) => void told.push(message) })
		session.catch(() => (closed = true))
		transport.send(JSON.stringify({ type: 'join', ...join }))
		return {
			told,
			session,
			closed: () => closed,
			seated: () => told.find((message) => message.type === 'seated'),
			/** Why they were sent away: the close can be heard before the last words */
			refused: () => (told.find((message) => message.type === 'refused') as { reason: string } | undefined)?.reason
		}
	}

	/** A login service: who each ticket is, and where they play */
	const logins: Record<string, { id: string; name: string; player: number }> = {
		'ticket-ann': { id: 'ann', name: 'Ann', player: ENEMY },
		'ticket-bo': { id: 'bo', name: 'Bo', player: PLAYER }
	}

	it('seats each player where the game says, by the name it gives, asked asynchronously, and refuses who it does not know', async () => {
		const asked: SeatRequest[] = []
		server = await startServer({
			rules: fixture,
			map: duel(),
			autoStart: false,
			port: 0,
			async seat(request) {
				asked.push(request)
				await wait(20)
				const login = request.ticket ? logins[request.ticket] : undefined
				return login ? { player: login.player, name: login.name, id: login.id } : { refuse: 'log in first' }
			}
		})
		const stranger = await joiner(server.port, { name: 'Eve', ticket: 'forged' })
		await until(() => !!stranger.refused())
		expect(stranger.told).toContainEqual({ type: 'refused', reason: 'log in first' })
		const ann = await joiner(server.port, { name: 'whatever', ticket: 'ticket-ann' })
		await until(() => !!ann.seated())
		expect(ann.seated()).toMatchObject({ player: ENEMY })
		expect(server.seats.find((seat) => seat.player === ENEMY)).toMatchObject({ name: 'Ann', connected: true })
		// what the game was asked: the address, the name and ticket sent, the seats free then
		expect(asked[1]).toMatchObject({ name: 'whatever', ticket: 'ticket-ann', phase: 'lobby' })
		expect(asked[1].free.map((seat) => seat.player)).toEqual([PLAYER, ENEMY])
		expect(typeof asked[1].address).toBe('string')
	})

	it('checks again once it has answered: a seat taken meanwhile is refused, and one join of a connection at a time', async () => {
		server = await startServer({
			rules: fixture,
			map: duel(),
			autoStart: false,
			port: 0,
			// everyone is sent to the same seat, slowly
			seat: async () => (await wait(50), { player: PLAYER })
		})
		const first = await joiner(server.port, {})
		const second = await joiner(server.port, {})
		// each hears on a connection of its own: neither is sure to hear first
		await until(() => !!second.refused() && !!first.seated())
		expect(first.seated()).toMatchObject({ player: PLAYER })
		expect(second.told).toContainEqual({ type: 'refused', reason: 'that seat is taken' })
	})

	it('gives a player their seat again as the same id, from another page, and lets the first go', async () => {
		server = await startServer({
			rules: fixture,
			map: duel(),
			ai: [ENEMY],
			port: 0,
			seat: (request) => {
				const login = logins[request.ticket ?? '']
				return login ? { player: login.player, id: login.id } : { refuse: 'log in first' }
			}
		})
		const bo = await joiner(server.port, { ticket: 'ticket-bo' })
		await bo.session
		expect(server.phase).toBe('game')
		// a new page, with no token of the seat: the login is enough
		const again = await joiner(server.port, { ticket: 'ticket-bo' })
		expect((await again.session).playerId).toBe(PLAYER)
		const first = await bo.session
		await until(() => first.disconnected)
		expect(again.seated()).toMatchObject({ player: PLAYER, token: bo.seated()?.token })
		// a seat held by someone the game does not say is them stays theirs
		const other = await joiner(server.port, { ticket: 'ticket-ann' })
		await until(() => !!other.refused())
		expect(other.told).toContainEqual({ type: 'refused', reason: "that seat is the computer's" })
	})

	it('refuses who it could not decide for, when deciding throws, and goes on', async () => {
		server = await startServer({
			rules: fixture,
			map: duel(),
			autoStart: false,
			port: 0,
			log: () => {},
			seat: (request) => {
				if (request.name === 'boom') throw new Error('the login service is down')
				return {}
			}
		})
		const boom = await joiner(server.port, { name: 'boom' })
		await until(() => !!boom.refused())
		expect(boom.told).toContainEqual({ type: 'refused', reason: 'the server could not seat you' })
		// an answer with no seat in it is the first free one, by the name sent
		const fine = await joiner(server.port, { name: 'Cy' })
		await until(() => !!fine.seated())
		expect(server.seats[0]).toMatchObject({ player: PLAYER, name: 'Cy' })
	})
})
