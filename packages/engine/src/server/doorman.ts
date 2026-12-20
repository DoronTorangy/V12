/**
 * Where one who joins a server's game goes (`Doorman`): their seat again, a free seat, a seat the game decides
 * (`GameServerOptions.seat`), watching, or away with why (design review E12). It decides and says so; the server seats,
 * tells and closes
 */
import { errorFields, type Logger } from '#engine/log'
import type { ServerSeat } from '#engine/game'
import { PROTOCOL_VERSION } from '#engine/session/protocol'
import type { LobbyPlayerMessage } from '../session/wire'
import type { GameServerOptions, SeatAnswer } from './gameServer'
import { ratedId } from './ratings'
import type { Seat } from './seat'
import { sameSecret } from './secret'

/** A join, its fields checked */
export type Join = Extract<LobbyPlayerMessage, { type: 'join' }>

/**
 * Where one who joins goes
 *
 * @internal
 */
export type Door =
	/**
	 * A seat: theirs again, a free one, or the game's choice. `id` and `rated`, where there (even as nothing), are who
	 * holds it and what they are rated as, set as they sit; left out, the seat keeps its own (theirs again)
	 */
	| { to: 'seat'; seat: Seat; name?: string; named?: boolean; id?: string; rated?: string }
	/** Watching: every seat is taken, and they may */
	| { to: 'watch' }
	/** Every seat is taken in the lobby, and they may not watch: they stay connected, and are told */
	| { to: 'full' }
	/** Away, told why: their connection closed */
	| { to: 'refuse'; reason: string }

/** What the doorman reads of the server it keeps the door of */
export interface DoorContext {
	readonly phase: 'lobby' | 'game' | 'ended'
	readonly seats: readonly Seat[]
	readonly draining: boolean
	readonly options: Pick<GameServerOptions, 'seat' | 'watch'>
	readonly logger: Logger
	publicSeat(seat: Seat): ServerSeat
}

/**
 * Decides where each who joins a server goes
 *
 * @internal
 */
export class Doorman {
	constructor(private readonly server: DoorContext) {}

	/** Why one who joins speaks another version of the wire, or nothing: told before any seat is taken or welcome sent that it would misread */
	wrongWire(join: Join): string | undefined {
		if (join.protocol === undefined || join.protocol === PROTOCOL_VERSION) return undefined
		return `this server runs another version of the engine (protocol ${PROTOCOL_VERSION}, yours is ${join.protocol}): update the game`
	}

	/**
	 * Where one who joins from `address` goes: decided now, or once the game said (`GameServerOptions.seat`), a promise
	 * then. Their wire is the server's (`wrongWire`)
	 */
	place(join: Join, address: string): Door | Promise<Door> {
		const { server } = this
		// back to the seat one had
		const theirs = join.token ? server.seats.find((each) => each.token === join.token) : undefined
		if (theirs) return { to: 'seat', seat: theirs, name: join.name }
		// stopping: those of the game may come back to it, nobody new comes
		if (server.draining) return { to: 'refuse', reason: 'the server is stopping' }
		// coming back to a game that is no more (it ended and everyone left, or they were let go): not a new seat
		if (join.back) return { to: 'refuse', reason: 'the game you were in is over' }
		if (server.options.seat && !join.watch) return this.asked(join, address)
		const free = !join.watch && server.phase === 'lobby' ? server.seats.find((each) => !each.ai && !each.connected) : undefined
		if (!free) return this.noSeat(join, address)
		return { to: 'seat', seat: free, name: join.name, rated: join.who ? ratedId(join.who) : undefined }
	}

	/** Where the game says one who joins sits (`seat`), checked as it answered: a seat may have been taken meanwhile */
	private async asked(join: Join, address: string): Promise<Door> {
		const { server } = this
		let answer: SeatAnswer
		try {
			answer = await server.options.seat!({
				address,
				name: join.name,
				ticket: join.ticket,
				free: server.seats.filter((seat) => seat.isFree).map((seat) => server.publicSeat(seat)),
				phase: server.phase
			})
		} catch (error) {
			server.logger.error('server', 'deciding a seat threw: they are refused', { error: errorFields(error), name: join.name })
			return { to: 'refuse', reason: 'the server could not seat you' }
		}
		if (!answer || typeof answer !== 'object') return { to: 'refuse', reason: 'the server could not seat you' }
		if ('refuse' in answer) return { to: 'refuse', reason: String(answer.refuse) }
		return this.answered(join, answer, address)
	}

	/** The game's answer, checked against the seats as they are now */
	answered(join: Join, answer: Exclude<SeatAnswer, { refuse: string }>, address: string): Door {
		const { server } = this
		const { player, id } = answer
		let seat: Seat | undefined
		if (player === undefined) seat = server.phase === 'lobby' ? server.seats.find((each) => each.isFree) : undefined
		else {
			seat = server.seats.find((each) => each.player === player)
			if (!seat) return { to: 'refuse', reason: `there is no seat ${player}` }
			if (seat.ai) return { to: 'refuse', reason: "that seat is the computer's" }
			// held by another, or by nobody the game knows: not theirs to take
			if (!seat.isFree && (id === undefined || seat.id !== id)) return { to: 'refuse', reason: 'that seat is taken' }
			if (seat.isFree && server.phase !== 'lobby') return { to: 'refuse', reason: 'the game has started' }
		}
		if (!seat) return this.noSeat(join, address)
		const rate = answer.rate || join.who || id
		return {
			to: 'seat',
			seat,
			name: answer.name ?? join.name,
			named: answer.name !== undefined,
			id,
			rated: rate !== undefined ? ratedId(rate) : undefined
		}
	}

	/** No seat for who joined: they watch, if they may, or are told so */
	private noSeat(join: Join, address: string): Door {
		const { phase } = this.server
		if (phase === 'lobby' && !join.watch) return { to: 'full' }
		if (this.mayWatch(join, address)) return { to: 'watch' }
		if (phase === 'lobby') return { to: 'full' }
		// a game on, with no seat for them and nothing to watch
		return { to: 'refuse', reason: 'watching is not open' }
	}

	/** Whether who asks may watch, as the server was told (`watch`) */
	private mayWatch(join: Join, address: string): boolean {
		const { watch } = this.server.options
		if (!watch) return false
		if (watch === true) return true
		if (typeof watch === 'object') return join.key !== undefined && sameSecret(join.key, watch.key)
		const seated = this.server.seats.some((seat) => seat.connected && seat.connection?.address === address)
		return watch({ address, name: join.name, key: join.key, seated, phase: this.server.phase })
	}
}
