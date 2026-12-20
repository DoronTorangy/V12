/**
 * A server to run in production (S58): an address that says whether it is well and one with its numbers, a stop that
 * takes no new games and waits for the running one (up to a limit), and many games in a process, each in a room of
 * its own on the one port
 */
import { afterEach, describe, expect, it } from 'vitest'
import { openSocket, type Transport } from '@v12-engine/engine'
import { createGameList, gamesAddress } from '#client/client/screens/index'
import { createRatings, GameRooms, type GameMode, GameServer, type GameServerOptions, ratedId } from '@v12-engine/engine/server'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fixtureGame } from '@v12-engine/engine/testing'
import { ENEMY, PLAYER, testWorld } from './helpers'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function until(ready: () => boolean, ms = 5000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

/** Two seats, each a hall */
const mode = (): GameMode => ({
	id: 'duel',
	name: 'Duel',
	rules: fixtureGame(),
	seats: [
		{ player: PLAYER, name: 'West', team: 1 },
		{ player: ENEMY, name: 'East', team: 2 }
	],
	async makeWorld(_settings, context) {
		const world = await testWorld(undefined, { log: context?.log })
		world.spawn('hall', PLAYER, { x: 10, z: 24 })
		world.spawn('hall', ENEMY, { x: 38, z: 24 })
		return world
	}
})

const quiet = () => undefined
let closing: { close(): Promise<void> }[] = []
afterEach(async () => {
	for (const each of closing) await each.close()
	closing = []
})

async function serve(options: Partial<GameServerOptions> = {}): Promise<GameServer> {
	const server = await GameServer.start({ mode: mode(), port: 0, log: quiet, ...options })
	closing.push(server)
	return server
}

/** What a socket that joins is told */
async function joining(url: string): Promise<{ transport: Transport; told: { type: string; reason?: string }[] }> {
	const transport = await openSocket(url)
	const told: { type: string; reason?: string }[] = []
	transport.onMessage((text) => void told.push(JSON.parse(text)))
	transport.send(JSON.stringify({ type: 'join' }))
	return { transport, told }
}

describe('the health and the numbers of a server', () => {
	it('are at addresses on its port: well while it takes games, its numbers as Prometheus reads them or as JSON', async () => {
		const server = await serve({ ai: [PLAYER, ENEMY] })
		await until(() => (server.host?.totals.ticks ?? 0) > 5)
		const health = await fetch(`http://localhost:${server.port}/health`)
		expect([health.status, await health.json()]).toEqual([200, { ok: true, draining: false }])
		const text = await (await fetch(`http://localhost:${server.port}/metrics`)).text()
		expect(text).toMatch(/^vg_games_running 1$/m)
		expect(Number(/^vg_ticks_total (\d+)$/m.exec(text)?.[1])).toBeGreaterThan(5)
		expect(text).toMatch(/^vg_memory_bytes\{kind="rss"\} \d+$/m)
		const json = await (await fetch(`http://localhost:${server.port}/metrics?json`)).json()
		expect(json.rooms[''].games).toEqual({ running: 1, played: 0 })
		// anything else is what it was
		expect((await fetch(`http://localhost:${server.port}/`)).status).toBe(426)
	})

	it('take a key for the numbers when given one, and move or go when told', async () => {
		const server = await serve({ http: { metricsKey: 'k', health: '/up', metrics: false } })
		const base = `http://localhost:${server.port}`
		expect((await fetch(`${base}/up`)).status).toBe(200)
		expect((await fetch(`${base}/health`)).status).toBe(426)
		expect((await fetch(`${base}/metrics`)).status).toBe(426)
		const keyed = await serve({ http: { metricsKey: 'k' } })
		expect((await fetch(`http://localhost:${keyed.port}/metrics`)).status).toBe(401)
		expect((await fetch(`http://localhost:${keyed.port}/metrics`, { headers: { authorization: 'Bearer k' } })).status).toBe(200)
	})
})

describe('a stop that drains', () => {
	it('takes no new games and waits for the running one to end', async () => {
		const server = await serve({ ai: [PLAYER, ENEMY] })
		await until(() => server.phase === 'game')
		const stopped = server.close({ drain: 10 })
		await until(() => server.draining)
		expect((await fetch(`http://localhost:${server.port}/health`)).status).toBe(503)
		// nobody new comes in
		const late = await joining(`ws://localhost:${server.port}`)
		await until(() => late.told.length > 0)
		expect(late.told[0]).toEqual({ type: 'refused', reason: 'the server is stopping' })
		// the game ends its own way: then it stops, well before its limit
		const began = Date.now()
		server.world!.winner = 1
		await stopped
		expect(Date.now() - began).toBeLessThan(2000)
		expect(server.metrics().games.played).toBe(1)
	})

	it('ends the running game at its limit, as stopped by the server', async () => {
		const server = await serve({ ai: [PLAYER, ENEMY] })
		await until(() => server.phase === 'game')
		await server.close({ drain: 0.3 })
		expect(server.phase).not.toBe('game')
		expect(server.metrics().games.played).toBe(1)
	})
})

describe('rooms', () => {
	it('are game servers on one port, each at its name, with their numbers by room', async () => {
		const rooms = await GameRooms.start({
			port: 0,
			rooms: { west: { mode: mode(), autoStart: false }, east: { mode: mode(), autoStart: false } },
			log: quiet
		})
		closing.push(rooms)
		const west = await joining(`ws://localhost:${rooms.port}/west`)
		const east = await joining(`ws://localhost:${rooms.port}/east?name=x`)
		await until(() => west.told.some((each) => each.type === 'seated') && east.told.some((each) => each.type === 'seated'))
		expect([rooms.rooms.get('west')!.metrics().players, rooms.rooms.get('east')!.metrics().players]).toEqual([1, 1])
		const nowhere = await joining(`ws://localhost:${rooms.port}/north`)
		await until(() => nowhere.told.length > 0)
		expect(nowhere.told[0]).toEqual({ type: 'refused', reason: 'there is no room "north"' })
		const text = await (await fetch(`http://localhost:${rooms.port}/metrics`)).text()
		expect(text).toMatch(/^vg_players\{room="west"\} 1$/m)
		expect(text).toMatch(/^vg_players\{room="east"\} 1$/m)
		// one who leaves a room leaves that room only
		west.transport.close()
		await until(() => rooms.rooms.get('west')!.metrics().players === 0)
		expect(rooms.rooms.get('east')!.metrics().players).toBe(1)
	})
})

describe('the list of a server’s games (features-plan H1)', () => {
	it('says each game: its mode, where it is at, its seats taken and free, who watches; readable from any page', async () => {
		const server = await serve()
		const read = async () => {
			const response = await fetch(`http://localhost:${server.port}/games`)
			expect(response.headers.get('access-control-allow-origin')).toBe('*')
			return (await response.json()) as { draining: boolean; games: Record<string, unknown>[] }
		}
		expect(await read()).toEqual({
			draining: false,
			games: [
				{ room: '', game: 'fixture', mode: 'Duel', phase: 'lobby', players: 0, free: 2, computer: 0, watchers: 0, settings: {}, draining: false }
			]
		})
		const { told } = await joining(`ws://localhost:${server.port}`)
		await until(() => told.some((message) => message.type === 'seated'))
		expect((await read()).games[0]).toMatchObject({ players: 1, free: 1 })
	})

	it('lists every room of a process, by the room to connect to', async () => {
		const rooms = await GameRooms.start({ port: 0, log: quiet, rooms: { arena: { mode: mode() }, practice: { mode: mode(), ai: [ENEMY] } } })
		closing.push(rooms)
		const { games } = (await (await fetch(`http://localhost:${rooms.port}/games`)).json()) as {
			games: { room: string; free: number; computer: number }[]
		}
		expect(games.map(({ room, free, computer }) => ({ room, free, computer }))).toEqual([
			{ room: 'arena', free: 2, computer: 0 },
			{ room: 'practice', free: 1, computer: 1 }
		])
	})

	it('is what the Find a game screen reads, and joins by', async () => {
		const rooms = await GameRooms.start({ port: 0, log: quiet, rooms: { arena: { mode: mode() } } })
		closing.push(rooms)
		expect(gamesAddress(`ws://localhost:${rooms.port}/`)).toBe(`http://localhost:${rooms.port}/games`)
		const opened: { url: string; watch: boolean }[] = []
		const list = createGameList({ server: `ws://localhost:${rooms.port}`, play: ({ url, watch }) => opened.push({ url, watch }) })
		await list.refresh()
		expect(list.said()).toBe('')
		expect(list.games().map((game) => game.room)).toEqual(['arena'])
		list.join(list.games()[0])
		list.watch(list.games()[0])
		expect(opened).toEqual([
			{ url: `ws://localhost:${rooms.port}/arena`, watch: false },
			{ url: `ws://localhost:${rooms.port}/arena`, watch: true }
		])
		// no server there: said so
		const nowhere = createGameList({ server: 'ws://localhost:1', play: () => undefined })
		await nowhere.refresh()
		expect(nowhere.said()).toContain('No list of games')
	})
})

describe('games made on demand (features-plan H2)', () => {
	async function rooms(emptyFor = 60) {
		const made = await GameRooms.start({
			port: 0,
			log: quiet,
			rooms: { arena: { mode: mode() } },
			kinds: { duel: { name: 'Duel', room: { mode: mode() } } },
			maxMade: 2,
			emptyFor
		})
		closing.push(made)
		return made
	}
	const post = (port: number, body: unknown) =>
		fetch(`http://localhost:${port}/games`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

	it('are made by asking for a kind the server offers, listed, and joined at their room', async () => {
		const server = await rooms()
		const listed = (await (await fetch(`http://localhost:${server.port}/games`)).json()) as { kinds: { id: string; name: string }[] }
		expect(listed.kinds).toEqual([{ id: 'duel', name: 'Duel', settings: {}, queue: 'queue', waiting: 0, needed: 2 }])
		const response = await post(server.port, { kind: 'duel' })
		expect(response.status).toBe(201)
		expect(response.headers.get('access-control-allow-origin')).toBe('*')
		const { room } = (await response.json()) as { room: string }
		expect(room).toBe('duel-1')
		expect(server.listing().map((game) => game.room)).toEqual(['arena', 'duel-1'])
		const { told } = await joining(`ws://localhost:${server.port}/${room}`)
		await until(() => told.some((message) => message.type === 'seated'))
	})

	it('are refused for a kind it does not offer, past how many there may be, or asked for too often', async () => {
		const server = await rooms()
		expect((await post(server.port, { kind: 'chess' })).status).toBe(409)
		// what every object has is no kind, nor stops the server
		expect((await post(server.port, { kind: 'constructor' })).status).toBe(409)
		expect((await post(server.port, { kind: 'duel' })).status).toBe(201)
		// a few a minute from one address
		const again = await post(server.port, { kind: 'duel' })
		expect(again.status).toBe(429)
		// past how many there may be, in code
		expect(await server.make('duel')).toEqual({ room: 'duel-2' })
		expect(await server.make('duel')).toMatchObject({ refused: expect.stringContaining('as many games') })
		// the page's question before it asks to make one
		expect((await fetch(`http://localhost:${server.port}/games`, { method: 'OPTIONS' })).status).toBe(204)
	})

	it('are closed once nobody has been in them a while; the rooms it started with stay', async () => {
		const server = await rooms(0.2)
		expect(await server.make('duel')).toEqual({ room: 'duel-1' })
		const { transport, told } = await joining(`ws://localhost:${server.port}/duel-1`)
		await until(() => told.some((message) => message.type === 'seated'))
		await wait(1500)
		// someone in it: kept
		expect(server.rooms.has('duel-1')).toBe(true)
		transport.close()
		await until(() => !server.rooms.has('duel-1'), 4000)
		expect(server.rooms.has('arena')).toBe(true)
	})

	it('are made from the Find a game screen’s list, which takes a seat at once', async () => {
		const server = await rooms()
		const opened: string[] = []
		const list = createGameList({ server: `ws://localhost:${server.port}`, play: ({ url }) => opened.push(url) })
		await list.refresh()
		expect(list.kinds().map((kind) => kind.id)).toEqual(['duel'])
		expect(await list.make('duel')).toBe('duel-1')
		expect(opened).toEqual([`ws://localhost:${server.port}/duel-1`])
		expect(await list.make('nothing')).toBeUndefined()
		expect(list.said()).toContain('no kind of game')
	})
})

describe('matchmaking (features-plan H3)', () => {
	async function rooms() {
		const made = await GameRooms.start({ port: 0, log: quiet, rooms: {}, kinds: { duel: { name: 'Duel', room: { mode: mode() } } } })
		closing.push(made)
		return made
	}
	/** One who waits in the queue for a duel: what the server tells them */
	async function queued(port: number, name: string) {
		const transport = await openSocket(`ws://localhost:${port}/queue`)
		const told: { type: string; waiting?: number; needed?: number; room?: string; ticket?: string }[] = []
		transport.onMessage((text) => void told.push(JSON.parse(text)))
		transport.send(JSON.stringify({ type: 'queue', kind: 'duel', name }))
		return { transport, told }
	}

	it('makes a room once as many wait as it has seats, and hands each a ticket it alone lets in', async () => {
		const server = await rooms()
		const first = await queued(server.port, 'Ann')
		await until(() => first.told.some((message) => message.type === 'queued'))
		expect(first.told.at(-1)).toMatchObject({ type: 'queued', waiting: 1, needed: 2 })
		const listed = (await (await fetch(`http://localhost:${server.port}/games`)).json()) as { kinds: { queue?: string; waiting?: number }[] }
		expect(listed.kinds[0]).toMatchObject({ queue: 'queue', waiting: 1 })
		const second = await queued(server.port, 'Bo')
		await until(() => [first, second].every(({ told }) => told.some((message) => message.type === 'matched')))
		const [a, b] = [first, second].map(({ told }) => told.find((message) => message.type === 'matched')!)
		expect(a.room).toBe('duel-1')
		expect(b.room).toBe('duel-1')
		expect(a.ticket).not.toBe(b.ticket)
		// in by their tickets, each to a seat, by their names
		for (const ticket of [a.ticket, b.ticket]) {
			const transport = await openSocket(`ws://localhost:${server.port}/duel-1`)
			const told: { type: string }[] = []
			transport.onMessage((text) => void told.push(JSON.parse(text)))
			transport.send(JSON.stringify({ type: 'join', ticket }))
			await until(() => told.some((message) => message.type === 'seated'))
		}
		expect(
			server.rooms
				.get('duel-1')!
				.seats.map((seat) => seat.name)
				.sort()
		).toEqual(['Ann', 'Bo'])
		// and nobody else
		const { told } = await joining(`ws://localhost:${server.port}/duel-1`)
		await until(() => told.some((message) => message.type === 'refused'))
	})

	it('makes no more rooms than `maxMade`, and counts waiting in the queue as asking for a game (RV38)', async () => {
		const server = await GameRooms.start({ port: 0, log: quiet, rooms: {}, kinds: { duel: { name: 'Duel', room: { mode: mode() } } }, maxMade: 1 })
		closing.push(server)
		expect(await server.make('duel')).toEqual({ room: 'duel-1' })
		// a match past how many there may be is refused to those matched
		const [a, b] = [await queued(server.port, 'Ann'), await queued(server.port, 'Bo')]
		await until(() => [a, b].every(({ told }) => told.some((message) => message.type === 'refused')))
		expect(a.told.find((message) => message.type === 'refused')).toMatchObject({ reason: expect.stringContaining('as many games') })
		expect(server.rooms.size).toBe(1)
		// a few a minute from one address, whether made or waited for
		await fetch(`http://localhost:${server.port}/games`, { method: 'POST', body: JSON.stringify({ kind: 'duel' }) })
		const again = await queued(server.port, 'Cy')
		await until(() => again.told.some((message) => message.type === 'refused'))
		expect(again.told.find((message) => message.type === 'refused')).toMatchObject({ reason: expect.stringContaining('too many games asked for') })
	})

	it('closes a connection to the queue that does not say what it waits for in time (RV38)', async () => {
		const server = await GameRooms.start({
			port: 0,
			log: quiet,
			rooms: {},
			kinds: { duel: { name: 'Duel', room: { mode: mode() } } },
			joinWithin: 0.2
		})
		closing.push(server)
		const transport = await openSocket(`ws://localhost:${server.port}/queue`)
		let closed = false
		transport.onClose(() => (closed = true))
		await until(() => closed)
		// one who says it in time waits
		const waiting = await queued(server.port, 'Ann')
		await wait(400)
		expect(waiting.told.some((message) => message.type === 'queued')).toBe(true)
		expect(server.kinds()[0].waiting).toBe(1)
	})

	it('turns away a kind it has not, whatever the name, and goes on', async () => {
		const server = await rooms()
		const transport = await openSocket(`ws://localhost:${server.port}/queue`)
		const told: { type: string }[] = []
		transport.onMessage((text) => void told.push(JSON.parse(text)))
		for (const kind of ['constructor', '__proto__', 'toString']) transport.send(JSON.stringify({ type: 'queue', kind }))
		await until(() => told.filter((message) => message.type === 'refused').length === 3)
		const first = await queued(server.port, 'Ann')
		await until(() => first.told.some((message) => message.type === 'queued'))
	})

	it('rates the players matched by the keys they bring, not their tickets', async () => {
		const ratings = createRatings()
		const server = await GameRooms.start({ port: 0, log: quiet, rooms: {}, kinds: { duel: { name: 'Duel', room: { mode: mode() } } }, ratings })
		closing.push(server)
		const [a, b] = [await queued(server.port, 'Ann'), await queued(server.port, 'Bo')]
		await until(() => [a, b].every(({ told }) => told.some((message) => message.type === 'matched')))
		for (const [{ told }, who] of [
			[a, 'ann-key'],
			[b, 'bo-key']
		] as const) {
			const ticket = told.find((message) => message.type === 'matched')!.ticket
			const transport = await openSocket(`ws://localhost:${server.port}/duel-1`)
			const seated: { type: string }[] = []
			transport.onMessage((text) => void seated.push(JSON.parse(text)))
			transport.send(JSON.stringify({ type: 'join', ticket, who }))
			await until(() => seated.some((message) => message.type === 'seated'))
		}
		expect(
			server.rooms
				.get('duel-1')!
				.seats.map((seat) => seat.rated)
				.sort()
		).toEqual([ratedId('ann-key'), ratedId('bo-key')].sort())
	})

	it('is let go of on the page when the server goes, and said so', async () => {
		const server = await rooms()
		const list = createGameList({ server: `ws://localhost:${server.port}`, play: () => undefined })
		await list.refresh()
		list.queue('duel', 'Ann')
		await until(() => (list.waiting()?.waiting ?? 0) === 1)
		await server.close()
		await until(() => list.waiting() === undefined)
		expect(list.said()).toContain('Lost the queue')
	})

	it('lets go of who stops waiting', async () => {
		const server = await rooms()
		const first = await queued(server.port, 'Ann')
		await until(() => first.told.some((message) => message.type === 'queued'))
		first.transport.close()
		await wait(100)
		const second = await queued(server.port, 'Bo')
		await until(() => second.told.some((message) => message.type === 'queued'))
		expect(second.told.at(-1)).toMatchObject({ waiting: 1 })
		expect(server.rooms.size).toBe(0)
	})

	it('is waited in from the Find a game screen’s list, which joins by the ticket', async () => {
		const server = await rooms()
		const opened: { url: string; ticket?: string }[] = []
		const list = createGameList({ server: `ws://localhost:${server.port}`, play: ({ url, ticket }) => opened.push({ url, ticket }) })
		await list.refresh()
		list.queue('duel', 'Ann')
		await until(() => (list.waiting()?.waiting ?? 0) === 1)
		const other = createGameList({ server: `ws://localhost:${server.port}`, play: ({ url, ticket }) => opened.push({ url, ticket }) })
		await other.refresh()
		other.queue('duel', 'Bo')
		await until(() => opened.length === 2)
		expect(opened.map(({ url }) => url)).toEqual([`ws://localhost:${server.port}/duel-1`, `ws://localhost:${server.port}/duel-1`])
		expect(opened.every(({ ticket }) => !!ticket)).toBe(true)
		expect(list.waiting()).toBeUndefined()
	})
})

describe('ranks (features-plan H4)', () => {
	const result = (winner: number | null, seats: { rated?: string; name: string; ai?: boolean; team: number }[]) => ({
		game: 'fixture',
		mode: 'duel',
		winner,
		duration: 60,
		seats: seats.map((seat, i) => ({
			player: i + 1,
			name: seat.name,
			ai: !!seat.ai,
			connected: true,
			team: seat.team,
			...(seat.rated && { rated: seat.rated }),
			outcome: (winner === null ? 'none' : winner === seat.team ? 'victory' : 'defeat') as 'victory' | 'defeat' | 'none'
		}))
	})

	it('are Elo ratings by mode: the winner up, the loser down, by how much was expected, kept in a file', async () => {
		const file = join(await mkdtemp(join(tmpdir(), 'ratings-')), 'ratings.json')
		const ratings = createRatings({ file })
		const [ann, bo] = [ratedId('ann-key'), ratedId('bo-key')]
		expect(ann).toHaveLength(16)
		expect(ann).not.toContain('ann')
		await ratings.record(
			result(1, [
				{ rated: ann, name: 'Ann', team: 1 },
				{ rated: bo, name: 'Bo', team: 2 }
			])
		)
		expect(ratings.get('duel', ann)).toEqual({ rating: 1516, games: 1, wins: 1, name: 'Ann' })
		expect(ratings.get('duel', bo)).toEqual({ rating: 1484, games: 1, wins: 0, name: 'Bo' })
		// the favourite winning again moves less
		await ratings.record(
			result(1, [
				{ rated: ann, name: 'Ann', team: 1 },
				{ rated: bo, name: 'Bo', team: 2 }
			])
		)
		expect(ratings.get('duel', ann)!.rating - 1516).toBeLessThan(16)
		// no winner, or against the computer: as the computer is 1500 and is not rated
		await ratings.record(
			result(null, [
				{ rated: ann, name: 'Ann', team: 1 },
				{ rated: bo, name: 'Bo', team: 2 }
			])
		)
		expect(ratings.get('duel', ann)!.games).toBe(2)
		await ratings.record(
			result(2, [
				{ rated: bo, name: 'Bo', team: 1 },
				{ name: 'Computer', ai: true, team: 2 }
			])
		)
		expect(ratings.get('duel', bo)!.games).toBe(3)
		// back from the file
		const again = createRatings({ file })
		await again.ready
		expect(again.get('duel', ann)).toEqual(ratings.get('duel', ann))
		expect(JSON.parse(await readFile(file, 'utf8')).duel[ann].name).toBe('Ann')
	})

	it('list the best of a mode and a player’s own place, at /ratings, readable from any page (OH12)', async () => {
		const ratings = createRatings()
		const [ann, bo, cy] = [ratedId('ann-key'), ratedId('bo-key'), ratedId('cy-key')]
		await ratings.record(
			result(1, [
				{ rated: ann, name: 'Ann', team: 1 },
				{ rated: bo, name: 'Bo', team: 2 }
			])
		)
		await ratings.record(
			result(1, [
				{ rated: cy, name: 'Cy', team: 1 },
				{ rated: bo, name: 'Bo', team: 2 }
			])
		)
		// Ann beat Bo at 1500 (+16), Cy beat him after (+15)
		expect(ratings.top!('duel', 2).map((each) => [each.place, each.name])).toEqual([
			[1, 'Ann'],
			[2, 'Cy']
		])
		expect(ratings.placeOf!('duel', bo)).toMatchObject({ place: 3, name: 'Bo', games: 2, wins: 0 })
		const server = await serve({ ratings })
		const response = await fetch(`http://localhost:${server.port}/ratings?n=2&player=${bo}`)
		expect(response.headers.get('access-control-allow-origin')).toBe('*')
		const listed = (await response.json()) as { mode: string; modes: string[]; top: { name: string; id: string }[]; player?: { place: number } }
		expect(listed.mode).toBe('duel')
		expect(listed.modes).toEqual(['duel'])
		expect(listed.top.map((each) => each.name)).toEqual(['Ann', 'Cy'])
		expect(listed.player?.place).toBe(3)
		// the keys are never there: only their hashes
		expect(JSON.stringify(listed)).not.toContain('key')
		// what the Find a game screen reads: the top, and this browser's player's own, by the hash of their key
		const store = { read: async () => ({ id: 'settings', values: { playerKey: 'bo-key' } }) } as never
		const list = createGameList({ server: `ws://localhost:${server.port}`, play: () => undefined, settingsStore: store })
		await list.refreshRatings()
		expect(list.ratings()?.top.map((each) => each.name)).toEqual(['Ann', 'Cy', 'Bo'])
		expect(list.ratings()?.player).toMatchObject({ place: 3, name: 'Bo', id: bo })
	})

	it('leave a file they cannot read as it is, and say so', async () => {
		const file = join(await mkdtemp(join(tmpdir(), 'ratings-')), 'ratings.json')
		await writeFile(file, '{ not json')
		const ratings = createRatings({ file })
		await expect(ratings.ready).rejects.toThrow()
		await expect(
			ratings.record(
				result(1, [
					{ rated: 'a', name: 'A', team: 1 },
					{ rated: 'b', name: 'B', team: 2 }
				])
			)
		).rejects.toThrow()
		expect(await readFile(file, 'utf8')).toBe('{ not json')
	})

	it('are shown in the lobby and the list, by the key each player brings, and moved by the games played', async () => {
		const ratings = createRatings()
		const server = await serve({ ratings })
		const join = async (who: string, name: string) => {
			const transport = await openSocket(`ws://localhost:${server.port}`)
			const told: { type: string; seats?: { name: string; rated?: string; rating?: number }[] }[] = []
			transport.onMessage((text) => void told.push(JSON.parse(text)))
			transport.send(JSON.stringify({ type: 'join', name, who }))
			return told
		}
		const ann = await join('ann-key', 'Ann')
		await until(() => ann.some((message) => message.type === 'lobby' && !!message.seats?.some((seat) => seat.name === 'Ann')))
		const lobby = ann.filter((message) => message.type === 'lobby').at(-1)!
		expect(lobby.seats!.find((seat) => seat.name === 'Ann')).toMatchObject({ rated: ratedId('ann-key') })
		await join('bo-key', 'Bo')
		await until(() => server.phase === 'game')
		server.world!.winner = 1
		await server.endGame()
		expect(ratings.get('duel', ratedId('ann-key'))?.rating).toBe(1516)
		expect(ratings.get('duel', ratedId('bo-key'))?.rating).toBe(1484)
		const listed = (await (await fetch(`http://localhost:${server.port}/games`)).json()) as { games: { rating?: number }[] }
		expect(listed.games[0].rating).toBe(1500)
	})
})
