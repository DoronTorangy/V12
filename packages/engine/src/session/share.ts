import type { PlayerId } from '#engine/entity'
import type { World } from '#engine/world'
import { SessionHost, type Transport } from './remote'
import { openSocket } from './socket'

/*
 * A game played in the page, watched from others: through a relay (the server's `WatchRelay`), as a page cannot take
 * connections. The page shares its world under a key; the relay tells it of each watcher, and the page's own host
 * seats them at the world as observers, the way a server seats those who watch its games. The world is stepped by the
 * page's game as it always is: the host only sends (`SessionHost.publish`)
 */

/**
 * What a page says to the relay, before it watches; and what a sharing page says all along
 *
 * @internal
 */
export type RelayRequest =
	/** The page plays a game under `key`, and lets others watch it */
	| { type: 'share'; key: string; name: string }
	/** The sharing page's game, for one watcher */
	| { type: 'send'; to: number; text: string }
	/** Watches what is shared under `key`, now or once it is */
	| { type: 'watch'; key: string }

/**
 * What the relay tells pages besides the game itself
 *
 * @beta
 */
export type RelayNotice =
	/** To a sharing page: it shares under `key` now */
	| { type: 'shared'; key: string }
	/** To a sharing page: another page shares under that key already */
	| { type: 'taken'; key: string }
	/** To a sharing page: someone watches, by the id the relay gave them */
	| { type: 'watcher'; id: number }
	/** To a sharing page: what a watcher said (that it got a tick, a ping) */
	| { type: 'from'; watcher: number; text: string }
	/** To a sharing page: a watcher left */
	| { type: 'gone'; watcher: number }
	/** To a watcher: nothing is shared under the key right now. The game comes once it is */
	| { type: 'waiting'; key: string }
	/** To a watcher: the game shared ended. The next one under the key comes when it is shared */
	| { type: 'ended'; key: string }

/**
 * What `shareGame` is given: the relay's address, the key and name of the share and whose side watchers see
 *
 * @beta
 */
export interface ShareOptions {
	/** The relay's address, `ws://host:port` */
	url: string
	/** What watchers ask for: the same for every game of a campaign, so they stay from one mission to the next */
	key: string
	/** What it is, for the relay's log */
	name: string
	/** Whose side watchers see it from: they get that player's lines and cinematics, and see everything besides */
	player: PlayerId
	/** Snapshots a second to each watcher. 20 when left out */
	sendRate?: number
}

/**
 * A game shared for watching (`shareGame`)
 *
 * @beta
 */
export interface SharedGame {
	/** `shared` once the relay has it; `taken` when another page shares under the key; `closed` once it is over */
	readonly state: 'shared' | 'taken' | 'closed'
	/** How many watch it now */
	readonly watchers: number
	/** Told whenever the state or the number of watchers changes */
	onChange(handler: () => void): void
	/** Stops sharing: the watchers are told it ended */
	close(): void
}

/** How often the host looks whether the world went on, a second: it sends at its own rate */
const LOOKS = 30

/**
 * Shares the page's world through a relay, for others to watch. Fails when the relay cannot be reached
 *
 * @beta
 */
export async function shareGame(world: World, options: ShareOptions): Promise<SharedGame> {
	const relay = await openSocket(options.url)
	const host = new SessionHost(world, { sendRate: options.sendRate })
	/** Each watcher's end of the connection, as the host holds it: what the relay brings from them goes to it */
	const ends = new Map<number, { message: (text: string) => void; closed: () => void }>()
	let state: SharedGame['state'] = 'shared'
	let changed: () => void = () => {}
	const ask = (request: RelayRequest) => relay.send(JSON.stringify(request))

	const seat = (id: number) => {
		const end = { message: (_text: string) => {}, closed: () => {} }
		ends.set(id, end)
		const transport: Transport = {
			send: (text) => ask({ type: 'send', to: id, text }),
			onMessage: (handler) => (end.message = handler),
			onClose: (handler) => (end.closed = handler),
			// a watcher leaves by closing their own connection: the relay says so
			close: () => {}
		}
		host.connect(options.player, transport, { readOnly: true, observer: true })
	}

	let last = performance.now()
	const timer = setInterval(() => {
		const now = performance.now()
		host.publish((now - last) / 1000)
		last = now
	}, 1000 / LOOKS)

	/** Over once: closed, or never shared as the key was taken */
	const stop = (next: 'closed' | 'taken' = 'closed') => {
		if (state !== 'shared') return
		clearInterval(timer)
		host.dispose()
		ends.clear()
		state = next
		changed()
	}

	relay.onMessage((text) => {
		const notice = JSON.parse(text) as RelayNotice
		if (notice.type === 'taken') {
			stop('taken')
			relay.close()
		} else if (notice.type === 'watcher') {
			seat(notice.id)
			changed()
		} else if (notice.type === 'from') ends.get(notice.watcher)?.message(notice.text)
		else if (notice.type === 'gone') {
			ends.get(notice.watcher)?.closed()
			ends.delete(notice.watcher)
			changed()
		}
	})
	relay.onClose(() => stop())
	ask({ type: 'share', key: options.key, name: options.name })

	return {
		get state() {
			return state
		},
		get watchers() {
			return ends.size
		},
		onChange(handler) {
			changed = handler
		},
		close() {
			stop()
			relay.close()
		}
	}
}
