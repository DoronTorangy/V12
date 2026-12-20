/**
 * A command let go before it is carried out is answered all the same (RV14): refused, by the number its sender gave
 * it, which a screen waits on. Over a host's limit (`SessionHost.connect`'s `allow`), and past the world's own
 * (`World.commandLimit`)
 */
import { commandHandled, connect, loopback, type Message, type MessageRef, SessionHost } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The answers a player hears to the commands it sends, with a host that lets the first `let` in and refuses the rest with `why` */
async function answers(sent: number, allowed: number, why: boolean | MessageRef): Promise<Map<number, Message | undefined>> {
	const world = await testWorld(fixtureGame())
	const host = new SessionHost(world)
	const [client, server] = loopback()
	let taken = 0
	host.connect(PLAYER, server, { allow: () => (taken++ < allowed ? true : why) })
	const session = await connect(client, { rules: fixtureGame() })
	const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
	for (let i = 0; i < sent; i++) session.send({ type: 'stop', entities: [worker.id] })
	const heard = new Map<number, Message | undefined>()
	for (let i = 0; i < 10 && heard.size < sent; i++) {
		await wait(5)
		host.update(0.1)
		await wait(5)
		for (const snapshot of session.update(0.1)) for (const event of snapshot.events) if (event.type === 'command') heard.set(event.seq, event.refusal)
	}
	session.dispose()
	host.dispose()
	return heard
}

describe('a command let go', () => {
	it('by the host is answered, refused with why', async () => {
		const heard = await answers(4, 2, { key: 'tooManyCommands' })
		expect([...heard.keys()].sort()).toEqual([1, 2, 3, 4])
		expect(heard.get(1)).toBeUndefined()
		expect(heard.get(2)).toBeUndefined()
		expect(heard.get(3)).toEqual({ key: 'tooManyCommands' })
		expect(heard.get(4)).toEqual({ key: 'tooManyCommands' })
	})

	it('by a host that says only no is answered, refused', async () => {
		const heard = await answers(2, 0, false)
		expect(heard.get(1)).toEqual({ key: 'cannotDoThat' })
		expect(heard.get(2)).toEqual({ key: 'cannotDoThat' })
	})

	it('past the world’s own limit is answered at the next tick, refused', async () => {
		const world = await testWorld(fixtureGame())
		world.commandLimit = 2
		const heard: [number, string | undefined][] = []
		world.events.on(commandHandled, ({ seq, refusal }) => heard.push([seq, refusal?.key]))
		const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
		for (let seq = 1; seq <= 4; seq++) world.issue({ type: 'stop', player: PLAYER, entities: [worker.id], seq })
		world.step()
		expect(heard.sort(([a], [b]) => a - b)).toEqual([
			[1, undefined],
			[2, undefined],
			[3, 'tooManyCommands'],
			[4, 'tooManyCommands']
		])
		world.dispose()
	})
})
