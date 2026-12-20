import { browserSettings, readSettings, type SettingsStore } from '#client/client/settings'
import { type Accessor, createSignal } from 'solid-js'
import type { GameKindListing, GameListing } from '@v12-engine/engine'

/**
 * The games of a server, as its list says them (`GET /games`): read, read again every few seconds while shown, and
 * one joined or watched. What the Find a game screen shows (`findGameScene`)
 *
 * @beta
 */
export interface GameListController {
	/** The server's games, as last read */
	readonly games: Accessor<GameListing[]>
	/** What went wrong last, in words: the server is not there. Empty when nothing did */
	readonly said: Accessor<string>
	/** Whether the server takes no new games: stopping */
	readonly draining: Accessor<boolean>
	/** The kinds of game the server lets players make (a "New game"), with the settings each offers: none for most */
	readonly kinds: Accessor<GameKindListing[]>
	/**
	 * Makes a game of a kind the server offers, with settings (the map), and takes a seat at it: its room's name, or
	 * nothing when the server said no (`said` says why)
	 */
	make(kind: string, settings?: Record<string, string>): Promise<string | undefined>
	/** The server, at the address its sockets are: `ws://host:8787` */
	readonly server: string
	/** Reads the list again */
	refresh(): Promise<void>
	/** Reads it again every `seconds` until `stop` (also called by the screen as it goes) */
	start(seconds?: number): void
	/** Stops reading the list every few seconds */
	stop(): void
	/** The address of a game, to connect to: the server's, and its room */
	address(game: GameListing): string
	/**
	 * Waits to be matched with other players for a kind of game (one the server matches for, `GameKindListing.queue`),
	 * and takes a seat at the game made for them once it is: by the ticket the server gives
	 */
	queue(kind: string, name?: string): void
	/** Stops waiting */
	leaveQueue(): void
	/** What is being waited for: the kind, how many wait of how many it takes. None while not waiting */
	readonly waiting: Accessor<{ kind: string; waiting: number; needed: number } | undefined>
	/** Takes a seat at a game, or watches it */
	join(game: GameListing): void
	/** Opens a game to watch rather than play: connects to it and gives the game with no seat */
	watch(game: GameListing): void
	/**
	 * The best of a mode where the server keeps ratings (`GET /ratings`): the top ten, and this browser's player's own
	 * place where they played it. Undefined until read, and where the server keeps none @beta
	 */
	readonly ratings: Accessor<RatingsListing | undefined>
	/** Reads the best again, of a mode (the server's first when left out) @beta */
	refreshRatings(mode?: string): Promise<void>
}

/**
 * The address of a server's list of games, from the address of its sockets: `ws://host:8787` is `http://host:8787/games`
 *
 * @internal
 */
export const gamesAddress = (server: string): string => `${server.replace(/^ws(s?):/, 'http$1:').replace(/\/+$/, '')}/games`

/**
 * What the list waits in a queue by: a browser's WebSocket, or what a test gives
 *
 * @beta
 */
export interface QueueSocket {
	/** The socket's state as WebSocket numbers it (1 is open); undefined for a stand-in with none */
	readyState?: number
	/** Sends text to the server, such as a request to join the queue */
	send(text: string): void
	/** Closes the socket */
	close(): void
	/** Calls the listener once the socket is open; absent on a stand-in that is open already */
	addEventListener?(event: 'open', listener: () => void): void
	/** Called with each message the server sends; its `data` is the text */
	onmessage: ((event: { data: unknown }) => void) | null
	/** Called when the socket is closed */
	onclose?: (() => void) | null
}

/**
 * A server's games (see `GameListController`). `server` is where its sockets are (`ws://host:8787`); `play` opens a
 * game: its address, and whether to watch it
 *
 * @beta
 */
export function createGameList(options: {
	server: string
	play: (game: { url: string; watch: boolean; listing?: GameListing; ticket?: string }) => void
	/** How it connects to the server's queue: a browser's WebSocket when left out */
	socket?: (url: string) => QueueSocket
	/** Where this browser's player's key is kept (`playerKey`), for their own place in the best: the browser's settings when left out */
	settingsStore?: SettingsStore
}): GameListController {
	const [ratings, setRatings] = createSignal<RatingsListing | undefined>(undefined)
	const refreshRatings = async (mode?: string) => {
		try {
			const kept = await readSettings(options.settingsStore ?? browserSettings())
			const key = typeof kept?.playerKey === 'string' ? kept.playerKey : undefined
			const query = new URLSearchParams({ n: '10', ...(mode && { mode }), ...(key && { player: await ratedIdOf(key) }) })
			const response = await fetch(`${ratingsAddress(server)}?${query}`, { cache: 'no-store' })
			// a server that keeps none has no address for it: no list, nothing said
			if (!response.ok) return
			setRatings((await response.json()) as RatingsListing)
		} catch {
			// no list where it cannot be read
		}
	}
	const [games, setGames] = createSignal<GameListing[]>([])
	const [said, setSaid] = createSignal('')
	const [draining, setDraining] = createSignal(false)
	const [kinds, setKinds] = createSignal<GameKindListing[]>([])
	const [waiting, setWaiting] = createSignal<{ kind: string; waiting: number; needed: number } | undefined>(undefined)
	let queued: QueueSocket | undefined
	const leaveQueue = () => {
		queued?.close()
		queued = undefined
		setWaiting(undefined)
	}
	const queue = (kind: string, name?: string) => {
		leaveQueue()
		const path = kinds().find((each) => each.id === kind)?.queue ?? 'queue'
		const socket = (options.socket ?? ((url: string) => new WebSocket(url) as unknown as QueueSocket))(`${server}/${path}`)
		queued = socket
		setWaiting({ kind, waiting: 0, needed: 0 })
		const first = JSON.stringify({ type: 'queue', kind, ...(name && { name }) })
		// what is sent once it is open
		if (socket.readyState === 0) socket.addEventListener?.('open', () => socket.send(first))
		else socket.send(first)
		// the server gone, or the network: no longer waiting, and said so
		socket.onclose = () => {
			if (queued !== socket) return
			queued = undefined
			setWaiting(undefined)
			setSaid(`Lost the queue at ${server}: try again`)
		}
		socket.onmessage = (event) => {
			const message = JSON.parse(String(event.data)) as {
				type: string
				waiting?: number
				needed?: number
				room?: string
				ticket?: string
				reason?: string
			}
			if (message.type === 'queued') setWaiting({ kind, waiting: message.waiting ?? 0, needed: message.needed ?? 0 })
			else if (message.type === 'matched' && message.room) {
				leaveQueue()
				options.play({ url: `${server}/${message.room}`, watch: false, ticket: message.ticket })
			} else if (message.type === 'refused') {
				leaveQueue()
				setSaid(message.reason ?? 'the server would not match you')
			}
		}
	}
	let timer: ReturnType<typeof setInterval> | undefined
	const server = options.server.replace(/\/+$/, '')
	const address = (game: GameListing) => (game.room ? `${server}/${game.room}` : server)
	const refresh = async () => {
		try {
			const response = await fetch(gamesAddress(server), { cache: 'no-store' })
			if (!response.ok) throw new Error(`the server answered ${response.status}`)
			const read = (await response.json()) as { draining?: boolean; games?: GameListing[]; kinds?: GameKindListing[] }
			setGames(Array.isArray(read.games) ? read.games : [])
			setKinds(Array.isArray(read.kinds) ? read.kinds : [])
			setDraining(read.draining === true)
			setSaid('')
		} catch (error) {
			setSaid(`No list of games at ${server}: ${error instanceof Error ? error.message : String(error)}`)
		}
	}
	const make = async (kind: string, settings: Record<string, string> = {}) => {
		try {
			const response = await fetch(gamesAddress(server), {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ kind, settings })
			})
			const made = (await response.json()) as { room?: string; refused?: string }
			if (!made.room) {
				setSaid(made.refused ?? `the server answered ${response.status}`)
				return undefined
			}
			setSaid('')
			await refresh()
			const listing = games().find((game) => game.room === made.room)
			options.play({ url: `${server}/${made.room}`, watch: false, listing: listing! })
			return made.room
		} catch (error) {
			setSaid(`No game made at ${server}: ${error instanceof Error ? error.message : String(error)}`)
			return undefined
		}
	}
	return {
		games,
		said,
		draining,
		kinds,
		make,
		queue,
		leaveQueue,
		waiting,
		server,
		refresh,
		start(seconds = 3) {
			this.stop()
			void refresh()
			timer = setInterval(() => void refresh(), seconds * 1000)
		},
		stop() {
			if (timer) clearInterval(timer)
			timer = undefined
			leaveQueue()
		},
		address,
		join: (game) => options.play({ url: address(game), watch: false, listing: game }),
		watch: (game) => options.play({ url: address(game), watch: true, listing: game }),
		ratings,
		refreshRatings
	}
}

/**
 * The best of a mode, as a server lists them (`GET /ratings`): each with its place, rating, games and wins, and this
 * player's own where they played it
 *
 * @beta
 */
export interface RatingsListing {
	mode: string
	modes: string[]
	top: { id: string; place: number; name: string; rating: number; games: number; wins: number }[]
	player?: { id: string; place: number; name: string; rating: number; games: number; wins: number }
}

/** The address of a server's best, from its game's address */
export const ratingsAddress = (server: string): string => `${server.replace(/^ws(s?):/, 'http$1:').replace(/\/+$/, '')}/ratings`

/** The id a server rates a key by (the engine's `ratedId`, in a page): the first 16 hex of its SHA-256 */
async function ratedIdOf(key: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
	return [...new Uint8Array(digest)]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('')
		.slice(0, 16)
}
