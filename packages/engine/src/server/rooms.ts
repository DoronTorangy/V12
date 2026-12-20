import type { GameKindListing, GameListing } from '#engine/session/protocol'
import { GameServer, type GameServerOptions } from './gameServer'
import type { Logger } from '#engine/log'
import { type ServerLog, serverLogger } from './log'
import { answerOps, type ServerHttpOptions, type ServerMetrics } from './ops'
import { type Connection, type ConnectionSource, type SocketServer, startSocketServer } from './websocket'

/**
 * A room's game server: all of `GameServerOptions` but what the port they share says once for all
 *
 * @beta
 */
export type RoomOptions = Omit<GameServerOptions, 'port' | 'compress' | 'idleTimeout' | 'maxBuffered' | 'maxConnections' | 'http' | 'log'>

/**
 * A kind of game a player may make a room of (features-plan H2): what a "New game" makes (`POST /games`), with the
 * settings asked for (the map) where the game offers them
 *
 * @beta
 */
export interface RoomKind {
	/** What a list calls it */
	name: string
	/**
	 * The room it makes: the same options for each, or a function that makes a room's options each time one is made,
	 * with the settings asked for (a random map for each: `generatedMode`). A kind of a function is listed and matched
	 * by a room it makes once, at first
	 */
	room: RoomOptions | ((settings: Record<string, string>) => RoomOptions)
}

/**
 * What `GameRooms` is started with: the shared port, the rooms, the kinds players may make and matchmaking
 *
 * @beta
 */
export interface GameRoomsOptions {
	/** The port they share: 8787 when left out, 0 for any free one */
	port?: number
	/**
	 * The rooms, by name: each a game server of its own (a lobby and its games), reached at its name
	 * (`ws://host:8787/arena`). A name is letters, digits, `-` and `_`. They are there for as long as the process is
	 */
	rooms: Record<string, RoomOptions>
	/**
	 * What players may make rooms of, by id (`POST /games` with `{ kind, settings }`, a "New game"): each room made is
	 * named after its kind and closed once nobody has been in it for `emptyFor`. None when left out
	 */
	kinds?: Record<string, RoomKind>
	/** How many rooms players may have made at once, those matchmaking made with them: 16 when left out */
	maxMade?: number
	/** Seconds a made room may stay empty before it is closed: 60 when left out. A room nobody came to counts from when it was made */
	emptyFor?: number
	/**
	 * Matchmaking (features-plan H3): players wait in a queue for a kind (`kinds`), at the address `queue`
	 * (`ws://host:8787/queue`, `{ type: 'queue', kind, name }`); once as many wait as its seats for players, it makes a
	 * room of the kind, which lets in only them, and hands each a ticket to it (`{ type: 'matched', room, ticket }`). On
	 * where there are kinds, unless `false`; `path` for another address
	 */
	matchmaking?: boolean | { path?: string }
	/** Whether to compress what goes over connections whose other end can take it; as `SocketServerOptions.compress` */
	compress?: boolean
	/** Seconds a connection may be silent before it is closed; as `SocketServerOptions.idleTimeout` */
	idleTimeout?: number
	/** Bytes that may wait unsent on a connection before it is closed; as `SocketServerOptions.maxBuffered` */
	maxBuffered?: number
	/**
	 * Connections open at once to all the rooms and the queue, at most (`SocketServerOptions.maxConnections`). 1024 when
	 * left out
	 *
	 * @beta
	 */
	maxConnections?: number
	/**
	 * Seconds a connection to the queue has to say what it waits for (`queue`) before it is closed. 10 when left out;
	 * a room's own connections have their room's (`GameServerOptions.joinWithin`)
	 *
	 * @beta
	 */
	joinWithin?: number
	/** Where they all say what they do, each line with its room */
	log?: ServerLog
	/** The health and numbers addresses, for all of them: the numbers of each by its room */
	http?: ServerHttpOptions
	/** Where ratings are kept, for every room's players (`GameServerOptions.ratings`), where a room says none of its own */
	ratings?: GameServerOptions['ratings']
}

/** What a room is reached at: the first part of the address a connection asked for */
const roomOf = (url: string) => new URL(url, 'ws://server').pathname.split('/')[1] ?? ''

/** A name for a room: letters, digits, `-` and `_` */
const isRoomName = (name: string) => /^[\w-]+$/.test(name)

/** What an address that asked for games too often is told */
const TOO_OFTEN = 'too many games asked for: wait a minute'

/** The most a body of a request to make a room may be: a kind and a few settings */
const MAX_BODY = 4096

/**
 * Where a room's game server gets its connections (`ConnectionSource`): those the shared port hands it for the room's
 * name. Its server is told of a connection closing after the room has let go of it, and its `close` closes those in
 * the room, never the port
 */
class RoomConnections implements ConnectionSource {
	private handler: (connection: Connection) => void = () => {}
	private readonly open = new Set<Connection>()

	constructor(readonly port: number) {}

	onConnection(handler: (connection: Connection) => void): void {
		this.handler = handler
	}

	/** A connection to the room, handed to its server */
	hand(connection: Connection): void {
		// what the room's server is told of its closing, after the room has let go of it
		let closed = () => {}
		const theirs: Connection = {
			get url() {
				return connection.url
			},
			get address() {
				return connection.address
			},
			get bytesSent() {
				return connection.bytesSent
			},
			get compressed() {
				return connection.compressed
			},
			send: (message) => connection.send(message),
			onMessage: (next) => connection.onMessage(next),
			onClose: (next) => void (closed = next),
			close: () => connection.close()
		}
		this.open.add(theirs)
		connection.onClose(() => {
			this.open.delete(theirs)
			closed()
		})
		this.handler(theirs)
	}

	async close(): Promise<void> {
		for (const connection of [...this.open]) connection.close()
	}
}

/**
 * Many games in a process (S58): game servers that share a port, each a room reached at its name, as a server of its
 * own would be at its port. One process, one thread: each room's games step in turn, so the rooms of a process are as
 * many as its ticks have time for (`/metrics` says how long they take). A connection to a room there is not is told so
 * and closed. Rooms are added in code (`add`), or made by players of the kinds it offers (`kinds`, `POST /games`) and
 * closed once empty
 *
 * @public
 */
export class GameRooms {
	private readonly servers = new Map<string, GameServer>()
	/** Where each room's connections come from, by its name */
	private readonly doors = new Map<string, RoomConnections>()
	/** The rooms players made, and since when each has been empty (nobody connected): what closes them */
	private readonly made = new Map<string, { kind: string; emptySince: number; joined: boolean; matched: boolean }>()
	/** When each address last asked for rooms (`POST /games`): a few a minute each */
	private readonly askedBy = new Map<string, number[]>()
	private sweeper?: ReturnType<typeof setInterval>
	private nextMade = 1
	/** Who waits to be matched, by kind, in the order they came */
	private readonly queues = new Map<string, { connection: Connection; name?: string }[]>()

	private constructor(
		private readonly socket: SocketServer,
		private readonly options: GameRoomsOptions,
		private readonly logger: Logger
	) {}

	/** The rooms there are now, by name */
	get rooms(): ReadonlyMap<string, GameServer> {
		return this.servers
	}

	/** Starts the rooms, and resolves once they listen */
	static async start(options: GameRoomsOptions): Promise<GameRooms> {
		for (const name of Object.keys(options.rooms)) {
			if (!isRoomName(name)) throw new Error(`GameRooms: "${name}" is no name for a room: letters, digits, - and _`)
		}
		const logger = serverLogger(options.log)
		let rooms: GameRooms | undefined
		const socket = await startSocketServer({
			port: options.port ?? 8787,
			compress: options.compress,
			idleTimeout: options.idleTimeout,
			maxBuffered: options.maxBuffered,
			maxConnections: options.maxConnections,
			log: logger,
			onRequest: (request, response) => {
				if (!rooms) return
				if (rooms.answerMake(request, response)) return
				const answered = answerOps(
					request,
					response,
					options.http,
					() => ({ draining: rooms!.draining, rooms: rooms!.metrics() }),
					() => ({ games: rooms!.listing(), kinds: rooms!.kinds() }),
					{ ratings: options.ratings, modes: rooms.modes() }
				)
				if (answered) return
				response.writeHead(426, { 'content-type': 'text/plain' })
				response.end(`Game rooms: connect with a WebSocket to one of ${[...rooms.servers.keys()].join(', ')}\n`)
			}
		})
		rooms = new GameRooms(socket, options, logger)
		socket.onConnection((connection) => rooms!.connect(connection))
		try {
			for (const [name, room] of Object.entries(options.rooms)) await rooms.add(name, room)
		} catch (error) {
			await rooms.close()
			throw error
		}
		// the rooms players made, closed once empty a while
		if (options.kinds && Object.keys(options.kinds).length) rooms.sweeper = setInterval(() => void rooms!.sweep(), 1000)
		return rooms
	}

	/** A kind it offers, by id: its own, never what every object has (`constructor`), whatever a page sends */
	private kind(id: string): RoomKind | undefined {
		const { kinds } = this.options
		return kinds && Object.hasOwn(kinds, id) ? kinds[id] : undefined
	}

	/** The address of the queue, or none where there is no matchmaking */
	private get queuePath(): string | undefined {
		const { matchmaking, kinds } = this.options
		if (matchmaking === false || !kinds || !Object.keys(kinds).length) return undefined
		return (typeof matchmaking === 'object' && matchmaking.path) || 'queue'
	}

	/** A connection to a room: handed to its game server, or told there is no such room. The queue's, to the queue */
	private connect(connection: Connection): void {
		const name = roomOf(connection.url)
		if (name === this.queuePath) return this.waitInQueue(connection)
		const door = this.doors.get(name)
		if (!door) {
			connection.send(JSON.stringify({ type: 'refused', reason: `there is no room "${name}"` }))
			return connection.close()
		}
		door.hand(connection)
	}

	/** Opens a room at a name, as `rooms` does: in code, while the rooms run */
	async add(name: string, room: RoomOptions): Promise<GameServer> {
		if (!isRoomName(name)) throw new Error(`GameRooms: "${name}" is no name for a room: letters, digits, - and _`)
		if (this.servers.has(name)) throw new Error(`GameRooms: there is a room "${name}" already`)
		// what comes to its name
		const door = new RoomConnections(this.socket.port)
		this.doors.set(name, door)
		const server = await GameServer.attach(door, {
			...room,
			ratings: room.ratings ?? this.options.ratings,
			log: this.logger.child({ context: () => ({ fields: { room: name } }) })
		})
		this.servers.set(name, server)
		return server
	}

	/** Closes a room and lets go of its name: those in it are let go */
	async remove(name: string): Promise<void> {
		const server = this.servers.get(name)
		if (!server) return
		this.servers.delete(name)
		this.made.delete(name)
		await server.close()
		this.doors.delete(name)
	}

	/**
	 * Makes a room of a kind it offers (`kinds`), with the settings asked for: what `POST /games` does. Its name is the
	 * kind's and a number. Refused (with why) for a kind it does not offer, too many made, or while it stops
	 */
	async make(kind: string, settings: Record<string, string> = {}, seat?: RoomOptions['seat']): Promise<{ room: string } | { refused: string }> {
		const offered = this.kind(kind)
		if (!offered) return { refused: `there is no kind of game "${kind}"` }
		if (this.draining) return { refused: 'the server is stopping: it takes no new games' }
		// what matchmaking makes counts as well: waiting in the queue is no way past how many there may be (RV38)
		if (this.made.size >= (this.options.maxMade ?? 16)) return { refused: 'there are as many games as there may be: join one' }
		let name = `${kind}-${this.nextMade++}`
		while (this.servers.has(name)) name = `${kind}-${this.nextMade++}`
		this.made.set(name, { kind, emptySince: Date.now(), joined: false, matched: !!seat })
		try {
			const room = typeof offered.room === 'function' ? offered.room(settings) : offered.room
			await this.add(name, { ...room, settings: { ...room.settings, ...settings }, ...(seat && { seat }) })
		} catch (error) {
			this.made.delete(name)
			throw error
		}
		this.logger.info('server', `made the room ${name} (${offered.name})`)
		return { room: name }
	}

	/** A room a kind makes, as its listing and matchmaking read it: the one it makes, or one it made once (a kind of a function) */
	private readonly samples = new Map<string, RoomOptions>()
	private sampleOf(kind: string): RoomOptions {
		const { room } = this.kind(kind)!
		if (typeof room !== 'function') return room
		let sample = this.samples.get(kind)
		if (!sample) this.samples.set(kind, (sample = room({})))
		return sample
	}

	/** How many of a kind's seats are for players: those the computer does not play */
	private seatsFor(kind: string): number {
		const room = this.sampleOf(kind)
		return room.mode.seats.filter((seat) => !room.ai?.includes(seat.player)).length
	}

	/** A connection to the queue: it says the kind it waits for, is told how many wait, and its ticket once matched */
	private waitInQueue(connection: Connection): void {
		let waitingFor: string | undefined
		const leave = () => {
			if (!waitingFor) return
			const queue = this.queues.get(waitingFor) ?? []
			const at = queue.findIndex((each) => each.connection === connection)
			if (at >= 0) queue.splice(at, 1)
			this.tellQueue(waitingFor)
			waitingFor = undefined
		}
		// one that never says what it waits for is let go (RV38)
		const within = this.options.joinWithin ?? 10
		const deadline = Number.isFinite(within) ? setTimeout(() => !waitingFor && connection.close(), Math.max(0, within) * 1000) : undefined
		deadline?.unref?.()
		connection.onClose(() => {
			clearTimeout(deadline)
			leave()
		})
		connection.onMessage((text) => {
			let message: { type?: unknown; kind?: unknown; name?: unknown }
			try {
				message = JSON.parse(text)
			} catch {
				return
			}
			if (message.type === 'leave') return leave()
			if (message.type !== 'queue') return
			const kind = String(message.kind ?? '')
			if (!this.kind(kind)) return connection.send(JSON.stringify({ type: 'refused', reason: `there is no kind of game "${kind}"` }))
			// waiting to be matched asks for a game as making one does, from the same few an address has (RV38)
			if (this.askedTooOften(connection.address)) return connection.send(JSON.stringify({ type: 'refused', reason: TOO_OFTEN }))
			clearTimeout(deadline)
			leave()
			waitingFor = kind
			const queue = this.queues.get(kind) ?? []
			this.queues.set(kind, queue)
			queue.push({ connection, ...(typeof message.name === 'string' && { name: message.name.slice(0, 24) }) })
			// whatever goes wrong making the room is told to who waits, and never stops the process
			this.match(kind).catch((error: unknown) => this.logger.error('server', 'matchmaking failed', { error: String(error) }))
		})
	}

	/**
	 * Whether an address has asked for games too often to ask again now: a few a minute each, made (`POST /games`) or
	 * waited for in the queue, so that nobody fills every place there is by asking over and over. Counted when it has not
	 */
	private askedTooOften(address: string): boolean {
		const now = Date.now()
		const recent = (this.askedBy.get(address) ?? []).filter((at) => now - at < 60_000)
		if (recent.length >= 3) return true
		recent.push(now)
		this.askedBy.set(address, recent)
		if (this.askedBy.size > 1024) for (const [each, times] of this.askedBy) if (times.every((at) => now - at >= 60_000)) this.askedBy.delete(each)
		return false
	}

	/** Tells everyone waiting for a kind how many wait, of how many it takes */
	private tellQueue(kind: string): void {
		const queue = this.queues.get(kind) ?? []
		const needed = this.seatsFor(kind)
		for (const each of queue) each.connection.send(JSON.stringify({ type: 'queued', kind, waiting: queue.length, needed }))
	}

	/** As many wait for a kind as its seats: a room of it for them, which lets in only them, and a ticket each */
	private async match(kind: string): Promise<void> {
		const queue = this.queues.get(kind)!
		const needed = this.seatsFor(kind)
		if (queue.length < needed) return this.tellQueue(kind)
		const players = queue.splice(0, needed)
		const room = this.sampleOf(kind)
		const seats = room.mode.seats.filter((seat) => !room.ai?.includes(seat.player))
		// a ticket each, for the seat it is to: nobody else gets in
		const tickets = new Map<string, { player: number; name?: string }>(
			players.map((player, i) => [crypto.randomUUID(), { player: seats[i].player, name: player.name }])
		)
		const made = await this.make(kind, {}, (request) => {
			const ticket = request.ticket ? tickets.get(request.ticket) : undefined
			return ticket ? { player: ticket.player, name: ticket.name, id: request.ticket } : { refuse: 'this game is for the players matched to it' }
		}).catch((error: unknown) => ({ refused: error instanceof Error ? error.message : String(error) }))
		const given = [...tickets.keys()]
		players.forEach(({ connection }, i) =>
			connection.send(
				JSON.stringify('room' in made ? { type: 'matched', kind, room: made.room, ticket: given[i] } : { type: 'refused', reason: made.refused })
			)
		)
		this.tellQueue(kind)
	}

	/** Closes the rooms players made that have been empty long enough */
	private async sweep(): Promise<void> {
		const now = Date.now()
		const emptyFor = (this.options.emptyFor ?? 60) * 1000
		for (const [name, made] of [...this.made]) {
			const server = this.servers.get(name)
			if (!server) continue
			if (server.connections > 0) {
				made.emptySince = now
				made.joined = true
				continue
			}
			// nobody ever came: sooner. A game on: not before those who dropped out may come back to it
			const wait = !made.joined
				? Math.min(emptyFor, 20_000)
				: server.phase === 'game'
					? Math.max(emptyFor, (server.options.abandonAfter ?? 60) * 1000)
					: emptyFor
			if (now - made.emptySince >= wait) await this.remove(name)
		}
	}

	/** `POST /games`: a room made of a kind it offers, `{ kind, settings }`, answered with its name. And what a page asks first */
	private answerMake(request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse): boolean {
		const list = this.options.http?.games ?? '/games'
		const { pathname } = new URL(request.url ?? '/', 'http://server')
		if (!list || pathname !== list || (request.method !== 'POST' && request.method !== 'OPTIONS')) return false
		const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' }
		if (request.method === 'OPTIONS') {
			response.writeHead(204, cors)
			response.end()
			return true
		}
		const answer = (status: number, body: unknown) => {
			response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors })
			response.end(JSON.stringify(body))
		}
		if (this.askedTooOften(request.socket.remoteAddress ?? '')) {
			answer(429, { refused: TOO_OFTEN })
			return true
		}
		let body = ''
		request.on('data', (chunk: Buffer) => {
			body += chunk.toString()
			if (body.length > MAX_BODY) request.destroy()
		})
		request.on('end', () => {
			let asked: { kind?: unknown; settings?: unknown }
			try {
				asked = JSON.parse(body || '{}')
			} catch {
				return answer(400, { refused: 'what was asked is not JSON' })
			}
			const settings =
				asked.settings && typeof asked.settings === 'object'
					? Object.fromEntries(Object.entries(asked.settings as Record<string, unknown>).filter(([, value]) => typeof value === 'string'))
					: {}
			void this.make(String(asked.kind ?? ''), settings as Record<string, string>).then(
				(made) => answer('room' in made ? 201 : 409, made),
				(error: unknown) => answer(500, { refused: error instanceof Error ? error.message : String(error) })
			)
		})
		return true
	}

	/** The port they share */
	get port(): number {
		return this.socket.port
	}

	/** Whether they take no new games: stopping */
	get draining(): boolean {
		return [...this.servers.values()].some((room) => room.draining)
	}

	/** The modes the rooms play, each once, in their order: what the ratings are kept by (`/ratings`) */
	modes(): string[] {
		return [...new Set([...this.servers.values()].map((room) => room.options.mode.id))]
	}

	/** Every room's game, as a list of games says it (`GET /games`) */
	listing(): GameListing[] {
		return [...this.servers].map(([name, room]) => room.listing(name))
	}

	/** The kinds of game players may make a room of (`kinds`), by id, with their names and the settings they offer */
	kinds(): GameKindListing[] {
		const queue = this.queuePath
		return Object.entries(this.options.kinds ?? {}).map(([id, kind]) => ({
			id,
			name: kind.name,
			settings: { ...this.sampleOf(id).mode.rules.server?.settings },
			...(queue && { queue, waiting: this.queues.get(id)?.length ?? 0, needed: this.seatsFor(id) })
		}))
	}

	/** The numbers of each room, by its name */
	metrics(): Map<string, ServerMetrics> {
		return new Map([...this.servers].map(([name, room]) => [name, room.metrics()]))
	}

	/** Stops every room (see `GameServer.close`: with `drain`, each waits for its game, all at once), then the port */
	async close(options: { drain?: number } = {}): Promise<void> {
		if (this.sweeper) clearInterval(this.sweeper)
		for (const queue of this.queues.values()) for (const { connection } of queue) connection.close()
		this.queues.clear()
		await Promise.all([...this.servers.values()].map((room) => room.close(options)))
		await this.socket.close()
	}
}
