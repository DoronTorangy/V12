/**
 * What goes over the wire between a host and a player, both layers of it in one place (design review E11): the game's
 * (`GameHostMessage`, `GameCommandMessage`: a `SessionHost` and a `RemoteSession`) and a server's lobby beside it
 * (`LobbyServerMessage`, `LobbyPlayerMessage`: a `GameServer`). One union each way (`HostToPlayer`, `PlayerToHost`),
 * discriminated by `type` (no type is both a game's and a lobby's), read with a shape check (`readHostMessage`,
 * `readPlayerMessage`), and `PROTOCOL_VERSION` is of all of it
 */
import type { GameData } from '#engine/gameData'
import type { Inspection, InspectTarget, LoggedEvent, WorldListing } from '#engine/inspect'
import type { EntityId, PlayerId } from '#engine/entity'
import type { GameResult, ServerHooks, ServerSeat } from '#engine/game'
import type { SavedGround } from '#engine/ground'
import type { MapCamera, MapDoodad, MapEnvironment, MapPath, MapRegion } from '#engine/map'
import type { Delta } from './delta'
import type { PlayerCommand } from './protocol'
import type { RelayNotice, RelayRequest } from './share'

/**
 * What the host sends a player
 *
 * @beta
 */
export type GameHostMessage =
	| {
			type: 'welcome'
			/** The version of the wire the host speaks (`PROTOCOL_VERSION`): a player of another refuses the game */
			protocol: number
			player: PlayerId
			tickRate: number
			/** The game module the world runs, by id, and the version of its data (`Registry.dataHash`): the player's has to be the same */
			game: string
			hash: string
			/**
			 * The ground: all of it, or the map of the game it started as and what changed of it since (S36). A player
			 * without that map asks for it (`ground`), and is sent it in parts
			 */
			terrain: SavedGround
			/** What the map looks like beyond its ground, for the screen */
			environment?: MapEnvironment
			/** Its scenery, for the screen */
			doodads?: MapDoodad[]
			/** Its regions, for the screen: what mist in places lies over by name */
			regions?: MapRegion[]
			/** Its views saved under names */
			cameras?: MapCamera[]
			/** Its paths, for a cinematic's camera on a rail */
			paths?: MapPath[]
			/** What its definitions were changed to while it ran (`world.redefine`), copies and all: put in the player's registry */
			redefinitions?: GameData
			/** Everything the player knows, as a delta without a base */
			first: Delta
			/** The player only watches, and sees everything */
			observer?: boolean
			/** The player may use the debug tools (`world.debugPlayers`): the host follows the world for them (`debug`) */
			debug?: true
	  }
	| { type: 'pong'; at: number }
	/** A part of the ground a world started as, for a player who does not have its map: `text` of `parts`, joined, is a `TerrainSave` */
	| { type: 'ground'; part: number; parts: number; text: string }
	/** The game ended on an error in its rules (`World.failure`): what the players are told of it */
	| { type: 'failed'; message: string }
	| ({ type: 'delta' } & Delta)
	/** The debug tools' view of the world (`SessionDebug`), for a player who may use them and follows something: every tenth of a second */
	| { type: 'debug'; inspection: Inspection | null; world: WorldListing | null; log: readonly LoggedEvent[] }

/**
 * What a player sends the host: commands, and which ticks it has got (what the next deltas are made against)
 *
 * @internal
 */
export type GameCommandMessage =
	| { type: 'command'; seq: number; command: PlayerCommand }
	| { type: 'ack'; tick: number; events?: number }
	/** To measure the time there and back: answered at once with a `pong` of the same `at` */
	| { type: 'ping'; at: number }
	/** A part of the ground the world started as, for a player who does not have its map (`ground` answers it) */
	| { type: 'ground'; part: number }
	/** The player's units whose movement it predicts: each delta says how they move from now on (`Delta.motion`). A host that does not know it lets it be */
	| { type: 'predict'; units: EntityId[] }
	/** What the debug tools follow, change and list (`SessionDebug`), from a player who may use them: `debug` answers it */
	| ({ type: 'debug' } & DebugAsk)

/**
 * What the debug tools of a screen ask of a world elsewhere (`SessionDebug`), as said over the wire or to a worker
 *
 * @beta
 */
export interface DebugAsk {
	/** The entity or object to inspect, or null to stop inspecting */
	inspect?: InspectTarget | null
	/** A value to change in the inspected object: the path to it and the new number or boolean */
	set?: { path: (string | number)[]; value: number | boolean }
	/** Whether to send the list of inspectable things */
	listing?: boolean
	/** Whether to send the world's log lines */
	logging?: boolean
	/** Asks the world to clear its kept log lines */
	clearLog?: true
}

/**
 * What a player says to the server, besides what goes to the game
 *
 * @internal
 */
export type LobbyPlayerMessage =
	| {
			type: 'join'
			name?: string
			token?: string
			ticket?: string
			watch?: boolean
			key?: string
			back?: boolean
			who?: string
			/**
			 * The version of the wire the player speaks (`PROTOCOL_VERSION`): one of another is refused with why. Left
			 * out, the player's own check of the welcome is what tells them
			 */
			protocol?: number
	  }
	| { type: 'start' }
	/** In the lobby: another seat, free, for who is seated */
	| { type: 'sit'; player: PlayerId }
	/** In the lobby: ready, or not. Once every player seated is, the game starts */
	| { type: 'ready'; ready: boolean }
	/** In the lobby: the name one is shown by */
	| { type: 'name'; name: string }
	/** In a game a player paused (`pause` command): it goes on, for everyone */
	| { type: 'resume' }
	| { type: 'setting'; name: string; value: string }
	/** In the lobby: a setting of a seat (`ServerHooks.seatSettings`): one's own, or one no other player holds */
	| { type: 'seatSetting'; player: PlayerId; name: string; value: string }
	| { type: 'admin'; key: string; action: 'pause' | 'resume' | 'stop' }
	/** In the lobby: a line said to everyone there, before the game */
	| { type: 'lobbyChat'; text: string }
	/** In the lobby: a vote to let another seated player go. Once most of the others vote so, they are let go */
	| { type: 'kick'; player: PlayerId }

/**
 * What the server tells everyone connected, as it changes
 *
 * @beta
 */
export type LobbyServerMessage =
	| {
			type: 'lobby'
			mode: string
			game: string
			phase: 'lobby' | 'game' | 'ended'
			seats: ServerSeat[]
			settings: Record<string, string>
			/** What the game offers to set (`ServerHooks.settings`) */
			offered: NonNullable<ServerHooks['settings']>
			/** What the game offers to set for each seat (`ServerHooks.seatSettings`, and a race: `seatSettingsOf`) */
			seatOffered: NonNullable<ServerHooks['seatSettings']>
	  }
	| { type: 'seated'; player: PlayerId; token: string }
	/** A line said in the lobby (`lobbyChat`): by whom, their seat where they have one */
	| { type: 'lobbyChat'; player?: PlayerId; name: string; text: string }
	| { type: 'watching'; player: PlayerId }
	| { type: 'full' }
	| { type: 'refused'; reason: string }
	/** The game paused, or going on: by a player (`player`, for `seconds` at most) or by an admin (no player) */
	| { type: 'paused'; paused: boolean; player?: PlayerId; seconds?: number }
	| { type: 'result'; result: GameResult }

/**
 * What a player is told besides the game: a server's lobby, a pause, the result, or, watching through a relay, that
 * nothing is shared yet or that the game watched ended
 *
 * @beta
 */
export type ServerToPlayer = LobbyServerMessage | Extract<RelayNotice, { type: 'waiting' | 'ended' }>

/**
 * Everything a host, a server or a relay sends a player
 *
 * @beta
 */
export type HostToPlayer = GameHostMessage | ServerToPlayer

/**
 * Everything a player sends a host or a server, or a relay to watch through
 *
 * @internal
 */
export type PlayerToHost = GameCommandMessage | LobbyPlayerMessage | Extract<RelayRequest, { type: 'watch' }>

/** The game's own messages to a player: the rest are a server's or a relay's (`ServerToPlayer`) */
const GAME_TYPES = new Set<string>(['welcome', 'pong', 'ground', 'failed', 'delta', 'debug'] satisfies GameHostMessage['type'][])

/**
 * Whether a message to a player is a server's or a relay's, not the game's
 *
 * @internal
 */
export const isServerMessage = (message: HostToPlayer): message is ServerToPlayer => !GAME_TYPES.has(message.type)

/** Every type a player is sent, each said once: what is not one of them is not read */
const HOST_TYPES: Record<HostToPlayer['type'], true> = {
	welcome: true,
	pong: true,
	ground: true,
	failed: true,
	delta: true,
	debug: true,
	lobby: true,
	seated: true,
	watching: true,
	full: true,
	refused: true,
	lobbyChat: true,
	paused: true,
	result: true,
	waiting: true,
	ended: true
}

/** Every type a host or a server is sent */
const PLAYER_TYPES: Record<PlayerToHost['type'], true> = {
	command: true,
	ack: true,
	ping: true,
	ground: true,
	predict: true,
	debug: true,
	join: true,
	start: true,
	sit: true,
	ready: true,
	name: true,
	resume: true,
	setting: true,
	seatSetting: true,
	admin: true,
	lobbyChat: true,
	kick: true,
	watch: true
}

/** A message as text, an object of a known type, or nothing: not JSON, not an object, a type that is not one of `types` */
function read<M extends { type: string }>(text: string, types: Record<string, true>): M | undefined {
	let message: unknown
	try {
		message = JSON.parse(text)
	} catch {
		return undefined
	}
	if (typeof message !== 'object' || message === null || Array.isArray(message)) return undefined
	const { type } = message as { type?: unknown }
	return typeof type === 'string' && Object.hasOwn(types, type) ? (message as M) : undefined
}

/**
 * What a host or a server sent, as text: one of its messages, or nothing for what is not (not JSON, not an object of a
 * type a player is sent). Its fields are its receiver's to check
 *
 * @internal
 */
export const readHostMessage = (text: string): HostToPlayer | undefined => read(text, HOST_TYPES)

/**
 * What a player sent, as text: one of its messages, or nothing for what is not
 *
 * @internal
 */
export const readPlayerMessage = (text: string): PlayerToHost | undefined => read(text, PLAYER_TYPES)
