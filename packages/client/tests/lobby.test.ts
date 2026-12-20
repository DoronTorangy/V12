/**
 * A lobby, and a lost connection (S12): over real WebSockets, the lobby's controller sees the seats with their teams,
 * moves to another, takes a name that is kept, and starts the game once everyone seated is ready; in a game, a dropped
 * connection comes back to the same seat, and one to a game that is over is turned away, not seated anew
 */
import { afterEach, describe, expect, it } from 'vitest'
import { type Rules, type RemoteSession, SessionRefused } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { GameServer, type GameMode, type GameServerOptions } from '@v12-engine/engine/server'
import { createLobby } from '#client/client/screens/lobby'
import { type ConnectionHost, createConnection } from '#client/client/screens/connection'
import type { ClientStop } from '#client/client/crash'
import type { SettingsRecord, SettingsStore } from '#client/client/settings'
import { createUi } from '#client/client/ui'
import { ENEMY, PLAYER, testWorld } from './helpers'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function until(ready: () => boolean, ms = 5000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

/** Two seats, on two teams, each with a town hall */
const mode = (game: Rules = fixtureGame()): GameMode => ({
	id: 'duel',
	name: 'Duel',
	rules: game,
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

let server: GameServer | undefined
afterEach(async () => {
	await server?.close()
	server = undefined
})

async function serve(options: Partial<GameServerOptions> = {}): Promise<string> {
	server = await GameServer.start({ mode: mode(), port: 0, ...options })
	return `ws://localhost:${server.port}`
}

/** Settings kept in memory, as a store keeps them */
function memoryStore(): SettingsStore & { record?: SettingsRecord } {
	const store: SettingsStore & { record?: SettingsRecord } = {
		list: async () => (store.record ? [store.record] : []),
		read: async () => store.record,
		write: async (record) => void (store.record = record),
		remove: async () => void (store.record = undefined)
	}
	return store
}

describe('the lobby', () => {
	it('shows the seats with their teams, moves to a free one, and takes a name that is kept', async () => {
		const url = await serve()
		const store = memoryStore()
		store.record = { id: 'settings', values: { playerName: 'Ann' } }
		const lobby = createLobby({ settingsStore: store })
		const session = lobby.join({ url, rules: fixtureGame() })
		session.catch(() => undefined)
		await until(() => lobby.you() !== undefined && lobby.seats().some((seat) => seat.connected))
		expect(lobby.state()).toBe('lobby')
		expect(lobby.seats().map((seat) => [seat.name, seat.team, seat.connected])).toEqual([
			['Ann', 1, true],
			['East', 2, false]
		])

		lobby.sit(ENEMY)
		await until(() => lobby.you() === ENEMY)
		await until(() => lobby.seats()[1].connected && !lobby.seats()[0].connected)
		expect(lobby.seats().map((seat) => seat.name)).toEqual(['West', 'Ann'])

		lobby.rename('Maren')
		await until(() => lobby.seats()[1].name === 'Maren')
		await until(() => store.record?.values.playerName === 'Maren')
		lobby.leave()
	})

	it('starts once every player seated is ready, the computer in the open seats', async () => {
		const url = await serve({ autoStart: false })
		const lobby = createLobby({ settingsStore: memoryStore() })
		const joining = lobby.join({ url, rules: fixtureGame() })
		await until(() => lobby.you() !== undefined)
		expect(server!.phase).toBe('lobby')
		lobby.setReady(true)
		const session = await joining
		expect(lobby.state()).toBe('playing')
		expect(session.playerId).toBe(PLAYER)
		expect(server!.seats.map((seat) => seat.ai)).toEqual([false, true])
		session.dispose()
	})
})

describe('a lost connection', () => {
	it('comes back to the same seat, and the game goes on', async () => {
		const url = await serve({ ai: [ENEMY] })
		const lobby = createLobby({ settingsStore: memoryStore() })
		const session = await lobby.join({ url, rules: fixtureGame() })
		const ui = createUi()
		let stopped: ((stop: ClientStop) => void) | undefined
		const client = {
			session,
			ui,
			log: { info: () => {}, warn: () => {}, debug: () => {} },
			onStop: (listener: (stop: ClientStop) => void) => ((stopped = listener), () => {}),
			menu: { leave: () => true }
		} as ConnectionHost
		const connection = createConnection(client, (dropped) => lobby.reconnect(dropped), { waits: [0.05, 0.05], wait: (s) => wait(s * 1000) })
		expect(stopped).toBeDefined()

		// the line drops: this side closes it, as a network that went would
		;(session as unknown as { transport: { close(): void } }).transport.close()
		await until(() => ui.connection().state === 'trying')
		await until(() => ui.connection().state === 'connected')
		expect(server!.seats[0].connected).toBe(true)
		const before = session.snapshot().tick
		await until(() => session.snapshot().tick > before + 5)
		expect(connection.state().state).toBe('connected')
		connection.dispose()
		session.dispose()
	})

	it('is turned away from a game that is over, and says it is lost', async () => {
		const url = await serve({ ai: [ENEMY], abandonAfter: 0 })
		const lobby = createLobby({ settingsStore: memoryStore() })
		const session: RemoteSession = await lobby.join({ url, rules: fixtureGame() })
		const ui = createUi()
		const client = {
			session,
			ui,
			log: { info: () => {}, warn: () => {}, debug: () => {} },
			onStop: () => () => {},
			menu: { leave: () => true }
		} as ConnectionHost
		createConnection(client, (dropped) => lobby.reconnect(dropped), { waits: [0.05, 0.05, 0.05], wait: (s) => wait(s * 1000) })
		;(session as unknown as { transport: { close(): void } }).transport.close()
		// everyone gone: the game ends at once, and the server goes back to its lobby
		await until(() => server!.phase === 'lobby')
		await until(() => ui.connection().state === 'lost')
		expect(ui.connection()).toEqual({ state: 'lost', reason: 'the game you were in is over' })
		// and no seat was taken in the new lobby
		expect(server!.seats.some((seat) => seat.connected)).toBe(false)
		await expect(lobby.reconnect(session)).rejects.toBeInstanceOf(SessionRefused)
	})
})
