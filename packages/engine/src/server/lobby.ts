/**
 * A server's lobby (`Lobby`): its seats, the game's settings, who is ready, when a game starts, and what everyone is
 * told of it (design review E12). The server hands it what a seated player asks for in the lobby; the connections,
 * the game and its phase stay the server's
 */
import type { PlayerId } from '#engine/entity'
import type { Logger } from '#engine/log'
import type { ServerHooks, ServerSeat } from '#engine/game'
import type { LobbyServerMessage } from '../session/wire'
import type { GameServerOptions } from './gameServer'
import { Seat } from './seat'
import { seatSettingsOf } from './seatSettings'

/**
 * What the lobby reads of the server it is the lobby of
 *
 * @internal
 */
export interface LobbyContext {
	/** The server's phase now: lobby, game or ended */
	readonly phase: 'lobby' | 'game' | 'ended'
	/** The parts of the server's options the lobby reads: mode, computer seats, settings, ratings and auto start */
	readonly options: Pick<GameServerOptions, 'mode' | 'ai' | 'settings' | 'ratings' | 'autoStart'>
	/** The server's logger */
	readonly logger: Logger
	/** Tells everyone connected */
	tellAll(message: LobbyServerMessage): void
	/** Starts the game: every seat filled, or everyone ready */
	startGame(): void
}

/**
 * A server's seats and settings, and when its game starts
 *
 * @internal
 */
export class Lobby {
	/** Its seats, in the mode's order */
	readonly seats: Seat[]
	/** The game's settings (`ServerHooks.settings`), as chosen */
	readonly settings: Record<string, string> = {}
	/** What each seat can have chosen for it: the game's (`ServerHooks.seatSettings`), and a race where it has races (`seatSettingsOf`) */
	readonly seatOffered: NonNullable<ServerHooks['seatSettings']>
	/** Back in the lobby after a game, with its players: it starts once they are ready, not as the seats fill */
	again = false
	/** The votes to let a seated player go (`voteKick`), by who it is about: who voted */
	private readonly kickVotes = new Map<PlayerId, Set<PlayerId>>()
	private readonly hooks: ServerHooks

	constructor(private readonly server: LobbyContext) {
		const { mode, ai, settings } = server.options
		this.hooks = mode.rules.server ?? {}
		this.seatOffered = mode.seatSettings ?? seatSettingsOf(mode.rules)
		for (const [name, setting] of Object.entries(this.hooks.settings ?? {})) {
			const wanted = settings?.[name]
			this.settings[name] = wanted !== undefined && setting.options.includes(wanted) ? wanted : setting.default
		}
		this.seats = mode.seats.map(
			(seat) =>
				new Seat(
					seat,
					!!ai?.includes(seat.player),
					// what the mode fixes for the seat over the defaults: a race a map gives its player
					{
						...Object.fromEntries(Object.entries(this.seatOffered).map(([name, setting]) => [name, setting.default])),
						// what the mode chose for it until someone chooses otherwise: its team and colour on the map
						...Object.fromEntries(Object.entries(seat.preset ?? {}).filter(([name]) => Object.hasOwn(this.seatOffered, name))),
						...seat.fixed
					}
				)
		)
	}

	/** A seat by its player */
	seat(player: PlayerId): Seat | undefined {
		return this.seats.find((each) => each.player === player)
	}

	/** A seat as everyone is told it (the lobby, the hooks) */
	publicSeat(seat: Seat): ServerSeat {
		const { ratings, mode } = this.server.options
		// the team chosen for it, where the lobby offers one, else the mode's
		const team = seat.settings?.team !== undefined ? Number(seat.settings.team) : seat.mode.team
		return {
			player: seat.player,
			name: seat.name,
			ai: seat.ai,
			connected: seat.connected,
			...(team !== undefined && { team }),
			...(this.server.phase === 'lobby' && !seat.ai && { ready: !!seat.ready }),
			...(seat.settings && Object.keys(seat.settings).length > 0 && { settings: { ...seat.settings } }),
			...(seat.mode.fixed && Object.keys(seat.mode.fixed).length > 0 && { fixed: Object.keys(seat.mode.fixed) }),
			...(seat.rated && { rated: seat.rated }),
			...(seat.rated && ratings && { rating: ratings.get(mode.id, seat.rated)?.rating ?? undefined }),
			...(this.kickVotes.get(seat.player)?.size && { kick: { votes: this.kickVotes.get(seat.player)!.size, needed: this.kickNeeded(seat) } })
		}
	}

	/** The players who may vote to let one go: the others seated and there */
	private voters(about: Seat): Seat[] {
		return this.seats.filter((seat) => seat !== about && seat.connected && !seat.ai)
	}

	/** How many votes let a seated player go: most of the others seated and there */
	private kickNeeded(about: Seat): number {
		return Math.floor(this.voters(about).length / 2) + 1
	}

	/**
	 * A seated player votes to let another go, in the lobby: once most of the others seated and there have, the seat
	 * voted on is given back (its player is the server's to let go, `GameServer.kick`). Nothing for a seat nobody is in,
	 * a computer's, or one's own
	 */
	voteKick(by: Seat, player: PlayerId): Seat | undefined {
		const about = this.seat(player)
		if (this.server.phase !== 'lobby' || !about || about === by || !about.connected || about.ai || !by.connected) return undefined
		const votes = this.kickVotes.get(player) ?? new Set<PlayerId>()
		votes.add(by.player)
		this.kickVotes.set(player, votes)
		// only those still there count
		const counted = this.voters(about).filter((seat) => votes.has(seat.player)).length
		if (counted >= this.kickNeeded(about)) {
			this.kickVotes.delete(player)
			return about
		}
		this.broadcast()
		return undefined
	}

	/** A player left their seat, or moved: the votes about them and theirs go */
	private forgetVotes(player: PlayerId): void {
		this.kickVotes.delete(player)
		for (const votes of this.kickVotes.values()) votes.delete(player)
	}

	/** The rating of the players in its seats, on average: none where nobody rated sits or there are no ratings */
	rating(): number | undefined {
		const { ratings, mode } = this.server.options
		if (!ratings) return undefined
		const known = this.seats.filter((seat) => seat.connected && seat.rated).map((seat) => ratings.get(mode.id, seat.rated!)?.rating ?? undefined)
		const rated = known.filter((rating): rating is number => rating !== undefined)
		return rated.length ? Math.round(rated.reduce((sum, rating) => sum + rating, 0) / rated.length) : undefined
	}

	/** Tells everyone the lobby as it is now */
	broadcast(): void {
		const { mode } = this.server.options
		this.server.tellAll({
			type: 'lobby',
			mode: mode.id,
			game: mode.rules.id,
			phase: this.server.phase,
			seats: this.seats.map((seat) => this.publicSeat(seat)),
			settings: { ...this.settings },
			offered: this.hooks.settings ?? {},
			seatOffered: this.seatOffered
		})
	}

	/** A player took a seat in the lobby: the game starts once every seat is filled, unless they are back from one ("Again") */
	seated(): void {
		this.broadcast()
		if ((this.server.options.autoStart ?? true) && !this.again && this.seats.every((each) => each.ai || each.connected)) this.server.startGame()
	}

	/** A player left the lobby: their seat is free for anyone */
	left(seat: Seat): void {
		this.forgetVotes(seat.player)
		seat.free()
		this.broadcast()
	}

	/** A seated player moves to another seat, free, in the lobby: their own is free for anyone then. The seat moved to, or none */
	move(from: Seat, player: PlayerId): Seat | undefined {
		const to = this.seat(player)
		if (!to || to === from || this.server.phase !== 'lobby' || !to.isFree) return undefined
		this.forgetVotes(from.player)
		to.takeFrom(from)
		this.server.logger.info('server', `${to.name} moved from seat ${from.player} to ${to.player}`, {
			name: to.name,
			from: from.player,
			player: to.player
		})
		this.broadcast()
		return to
	}

	/** A seated player says they are ready, or not: once every player seated is, the game starts */
	ready(seat: Seat, ready: boolean): void {
		if (this.server.phase !== 'lobby' || seat.ready === ready) return
		seat.ready = ready
		this.broadcast()
		if (this.seats.every((each) => !each.connected || each.ready)) this.server.startGame()
	}

	/** A seated player's new name */
	rename(seat: Seat, name: string): void {
		if (this.server.phase !== 'lobby') return
		const trimmed = name.trim().slice(0, 24)
		if (!trimmed || trimmed === seat.name) return
		seat.name = trimmed
		this.broadcast()
	}

	/** A setting of the game a seated player chose: one it offers, with a value it offers */
	set(name: string, value: string): void {
		if (this.server.phase !== 'lobby' || !Object.hasOwn(this.hooks.settings ?? {}, name)) return
		if (!this.hooks.settings![name].options.includes(value)) return
		this.settings[name] = value
		this.broadcast()
	}

	/**
	 * A setting of a seat chosen by a seated player (`by`): their own seat, or one no other player holds (a computer's,
	 * or one nobody took yet). Not what the mode fixes
	 */
	setSeat(by: Seat, player: PlayerId, name: string, value: string): void {
		if (this.server.phase !== 'lobby' || !Object.hasOwn(this.seatOffered, name)) return
		if (!this.seatOffered[name].options.includes(value)) return
		const seat = this.seat(player)
		if (!seat || (seat !== by && seat.connected && !seat.ai)) return
		if (seat.mode.fixed && Object.hasOwn(seat.mode.fixed, name)) return
		// one no two seats hold (a colour): not while another holds it
		if (this.seatOffered[name].unique && this.seats.some((other) => other !== seat && other.settings?.[name] === value)) return
		seat.settings = { ...seat.settings, [name]: value }
		this.broadcast()
	}

	/** A game starts: what nobody joined is the computer's */
	fill(): void {
		this.kickVotes.clear()
		for (const seat of this.seats) if (!seat.connected) seat.ai = true
	}

	/** Back after a game, with who is still there in their seats (and who comes again with `keepToken`): the seats of those gone are free */
	backFromGame(keepToken: string): void {
		// those still on the last game's screen are seated, not there: the next starts when everyone says ready
		this.again = true
		for (const seat of this.seats) {
			seat.newGame()
			if (!seat.connected && seat.token !== keepToken) seat.free()
		}
	}

	/** New, for a new game with nobody: every seat free */
	reset(): void {
		this.again = false
		for (const seat of this.seats) seat.reset()
	}
}
