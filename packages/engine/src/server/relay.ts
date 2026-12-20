import type { Logger } from '#engine/log'
import { type ServerLog, serverLogger } from './log'
import { readMessage } from '#engine/session/protocol'
import type { RelayNotice, RelayRequest } from '#engine/session/share'
import { type Connection, type SocketServer, startSocketServer } from './websocket'

/*
 * A relay for games played in a page and watched from others. A page cannot take connections, so the one that plays
 * shares its game here (`share`, under a key like the campaign's id), and those who watch ask for it by that key
 * (`watch`). The relay only passes text along (`RelayRequest`, `RelayNotice`): the playing page's host makes each
 * watcher's game, as a server does for its observers (`shareGame`), and the relay hands it to the watcher as it came,
 * and the watcher's answers back. A watcher who comes before the game is shared, or stays after it ends (a mission
 * over, the next one loading), waits for it under its key, and is let in again when it is shared anew
 */

interface Share {
	key: string
	name: string
	host: Connection
}

interface Watcher {
	id: number
	connection: Connection
	key: string
}

/**
 * What a `WatchRelay` is started with: the port, compression and the log
 *
 * @beta
 */
export interface RelayOptions {
	/** Port to listen on: 0 for any free one */
	port: number
	/** Whether to compress what goes over connections whose other end can take it (`permessage-deflate`); yes when left out */
	compress?: boolean
	/** Where it says what it does, as `GameServerOptions.log` */
	log?: ServerLog
}

/**
 * A server that relays a game from the one who shares it to the watchers who connect to it
 *
 * @beta
 */
export class WatchRelay {
	private readonly shares = new Map<string, Share>()
	private readonly watchers = new Map<number, Watcher>()
	private next = 1

	/** What the relay says: see `RelayOptions.log` */
	readonly logger: Logger

	private constructor(
		private readonly socket: SocketServer,
		options: RelayOptions
	) {
		this.logger = serverLogger(options.log)
		socket.onConnection((connection) => this.accept(connection))
	}

	/** Starts a relay, and resolves once it listens */
	static async start(options: RelayOptions): Promise<WatchRelay> {
		// a whole map goes through as one message, to each watcher who comes
		const socket = await startSocketServer({ port: options.port, compress: options.compress, maxMessage: 16 * 1024 * 1024 })
		const relay = new WatchRelay(socket, options)
		relay.logger.info('server', `a relay for games watched, on port ${socket.port}`, { port: socket.port })
		return relay
	}

	/** The port the relay listens on, the real one where 0 was asked for */
	get port(): number {
		return this.socket.port
	}

	/** How many watch what is shared under a key */
	watching(key: string): number {
		return [...this.watchers.values()].filter((watcher) => watcher.key === key).length
	}

	private accept(connection: Connection): void {
		let role: { share: Share } | { watcher: Watcher } | undefined
		connection.onMessage((text) => {
			// what a watcher says goes to the game it watches, as it is
			if (role && 'watcher' in role) return this.fromWatcher(role.watcher, text)
			// anyone can connect and send anything: what is not as it should be is dropped
			const message = readMessage(text)
			if (!message) return
			if (!role && message.type === 'share') {
				if (typeof message.key === 'string' && typeof message.name === 'string')
					role = this.share(connection, { type: 'share', key: message.key, name: message.name })
			} else if (!role && message.type === 'watch') {
				if (typeof message.key === 'string') role = { watcher: this.watch(connection, message.key) }
			} else if (role && 'share' in role && message.type === 'send' && typeof message.to === 'number' && typeof message.text === 'string') {
				// only to who watches this share: a game shared under one key says nothing to the watchers of another
				const watcher = this.watchers.get(message.to)
				if (watcher?.key === role.share.key) watcher.connection.send(message.text)
			}
		})
		connection.onClose(() => {
			if (role && 'share' in role) this.unshare(role.share)
			else if (role && 'watcher' in role) this.leave(role.watcher)
		})
	}

	private tell(connection: Connection, notice: RelayNotice): void {
		connection.send(JSON.stringify(notice))
	}

	private share(host: Connection, message: Extract<RelayRequest, { type: 'share' }>): { share: Share } | undefined {
		if (this.shares.has(message.key)) {
			this.tell(host, { type: 'taken', key: message.key })
			return undefined
		}
		const share: Share = { key: message.key, name: message.name.slice(0, 80), host }
		this.shares.set(share.key, share)
		this.tell(host, { type: 'shared', key: share.key })
		this.logger.info('server', `${share.name} is shared under ${share.key}`, { name: share.name })
		// those who waited for it
		for (const watcher of this.watchers.values()) if (watcher.key === share.key) this.tell(host, { type: 'watcher', id: watcher.id })
		return { share }
	}

	private unshare(share: Share): void {
		if (this.shares.get(share.key) !== share) return
		this.shares.delete(share.key)
		this.logger.info('server', `${share.name} is no longer shared`, { name: share.name })
		for (const watcher of this.watchers.values()) if (watcher.key === share.key) this.tell(watcher.connection, { type: 'ended', key: share.key })
	}

	private watch(connection: Connection, key: string): Watcher {
		const watcher: Watcher = { id: this.next++, connection, key }
		this.watchers.set(watcher.id, watcher)
		const share = this.shares.get(key)
		if (share) this.tell(share.host, { type: 'watcher', id: watcher.id })
		else this.tell(connection, { type: 'waiting', key })
		return watcher
	}

	private fromWatcher(watcher: Watcher, text: string): void {
		const share = this.shares.get(watcher.key)
		if (share) this.tell(share.host, { type: 'from', watcher: watcher.id, text })
	}

	private leave(watcher: Watcher): void {
		if (!this.watchers.delete(watcher.id)) return
		const share = this.shares.get(watcher.key)
		if (share) this.tell(share.host, { type: 'gone', watcher: watcher.id })
	}

	/** Stops the relay: every connection closed */
	async close(): Promise<void> {
		await this.socket.close()
	}
}
