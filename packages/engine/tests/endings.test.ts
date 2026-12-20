/**
 * Giving up, pausing, leaving (S53): giving up is a defeat reached another way, which the game may refuse; a pause is
 * one of a player's few, counted in the world (so in a save), which the game may refuse or shorten, and which a server
 * holds its game for until a player says go on or the time is up; and after a game, its players again in the lobby
 */
import { messageSent, pauseAsked, playerSurrendered } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import {
	connect,
	decodeSave,
	defineHook,
	encodeSave,
	loadWorld,
	type Message,
	openSocket,
	pausesLeft,
	type RemoteSession,
	saveWorld,
	type Transport,
	type World
} from '@v12-engine/engine'
import { GameServer, type GameServerOptions } from '#engine/server/gameServer'
import type { GameMode } from '#engine/server/mode'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function until(ready: () => boolean, ms = 5000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

/** Two players with a hall each, and what each was told */
async function duel(): Promise<{ world: World; told: { player: number; message: Message }[] }> {
	const world = await testWorld(fixtureGame())
	world.spawn('hall', PLAYER, { x: 10, z: 24 })
	world.spawn('hall', ENEMY, { x: 38, z: 24 })
	const told: { player: number; message: Message }[] = []
	world.events.on(messageSent, ({ player, message }) => void told.push({ player, message }))
	for (let i = 0; i < 20; i++) world.step()
	return { world, told }
}

describe('giving up', () => {
	it('puts the player out as if beaten, tells the others, and the other side wins', async () => {
		const { world, told } = await duel()
		const surrendered: number[] = []
		world.events.on(playerSurrendered, ({ player }) => void surrendered.push(player))
		world.issue({ type: 'surrender', player: PLAYER })
		for (let i = 0; i < 20; i++) world.step()
		expect(world.player(PLAYER).defeated).toBe(true)
		expect(surrendered).toEqual([PLAYER])
		expect(world.winner).toBe(world.player(ENEMY).team)
		expect(told.some(({ player, message }) => player === ENEMY && message.key === 'surrendered')).toBe(true)
	})

	it('is the game’s to refuse', async () => {
		const { world, told } = await duel()
		world.hooks.add(
			defineHook({
				hook: 'beforeSurrender',
				id: 'test.notYet',
				run: (_world, asked) => {
					asked.cancelled = true
					asked.reason = 'Not in the first ten minutes'
				}
			})
		)
		world.issue({ type: 'surrender', player: PLAYER })
		world.step()
		expect(world.player(PLAYER).defeated).toBe(false)
		expect(told.some(({ player, message }) => player === PLAYER && message.key === 'Not in the first ten minutes')).toBe(true)
	})
})

describe('a pause', () => {
	it('is one of a player’s few, counted in the world and kept in a save, and the game may shorten or refuse it', async () => {
		const { world, told } = await duel()
		const asked: { player: number; seconds: number; left: number }[] = []
		world.events.on(pauseAsked, (pause) => void asked.push(pause))
		expect(pausesLeft(world, PLAYER)).toBe(3)
		world.hooks.add(defineHook({ hook: 'beforePause', id: 'test.short', run: (_world, pause) => void (pause.seconds = 20) }))
		world.issue({ type: 'pause', player: PLAYER })
		world.step()
		expect(asked).toEqual([{ player: PLAYER, seconds: 20, left: 2 }])
		expect(pausesLeft(world, PLAYER)).toBe(2)
		expect(pausesLeft(world, ENEMY)).toBe(3)

		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixtureGame() })
		expect(pausesLeft(loaded, PLAYER)).toBe(2)

		world.issue({ type: 'pause', player: PLAYER })
		world.issue({ type: 'pause', player: PLAYER })
		world.issue({ type: 'pause', player: PLAYER })
		world.step()
		expect(asked).toHaveLength(3)
		expect(pausesLeft(world, PLAYER)).toBe(0)
		expect(told.some(({ player, message }) => player === PLAYER && message.key === 'noPausesLeft')).toBe(true)
	})
})

/** Two seats; the computer plays none */
const mode = (): GameMode => ({
	id: 'duel',
	name: 'Duel',
	rules: fixtureGame(),
	seats: [
		{ player: PLAYER, name: 'West', team: 1 },
		{ player: ENEMY, name: 'East', team: 2 }
	],
	async makeWorld(_settings, context) {
		const world = await testWorld(fixtureGame(), { log: context?.log })
		world.spawn('hall', PLAYER, { x: 10, z: 24 })
		world.spawn('hall', ENEMY, { x: 38, z: 24 })
		// a short pause, for the test to see it end by itself
		world.hooks.add(defineHook({ hook: 'beforePause', id: 'test.shortPause', run: (_world, pause) => void (pause.seconds = 0.3) }))
		return world
	}
})

let server: GameServer | undefined
afterEach(async () => {
	await server?.close()
	server = undefined
})

async function serve(options: Partial<GameServerOptions> = {}): Promise<number> {
	server = await GameServer.start({ mode: mode(), port: 0, ...options })
	return server.port
}

async function player(port: number, join: Record<string, unknown> = {}) {
	const transport: Transport = await openSocket(`ws://localhost:${port}`)
	const told: ({ type: string } & Record<string, unknown>)[] = []
	const session: Promise<RemoteSession> = connect(transport, { rules: mode().rules, onServer: (message) => void told.push(message) })
	session.catch(() => undefined)
	transport.send(JSON.stringify({ type: 'join', ...join }))
	return { transport, told, session }
}

describe('a pause on a server', () => {
	it('holds the game for everyone until a player says go on, or its time is up', async () => {
		const port = await serve({ ai: [ENEMY] })
		const west = await player(port)
		const session = await west.session
		const pauses: unknown[] = []
		session.onPause = (pause) => void pauses.push(pause && pause.player)

		session.send({ type: 'pause' })
		await until(() => server!.pausedBy === PLAYER)
		expect(server!.host!.speed).toBe(0)
		await until(() => session.pause !== null)
		expect(session.pause?.player).toBe(PLAYER)
		// any seated player lets it go on
		session.tell({ type: 'resume' })
		await until(() => server!.pausedBy === undefined && session.pause === null)
		expect(server!.host!.speed).toBe(1)

		// and it goes on by itself once its time is up
		session.send({ type: 'pause' })
		await until(() => server!.pausedBy === PLAYER)
		await until(() => server!.pausedBy === undefined, 2000)
		// and the player hears it went on (the server's word reaches them a moment after)
		await until(() => pauses.length === 4)
		expect(pauses).toEqual([PLAYER, null, PLAYER, null])
	})

	it("refuses a player's pause while an admin's holds, so its timer cannot end the admin's", async () => {
		const port = await serve({ ai: [ENEMY] })
		await (
			await player(port)
		).session
		await until(() => server!.phase === 'game')
		server!.pause(true)
		expect(server!.pausedBy).toBe('admin')
		server!.pause(true, { player: PLAYER, seconds: 0.2 })
		await wait(400)
		expect(server!.pausedBy).toBe('admin')
		expect(server!.host!.speed).toBe(0)
	})

	it('after a game, takes its players back to the lobby, where the next starts once they are ready', async () => {
		const port = await serve()
		const west = await player(port)
		const east = await player(port)
		await west.session
		await east.session
		const token = (west.told.find((message) => message.type === 'seated') as unknown as { token: string }).token
		// East gives up: West's side wins, and the game ends with both still there
		;(await east.session).send({ type: 'surrender' })
		await until(() => server!.phase === 'ended')

		// West again, from a new page of theirs: the lobby, in their seat, and East still seated
		;(await west.session).dispose()
		const again = await player(port, { token })
		await until(() => again.told.some((message) => message.type === 'seated'))
		expect(server!.phase).toBe('lobby')
		expect(server!.seats.map((seat) => seat.connected)).toEqual([true, true])
		// every seat taken, and it waits all the same: for them to say they are ready
		await wait(100)
		expect(server!.phase).toBe('lobby')
	})
})
