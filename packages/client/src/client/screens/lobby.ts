import { type Accessor, batch, createSignal } from 'solid-js'
import {
	connect,
	type Rules,
	type LobbySetting,
	openSocket,
	type PlayerId,
	PROTOCOL_VERSION,
	type RemoteSession,
	type ServerSeat,
	type ServerToPlayer,
	type Transport
} from '@v12-engine/engine'
import { browserSettings, readSettings, type SettingsStore, writeSetting } from '#client/client/settings'
import { type KeptStorage, pageStorage } from '#client/client/storage'

/**
 * Where the lobby is: connecting, seated or not and waiting, watching, the game on, or turned away
 *
 * @beta
 */
export type LobbyState = 'connecting' | 'lobby' | 'watching' | 'playing' | 'refused' | 'failed'

/** A setting of the lobby the game offers (`ServerHooks.settings`): what can be chosen */
export type { LobbySetting } from '@v12-engine/engine'

/**
 * What the lobby is opened with (`LobbyController.join`)
 *
 * @beta
 */
export interface LobbyJoin {
	/** The server's address: `ws://…` */
	url: string
	/** The game modules the page has, by id, for the one the server says it runs; or the one game */
	rules: Rules | Record<string, Rules>
	/** What the server's `seat` hook lets players in by: a login's token, a matchmaker's ticket */
	ticket?: string
	/** The name to join by: the one kept in the settings (`playerName`) when left out */
	name?: string
	/** To watch rather than play, whatever seat is free (a game from a list, `Watch`) */
	watch?: boolean
}

/**
 * A game's lobby on a server (`createLobby`): who sits where (`seats`, `you`), the game and its settings, what the
 * server says (`said`), and what a player does there: another seat (`sit`), a name (`rename`), ready (`setReady`), a
 * setting (`set`), start now (`start`), out (`leave`). `join` connects and gives the game once it starts;
 * `reconnect` takes a dropped game back to its seat (what `GameClient`'s `reconnect` is given)
 *
 * @beta
 */
export interface LobbyController {
	/** How the lobby is: connecting, waiting in the lobby, watching, playing, refused or failed */
	readonly state: Accessor<LobbyState>
	/** What the lobby says now, in words: connecting, waiting, why it was turned away */
	readonly said: Accessor<string>
	/** The address of the server the lobby is connected to */
	readonly url: Accessor<string>
	/** The seats, as the server last said */
	readonly seats: Accessor<ServerSeat[]>
	/** The seat of this player, once seated */
	readonly you: Accessor<PlayerId | undefined>
	/** The game and the mode the server runs */
	readonly game: Accessor<{ game: string; mode: string } | undefined>
	/** Whether the server is in its lobby, has a game on, or one that ended */
	readonly phase: Accessor<'lobby' | 'game' | 'ended' | undefined>
	/** The lobby's settings as chosen, and what the game offers of them */
	readonly settings: Accessor<Record<string, string>>
	/** What the game offers to set for the lobby, by setting id (`ServerHooks.settings`) */
	readonly offered: Accessor<Record<string, LobbySetting>>
	/** What the game offers to set for each seat (`ServerHooks.seatSettings`): each seat's are on it (`ServerSeat.settings`) */
	readonly seatOffered: Accessor<Record<string, LobbySetting>>
	/** The name this player goes by: kept in the settings for the next time */
	readonly name: Accessor<string>
	/** Whether this player said they are ready */
	readonly ready: Accessor<boolean>
	/** The lines said in the lobby, oldest first: the last `LOBBY_LINES_KEPT` */
	readonly chatLines: Accessor<LobbyLine[]>
	/** Connects, joins, and gives the game once it starts. The lobby is seen meanwhile */
	join(options: LobbyJoin): Promise<RemoteSession>
	/** Another seat, free: what is free is shown by the seats */
	sit(player: PlayerId): void
	/** Another name, said to the others and kept */
	rename(name: string): void
	/** Ready, or not: once every player seated is, the game starts */
	setReady(ready: boolean): void
	/** A setting of the lobby's, to one of its options */
	set(setting: string, value: string): void
	/** A setting of a seat (a race, a difficulty), to one of its options: one's own, or one no other player holds */
	setSeat(player: PlayerId, setting: string, value: string): void
	/** Says a line to everyone in the lobby, before the game */
	chat(text: string): void
	/** Votes to let another seated player go: once most of the others vote so, they are let go (`ServerSeat.kick` says how it stands) */
	kick(player: PlayerId): void
	/** Starts now: the computer takes the open seats */
	start(): void
	/** Out of the lobby: the connection closed */
	leave(): void
	/** Back in a game whose connection dropped: a new connection, the seat asked for again by its token, the session resumed */
	reconnect(session: RemoteSession): Promise<void>
}

/**
 * A line said in a lobby (`LobbyController.chatLines`): by whom, their seat where they have one
 *
 * @beta
 */
export interface LobbyLine {
	/** The seat of who said it: none for a watcher */
	player?: PlayerId
	/** Who said it, by the name they go by */
	name: string
	/** What they said */
	text: string
}

/** How many lines said in a lobby are kept */
const LOBBY_LINES_KEPT = 50

/**
 * What a lobby is made with: where its name is kept, how it connects, and where the app keeps things
 *
 * @beta
 */
export interface LobbyOptions {
	/** Where the name is kept: the browser's settings when left out (`launch({ settings: { store } })`'s) */
	settingsStore?: SettingsStore
	/** Opens a connection to a server: a WebSocket when left out */
	open?: (url: string) => Promise<Transport>
	/**
	 * Where the app keeps things (its seat's token, the name): its runtime's, or what gives it as it is asked (a lobby
	 * made with its scene, before the app it opens in); the page's when left out
	 */
	storage?: KeptStorage | (() => KeptStorage)
}

/** Where the token of one's seat at a server is kept, for the page's life: to come back to it after a reload */
const tokenKey = (url: string) => `seat:${url}`

/**
 * The lobby of a game on a server (see `LobbyController`)
 *
 * @beta
 */
export function createLobby(options: LobbyOptions = {}): LobbyController {
	const storageNow = (): KeptStorage => (typeof options.storage === 'function' ? options.storage() : (options.storage ?? pageStorage))
	const storeNow = () => options.settingsStore ?? browserSettings(storageNow())
	const open = options.open ?? openSocket
	const [state, setState] = createSignal<LobbyState>('connecting')
	const [said, say] = createSignal('')
	const [url, setUrl] = createSignal('')
	const [seats, setSeats] = createSignal<ServerSeat[]>([])
	const [you, setYou] = createSignal<PlayerId | undefined>(undefined)
	const [game, setGame] = createSignal<{ game: string; mode: string } | undefined>(undefined)
	const [phase, setPhase] = createSignal<'lobby' | 'game' | 'ended' | undefined>(undefined)
	const [settings, setSettings] = createSignal<Record<string, string>>({})
	const [offered, setOffered] = createSignal<Record<string, LobbySetting>>({})
	const [seatOffered, setSeatOffered] = createSignal<Record<string, LobbySetting>>({})
	const [name, setName] = createSignal('Player')
	const [chatLines, setChatLines] = createSignal<LobbyLine[]>([])
	let transport: Transport | undefined
	let token: string | undefined
	let joined: LobbyJoin | undefined

	const send = (message: Record<string, unknown>) => transport?.send(JSON.stringify(message))
	const ready = () => seats().find((seat) => seat.player === you())?.ready ?? false

	/** What the server says besides the game */
	const hear = (message: ServerToPlayer) => {
		switch (message.type) {
			case 'lobby':
				batch(() => {
					setSeats(message.seats)
					setGame({ game: message.game, mode: message.mode })
					setPhase(message.phase)
					setSettings(message.settings ?? {})
					setOffered(message.offered ?? {})
					setSeatOffered(message.seatOffered ?? {})
				})
				return
			case 'seated':
				token = message.token
				storageNow().keep(tokenKey(url()), message.token, { where: 'session' })
				batch(() => {
					setYou(message.player)
					if (state() === 'connecting') setState('lobby')
					say('Waiting for the other players')
				})
				return
			case 'watching':
				setState('watching')
				say('Every seat is taken: you will watch')
				return
			case 'full':
				setState('lobby')
				say('Every seat is taken, and the game has not started')
				return
			case 'refused':
				setState('refused')
				say(`The server did not let you in: ${String(message.reason)}`)
				return
			case 'lobbyChat':
				setChatLines((lines) => [
					...lines.slice(-(LOBBY_LINES_KEPT - 1)),
					{ ...(message.player !== undefined && { player: message.player }), name: message.name, text: message.text }
				])
				return
		}
	}

	return {
		state,
		said,
		url,
		seats,
		you,
		game,
		phase,
		settings,
		offered,
		seatOffered,
		name,
		ready,
		chatLines,
		chat(text) {
			const trimmed = text.trim()
			if (trimmed) send({ type: 'lobbyChat', text: trimmed })
		},
		kick: (player) => send({ type: 'kick', player }),
		async join(given) {
			joined = given
			const settingsKept = await readSettings(storeNow())
			const kept = given.name ?? settingsKept?.playerName
			// who the player is to the server's ratings: a key of this browser's, made once (features-plan H4)
			let who = typeof settingsKept?.playerKey === 'string' && settingsKept.playerKey ? settingsKept.playerKey : undefined
			if (!who) {
				who = crypto.randomUUID()
				void writeSetting(storeNow(), 'playerKey', who)
			}
			batch(() => {
				setUrl(given.url)
				setState('connecting')
				say(`Connecting to ${given.url}…`)
				setSeats([])
				setYou(undefined)
				setGame(undefined)
				setPhase(undefined)
				setChatLines([])
				setName(typeof kept === 'string' && kept.trim() ? kept.trim().slice(0, 24) : 'Player')
			})
			try {
				transport = await open(given.url)
			} catch (error) {
				setState('failed')
				say(`No server at ${given.url}`)
				throw error
			}
			const joining = connect(transport, { rules: given.rules, onServer: hear })
			// the seat one had, if this page was here before
			token = storageNow().read(tokenKey(given.url), { where: 'session' }) ?? undefined
			send({
				type: 'join',
				protocol: PROTOCOL_VERSION,
				name: name(),
				token,
				who,
				...(given.ticket !== undefined && { ticket: given.ticket }),
				...(given.watch && { watch: true })
			})
			try {
				const session = await joining
				setState('playing')
				return session
			} catch (error) {
				// told why already (`refused`), or the connection went
				if (state() !== 'refused') {
					setState('failed')
					say(error instanceof Error ? error.message : String(error))
				}
				throw error
			}
		},
		sit: (player) => send({ type: 'sit', player }),
		rename(next) {
			const trimmed = next.trim().slice(0, 24)
			if (!trimmed || trimmed === name()) return
			setName(trimmed)
			send({ type: 'name', name: trimmed })
			void writeSetting(storeNow(), 'playerName', trimmed)
		},
		setReady: (on) => send({ type: 'ready', ready: on }),
		set: (setting, value) => send({ type: 'setting', name: setting, value }),
		setSeat: (player, setting, value) => send({ type: 'seatSetting', player, name: setting, value }),
		start: () => send({ type: 'start' }),
		leave() {
			transport?.close()
			transport = undefined
		},
		async reconnect(session) {
			if (!joined) throw new Error('Not joined to a server')
			const next = await open(url())
			transport = next
			const resumed = session.resume(next)
			// back to the seat by its token: a game that is no more is said so, and not a new seat
			next.send(JSON.stringify({ type: 'join', protocol: PROTOCOL_VERSION, name: name(), token, back: true }))
			await resumed
		}
	}
}
