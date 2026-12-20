/**
 * What goes over the wire, made small (item 77): messages compressed both ways (`permessage-deflate`), and a terrain
 * whose layers of one value are sent as that value
 */
import { describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { connect as netConnect } from 'node:net'
import { constants, deflateRawSync } from 'node:zlib'
import { connect, type Rules, generateTerrain, loadTerrain, loopback, openSocket, PROTOCOL_VERSION, saveTerrain, Terrain } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { GameServer, type GameMode, startSocketServer } from '@v12-engine/engine/server'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture game, with the engine's melee brain for the seats of the computer */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain] }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('a WebSocket', () => {
	it('is compressed both ways when the other end asks, and long messages come through whole', async () => {
		const server = await startSocketServer({ port: 0 })
		const heard: string[] = []
		let compressed = false
		server.onConnection((connection) => {
			compressed = connection.compressed
			connection.onMessage((text) => {
				heard.push(text)
				connection.send(text)
			})
		})
		const socket = await openSocket(`ws://localhost:${server.port}`)
		const echoed: string[] = []
		socket.onMessage((text) => void echoed.push(text))
		const long = JSON.stringify({ type: 'command', padding: 'abc'.repeat(5000) })
		const many = Array.from({ length: 20 }, (_, i) => `message ${i} ${'x'.repeat(i * 10)}`)
		socket.send(long)
		for (const message of many) socket.send(message)
		for (let i = 0; i < 100 && echoed.length < 21; i++) await wait(10)
		expect(compressed).toBe(true)
		// in order, and as they were
		expect(heard).toEqual([long, ...many])
		expect(echoed).toEqual([long, ...many])
		socket.close()
		await server.close()
	})
})

/**
 * A message sent compressed and masked, the way a browser sends one (Node's own client compresses only what it is
 * sent): the frame on the wire, by hand
 */
function browserFrame(text: string): Buffer {
	const deflated = deflateRawSync(Buffer.from(text), { finishFlush: constants.Z_SYNC_FLUSH })
	// the sync flush's empty block is left off the wire
	const payload = deflated.subarray(0, deflated.length - 4)
	const mask = randomBytes(4)
	const masked = Buffer.from(payload.map((byte, i) => byte ^ mask[i & 3]))
	const length = payload.length < 126 ? Buffer.from([0x80 | payload.length]) : Buffer.from([0x80 | 126, payload.length >> 8, payload.length & 0xff])
	// FIN, RSV1 (compressed), text
	return Buffer.concat([Buffer.from([0x80 | 0x40 | 0x1]), length, mask, masked])
}

describe('a WebSocket from a browser', () => {
	it('takes in what comes compressed', async () => {
		const server = await startSocketServer({ port: 0 })
		const heard: string[] = []
		server.onConnection((connection) => connection.onMessage((text) => void heard.push(text)))
		const socket = netConnect(server.port, 'localhost')
		await new Promise((resolve) => socket.once('connect', resolve))
		socket.write(
			[
				'GET / HTTP/1.1',
				'Host: localhost',
				'Upgrade: websocket',
				'Connection: Upgrade',
				`Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`,
				'Sec-WebSocket-Version: 13',
				'Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits',
				'',
				''
			].join('\r\n')
		)
		const answer = await new Promise<string>((resolve) => socket.once('data', (data) => resolve(String(data))))
		expect(answer).toMatch(/permessage-deflate/)
		const long = JSON.stringify({ type: 'join', name: 'browser'.repeat(200) })
		socket.write(browserFrame(long))
		socket.write(browserFrame('{"type":"ack","tick":3}'))
		for (let i = 0; i < 50 && heard.length < 2; i++) await wait(10)
		expect(heard).toEqual([long, '{"type":"ack","tick":3}'])
		socket.destroy()
		await server.close()
	})
})

/** A fight of a hundred soldiers a side, everything in sight */
const fight: GameMode = {
	id: 'fight',
	name: 'Fight',
	rules: fixture,
	seats: [
		{ player: PLAYER, name: 'West' },
		{ player: ENEMY, name: 'East' }
	],
	async makeWorld() {
		const world = await testWorld(fixture, { size: 96 })
		world.fog.setRevealed(1, true)
		for (let i = 0; i < 100; i++) {
			world.spawn('soldier', PLAYER, { x: 30 + (i % 10) * 1.2, z: 30 + Math.floor(i / 10) * 1.2 })
			world.spawn('soldier', ENEMY, { x: 52 + (i % 10) * 1.2, z: 30 + Math.floor(i / 10) * 1.2 })
		}
		const side = (owner: number) => [...world.entities.values()].filter((entity) => entity.owner === owner).map((entity) => entity.id)
		world.issue({ type: 'attack', player: PLAYER, entities: side(PLAYER), point: { x: 60, z: 34 } })
		world.issue({ type: 'attack', player: ENEMY, entities: side(ENEMY), point: { x: 30, z: 34 } })
		return world
	}
}

/** Bytes a second a player of the fight is sent, and the welcome's */
async function bandwidth(compress: boolean) {
	const server = await GameServer.start({ mode: fight, port: 0, compress, ai: [ENEMY] })
	const transport = await openSocket(`ws://localhost:${server.port}`)
	const joining = connect(transport, { rules: fixture })
	transport.send(JSON.stringify({ type: 'join' }))
	const session = await joining
	const welcome = server.bytesSent
	const began = Date.now()
	while (Date.now() - began < 3000) {
		await wait(50)
		session.update(0.05)
	}
	const perSecond = (server.bytesSent - welcome) / ((Date.now() - began) / 1000)
	session.dispose()
	await server.close()
	return { welcome, perSecond }
}

describe('a large fight over a real server', () => {
	// two games played over the wire, one plain and one compressed: slow when everything runs at once
	it('costs a fraction of the bandwidth compressed', async () => {
		const plain = await bandwidth(false)
		const compressed = await bandwidth(true)
		expect(compressed.perSecond / plain.perSecond).toBeLessThan(0.35)
		expect(compressed.welcome / plain.welcome).toBeLessThan(0.15)
		// 200 units fighting in sight: well under the budget of item 23
		expect(compressed.perSecond).toBeLessThan(50_000)
	}, 20_000)
})

describe('a terrain sent or saved', () => {
	it('has its layers of one value as that value, and comes back the same', () => {
		const flat = flatTerrain(64)
		const saved = saveTerrain(flat)
		expect([saved.heights, saved.levels, saved.water, saved.waterHeights]).toEqual([0, 0, 0, 0])
		const back = loadTerrain(JSON.parse(JSON.stringify(saved)))
		expect([...back.heights]).toEqual([...flat.heights])
		expect(back.water.length).toBe(64 * 64)

		const hilly = generateTerrain({ width: 64, depth: 64, seed: 3, hillHeight: 3 })
		const again = loadTerrain(JSON.parse(JSON.stringify(saveTerrain(hilly))))
		expect(typeof saveTerrain(hilly).heights).toBe('string')
		expect([...again.heights]).toEqual([...hilly.heights])
		expect([...again.levels]).toEqual([...hilly.levels])
		expect(again).toBeInstanceOf(Terrain)
	}, 30_000)
})

describe('the version of the wire (A8)', () => {
	/** A host that only says the welcome it is given */
	const hostSaying = async (welcome: Record<string, unknown>) => {
		const [player, host] = loopback()
		const joining = connect(player, { rules: fixture })
		host.send(JSON.stringify({ type: 'welcome', ...welcome }))
		return joining
	}

	it('a player refuses a host of another version, or a welcome it cannot read, with why', async () => {
		await expect(
			hostSaying({ protocol: PROTOCOL_VERSION + 1, player: 1, tickRate: 20, game: 'fixture', hash: '', terrain: {}, first: {} })
		).rejects.toThrow(`another version of the engine (protocol ${PROTOCOL_VERSION + 1}, this player's is ${PROTOCOL_VERSION})`)
		await expect(hostSaying({ player: 1 })).rejects.toThrow('protocol unknown')
		await expect(hostSaying({ protocol: PROTOCOL_VERSION, player: 'one', game: 'fixture' })).rejects.toThrow('a welcome this player cannot read')
	})

	it('a player whose game has other packs of content than the host’s is told which (campaign plan RC6)', async () => {
		const welcome = { protocol: PROTOCOL_VERSION, player: 1, tickRate: 20, hash: 'x', terrain: {}, first: {} }
		await expect(hostSaying({ ...welcome, game: `${fixture.id}+gnomes` })).rejects.toThrow(
			`The host plays ${fixture.id} with the packs gnomes, this player with none: the host's are the game's`
		)
		// a game of another base: as before
		await expect(hostSaying({ ...welcome, game: 'elsewhere' })).rejects.toThrow('not the same game')
	})

	it('a server refuses a player of another version before seating them, and says its own in /metrics', async () => {
		const server = await GameServer.start({ mode: fight, port: 0, ai: [ENEMY] })
		const transport = await openSocket(`ws://localhost:${server.port}`)
		const told: { type: string; reason?: string }[] = []
		transport.onMessage((text) => void told.push(JSON.parse(text)))
		transport.send(JSON.stringify({ type: 'join', protocol: PROTOCOL_VERSION + 1 }))
		for (let i = 0; i < 100 && !told.some((message) => message.type === 'refused'); i++) await wait(10)
		expect(told.find((message) => message.type === 'refused')?.reason).toContain(`protocol ${PROTOCOL_VERSION}, yours is ${PROTOCOL_VERSION + 1}`)
		expect(told.some((message) => message.type === 'seated' || message.type === 'welcome')).toBe(false)
		expect(server.metrics().players).toBe(0)
		const text = await (await fetch(`http://localhost:${server.port}/metrics`)).text()
		expect(text).toContain(`vg_protocol_version ${PROTOCOL_VERSION}`)
		// of the same version, and one that does not say: seated as before
		const same = await openSocket(`ws://localhost:${server.port}`)
		const joining = connect(same, { rules: fixture })
		same.send(JSON.stringify({ type: 'join', protocol: PROTOCOL_VERSION }))
		const session = await joining
		expect(session.playerId).toBe(PLAYER)
		session.dispose()
		transport.close()
		await server.close()
	})
})
