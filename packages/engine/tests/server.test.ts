/**
 * The game server (item 25): over real WebSockets, a lobby that seats players and starts the game, a game they get as
 * the host sends it, coming back to one's seat, watching, a limit on commands, pausing, and the result at the end
 */
import { afterEach, describe, expect, it, onTestFinished } from 'vitest'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { connect as connectTcp } from 'node:net'
import { join } from 'node:path'
import { type LogEntry, Logger, productionOf } from '@v12-engine/engine'
import { connect, createMap, createWorld, type Rules, openSocket, type RemoteSession, type Transport, directorPack } from '@v12-engine/engine'
import { defineComputer } from '@v12-engine/engine/ai'
import { meleeBrain } from '@v12-engine/engine/ai'
import {
	type CheatReport,
	GameServer,
	type GameMode,
	type GameServerOptions,
	mapMode,
	startSocketServer,
	type WatchRequest
} from '@v12-engine/engine/server'
import type { ServerToPlayer } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** What a player was told of a kind, first to last */
const ofType = <T extends ServerToPlayer['type']>(told: readonly ServerToPlayer[], type: T) =>
	told.filter((message): message is Extract<ServerToPlayer, { type: T }> => message.type === type)

/** The fixture game, with the engine's melee brain for the seats of the computer */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain] }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits until `ready` holds, a few seconds at most */
async function until(ready: () => boolean, ms = 5000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

/** Two seats on a small flat map, each with a hall, and a worker for the first */
const smallMode = (game: Rules = fixture): GameMode => ({
	id: 'small',
	name: 'Small',
	rules: game,
	seats: [
		{ player: PLAYER, name: 'West', base: { x: 10, z: 24 } },
		{ player: ENEMY, name: 'East', base: { x: 38, z: 24 } }
	],
	// under the server's logger, as a mode of a real game makes its world (`mapMode`)
	async makeWorld(_settings, context) {
		const world = await testWorld(game, { log: context?.log })
		world.spawn('hall', PLAYER, { x: 10, z: 24 })
		world.spawn('worker', PLAYER, { x: 14, z: 24 })
		world.spawn('hall', ENEMY, { x: 38, z: 24 })
		return world
	},
	ai: (seat, seats) => ({
		enemyBases: seats.filter((other) => other !== seat).map((other) => other.base!),
		settings: { army: { firstAttack: 10_000 } }
	})
})

let server: GameServer | undefined
afterEach(async () => {
	await server?.close()
	server = undefined
})

async function serve(options: Partial<GameServerOptions> = {}): Promise<GameServer> {
	server = await GameServer.start({ mode: smallMode(), port: 0, ...options })
	return server
}

/** A player: their connection, what the server told them, and the game once it starts */
async function player(port: number, join: Record<string, unknown> = {}, game: Rules = fixture) {
	const transport: Transport = await openSocket(`ws://localhost:${port}`)
	const told: ServerToPlayer[] = []
	const session: Promise<RemoteSession> = connect(transport, { rules: game, onServer: (message) => void told.push(message) })
	session.catch(() => undefined)
	transport.send(JSON.stringify({ type: 'join', ...join }))
	return { transport, told, session }
}

/** A client frame, masked as a browser's are: text (1) or close (8) */
function clientFrame(opcode: number, payload: Buffer): Buffer {
	const mask = Buffer.from([1, 2, 3, 4])
	const masked = Buffer.from(payload.map((byte, i) => byte ^ mask[i & 3]))
	return Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | payload.length]), mask, masked])
}

/** A raw connection, under any browser's WebSocket: what it writes goes as it is. Resolves once the upgrade is answered */
function rawSocket(port: number): Promise<{ write: (data: Buffer) => void; end: () => void }> {
	return new Promise((resolve, reject) => {
		// half open: it goes on writing after the server has ended its side, as a client that means harm can
		const socket = connectTcp({ port, host: 'localhost', allowHalfOpen: true }, () => {
			socket.write(
				'GET / HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
					'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'
			)
		})
		socket.once('data', () => resolve({ write: (data) => socket.write(data), end: () => socket.destroy() }))
		socket.on('error', reject)
	})
}

describe('a game server', () => {
	it('closes a connection that has said nothing for long, and keeps one that answers its pings (L10)', async () => {
		const socket = await startSocketServer({ port: 0, idleTimeout: 0.3 })
		const closed: string[] = []
		socket.onConnection((connection) => connection.onClose(() => closed.push(connection.url)))
		try {
			// a browser's socket answers pings by itself; a raw one, as a machine that vanished, does not
			const answering = await openSocket(`ws://localhost:${socket.port}/answering`)
			const gone = await rawSocket(socket.port)
			await until(() => closed.length > 0)
			await wait(300)
			expect(closed).toEqual(['/'])
			answering.close()
			gone.end()
		} finally {
			await socket.close()
		}
	})

	it('lets nobody watch unless it is told to, and then who it is told to (L7)', async () => {
		const { port } = await serve({ ai: [ENEMY] })
		await (
			await player(port)
		).session
		// a seated player's second connection once saw the whole map, without fog
		const peeker = await player(port, { watch: true })
		await until(() => peeker.told.some((message) => message.type === 'refused'))
	})

	it('lets in a watcher who brings the key it is told to (L7)', async () => {
		const keyed = await serve({ ai: [ENEMY], watch: { key: 'secret' } })
		await (
			await player(keyed.port)
		).session
		const wrong = await player(keyed.port, { watch: true, key: 'guess' })
		await until(() => wrong.told.some((message) => message.type === 'refused'))
		const right = await player(keyed.port, { watch: true, key: 'secret' })
		expect((await right.session).fog().revealed).toBe(true)
	})

	it('lets in the watchers code says yes to (L7)', async () => {
		const asked: WatchRequest[] = []
		const decided = await serve({ ai: [ENEMY], watch: (request) => (asked.push(request), !request.seated) })
		await (
			await player(decided.port)
		).session
		const fromTheSameMachine = await player(decided.port, { watch: true, name: 'Peeker' })
		await until(() => fromTheSameMachine.told.some((message) => message.type === 'refused'))
		expect(asked[0]).toMatchObject({ name: 'Peeker', seated: true, phase: 'game' })
	})

	it('ends a game every player has left, after a while, and goes back to the lobby (L6)', async () => {
		const { port } = await serve({ abandonAfter: 0.2 })
		const [west, east] = [await player(port), await player(port)]
		await Promise.all([west.session, east.session])
		const world = server!.world!
		west.transport.close()
		east.transport.close()
		await until(() => server!.phase === 'lobby')
		expect(world.disposed).toBe(true)
		// a new game can be played
		const again = [await player(port), await player(port)]
		await Promise.all(again.map((each) => each.session))
		expect(server!.phase).toBe('game')
	})

	it('goes on with a game a player comes back to in time (L6)', async () => {
		const { port } = await serve({ abandonAfter: 0.3, ai: [ENEMY] })
		const west = await player(port)
		await west.session
		const token = ofType(west.told, 'seated')[0].token
		west.transport.close()
		await until(() => !server!.seats[0].connected)
		const back = await player(port, { token })
		await back.session
		await wait(500)
		expect(server!.phase).toBe('game')
	})

	it('runs a game everyone left again for who comes to watch it (L6)', async () => {
		const { port } = await serve({ abandonAfter: Infinity, ai: [ENEMY], watch: true })
		const west = await player(port)
		await west.session
		west.transport.close()
		await until(() => !server!.host!.running)
		const tick = server!.world!.tick
		const watcher = await player(port, { watch: true })
		await watcher.session
		await until(() => server!.world!.tick > tick + 5)
	})

	it('disposes the world of a game once it is over and nobody is left (L5)', async () => {
		await serve({ ai: [PLAYER, ENEMY] })
		const world = server!.world!
		await server!.endGame()
		expect(server!.phase).toBe('lobby')
		expect(world.disposed).toBe(true)
	})

	it('reads nothing a connection sends once it is closed, so it takes no seat (L2)', async () => {
		const { port } = await serve({ autoStart: false })
		const ghost = await rawSocket(port)
		// a close, then a join: the join once took a seat that stayed taken for good, with nothing to free it
		ghost.write(clientFrame(8, Buffer.from([3, 232])))
		await wait(50)
		ghost.write(clientFrame(1, Buffer.from('{"type":"join","name":"ghost"}')))
		await wait(100)
		ghost.end()
		await wait(50)
		expect(server!.seats.map((seat) => seat.connected)).toEqual([false, false])
		const west = await player(port, { name: 'Ann' })
		await until(() => west.told.some((message) => message.type === 'seated'))
		expect(server!.seats.map((seat) => [seat.name, seat.connected])).toEqual([
			['Ann', true],
			['East', false]
		])
	})

	it('drops messages of any shape, and is there for the next player (L1)', async () => {
		const { port } = await serve({ autoStart: false })
		const rude = await openSocket(`ws://localhost:${port}`)
		// each of these once took the whole process down: a property read on null, a name that is not a string...
		for (const text of [
			'null',
			'7',
			'[]',
			'"join"',
			'{}',
			'{"type":5}',
			'{"type":"join","name":5}',
			'{"type":"join","token":{}}',
			'{"type":"setting","name":"__proto__","value":"x"}',
			'{"type":"setting","name":{},"value":[]}',
			'{"type":"admin","key":1,"action":"stop"}',
			'{"type":"ack","tick":"x"}',
			'{"type":"command","command":null}',
			'{"type":"command","command":"move"}',
			'{"type":"ping","at":{}}'
		])
			rude.send(text)
		await wait(100)
		const west = await player(port, { name: 'Ann' })
		await until(() => west.told.some((message) => message.type === 'seated'))
		// the rude one took a seat with a join of its own that was right enough: Ann has the other
		expect(server!.seats.map((seat) => seat.connected)).toEqual([true, true])
		expect(server!.seats[1].name).toBe('Ann')
	})

	it('closes the one connection whose message the game could not handle, and goes on (L1)', async () => {
		const throwing: Rules = {
			...fixture,
			server: {
				onPlayerJoin: (seat) => {
					if (seat.name === 'Boom') throw new Error('a hook of the game threw')
				}
			}
		}
		// said in the server's log (S1), with the error as plain data
		const said: LogEntry[] = []
		const log = new Logger()
		log.to((entry) => said.push(entry))
		server = await GameServer.start({ mode: smallMode(throwing), port: 0, autoStart: false, log })
		const boom = await player(server.port, { name: 'Boom' })
		let closed = false
		boom.transport.onClose(() => (closed = true))
		await until(() => closed)
		const failure = said.find((entry) => entry.level === 'error')
		expect(failure).toMatchObject({ category: 'server', fields: { error: { message: 'a hook of the game threw' } } })
		const west = await player(server.port, { name: 'Ann' })
		await until(() => west.told.some((message) => message.type === 'seated'))
	})

	it('ends the one game whose rules throw, its players told why, and nothing else (S2)', async () => {
		/** The small game, with rules that break ten ticks in */
		const breaking = (policy?: 'throw'): GameMode => ({
			...smallMode(),
			async makeWorld(settings, context) {
				const world = await smallMode().makeWorld(settings, context)
				world.addSystem({
					name: 'test.breaks',
					update(running) {
						if (running.tick >= 10) throw new Error('the rules broke')
					}
				})
				if (policy) world.errorPolicy = policy
				return world
			}
		})
		const said: LogEntry[] = []
		const log = new Logger()
		log.to((entry) => said.push(entry))
		server = await GameServer.start({ mode: breaking(), port: 0, ai: [ENEMY], log })
		const sound = await GameServer.start({ mode: smallMode(), port: 0, ai: [ENEMY] })
		const thrown = await GameServer.start({ mode: breaking('throw'), port: 0, ai: [ENEMY], log })
		try {
			const ann = await player(server.port, { name: 'Ann' })
			const bob = await player(sound.port, { name: 'Bob' })
			const cy = await player(thrown.port, { name: 'Cy' })
			const session = await ann.session
			await bob.session
			await until(() => ann.told.some((message) => message.type === 'result'))
			const result = ofType(ann.told, 'result')[0].result
			// the players are told that it stopped and in what, the log why
			expect(result.failed).toBe('The game stopped: the system "test.breaks" failed')
			expect(result.winner).toBeNull()
			await until(() => session.failure !== null)
			expect(session.failure).toEqual({ message: result.failed })
			const why = said.find((entry) => entry.level === 'error' && entry.category === 'game')
			expect(why).toMatchObject({ game: fixture.id, fields: { kind: 'system', id: 'test.breaks', error: { message: 'the rules broke' } } })

			// a game that asks for its errors to be thrown: thrown out of the tick, and still only that game ends
			await until(() => cy.told.some((message) => message.type === 'result'))
			expect(ofType(cy.told, 'result')[0].result.failed).toBe('The game stopped: an error on the server')
			expect(said.some((entry) => entry.category === 'server' && entry.message.includes('stepping the game threw'))).toBe(true)

			// the process is there, and so is the other game: it goes on ticking
			const tick = sound.world!.tick
			await until(() => sound.world!.tick > tick + 5)
			expect(sound.world!.failure).toBeNull()
			expect(bob.told.some((message) => message.type === 'result')).toBe(false)
		} finally {
			await sound.close()
			await thrown.close()
		}
	})

	it('seats the players who join, and starts once every seat is taken', async () => {
		const { port } = await serve()
		const west = await player(port, { name: 'Ann' })
		// the lobby with her in it comes after she is told her seat, in a message of its own
		const seatedLobby = (message: ServerToPlayer) => message.type === 'lobby' && message.seats.some((seat) => seat.name === 'Ann' && seat.connected)
		await until(() => west.told.some(seatedLobby))
		const lobby = ofType(west.told, 'lobby').at(-1)!
		expect(lobby.phase).toBe('lobby')
		expect(lobby.seats.map((seat) => [seat.name, seat.connected])).toEqual([
			['Ann', true],
			['East', false]
		])
		const east = await player(port, { name: 'Bob' })
		const [a, b] = await Promise.all([west.session, east.session])
		expect([a.playerId, b.playerId]).toEqual([PLAYER, ENEMY])
		expect(server!.phase).toBe('game')
		// the game goes on, and each gets it
		await until(() => a.update(1).length > 0 && b.update(1).length > 0)
	})

	it('gives the open seats to the computer when a seated player says start', async () => {
		const { port } = await serve({ autoStart: false })
		const west = await player(port)
		await until(() => west.told.some((message) => message.type === 'seated'))
		west.transport.send(JSON.stringify({ type: 'start' }))
		await west.session
		expect(server!.seats.map((seat) => seat.ai)).toEqual([false, true])
		expect(server!.world!.systems.some((system) => system.name === `ai-${ENEMY}`)).toBe(true)
	})

	it('takes a player back to their seat with its token, everything they know sent again', async () => {
		const { port } = await serve({ ai: [ENEMY] })
		const first = await player(port)
		await first.session
		const token = ofType(first.told, 'seated')[0].token
		first.transport.close()
		await until(() => !server!.seats[0].connected)
		const again = await player(port, { token })
		const session = await again.session
		expect(session.playerId).toBe(PLAYER)
		expect(session.snapshot().entities.some((entity) => entity.type === 'worker')).toBe(true)
		expect(server!.seats[0].connected).toBe(true)
	})

	it('lets who comes once the seats are taken watch everything, without a say, when it is open to watch', async () => {
		const { port } = await serve({ ai: [ENEMY], watch: true })
		const seated = await player(port)
		await seated.session
		const watcher = await player(port)
		const session = await watcher.session
		expect(watcher.told.some((message) => message.type === 'watching')).toBe(true)
		// everything, without fog: the enemy's hall across the map, which the seated player cannot see
		const enemyHall = (snapshot: { entities: { owner: number; type: string }[] }) =>
			snapshot.entities.some((entity) => entity.owner === ENEMY && entity.type === 'hall')
		expect(session.fog().revealed).toBe(true)
		expect(enemyHall(session.snapshot())).toBe(true)
		expect(enemyHall((await seated.session).snapshot())).toBe(false)
		// every player's resources
		expect(
			session
				.snapshot()
				.players.filter((each) => each.own)
				.map((each) => each.id)
		).toEqual(expect.arrayContaining([PLAYER, ENEMY]))
		const hall = server!.world!.find({ owner: PLAYER, type: 'hall' })[0]
		const workers = () => server!.world!.find({ owner: PLAYER, type: 'worker' }).length
		const before = workers()
		session.send({ type: 'train', buildings: [hall.id], unitType: 'worker' })
		await wait(400)
		expect(server!.world!.find({ owner: PLAYER }).some((entity) => productionOf(entity)?.queue.length)).toBe(false)
		expect(workers()).toBe(before)
	})

	it('drops the commands over a player’s limit, and answers each it drops, refused (RV14)', async () => {
		const { port } = await serve({ ai: [ENEMY], rate: { perSecond: 5, burst: 10 } })
		const west = await player(port)
		const session = await west.session
		const worker = server!.world!.find({ owner: PLAYER, type: 'worker' })[0]
		for (let i = 0; i < 100; i++) session.send({ type: 'order', entities: [worker.id], order: { type: 'move', point: { x: 20, z: 20 + (i % 5) } } })
		const carried: number[] = []
		const refused: number[] = []
		for (let i = 0; i < 40; i++) {
			await wait(25)
			for (const snapshot of session.update(1))
				for (const event of snapshot.events)
					if (event.type === 'command') (event.refusal?.key === 'tooManyCommands' ? refused : carried).push(event.seq)
		}
		expect(carried.length).toBeGreaterThanOrEqual(10)
		expect(carried.length).toBeLessThan(20)
		// none waits for ever: every one sent is answered
		expect(new Set([...carried, ...refused]).size).toBe(100)
	})

	it('lets a connection send so many messages a second, its commands of no shape counted with the rest (RV37)', async () => {
		const { port } = await serve({ ai: [ENEMY], messageRate: { perSecond: 1, burst: 20 }, rate: { perSecond: 0.1, burst: 3 } })
		// a client of its own, under no screen: what it is told, as it comes
		const transport = await openSocket(`ws://localhost:${port}`)
		const told: { type: string }[] = []
		transport.onMessage((text) => void told.push(JSON.parse(text) as { type: string }))
		transport.send(JSON.stringify({ type: 'join' }))
		await until(() => told.some((message) => message.type === 'welcome'))
		for (let i = 0; i < 100; i++) transport.send(JSON.stringify({ type: 'ping', at: i }))
		// commands of no shape take from the limit of commands as the others do: the one after them is refused
		for (let seq = 1; seq <= 3; seq++) transport.send(JSON.stringify({ type: 'command', seq, command: 5 }))
		transport.send(JSON.stringify({ type: 'command', seq: 10, command: { type: 'stop', entities: [] } }))
		const refused = () =>
			told.some((message) => message.type === 'delta' && /"seq":10,"refusal":\{"key":"tooManyCommands"/.test(JSON.stringify(message)))
		await until(refused)
		const pongs = told.filter((message) => message.type === 'pong').length
		expect(pongs).toBeGreaterThan(5)
		expect(pongs).toBeLessThanOrEqual(21)
		transport.close()
	})

	it('lets a connection send the lobby’s messages, each told to everyone, fewer still (RV37)', async () => {
		const { port } = await serve({ autoStart: false, lobbyRate: { perSecond: 1, burst: 5 } })
		const west = await player(port, { name: 'West' })
		const east = await player(port, { name: 'East' })
		await until(() => ofType(east.told, 'seated').length === 1 && ofType(west.told, 'seated').length === 1)
		await wait(100)
		const before = ofType(east.told, 'lobby').length
		for (let i = 0; i < 50; i++) west.transport.send(JSON.stringify({ type: 'name', name: `West ${i}` }))
		await until(() => ofType(east.told, 'lobby').some((lobby) => lobby.seats.some((seat) => seat.name?.startsWith('West '))))
		await wait(200)
		const told = ofType(east.told, 'lobby').length - before
		expect(told).toBeGreaterThan(0)
		expect(told).toBeLessThanOrEqual(6)
		// an admin's key is tried as seldom
		const refusals = () => ofType(west.told, 'refused').length
		for (let i = 0; i < 50; i++) west.transport.send(JSON.stringify({ type: 'admin', key: `guess ${i}`, action: 'pause' }))
		await wait(200)
		expect(refusals()).toBeLessThanOrEqual(2)
	})

	it('tells everyone a line said in the lobby, by whom, and none in the game (RV86)', async () => {
		const { port } = await serve({ autoStart: false })
		const west = await player(port, { name: 'West' })
		const east = await player(port, { name: 'East' })
		await until(() => ofType(east.told, 'seated').length === 1 && ofType(west.told, 'seated').length === 1)
		west.transport.send(JSON.stringify({ type: 'lobbyChat', text: '  gl hf  ' }))
		west.transport.send(JSON.stringify({ type: 'lobbyChat', text: '   ' }))
		west.transport.send(JSON.stringify({ type: 'lobbyChat', text: 42 }))
		await until(() => ofType(east.told, 'lobbyChat').length === 1)
		expect(ofType(east.told, 'lobbyChat')[0]).toEqual({ type: 'lobbyChat', player: PLAYER, name: 'West', text: 'gl hf' })
		expect(ofType(west.told, 'lobbyChat')).toHaveLength(1)
		// in the game, the game's own chat: the lobby's says nothing
		west.transport.send(JSON.stringify({ type: 'start' }))
		await west.session
		west.transport.send(JSON.stringify({ type: 'lobbyChat', text: 'still here?' }))
		await wait(200)
		expect(ofType(east.told, 'lobbyChat')).toHaveLength(1)
	})

	it('lets a player go by a vote of the lobby, and keeps them out of it (RV86)', async () => {
		const { port } = await serve({ autoStart: false })
		const west = await player(port, { name: 'West', who: 'west-key' })
		const east = await player(port, { name: 'East', who: 'east-key' })
		await until(() => ofType(east.told, 'seated').length === 1 && ofType(west.told, 'seated').length === 1)
		// one's own seat is not voted on
		west.transport.send(JSON.stringify({ type: 'kick', player: PLAYER }))
		await wait(100)
		expect(ofType(west.told, 'refused')).toHaveLength(0)
		// of two, the other's vote is most of the others
		west.transport.send(JSON.stringify({ type: 'kick', player: ENEMY }))
		await until(() => ofType(east.told, 'refused').length === 1)
		expect(ofType(east.told, 'refused')[0].reason).toBe('let go by a vote of the lobby')
		await until(() => !server!.seats[1].connected)
		expect(server!.seats[1].token).toBeUndefined()
		// back with the same key: turned away; another comes in
		const again = await player(port, { name: 'East', who: 'east-key' })
		await until(() => ofType(again.told, 'refused').length === 1)
		const other = await player(port, { name: 'North', who: 'north-key' })
		await until(() => ofType(other.told, 'seated').length === 1)
	})

	it('closes a connection that does not join in time, and tells it nothing of the lobby meanwhile (RV38)', async () => {
		const { port } = await serve({ autoStart: false, joinWithin: 0.3 })
		const silent = await openSocket(`ws://localhost:${port}`)
		const heard: string[] = []
		let closed = false
		silent.onMessage((text) => void heard.push(text))
		silent.onClose(() => (closed = true))
		// one who joins, and is told the lobby
		const west = await player(port, { name: 'West' })
		await until(() => ofType(west.told, 'lobby').length > 0)
		await wait(50)
		expect(heard).toEqual([])
		expect(closed).toBe(false)
		await until(() => closed)
		expect(server!.connections).toBe(1)
		// who joined in time stays
		await wait(200)
		expect(server!.seats.find((seat) => seat.player === PLAYER)?.connected).toBe(true)
	})

	it('turns away a connection past how many may be open at once (RV38)', async () => {
		const { port } = await serve({ autoStart: false, maxConnections: 2 })
		const open = [await openSocket(`ws://localhost:${port}`), await openSocket(`ws://localhost:${port}`)]
		await expect(openSocket(`ws://localhost:${port}`)).rejects.toThrow('Could not connect')
		open[0].close()
		await until(() => server!.connections === 1)
		// a place again, once one has gone
		await openSocket(`ws://localhost:${port}`)
	})

	it('lets go a player whose client sends what an honest one never does, after many, with a warning for each (S7)', async () => {
		const entries: LogEntry[] = []
		const logger = new Logger()
		logger.to((entry) => entries.push(entry))
		const { port } = await serve({ ai: [ENEMY], log: logger, cheating: { kickAfter: 5, seconds: 60 } })
		const west = await player(port)
		const session = await west.session
		const world = server!.world!
		const worker = world.find({ owner: PLAYER, type: 'worker' })[0]
		const hall = world.find({ owner: ENEMY, type: 'hall' })[0]
		// what a race makes is let be: an order to one of one's own that has died
		const gone = world.spawn('soldier', PLAYER, { x: 12, z: 20 })
		world.kill(gone)
		session.send({ type: 'stop', entities: [gone.id, worker.id] })
		await wait(100)
		expect(entries.filter((entry) => entry.message.includes('never does'))).toEqual([])
		for (let i = 0; i < 4; i++) session.send({ type: 'stop', entities: [hall.id] })
		await until(() => entries.filter((entry) => entry.message.includes('never does')).length === 4)
		expect(entries.find((entry) => entry.message.includes('never does'))).toMatchObject({
			level: 'warn',
			fields: { player: PLAYER, reason: `unit ${hall.id} is not theirs`, recent: 1 }
		})
		expect(session.disconnected).toBe(false)
		session.send({ type: 'nonsense' } as never)
		await until(() => session.disconnected)
		expect(entries.some((entry) => entry.message.includes('was let go from seat'))).toBe(true)
		// the token they had takes them back to nothing
		const token = ofType(west.told, 'seated')[0].token
		const again = await player(port, { token })
		await until(() => again.told.some((message) => message.type === 'refused'))
		expect(server!.seats.find((seat) => seat.player === PLAYER)?.connected).toBe(false)
	})

	it("asks the game's onCheat, which can let it be or end the game (S7)", async () => {
		const reports: CheatReport[] = []
		const { port } = await serve({
			ai: [ENEMY],
			log: () => {},
			onCheat: (report) => (reports.push(report), report.total < 3 ? 'ignore' : 'end')
		})
		const west = await player(port)
		const session = await west.session
		for (let i = 0; i < 2; i++) session.send({ type: 'stop', entities: [123_456] })
		await until(() => reports.length === 2)
		expect(server!.phase).toBe('game')
		expect(reports[1]).toMatchObject({ seat: { player: PLAYER }, reason: 'there is no unit 123456', recent: 2, total: 2 })
		session.send({ type: 'stop', entities: [123_456] })
		await until(() => server!.phase !== 'game')
		await until(() => west.told.some((message) => message.type === 'result'))
		const { result } = ofType(west.told, 'result')[0]
		expect(result).toMatchObject({ winner: null, failed: 'The game ended: West sent what the game does not let a player send' })
	})

	it('takes a director’s command only while a cinematic plays on the sender’s screen, and counts it otherwise (campaign plan CI1)', async () => {
		const reports: CheatReport[] = []
		const directed: Rules = { ...fixture, packs: [...(fixture.packs ?? []), directorPack({ cinematics: ['intro'] })] }
		const { port } = await serve({ mode: smallMode(directed), ai: [ENEMY], log: () => {}, onCheat: (report) => void reports.push(report) })
		const west = await player(port, {}, directed)
		const session = await west.session
		const world = server!.world!
		const hall = world.find({ owner: ENEMY, type: 'hall' })[0]
		session.send({ type: 'director', cinematic: 'intro', action: 'kill', unit: hall.id } as never)
		await until(() => reports.length === 1)
		expect(reports[0]).toMatchObject({ seat: { player: PLAYER }, reason: 'no cinematic plays on their screen' })
		expect(hall.alive).toBe(true)
		// a cinematic the game does not name is no way in either
		session.send({ type: 'cinematicPlaying', cinematic: 'madeUp', playing: true } as never)
		await until(() => reports.length === 2)
		session.send({ type: 'cinematicPlaying', cinematic: 'intro', playing: true } as never)
		session.send({ type: 'director', cinematic: 'intro', action: 'kill', unit: hall.id } as never)
		await until(() => !hall.alive)
		expect(reports).toHaveLength(2)
	})

	it('pauses and resumes for an admin, and for nobody else', async () => {
		const { port } = await serve({ ai: [ENEMY], adminKey: 'secret' })
		const west = await player(port)
		await west.session
		west.transport.send(JSON.stringify({ type: 'admin', key: 'wrong', action: 'pause' }))
		await until(() => west.told.some((message) => message.type === 'refused'))
		west.transport.send(JSON.stringify({ type: 'admin', key: 'secret', action: 'pause' }))
		await until(() => west.told.some((message) => message.type === 'paused' && message.paused))
		const tick = server!.world!.tick
		await wait(300)
		expect(server!.world!.tick).toBe(tick)
		west.transport.send(JSON.stringify({ type: 'admin', key: 'secret', action: 'resume' }))
		await until(() => server!.world!.tick > tick + 3)
	})

	it('tells everyone the result at the end, keeps it, and asks the game’s hooks', async () => {
		const results = await mkdtemp(join(tmpdir(), 'v12-results-'))
		onTestFinished(() => rm(results, { recursive: true, force: true }))
		const heard: string[] = []
		const game: Rules = {
			...fixture,
			server: {
				onPlayerJoin: (seat) => void heard.push(`join ${seat.player}`),
				onGameStart: (_world, seats) => void heard.push(`start ${seats.length}`),
				onGameEnd: (_world, result) => void heard.push(`end ${result.winner}`)
			}
		}
		server = await GameServer.start({ mode: smallMode(game), port: 0, ai: [ENEMY], resultsDir: results })
		const transport = await openSocket(`ws://localhost:${server.port}`)
		const told: ServerToPlayer[] = []
		const session = connect(transport, { rules: game, onServer: (message) => void told.push(message) })
		transport.send(JSON.stringify({ type: 'join' }))
		await session
		server.world!.winner = 1
		await until(() => told.some((message) => message.type === 'result'))
		const result = ofType(told, 'result')[0].result
		expect(result.seats.map((seat) => seat.outcome)).toEqual(['victory', 'defeat'])
		await until(() => heard.includes('end 1'))
		expect(heard).toEqual([`join ${PLAYER}`, 'start 2', 'end 1'])
		// written once the result went out
		let files: string[] = []
		for (let i = 0; i < 100 && !files.length; i++) {
			files = await readdir(results)
			if (!files.length) await wait(20)
		}
		const [file] = files
		expect(JSON.parse(await readFile(join(results, file), 'utf8'))).toMatchObject({ mode: 'small', winner: 1 })
	})
})

describe('settings of each seat in the lobby (features-plan A4)', () => {
	/** The fixture game with a difficulty to choose for each seat, and the computer players told what was chosen for theirs */
	const withDifficulty = (heard: Record<string, string>[]): GameMode => ({
		...smallMode({
			...fixture,
			server: { seatSettings: { difficulty: { label: 'Difficulty', options: ['easy', 'normal', 'hard'], default: 'normal' } } }
		}),
		ai: (seat, seats, settings) => {
			heard.push({ ...settings })
			return { enemyBases: seats.filter((other) => other !== seat).map((other) => other.base!), settings: { army: { firstAttack: 10_000 } } }
		}
	})
	const lobbyOf = (told: ServerToPlayer[]) => ofType(told, 'lobby').at(-1)
	const settingsOf = (told: ServerToPlayer[], player: number) => lobbyOf(told)?.seats.find((seat) => seat.player === player)?.settings

	it('are set by who sits there, and for an open seat by anyone seated; the computer is told what was chosen for its own', async () => {
		const heard: Record<string, string>[] = []
		server = await GameServer.start({ mode: withDifficulty(heard), port: 0 })
		const one = await player(server.port)
		await until(() => one.told.some((message) => message.type === 'seated'))
		// every seat starts at the default, and the lobby says what can be chosen
		await until(() => settingsOf(one.told, ENEMY)?.difficulty === 'normal')
		expect(one.told.find((message) => message.type === 'lobby')).toMatchObject({ seatOffered: { difficulty: { default: 'normal' } } })
		// one's own, and the open seat the computer will take
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: PLAYER, name: 'difficulty', value: 'easy' }))
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'difficulty', value: 'hard' }))
		// what is not an option, or not a setting, is nothing
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'difficulty', value: 'impossible' }))
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: '__proto__', value: 'x' }))
		await until(() => settingsOf(one.told, PLAYER)?.difficulty === 'easy' && settingsOf(one.told, ENEMY)?.difficulty === 'hard')
		one.transport.send(JSON.stringify({ type: 'start' }))
		await one.session
		// the fixture has no races and no profiles of the computer to choose: the difficulty alone
		expect(heard).toEqual([{ difficulty: 'hard' }])
	})

	it('of a seat another player holds are not anyone else’s to set', async () => {
		// a third seat, open: the lobby stays one while two players sit
		const mode = withDifficulty([])
		server = await GameServer.start({ mode: { ...mode, seats: [...mode.seats, { player: 3, name: 'North' }] }, port: 0 })
		const one = await player(server.port)
		await until(() => one.told.some((message) => message.type === 'seated'))
		const two = await player(server.port)
		await until(() => two.told.some((message) => message.type === 'seated'))
		await until(() => lobbyOf(one.told)?.seats.filter((seat) => seat.connected).length === 2)
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'difficulty', value: 'hard' }))
		two.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'difficulty', value: 'easy' }))
		await until(() => settingsOf(one.told, ENEMY)?.difficulty === 'easy')
		await wait(100)
		expect(settingsOf(two.told, ENEMY)?.difficulty).toBe('easy')
	})
})

describe('a race for each seat in the lobby (features-plan C1)', () => {
	const human = { id: 'human', name: 'Human' }
	const undead = { id: 'undead', name: 'Undead' }
	const ghoul = { ...fixture.units.find((def) => def.id === 'soldier')!, id: 'ghoul', name: 'Ghoul', race: 'undead' }
	const twoRaces: Rules = { ...fixture, races: [human, undead], units: [...fixture.units, ghoul] }

	it('is offered by itself where the game has races, and what was chosen is what each player plays', async () => {
		let seats: unknown
		const small = smallMode(twoRaces)
		const mode: GameMode = {
			...small,
			makeWorld: async (_settings, context) => {
				seats = context?.seats
				const world = await createWorld({
					terrain: flatTerrain(48),
					rules: twoRaces,
					seed: 7,
					players: [
						{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], race: context?.seats?.[PLAYER]?.race },
						{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], race: context?.seats?.[ENEMY]?.race }
					]
				})
				world.spawn('hall', PLAYER, { x: 10, z: 24 })
				world.spawn('hall', ENEMY, { x: 38, z: 24 })
				return world
			}
		}
		server = await GameServer.start({ mode, port: 0 })
		const one = await player(server.port, {}, twoRaces)
		await until(() => one.told.some((message) => message.type === 'lobby'))
		const lobby = () => ofType(one.told, 'lobby').at(-1)!
		expect(lobby().seatOffered).toMatchObject({ race: { options: ['human', 'undead', 'random'], labels: { undead: 'Undead' }, default: 'human' } })
		await until(() => lobby().seats.find((seat) => seat.player === ENEMY)?.settings?.race === 'human')
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'race', value: 'undead' }))
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: ENEMY, name: 'race', value: 'orc' }))
		await until(() => lobby().seats.find((seat) => seat.player === ENEMY)?.settings?.race === 'undead')
		one.transport.send(JSON.stringify({ type: 'start' }))
		await one.session
		await until(() => !!server?.world)
		expect(seats).toMatchObject({ [PLAYER]: { race: 'human' }, [ENEMY]: { race: 'undead' } })
		expect([server.world!.player(PLAYER).race, server.world!.player(ENEMY).race]).toEqual(['human', 'undead'])
	})
})

describe('a race a map fixes for a seat (features-plan C3)', () => {
	it('is shown in the lobby as fixed, is nobody’s to change, and is what that player plays; the rest choose from what the map offers', async () => {
		const human = { id: 'human', name: 'Human' }
		const undead = { id: 'undead', name: 'Undead' }
		const orc = { id: 'orc', name: 'Orc' }
		const game: Rules = { ...fixture, races: [human, undead, orc] }
		const map = createMap({ width: 48, depth: 48 })
		map.players[0].start = { x: 10, z: 24 }
		map.players[1].start = { x: 38, z: 24 }
		map.players[1].race = 'undead'
		map.races = ['human', 'orc']
		server = await GameServer.start({ mode: mapMode(game, map, { ai: null }), port: 0, autoStart: false })
		const one = await player(server.port, {}, game)
		const lobby = () => ofType(one.told, 'lobby').at(-1)!
		await until(() => !!lobby())
		expect(lobby().seatOffered.race?.options).toEqual(['human', 'orc', 'random'])
		const seat = (id: number) => lobby().seats.find((each) => each.player === id)!
		expect(seat(2)).toMatchObject({ settings: { race: 'undead' }, fixed: ['race'] })
		expect(seat(1)).not.toHaveProperty('fixed')
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: 2, name: 'race', value: 'human' }))
		one.transport.send(JSON.stringify({ type: 'seatSetting', player: 1, name: 'race', value: 'orc' }))
		await until(() => seat(1).settings?.race === 'orc')
		expect(seat(2).settings?.race).toBe('undead')
		one.transport.send(JSON.stringify({ type: 'start' }))
		await until(() => !!server?.world)
		expect([server.world!.player(1).race, server.world!.player(2).race]).toEqual(['orc', 'undead'])
	})
})

describe('the computer player of a seat', () => {
	it('is the game’s own where it gives one (features-plan B1)', async () => {
		const seated: { player: number; options: unknown }[] = []
		const game: Rules = {
			...fixture,
			brains: [
				defineComputer('test.own', (session, _context, options) => {
					seated.push({ player: session.playerId, options })
					return { think: () => undefined }
				})
			]
		}
		// a world of that game, as a server's mode makes one (`mapMode`)
		const mode: GameMode = {
			...smallMode(game),
			makeWorld: () =>
				createWorld({
					terrain: flatTerrain(48),
					rules: game,
					seed: 7,
					players: [
						{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1] },
						{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0] }
					]
				})
		}
		server = await GameServer.start({ mode, port: 0, ai: [ENEMY] })
		// the seat taken starts the game: the server's own world is what is asked of here
		await player(server.port)
		await until(() => !!server?.world)
		expect(seated).toEqual([{ player: ENEMY, options: expect.objectContaining({ settings: { army: { firstAttack: 10_000 } } }) }])
		expect(server.world!.systems.find((system) => system.name === `ai-${ENEMY}`)).toHaveProperty('computer')
	})
})
