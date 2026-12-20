/**
 * A connection that drops while the player's side makes the map of the welcome (its ground, its navigation) fails the
 * connect (RV9): before, the close was heard by no one, and the player was shown a game that never moved, as connected
 */
import { connect, loopback, SessionHost, type Transport } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1

/** The player's end of a line to a host, which drops once the welcome is in: at once, or a turn of the page later */
async function line(drop: (close: () => void) => void): Promise<{ host: SessionHost; client: Transport }> {
	const host = new SessionHost(await testWorld(fixtureGame()))
	const [client, server] = loopback()
	host.connect(PLAYER, server)
	return {
		host,
		client: {
			send: (message) => client.send(message),
			onMessage: (handler) =>
				client.onMessage((text) => {
					handler(text)
					if (text.startsWith('{"type":"welcome"')) drop(() => client.close())
				}),
			onClose: (handler) => client.onClose(handler),
			close: () => client.close()
		}
	}
}

describe('a connection dropped as the map is made', () => {
	it('fails the connect, and the session is never made', async () => {
		const { host, client } = await line((close) => close())
		await expect(connect(client, { rules: fixtureGame() })).rejects.toThrow('The host closed the connection while the map was made')
		host.dispose()
	})

	it('is a drop whenever it comes: the connect fails, or the session made is told it is disconnected', async () => {
		const { host, client } = await line((close) => setTimeout(close, 0))
		const heard = await connect(client, { rules: fixtureGame() }).then(
			(session) => new Promise<boolean>((resolve) => setTimeout(() => resolve(session.disconnected), 10)),
			() => true
		)
		expect(heard).toBe(true)
		host.dispose()
	})

	it('makes the session of a connection that stays', async () => {
		const host = new SessionHost(await testWorld(fixtureGame()))
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		expect(session.disconnected).toBe(false)
		session.dispose()
		host.dispose()
	})
})
