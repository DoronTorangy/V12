/**
 * What players say to each other (rts-features F2, F3): pings on the map, and chat. Commands like any other, told to
 * whom they are for by the sessions, and limited in how often
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { connect, createWorld, defineHook, LocalSession, loopback, SessionHost, type SessionEvent, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()

const ALLY = 3

/** A player, an ally of theirs and an enemy */
function world(): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: fixture,
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** What a seat was told of a kind, since it last asked */
const told = (session: LocalSession, type: SessionEvent['type']) =>
	session.update(1 / 30).flatMap((snapshot) => snapshot.events.filter((event) => event.type === type))

describe('pings', () => {
	it('are told to the side and to who watches, not to the enemy', async () => {
		const game = await world()
		const [me, ally, enemy, watcher] = [PLAYER, ALLY, ENEMY]
			.map((player) => new LocalSession(game, player))
			.concat(new LocalSession(game, ENEMY, { observer: true }))
		me.send({ type: 'ping', point: { x: 10, z: 12 }, kind: 'danger' })
		const expected = { type: 'ping', player: PLAYER, x: 10, z: 12, kind: 'danger', to: 'allies' }
		expect(told(me, 'ping')).toEqual([expected])
		expect(told(ally, 'ping')).toEqual([expected])
		expect(told(enemy, 'ping')).toEqual([])
		expect(told(watcher, 'ping')).toEqual([expected])
	})

	it('go to everyone when sent to all, the enemy too; to nobody for an audience that is none', async () => {
		const game = await world()
		const [me, ally, enemy] = [PLAYER, ALLY, ENEMY].map((player) => new LocalSession(game, player))
		me.send({ type: 'ping', point: { x: 10, z: 12 }, kind: 'look', to: 'all' })
		const expected = { type: 'ping', player: PLAYER, x: 10, z: 12, kind: 'look', to: 'all' }
		expect(told(ally, 'ping')).toEqual([expected])
		expect(told(enemy, 'ping')).toEqual([expected])
		me.send({ type: 'ping', point: { x: 10, z: 12 }, kind: 'look', to: 'enemies' })
		expect(told(me, 'ping')).toEqual([expected])
	})

	it('are heard by the rules, which may keep one to the side (`beforeTalk`)', async () => {
		const game = await world()
		game.hooks.add(
			defineHook({ hook: 'beforeTalk', id: 'test.quiet', run: (_world, event) => void (event.kind === 'ping' && (event.to = 'allies')) })
		)
		const [me, enemy] = [PLAYER, ENEMY].map((player) => new LocalSession(game, player))
		me.send({ type: 'ping', point: { x: 1, z: 1 }, kind: 'look', to: 'all' })
		expect(told(enemy, 'ping')).toEqual([])
		expect(told(me, 'ping')).toMatchObject([{ to: 'allies' }])
	})

	it('are a few in a while at most, and of the kinds there are', async () => {
		const game = await world()
		const me = new LocalSession(game, PLAYER)
		const messages: string[] = []
		game.events.on(messageSent, ({ message }) => messages.push(message.key))
		for (let i = 0; i < 6; i++) me.send({ type: 'ping', point: { x: 10, z: 10 } })
		me.send({ type: 'ping', point: { x: 10, z: 10 }, kind: 'dance' })
		expect(told(me, 'ping')).toHaveLength(4)
		expect(messages).toContain('tooManyPings')
		run(game, 5)
		told(me, 'ping')
		me.send({ type: 'ping', point: { x: 10, z: 10 } })
		expect(told(me, 'ping')).toHaveLength(1)
	})
})

describe('chat', () => {
	it('goes to the side, or to everyone, and to who watches either way', async () => {
		const game = await world()
		const [me, ally, enemy] = [PLAYER, ALLY, ENEMY].map((player) => new LocalSession(game, player))
		const watcher = new LocalSession(game, ENEMY, { observer: true })
		me.send({ type: 'chat', text: '  push   mid ' })
		const line = { type: 'chat', player: PLAYER, text: 'push mid', to: 'allies' }
		expect(told(ally, 'chat')).toEqual([line])
		expect(told(enemy, 'chat')).toEqual([])
		expect(told(watcher, 'chat')).toEqual([line])
		me.send({ type: 'chat', text: 'gg', to: 'all' })
		expect(told(enemy, 'chat')).toEqual([{ type: 'chat', player: PLAYER, text: 'gg', to: 'all' }])
		expect(told(me, 'chat')).toHaveLength(2)
	})

	it('is never empty, nor long, nor too much at once', async () => {
		const game = await world()
		const me = new LocalSession(game, PLAYER)
		me.send({ type: 'chat', text: '   ' })
		me.send({ type: 'chat', text: 'x'.repeat(190) })
		me.send({ type: 'chat', text: 'hi', to: 'enemies' })
		const said = told(me, 'chat') as { text: string }[]
		expect(said.map((line) => line.text.length)).toEqual([160])
		for (let i = 0; i < 8; i++) me.send({ type: 'chat', text: `line ${i}` })
		expect(told(me, 'chat')).toHaveLength(4)
	})
})

describe('who watches a game on a host (RV86)', () => {
	it('says lines and pings to who watches alone, by their name, and a player says none to them', async () => {
		const game = await world()
		const host = new SessionHost(game)
		const seat = (player: number, options: { readOnly?: boolean; observer?: boolean; name?: string } = {}) => {
			const [client, server] = loopback()
			host.connect(player, server, options)
			return connect(client, { rules: fixture })
		}
		const me = await seat(PLAYER)
		const ada = await seat(NEUTRAL, { readOnly: true, observer: true, name: 'Ada' })
		const bo = await seat(NEUTRAL, { readOnly: true, observer: true })
		const heard: Record<string, SessionEvent[]> = { me: [], ada: [], bo: [] }
		const turns = async () => {
			for (let i = 0; i < 3; i++) {
				await new Promise((resolve) => setTimeout(resolve, 5))
				host.update(0.1)
				await new Promise((resolve) => setTimeout(resolve, 5))
				for (const [name, session] of [['me', me], ['ada', ada], ['bo', bo]] as const)
					heard[name].push(...session.update(1).flatMap((snapshot) => snapshot.events.filter((event) => event.type === 'chat' || event.type === 'ping')))
			}
		}
		ada.send({ type: 'chat', text: 'west wins this', to: 'all' })
		ada.send({ type: 'ping', point: { x: 10, z: 12 }, kind: 'danger' })
		// a player's line to who watches: theirs alone, not a player's to send
		me.send({ type: 'chat', text: 'psst', to: 'observers' })
		await turns()
		const line = { type: 'chat', player: NEUTRAL, text: 'west wins this', to: 'observers', by: 'Ada' }
		expect(heard.ada.filter((event) => event.type === 'chat')).toEqual([line])
		expect(heard.bo.filter((event) => event.type === 'chat')).toEqual([line])
		expect(heard.bo.filter((event) => event.type === 'ping')).toEqual([{ type: 'ping', player: NEUTRAL, x: 10, z: 12, kind: 'danger', to: 'observers', by: 'Ada' }])
		expect(heard.me).toEqual([])
		// one who watches, unnamed, is a watcher; anything else of theirs goes nowhere
		bo.send({ type: 'chat', text: 'hi' })
		bo.send({ type: 'stop', entities: [] })
		await turns()
		expect(heard.ada.filter((event) => event.type === 'chat').at(-1)).toMatchObject({ text: 'hi', by: 'A watcher' })
		host.dispose()
	})
})
