import type { Ratings } from './ratings'
import { type LobbyPlayerMessage, type LobbyServerMessage, readPlayerMessage } from '../session/wire'
import { delayed } from '../session/delay'
import type { GameListing } from '#engine/session/protocol'
import type { Logger } from '#engine/log'
import type { NavigationBuilds } from '#engine/navigation/builds'
import { nodeNavigationBuilder } from './navigation'
import { type ServerLog, serverLogger } from './log'
import type { PlayerId } from '#engine/entity'
import type { RejectedKind } from '#engine/errors'
import type { GameResult, ServerHooks, ServerSeat } from '#engine/game'
import { isFiniteNumber, PROTOCOL_VERSION } from '#engine/session/protocol'
import type { SessionHost, Transport } from '#engine/session/remote'
import type { World } from '#engine/world'
import { engineMessage, type Message } from '#engine/messages'
import { type Door, Doorman, type Join } from './doorman'
import type { Seat } from './seat'
import { Lobby } from './lobby'
import { Match } from './match'
import type { GameMode } from './mode'
import { answerOps, type ServerHttpOptions, type ServerMetrics } from './ops'
import { sameSecret } from './secret'
import { type Connection, type ConnectionSource, startSocketServer } from './websocket'

/*
 * A game server: a lobby, then a game, then its result, and the lobby again. Players connect over WebSockets and
 * join (`join`); they take the mode's seats in order, or the seat they had when they come back with its token. Once
 * every seat for a player is taken (or a seated player says `start`), the world is made, the computer takes the seats
 * it was given and those left empty, and everyone gets the game as a `SessionHost` sends it. Those who come after
 * the seats are taken watch, from the first player's side. In the lobby a player moves to another free seat (`sit`),
 * changes their name (`name`) and says they are ready (`ready`): once every player seated is, the game starts
 */

/**
 * What a `GameServer` is made with: the mode it runs, the port, which seats the computer plays and the limits and hooks of the server
 *
 * @beta
 */
export interface GameServerOptions {
	/** The game the server runs: its rules, its seats and how the world of each game is made */
	mode: GameMode
	/** Port to listen on: 0 for any free one */
	port: number
	/** Seats the computer plays, whoever joins */
	ai?: PlayerId[]
	/**
	 * Where ratings are kept (`Ratings`, `createRatings`): the players' shown in the lobby and the list of games, and
	 * moved by every game that ends. A player is who brings the same key (`join`'s `who`), or the `seat` hook's `id`
	 */
	ratings?: Ratings
	/**
	 * The game's settings it starts with (`ServerHooks.settings`), in place of their defaults: the map a room was made
	 * for. Only those the game offers, with a value it offers
	 */
	settings?: Record<string, string>
	/** Starts once every seat for a player is taken, without anyone saying so. Yes when left out */
	autoStart?: boolean
	/** What `admin` messages must carry: no admin without */
	adminKey?: string
	/** Where results are kept as files, when the game has no `saveResult` of its own. Kept nowhere without */
	resultsDir?: string
	/** Commands a second a connection may send, and how many at once: what is over the limit is dropped, and answered refused. 30 and 60 */
	rate?: { perSecond: number; burst: number }
	/**
	 * Messages a second a connection may send besides its commands (`rate`), and how many at once: what is over is
	 * dropped, unanswered. A player's screen says it got what it was sent `sendRate` times a second, pings every two
	 * seconds and asks for the ground a part at a time. 100 and 200 when left out
	 *
	 * @beta
	 */
	messageRate?: { perSecond: number; burst: number }
	/**
	 * The lobby's messages a second a connection may send, and how many at once: a join, a seat, a name, a setting,
	 * ready, start, an admin's word. Each is told to everyone (and an admin's key tried): what is over is dropped. 4 and
	 * 20 when left out
	 *
	 * @beta
	 */
	lobbyRate?: { perSecond: number; burst: number }
	/** How many times a second the server sends a player's screen what happened; see `messageRate` for the limit this implies */
	sendRate?: number
	/** Whether the seated players may use the debug tools (`debug.*` commands): for a game to try things out in. No when left out */
	debug?: boolean
	/** Whether to compress what goes to players whose browsers can take it (`permessage-deflate`). Yes when left out */
	compress?: boolean
	/**
	 * Whether those who come once the seats are taken, or who ask to, may watch: they see everything, the whole map
	 * without fog and every player's resources, so a player who could watch on the side would know all the other
	 * side does. No when left out. `{ key }` lets in who brings the key (`join`'s `key`); a function decides for each
	 * who asks
	 */
	watch?: boolean | { key: string } | ((request: WatchRequest) => boolean)
	/**
	 * Seconds who watches a game being played sees it behind (`delayed`): so that a watcher cannot tell a side where the
	 * other is now. None when left out
	 */
	watchDelay?: number
	/**
	 * Who sits where, decided for each who joins: for a login, a matchmaker's ticket, a seat a lobby gave, a name
	 * checked. It gets who asks (`SeatRequest`: their address, name, the ticket they brought and the seats free) and
	 * answers a seat, the name to use and who they are, or a refusal with a reason; it may be asynchronous, to ask a
	 * login service. Without, the first free seat, by the name sent. One who comes back with their seat's token takes it
	 * again without being asked about. Watching is still `watch`'s
	 */
	seat?: (request: SeatRequest) => SeatAnswer | Promise<SeatAnswer>
	/**
	 * What becomes of a player whose client sends what an honest one never does (`commandRejected`: a command not what
	 * it says it is, another player's unit, a unit there never was): each is counted by seat and said in the log, and
	 * this decides, from who it is, why and how many: `ignore`, `warn` (said in the log as a warning), `kick` (let go,
	 * their token and id no good any more) or `end` (the game ends, with no winner). Without, a warning each time, and a
	 * kick once there are `cheating.kickAfter` within `cheating.seconds`
	 */
	onCheat?: (report: CheatReport) => CheatAnswer | void
	/** How many refusals in how many seconds the server kicks after when there is no `onCheat`, and `CheatReport.recent` counts over. 20 in 10 */
	cheating?: { kickAfter?: number; seconds?: number }
	/** Seconds between two lines of where the host's time goes, while a game runs: none without */
	stats?: number
	/**
	 * Whether the navigations of its worlds are built in a worker thread (S37), so that a world being made does not
	 * hold up the ticks of the games already running: yes when left out, where the engine is built (in this
	 * repository, which runs it as it is written, they are built on the server's thread). Handed to the mode's worlds
	 * (`GameMode.makeWorld`'s `context.navigation`): a mode of its own passes it on
	 */
	navigationWorker?: boolean
	/**
	 * Seconds a game goes on once every player has left it, for one of them to come back with their token: then it ends,
	 * with no winner, and the server goes back to its lobby. 60 when left out; 0 ends it at once, `Infinity` never. A game
	 * may end itself sooner or later its own way (`ServerHooks.onPlayerLeave`, `world.winner`)
	 */
	abandonAfter?: number
	/** Seconds of the game a player may go without saying it got what it was sent, before it is let go (`SessionHostOptions.dropSilentAfter`) */
	dropSilentAfter?: number
	/** Bytes of what is kept for each player to make a delta against, at most (`SessionHostOptions.keptBytes`): 8 MB when left out */
	keptBytes?: number
	/** Seconds a connection may say nothing, pings unanswered, before it is closed (`SocketServerOptions.idleTimeout`) */
	idleTimeout?: number
	/** Bytes waiting to go out to a connection, at most, before it is closed (`SocketServerOptions.maxBuffered`) */
	maxBuffered?: number
	/**
	 * Connections open at once, at most (`SocketServerOptions.maxConnections`): one more is turned away before it is a
	 * WebSocket. 1024 when left out
	 *
	 * @beta
	 */
	maxConnections?: number
	/**
	 * Seconds a connection has to join (`join`) before it is closed: one that never does is told nothing of the lobby
	 * meanwhile, and would be kept for good, as a browser answers the pings that let go of those gone (RV38). 10 when
	 * left out; `Infinity` waits for ever
	 *
	 * @beta
	 */
	joinWithin?: number
	/**
	 * Where the server says what it does (seats, games, slow ticks, what went wrong), and its games with it: a logger
	 * (`Logger`), whose entries say what they are about by name, or a function that takes each as a line of text.
	 * Warnings and errors go to the root logger when left out
	 */
	log?: ServerLog
	/**
	 * The addresses on its HTTP server besides the sockets: one that says whether it is well (`/health`) and one with
	 * its numbers (`/metrics`), each to move or leave out, and a key the numbers take. See `ServerHttpOptions`
	 */
	http?: ServerHttpOptions
}

/**
 * Who asks to watch a game (`GameServerOptions.watch`)
 *
 * @beta
 */
export interface WatchRequest {
	/** The address they connect from */
	address: string
	/** The name they gave */
	name?: string
	/** The key they brought */
	key?: string
	/** Whether a seat is held from the same address: a player who would watch their own game from the side */
	seated: boolean
	/** The server's phase when the request came: lobby, game or ended */
	phase: GameServer['phase']
}

/**
 * A player whose client sent what an honest one never does (`GameServerOptions.onCheat`)
 *
 * @beta
 */
export interface CheatReport {
	/** The seat of the player who sent it */
	seat: ServerSeat
	/** The address they connect from */
	address?: string
	/** Why it was turned away (`commandRejected`'s kind), in words (its reason), and the command's type when it is known */
	kind: RejectedKind
	/** Why it was turned away, in words */
	reason: string
	/** The type of the command that was turned away, when it is known */
	type?: string
	/** How many there were within `cheating.seconds`, this one with them, and in the whole game */
	recent: number
	/** How many there were in the whole game */
	total: number
}

/**
 * What the server does about it (`GameServerOptions.onCheat`): nothing, a warning in the log, let them go, or end the game
 *
 * @beta
 */
export type CheatAnswer = 'ignore' | 'warn' | 'kick' | 'end'

/**
 * Who asks for a seat (`GameServerOptions.seat`)
 *
 * @beta
 */
export interface SeatRequest {
	/** The address they connect from */
	address: string
	/** The name they gave */
	name?: string
	/** What they brought to be let in by (`join`'s `ticket`): a login's token, a matchmaker's ticket. Checked by the game, never by the server */
	ticket?: string
	/** The seats nobody holds now, in the mode's order: none once a game is on, where only coming back is left */
	free: ServerSeat[]
	/** The server's phase when the seat was asked for: lobby, game or ended */
	phase: GameServer['phase']
}

/**
 * Where who asked sits (`GameServerOptions.seat`): a seat by its player (the first free one when left out), the name to
 * use there (theirs, or the seat's, when left out), and who they are (`id`): one who comes again as the same id gets the
 * seat they hold, from another page or after a drop, and the connection there before is let go. A seat another holds is
 * refused. `{ refuse }` sends them away with the reason, which they are told
 *
 * @beta
 */
export type SeatAnswer =
	| {
			player?: PlayerId
			name?: string
			id?: string
			/**
			 * Who to rate them as (`ratings`): a login's account. The key they brought (`join`'s `who`) when left out, and
			 * `id` without one; a matchmaker's ticket, a new id every game, is no one to rate
			 */
			rate?: string
	  }
	| { refuse: string }

/** A connection, and what it gives the game to talk through */
interface Client {
	connection: Connection
	/** The end the game's host holds: what comes in that is not the server's goes to it */
	relay: Transport
	toGame: (text: string) => void
	fromGameClosed: () => void
	seat?: Seat
	watching: boolean
	/** Asked about, by the `seat` hook: a second join waits for nothing and is dropped */
	joining?: boolean
	/** Joined, and answered: seated, watching, or told every seat is taken. Only those are told of the lobby */
	joined?: boolean
	/** The key the page joined with (`join`'s `who`): what keeps one voted out of the lobby out */
	who?: string
	/** The name it joined by: what one who watches is called in their lines */
	name?: string
	/** What closes it if it has not joined in time (`joinWithin`) */
	deadline?: ReturnType<typeof setTimeout>
	/** The rate limits: of its commands (`rate`), of its other messages (`messageRate`), of the lobby's (`lobbyRate`) */
	commands: Bucket
	messages: Bucket
	lobby: Bucket
}

/** The messages of the lobby: each told to everyone, or a key tried (`lobbyRate`) */
const LOBBY_MESSAGES = new Set<unknown>(['join', 'sit', 'ready', 'resume', 'name', 'start', 'setting', 'seatSetting', 'admin', 'lobbyChat', 'kick'])

/** How long a line said in the lobby may be */
const LOBBY_LINE = 200

/** A token bucket: so many at once, filled again at so many a second */
class Bucket {
	private tokens: number
	private toppedUp = performance.now()

	constructor(private readonly rate: { perSecond: number; burst: number }) {
		this.tokens = rate.burst
	}

	/** Whether one more goes now: taken from the bucket, when it does */
	take(): boolean {
		const now = performance.now()
		this.tokens = Math.min(this.rate.burst, this.tokens + ((now - this.toppedUp) / 1000) * this.rate.perSecond)
		this.toppedUp = now
		if (this.tokens < 1) return false
		this.tokens--
		return true
	}
}

/**
 * A server of a game: its connections, who joins and where they go (`Doorman`), its lobby (`Lobby`: the seats, the
 * settings, when a game starts) and its game while one is on (`Match`)
 *
 * @beta
 */
export class GameServer {
	/** Where the server is: `lobby` before the game, `game` while it is on, `ended` once it is over */
	phase: 'lobby' | 'game' | 'ended' = 'lobby'
	private readonly clients = new Set<Client>()
	/** The keys of those the lobby voted out (`kick`): kept out until the server starts afresh (`reset`) */
	private readonly kickedOut = new Set<string>()
	/** Where each who joins goes */
	private readonly doorman: Doorman = new Doorman(this)
	/** The seats, the settings, and when a game starts */
	private readonly lobby: Lobby
	/** The game on, or the one that ended while its players are still on its screen */
	private match?: Match

	private constructor(
		private readonly source: ConnectionSource,
		/** What the server was made with */
		readonly options: GameServerOptions,
		logger: Logger,
		/** Who builds the navigations of its worlds: its worker thread (`navigationWorker`), or the world's own way */
		private readonly navigation?: NavigationBuilds
	) {
		const server = this
		this.logger = logger
		this.lobby = new Lobby({
			options,
			logger,
			get phase() {
				return server.phase
			},
			tellAll: (message) => this.tellAll(message),
			startGame: () => void this.startGame()
		})
		source.onConnection((connection) => this.accept(connection))
	}

	/** Starts a server, and resolves once it listens */
	static async start(options: GameServerOptions): Promise<GameServer> {
		const logger = serverLogger(options.log)
		const builder = options.navigationWorker !== false ? nodeNavigationBuilder() : undefined
		let server: GameServer | undefined
		const socket = await startSocketServer({
			port: options.port,
			compress: options.compress,
			idleTimeout: options.idleTimeout,
			maxBuffered: options.maxBuffered,
			maxConnections: options.maxConnections,
			log: logger,
			// its health and its numbers, on the same port as its sockets
			onRequest: (request, response) => {
				const answered =
					server &&
					answerOps(
						request,
						response,
						options.http,
						() => ({ draining: server!.draining, rooms: new Map([['', server!.metrics()]]) }),
						() => ({ games: [server!.listing('')] }),
						{ ratings: options.ratings, modes: [options.mode.id] }
					)
				if (answered) return
				response.writeHead(426, { 'content-type': 'text/plain' })
				response.end('A game server: connect with a WebSocket\n')
			}
		})
		server = new GameServer(socket, options, logger, builder && { builder })
		return server.begin()
	}

	/**
	 * A server whose connections come from elsewhere (`ConnectionSource`): a room of `GameRooms`, those a port it shares
	 * hands it. Closing it closes those, and leaves where they come from to whoever owns it
	 */
	static async attach(source: ConnectionSource, options: Omit<GameServerOptions, 'port'>): Promise<GameServer> {
		return new GameServer(source, { ...options, port: source.port }, serverLogger(options.log)).begin()
	}

	/** Says it is there, and starts a game at once where the computer has every seat */
	private async begin(): Promise<GameServer> {
		const { options, source } = this
		this.log(`${options.mode.name} (${options.mode.rules.id}) on port ${source.port}, ${this.seats.length} seats`)
		// the computer in every seat: nobody to wait for (a game to watch, or to measure)
		if ((options.autoStart ?? true) && this.seats.every((seat) => seat.ai)) await this.startGame()
		return this
	}

	/**
	 * Its seats, in the mode's order: the server's own (its doorman's), a seat of a player is `publicSeat`'s
	 *
	 * @internal
	 */
	get seats(): Seat[] {
		return this.lobby.seats
	}

	/** The game's settings (`ServerHooks.settings`), as chosen in the lobby */
	get settings(): Record<string, string> {
		return this.lobby.settings
	}

	/** The world of the game on, or of the one that ended while its players are still on its screen */
	get world(): World | undefined {
		return this.match?.world
	}

	/** What sends the game to its players, while there is one */
	get host(): SessionHost | undefined {
		return this.match?.host
	}

	/** Who paused the game: an admin, or a player (with a pause of theirs, for so long at most). Nobody while it runs */
	get pausedBy(): PlayerId | 'admin' | undefined {
		return this.match?.pausedBy
	}

	/** When it started, for its uptime */
	private readonly startedAt = performance.now()
	/** Games played to their end */
	private played = 0
	/** What the hosts of the games before this one counted: the numbers go on from there */
	private readonly past = { ticks: 0, tickTime: 0, sends: 0, sendTime: 0 }
	/** It takes no new games: it is stopping once the running one is over (`close({ drain })`) */
	draining = false
	/** Tells a stop that waits that the running game is over */
	private drained?: () => void

	/** What a list of games says of it (`GET /games`, `GameListing`), as the room it is reached at */
	listing(room: string): GameListing {
		const { mode } = this.options
		const rating = this.lobby.rating()
		return {
			room,
			game: mode.rules.id,
			mode: mode.name,
			phase: this.phase,
			players: this.seats.filter((seat) => !seat.ai && seat.connected).length,
			free: this.seats.filter((seat) => !seat.ai && seat.isFree).length,
			computer: this.seats.filter((seat) => seat.ai).length,
			watchers: this.watching,
			settings: { ...this.settings },
			draining: this.draining,
			...(rating !== undefined && { rating })
		}
	}

	/** How many are connected to it, playing or watching: none, for a room that may be closed */
	get connections(): number {
		return this.clients.size
	}

	/** How many watch */
	private get watching(): number {
		return [...this.clients].filter((client) => client.watching).length
	}

	/** Its numbers now: what `/metrics` says (see `ServerMetrics`) */
	metrics(): ServerMetrics {
		const totals = this.host?.totals
		return {
			phase: this.phase,
			draining: this.draining,
			uptime: (performance.now() - this.startedAt) / 1000,
			games: { running: this.phase === 'game' ? 1 : 0, played: this.played },
			players: this.seats.filter((seat) => seat.connected).length,
			watching: this.watching,
			connections: this.clients.size,
			ticks: this.past.ticks + (totals?.ticks ?? 0),
			tickSeconds: (this.past.tickTime + (totals?.tickTime ?? 0)) / 1000,
			lastTickSeconds: (totals?.lastTick ?? 0) / 1000,
			sends: this.past.sends + (totals?.sends ?? 0),
			sendSeconds: (this.past.sendTime + (totals?.sendTime ?? 0)) / 1000,
			bytesSent: this.bytesSent
		}
	}

	/** The game let go of, what its host counted kept for the numbers */
	private dropMatch(options?: { closeTransports: boolean }): void {
		const { match } = this
		if (!match) return
		const { host } = match
		match.stop()
		this.past.ticks += host.totals.ticks
		this.past.tickTime += host.totals.tickTime
		this.past.sends += host.totals.sends
		this.past.sendTime += host.totals.sendTime
		host.dispose(options)
		this.match = undefined
	}

	/** The port the server listens on, the real one where 0 was asked for */
	get port(): number {
		return this.source.port
	}

	/** Bytes sent to those connected now, as they went over the wire: compressed, where they are */
	get bytesSent(): number {
		let total = 0
		for (const client of this.clients) total += client.connection.bytesSent
		return total
	}

	/** What the server and its games say: see `GameServerOptions.log` */
	readonly logger: Logger

	private log(line: string, fields?: Record<string, unknown>): void {
		this.logger.info('server', line, fields)
	}

	private accept(connection: Connection): void {
		const { options } = this
		const client: Client = {
			connection,
			watching: false,
			commands: new Bucket(options.rate ?? { perSecond: 30, burst: 60 }),
			messages: new Bucket(options.messageRate ?? { perSecond: 100, burst: 200 }),
			lobby: new Bucket(options.lobbyRate ?? { perSecond: 4, burst: 20 }),
			toGame: () => {},
			fromGameClosed: () => {},
			relay: undefined as unknown as Transport
		}
		client.relay = {
			send: (message) => connection.send(message),
			onMessage: (handler) => (client.toGame = handler),
			onClose: (handler) => (client.fromGameClosed = handler),
			close: () => connection.close()
		}
		this.clients.add(client)
		connection.onMessage((text) => this.receive(client, text))
		connection.onClose(() => this.leave(client))
		// one that never joins is let go: nothing else would (RV38)
		const within = options.joinWithin ?? 10
		if (Number.isFinite(within)) {
			client.deadline = setTimeout(
				() => {
					if (client.joined || client.joining || !this.clients.has(client)) return
					this.log('a connection that did not join in time was closed', { address: connection.address })
					connection.close()
				},
				Math.max(0, within) * 1000
			)
			client.deadline.unref?.()
		}
	}

	private tell(client: Client, message: LobbyServerMessage): void {
		client.connection.send(JSON.stringify(message))
	}

	/** Tells everyone who joined: never a connection that has not (RV38) */
	private tellAll(message: LobbyServerMessage): void {
		for (const client of this.clients) if (client.joined) this.tell(client, message)
	}

	private receive(client: Client, text: string): void {
		// one that has left says nothing more
		if (!this.clients.has(client)) return
		// anyone can connect and send anything: each field is checked before it is used, and what is not right is dropped
		const message = readPlayerMessage(text)
		const { seat } = client
		// every message through a limit: a seated player's commands through theirs (`allow`, which answers each it
		// drops), everything else through the connection's, and the lobby's, told to everyone, through one of its own (RV37)
		if (!(message?.type === 'command' && seat && this.phase === 'game') && !client.messages.take()) return
		if (!message) return
		if (LOBBY_MESSAGES.has(message.type) && !client.lobby.take()) return
		switch (message.type) {
			case 'join':
				return this.join(client, {
					type: 'join',
					name: typeof message.name === 'string' ? message.name : undefined,
					token: typeof message.token === 'string' ? message.token : undefined,
					ticket: typeof message.ticket === 'string' ? message.ticket : undefined,
					watch: message.watch === true,
					key: typeof message.key === 'string' ? message.key : undefined,
					// who they are to the ratings: a key of their own, of a sensible length
					who: typeof message.who === 'string' && message.who.length <= 128 ? message.who : undefined,
					back: message.back === true,
					protocol: isFiniteNumber(message.protocol) ? message.protocol : undefined
				})
			case 'sit':
				if (typeof message.player === 'number') this.move(client, message.player)
				return
			case 'ready':
				if (seat && typeof message.ready === 'boolean') this.lobby.ready(seat, message.ready)
				return
			case 'resume':
				// a pause a player asked for, which any seated player may end; an admin's is the admin's
				if (seat && this.phase === 'game' && this.pausedBy !== undefined && this.pausedBy !== 'admin') this.pause(false)
				return
			case 'name':
				if (seat && typeof message.name === 'string') this.lobby.rename(seat, message.name)
				return
			case 'start':
				if (seat && this.phase === 'lobby') void this.startGame()
				return
			case 'setting': {
				const { name, value } = message
				if (seat && typeof name === 'string' && typeof value === 'string') this.lobby.set(name, value)
				return
			}
			case 'seatSetting': {
				const { player, name, value } = message
				if (seat && typeof name === 'string' && typeof value === 'string' && typeof player === 'number') this.lobby.setSeat(seat, player, name, value)
				return
			}
			case 'lobbyChat': {
				// before the game, from who joined: the game has a chat of its own
				const text = typeof message.text === 'string' ? message.text.trim().slice(0, LOBBY_LINE) : ''
				if (!client.joined || this.phase !== 'lobby' || !text) return
				return this.tellAll({ type: 'lobbyChat', ...(seat && { player: seat.player }), name: seat?.name ?? 'A watcher', text })
			}
			case 'kick': {
				if (!seat || typeof message.player !== 'number') return
				const out = this.lobby.voteKick(seat, message.player)
				if (!out) return
				// kept out of this lobby by the key their page keeps (`join`'s `who`), until the server starts afresh
				const theirs = [...this.clients].find((each) => each.seat === out)
				if (theirs?.who) this.kickedOut.add(theirs.who)
				return this.kick(out.player, 'let go by a vote of the lobby')
			}
			case 'admin': {
				const { key, action } = message
				if (typeof key !== 'string' || (action !== 'pause' && action !== 'resume' && action !== 'stop')) return
				return this.admin(client, { type: 'admin', key, action })
			}
			default:
				// the game's: acknowledgements, and commands within the limit
				client.toGame(text)
		}
	}

	/** Whether a command of this client's goes in: a bucket that fills at the rate allowed. Why not, when it does not */
	private allow(client: Client): true | Message {
		return client.commands.take() || engineMessage('tooManyCommands')
	}

	private join(client: Client, message: Join): void {
		if (client.seat || client.watching || client.joining) return
		client.who = message.who
		client.name = message.name?.trim().slice(0, 24) || undefined
		if (message.who && this.kickedOut.has(message.who)) return this.enter(client, message, { to: 'refuse', reason: 'let go by a vote of the lobby' })
		const wrong = this.doorman.wrongWire(message)
		if (wrong) {
			this.log(`${message.name ?? 'someone'} was refused: protocol ${message.protocol}, this server's is ${PROTOCOL_VERSION}`, {
				name: message.name,
				protocol: message.protocol
			})
			return this.enter(client, message, { to: 'refuse', reason: wrong })
		}
		// a player of the game that ended, again: the lobby, with those still there in their seats ("Again")
		if (this.phase === 'ended' && !message.back && message.token && this.seats.some((each) => each.token === message.token)) {
			this.backToLobby(message.token)
		}
		const door = this.doorman.place(message, client.connection.address)
		if (!(door instanceof Promise)) return this.enter(client, message, door)
		// the game is asked: checked again once it has answered, as who asked may be gone or seated meanwhile
		client.joining = true
		void door.then((placed) => {
			client.joining = false
			if (this.clients.has(client) && !client.seat && !client.watching) this.enter(client, message, placed)
		})
	}

	/** Takes who joined where the doorman said: a seat, watching, told every seat is taken, or away with why */
	private enter(client: Client, message: Join, door: Door): void {
		if (door.to !== 'refuse') {
			client.joined = true
			clearTimeout(client.deadline)
		}
		switch (door.to) {
			case 'seat':
				if ('id' in door) door.seat.id = door.id
				if ('rated' in door) door.seat.rated = door.rated
				return this.sit(client, door.seat, door.name, door.named)
			case 'watch':
				return this.watch(client)
			case 'full':
				return this.tell(client, { type: 'full' })
			case 'refuse':
				this.log(`${message.name ?? 'someone'} was refused: ${door.reason}`, { name: message.name, reason: door.reason })
				this.tell(client, { type: 'refused', reason: door.reason })
				return client.connection.close()
		}
	}

	/** A seated player moves to another seat, free, in the lobby */
	private move(client: Client, player: PlayerId): void {
		if (!client.seat) return
		const to = this.lobby.move(client.seat, player)
		if (!to) return
		client.seat = to
		this.tell(client, { type: 'seated', player: to.player, token: to.token! })
	}

	/** Seats a client, and lets go whoever had the seat before: a player back from another page. A name the game gave goes in any phase */
	private sit(client: Client, seat: Seat, name: string | undefined, named = false): void {
		const token = seat.take(client.connection, this.phase === 'lobby' || named ? name : undefined)
		client.seat = seat
		this.tell(client, { type: 'seated', player: seat.player, token })
		this.log(`${seat.name} took seat ${seat.player}`, { name: seat.name, player: seat.player })
		this.hooks.onPlayerJoin?.(this.publicSeat(seat), this.world)
		if (this.phase === 'lobby') return this.lobby.seated()
		// back in a game: everything they may know, then what changes
		this.match?.keep()
		this.seatInGame(client, seat)
	}

	/** The game's hooks */
	private get hooks(): ServerHooks {
		return this.options.mode.rules.server ?? {}
	}

	/**
	 * Who comes once the seats are taken watches, when the server lets them (`watch`): everything, the whole map without fog, every player's resources. From
	 * the side of the world's neutral player, so that nobody's units are theirs; from the first seat's, in a world without one
	 */
	private watch(client: Client): void {
		client.watching = true
		const { world, host } = this
		if (this.phase === 'lobby' || !host || !world) {
			this.tell(client, { type: 'watching', player: this.seats[0].player })
			return this.lobby.broadcast()
		}
		const side = [...world.players.values()].find((player) => player.neutral)?.id ?? this.seats[0].player
		this.tell(client, { type: 'watching', player: side })
		const delay = this.options.watchDelay ?? 0
		host.connect(side, delay > 0 ? delayed(client.relay, delay) : client.relay, { readOnly: true, observer: true, name: client.name })
		// a host with nobody to send to stops: it goes on for who comes to watch
		if (!host.running && this.phase === 'game') host.start()
	}

	private seatInGame(client: Client, seat: Seat): void {
		const { host } = this
		if (!host) return
		if (this.options.debug) this.world?.debugPlayers.add(seat.player)
		host.connect(seat.player, client.relay, { allow: () => this.allow(client) })
		if (!host.running && this.phase === 'game') host.start()
	}

	private leave(client: Client): void {
		if (!this.clients.delete(client)) return
		clearTimeout(client.deadline)
		client.fromGameClosed()
		const { seat } = client
		if (!seat || seat.connection !== client.connection) return
		seat.drop()
		this.log(`${seat.name} left seat ${seat.player}`, { name: seat.name, player: seat.player })
		this.hooks.onPlayerLeave?.(this.publicSeat(seat), this.world)
		const anyone = this.seats.some((each) => each.connected)
		if (this.phase === 'lobby') this.lobby.left(seat)
		else if (this.phase === 'ended' && !anyone) this.reset()
		else if (this.phase === 'game' && !anyone) this.match?.abandon()
	}

	/**
	 * A seat as everyone is told it (the lobby, the hooks)
	 *
	 * @internal
	 */
	publicSeat(seat: Seat): ServerSeat {
		return this.lobby.publicSeat(seat)
	}

	/** Makes the world, seats everyone at it, and runs it */
	async startGame(): Promise<void> {
		// a server that is stopping starts nothing more
		if (this.phase !== 'lobby' || this.draining) return
		this.phase = 'game'
		this.lobby.again = false
		const server = this
		const match = await Match.make(
			{
				options: this.options,
				logger: this.logger,
				seats: this.seats,
				navigation: this.navigation,
				fill: () => this.lobby.fill(),
				get watching() {
					return server.watching
				},
				publicSeat: (seat) => this.publicSeat(seat),
				tellAll: (message) => this.tellAll(message),
				kick: (player, reason) => this.kick(player, reason),
				end: () => void this.endGame()
			},
			this.settings
		)
		this.match = match
		this.lobby.broadcast()
		for (const client of this.clients) {
			if (client.seat) this.seatInGame(client, client.seat)
			else if (client.watching) this.watch(client)
		}
		match.run()
	}

	/** Lets a player go for good: told why, their connection closed, and their token and id no good any more */
	kick(player: PlayerId, reason: string): void {
		const held = this.lobby.seat(player)
		if (!held) return
		const client = [...this.clients].find((each) => each.seat === held)
		held.revoke()
		this.log(`${held.name} was let go from seat ${held.player}: ${reason}`, { name: held.name, player: held.player, reason })
		if (!client) return
		this.tell(client, { type: 'refused', reason })
		client.connection.close()
	}

	/** The game is over: the result told to everyone and kept. The game goes on being shown until everyone has left */
	async endGame(): Promise<GameResult | undefined> {
		const { match } = this
		if (!match || this.phase !== 'game') return undefined
		this.phase = 'ended'
		this.played++
		const result = await match.end()
		if (!this.seats.some((seat) => seat.connected)) this.reset()
		this.drained?.()
		return result
	}

	/**
	 * Back to the lobby after a game, with who is still there in their seats: a player of it who joins again ("Again",
	 * with their seat's token) takes theirs, the seats of those gone are free
	 */
	private backToLobby(keepToken: string): void {
		// the players' connections stay: the lobby is theirs now
		this.dropMatch({ closeTransports: false })
		for (const client of this.clients) {
			client.toGame = () => {}
			client.fromGameClosed = () => {}
		}
		this.phase = 'lobby'
		this.lobby.backFromGame(keepToken)
		this.log('back to the lobby, for another game')
		this.lobby.broadcast()
	}

	/** Back to the lobby, for a new game: the old one gone, every seat free */
	private reset(): void {
		this.dropMatch()
		this.phase = 'lobby'
		this.lobby.reset()
		this.kickedOut.clear()
		this.log('back to the lobby')
	}

	private admin(client: Client, message: Extract<LobbyPlayerMessage, { type: 'admin' }>): void {
		if (!this.options.adminKey || !sameSecret(message.key, this.options.adminKey))
			return this.tell(client, { type: 'refused', reason: 'not an admin' })
		if (message.action === 'stop') {
			void this.endGame()
			return
		}
		this.pause(message.action === 'pause')
	}

	/**
	 * Pauses the game for everyone, or lets it go on. A player's pause (`by`, from the `pause` command) ends by itself
	 * after its seconds, or when a seated player says `resume`; an admin's, when the admin says so
	 */
	pause(paused: boolean, by?: { player: PlayerId; seconds: number }): void {
		this.match?.pause(paused, by)
	}

	/**
	 * Stops the server: every connection closed. With `drain`, it first takes no new games (its health says so, for a
	 * load balancer to send nobody new) and waits for the running one to end, up to so many seconds: then it is ended
	 * (no winner, the players told the server stopped) and the server closes
	 */
	async close(options: { drain?: number } = {}): Promise<void> {
		if (options.drain && !this.draining) {
			this.draining = true
			this.log(`stopping: no new games, ${this.phase === 'game' ? `the running one has ${options.drain} s to end` : 'none running'}`)
			if (this.phase === 'game') {
				let limit: ReturnType<typeof setTimeout> | undefined
				const over = await new Promise<boolean>((resolve) => {
					this.drained = () => resolve(true)
					limit = setTimeout(() => resolve(false), options.drain! * 1000)
				})
				clearTimeout(limit)
				this.drained = undefined
				if (!over) {
					if (this.match) this.match.failed = 'The server stopped'
					await this.endGame()
				}
			}
		}
		this.dropMatch()
		await this.source.close()
	}
}
