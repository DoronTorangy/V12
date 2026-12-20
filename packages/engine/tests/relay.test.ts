/**
 * Games played in a page and watched from others: through the server's relay, the page's own host seats each watcher
 * at its world as an observer, while the page's game steps the world as it always does
 */
import { afterEach, describe, expect, it } from 'vitest'
import { connect, openSocket, type RemoteSession, type SharedGame, shareGame, type World } from '@v12-engine/engine'
import { WatchRelay } from '#engine/server/relay'
import type { Terrain } from '@v12-engine/engine'
import { fixtureGame, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()
const testWorld = (terrain?: Terrain) => worldOf(fixtureGame(), { terrain })

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function until(ready: () => boolean, ms = 5000): Promise<void> {
	const end = Date.now() + ms
	while (!ready()) {
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

let relay: WatchRelay | undefined
const shared: SharedGame[] = []
afterEach(async () => {
	for (const game of shared.splice(0)) game.close()
	await relay?.close()
	relay = undefined
})

/** A world with a unit of the player's and one of the enemy's, far apart */
async function game(): Promise<World> {
	const world = await testWorld()
	world.spawn('soldier', PLAYER, { x: 8, z: 8 })
	world.spawn('soldier', ENEMY, { x: 40, z: 40 })
	return world
}

async function share(world: World, key = 'campaign'): Promise<SharedGame> {
	const game = await shareGame(world, { url: `ws://localhost:${relay!.port}`, key, name: 'A test', player: PLAYER })
	shared.push(game)
	return game
}

/** Someone who watches what is shared under `key`: what the relay told them, and the game once it comes */
async function watcher(key = 'campaign') {
	const transport = await openSocket(`ws://localhost:${relay!.port}`)
	const told: string[] = []
	const session: Promise<RemoteSession> = connect(transport, { rules: fixture, onServer: (message) => void told.push(message.type) })
	session.catch(() => undefined)
	transport.send(JSON.stringify({ type: 'watch', key }))
	return { transport, told, session }
}

/** The page's game going on: the world stepped, as its own session does */
async function play(world: World, seconds: number): Promise<void> {
	const end = Date.now() + seconds * 1000
	while (Date.now() < end) {
		world.step()
		await wait(1000 / world.tickRate)
	}
}

describe('a game shared for watching', () => {
	it('is watched as the page plays it, everything in sight, the commands of the watcher going nowhere', async () => {
		relay = await WatchRelay.start({ port: 0 })
		const world = await game()
		const shown = await share(world)
		const watching = await watcher()
		const session = await watching.session
		expect(session.observer).toBe(true)
		await until(() => shown.watchers === 1)

		const [enemy] = [...world.index.ownedBy(ENEMY)]
		world.issue({ type: 'order', player: ENEMY, entities: [enemy.id], order: { type: 'move', point: { x: 30, z: 40 } } })
		await play(world, 1)
		await until(() => {
			session.update(0.05)
			const seen = session.snapshot().entities.find((entity) => entity.id === enemy.id)
			return !!seen && seen.x < 39
		})
		// the enemy's unit, far from anything of the player's: an observer sees it all the same
		expect(session.snapshot().entities.some((entity) => entity.owner === ENEMY)).toBe(true)

		session.send({ type: 'order', entities: [enemy.id], order: { type: 'stop' } })
		await play(world, 0.3)
		expect(enemy.orders[0]?.type).toBe('move')
	})

	it('lets in who came before it was shared, and tells them when it ends', async () => {
		relay = await WatchRelay.start({ port: 0 })
		const early = await watcher()
		await until(() => early.told.includes('waiting'))
		const world = await game()
		const shown = await share(world)
		await early.session
		expect(shown.watchers).toBe(1)
		shown.close()
		await until(() => early.told.includes('ended'))
		expect(relay.watching('campaign')).toBe(1)
	})

	it('is shared under a key one page at a time', async () => {
		relay = await WatchRelay.start({ port: 0 })
		const first = await share(await game())
		const second = await share(await game())
		await until(() => second.state === 'taken')
		expect(first.state).toBe('shared')
	})

	it('drops messages of any shape, and sends a game only to who watches it (L1)', async () => {
		relay = await WatchRelay.start({ port: 0 })
		const rude = await openSocket(`ws://localhost:${relay.port}`)
		for (const text of ['null', '{"type":"share"}', '{"type":"share","key":"k","name":5}', '{"type":"watch","key":{}}', '[]']) rude.send(text)
		// a page that shares a game of its own tries to send to the watcher of another
		const other = await openSocket(`ws://localhost:${relay.port}`)
		other.send(JSON.stringify({ type: 'share', key: 'other', name: 'Other' }))
		const world = await game()
		await share(world)
		const watching = await watcher()
		await watching.session
		const got: string[] = []
		watching.transport.onMessage((text) => got.push(text))
		await wait(50)
		const id = 1
		other.send(JSON.stringify({ type: 'send', to: id, text: '{"type":"pong","at":-1}' }))
		await wait(100)
		expect(got.some((text) => text.includes('"at":-1'))).toBe(false)
		expect(relay.watching('campaign')).toBe(1)
	})
})
