/**
 * A server's game (`Match`): its world and the host that sends it, a pause, what a cheating client gets, the end of a
 * game everyone left, and its result told and kept (design review E12). The server makes one when its lobby starts a
 * game, seats the connections at it, and lets go of it back in the lobby
 */
import { commandRejected as commandRejectedEvent, pauseAsked } from '#engine/engineEvents'
import type { PlayerId } from '#engine/entity'
import type { RejectedKind } from '#engine/errors'
import type { GameResult, ServerHooks, ServerSeat } from '#engine/game'
import { errorFields, type Logger } from '#engine/log'
import type { NavigationBuilds } from '#engine/navigation/builds'
import { SessionHost } from '#engine/session/remote'
import type { World } from '#engine/world'
import type { LobbyServerMessage } from '../session/wire'
import type { CheatAnswer, CheatReport, GameServerOptions } from './gameServer'
import { writeResult } from './ops'
import type { Seat } from './seat'

/** What a game reads of the server it is played on */
export interface MatchContext {
	readonly options: GameServerOptions
	readonly logger: Logger
	readonly seats: readonly Seat[]
	/** Who builds the navigation of its world, where the server says */
	readonly navigation?: NavigationBuilds
	/** How many watch now: for the line of where the host's time goes */
	readonly watching: number
	publicSeat(seat: Seat): ServerSeat
	/** What nobody joined is the computer's: once the world is made, before the computers sit */
	fill(): void
	/** Tells everyone connected */
	tellAll(message: LobbyServerMessage): void
	kick(player: PlayerId, reason: string): void
	/** The game is over: the server ends it (`GameServer.endGame`) */
	end(): void
}

/**
 * A game a server runs, from its world made to its result kept
 *
 * @internal
 */
export class Match {
	/** Who paused the game: an admin, or a player (with a pause of theirs, for so long at most). Nobody while it runs */
	pausedBy?: PlayerId | 'admin'
	/** What the players are told of a game that did not end by its rules: an error thrown out of a tick, a cheat, the server stopping */
	failed?: string
	private readonly hooks: ServerHooks
	private resumeTimer?: ReturnType<typeof setTimeout>
	/** Counts down to the end of a game every player has left */
	private abandoned?: ReturnType<typeof setTimeout>
	private watcher?: ReturnType<typeof setInterval>
	private statsTimer?: ReturnType<typeof setInterval>

	private constructor(
		private readonly server: MatchContext,
		readonly world: World,
		readonly host: SessionHost
	) {
		this.hooks = server.options.mode.rules.server ?? {}
	}

	/**
	 * Makes the world of a game with these settings, the computer in the seats that are its, and its host: the game's
	 * `onGameStart` told. Nobody is connected to it yet, and it does not run until `run`
	 */
	static async make(server: MatchContext, settings: Record<string, string>): Promise<Match> {
		const { mode } = server.options
		const { seats } = server
		const world = await mode.makeWorld(
			{ ...settings },
			{
				log: server.logger,
				seats: Object.fromEntries(seats.map((seat) => [seat.player, { ...seat.settings }])),
				...(server.navigation && { navigation: server.navigation })
			}
		)
		// a part of the game that throws ends this game, and no other, unless the game says otherwise (`Rules.onError`)
		world.errorPolicy ??= 'end'
		server.fill()
		const modeSeats = seats.map((seat) => seat.mode)
		for (const seat of seats) {
			if (!seat.ai || !mode.ai) continue
			const seatSettings = { ...seat.settings }
			// the brain the mode says, else the first the game lists; remembered by the world, so a
			// save of the game has its computers back (`core.computers`)
			const brain = typeof mode.brain === 'function' ? mode.brain(seat.mode, modeSeats, seatSettings) : mode.brain
			world.computers.seat(seat.player, { ...mode.ai(seat.mode, modeSeats, seatSettings), brain })
		}
		let match: Match | undefined
		world.events.on(commandRejectedEvent, ({ player, type, kind, reason }) => match!.cheated(player, kind, reason, type))
		// a player asked for a pause, and the rules let them: the host stops until it is over
		world.events.on(pauseAsked, ({ player, seconds }) => match!.pause(true, { player, seconds }))
		const host = new SessionHost(world, {
			sendRate: server.options.sendRate,
			// the game's world goes with it: back to the lobby, or the server closed
			ownsWorld: true,
			dropSilentAfter: server.options.dropSilentAfter,
			keptBytes: server.options.keptBytes,
			// whatever is thrown out of a tick all the same (a game that asks for `throw`, a fault of the engine's)
			onError: (error) => {
				server.logger.error('server', 'stepping the game threw: the game ends', { error: errorFields(error), game: mode.rules.id })
				if (match) match.failed = 'The game stopped: an error on the server'
				server.end()
			},
			onSlowTick: (ms, tick) => {
				if (tick % 30 === 0) server.logger.warn('server', `tick ${tick} took ${ms.toFixed(1)} ms`, { ms, tick })
			}
		})
		match = new Match(server, world, host)
		match.hooks.onGameStart?.(
			world,
			seats.map((seat) => server.publicSeat(seat)),
			{ ...settings }
		)
		return match
	}

	/** Runs it, those seated connected to it: its ticks, the line of its time every `stats` seconds, and the look out for its end */
	run(): void {
		const { server, host, world } = this
		host.start()
		server.logger.info('server', `the game started: ${server.seats.map((seat) => `${seat.name}${seat.ai ? ' (computer)' : ''}`).join(', ')}`)
		if (server.options.stats) {
			host.takeTiming()
			this.statsTimer = setInterval(() => this.printStats(), server.options.stats * 1000)
		}
		this.watcher = setInterval(() => {
			if (world.winner !== null || world.failure) server.end()
		}, 250)
	}

	/** A seat's client sent what an honest one never does: counted, said, and answered as the game says (`onCheat`) */
	private cheated(player: PlayerId | undefined, kind: RejectedKind, reason: string, type?: string): void {
		const { server } = this
		const seat = server.seats.find((each) => each.player === player)
		if (!seat || seat.ai || !seat.connection) return
		const { kickAfter = 20, seconds = 10 } = server.options.cheating ?? {}
		const now = performance.now()
		const { cheats } = seat
		cheats.at = cheats.at.filter((at) => now - at < seconds * 1000)
		cheats.at.push(now)
		cheats.total++
		const report: CheatReport = {
			seat: server.publicSeat(seat),
			address: seat.connection.address,
			kind,
			reason,
			...(type !== undefined && { type }),
			recent: cheats.at.length,
			total: cheats.total
		}
		let answer: CheatAnswer | void
		try {
			answer = server.options.onCheat ? server.options.onCheat(report) : cheats.at.length >= kickAfter ? 'kick' : 'warn'
		} catch (error) {
			server.logger.error('server', 'onCheat threw: a warning, as without it', { error: errorFields(error) })
			answer = 'warn'
		}
		const fields = { name: seat.name, player: seat.player, address: report.address, reason, type, recent: report.recent, total: report.total }
		const said = `${seat.name} sent what their client never does: ${reason} (${report.recent} in ${seconds} s, ${report.total} in all)`
		if (answer === 'ignore' || answer === undefined) return server.logger.debug('server', said, fields)
		server.logger.warn('server', said, fields)
		if (answer === 'kick') server.kick(seat.player, 'sent what the game does not let a player send')
		else if (answer === 'end') {
			this.failed = `The game ended: ${seat.name} sent what the game does not let a player send`
			server.end()
		}
	}

	/**
	 * Pauses the game for everyone, or lets it go on. A player's pause (`by`, from the `pause` command) ends by itself
	 * after its seconds, or when a seated player says `resume`; an admin's, when the admin says so. A player's pause is
	 * refused while an admin's holds: its timer would end the admin's
	 */
	pause(paused: boolean, by?: { player: PlayerId; seconds: number }): void {
		const { server, world } = this
		if (paused && by && this.pausedBy === 'admin') return
		this.unpause()
		this.host.speed = paused ? 0 : 1
		if (paused) {
			this.pausedBy = by?.player ?? 'admin'
			if (by) this.resumeTimer = setTimeout(() => this.pause(false), by.seconds * 1000)
		}
		for (const seat of server.seats) if (!seat.ai) world.message(seat.player, { key: paused ? 'gamePaused' : 'gameResumed' }, 'info')
		// paused, no tick goes by that would carry the message: it is told on the side too
		server.tellAll({ type: 'paused', paused, ...(paused && by && { player: by.player, seconds: by.seconds }) })
		const who = by ? server.seats.find((seat) => seat.player === by.player)?.name : undefined
		server.logger.info('server', paused ? `paused${who ? ` by ${who}, ${by!.seconds} s at most` : ''}` : 'resumed')
	}

	/** No pause on: its timer stopped */
	private unpause(): void {
		clearTimeout(this.resumeTimer)
		this.resumeTimer = undefined
		this.pausedBy = undefined
	}

	/**
	 * Every player left the game: it ends after a while (`abandonAfter`), unless one comes back. Nobody else would end it:
	 * the host stops with nobody to send to, the world with it, and no winner is ever decided
	 */
	abandon(): void {
		const after = this.server.options.abandonAfter ?? 60
		if (!Number.isFinite(after) || this.abandoned !== undefined) return
		this.server.logger.info('server', `everyone left: the game ends in ${after} seconds unless someone comes back`)
		this.abandoned = setTimeout(() => {
			this.abandoned = undefined
			if (!this.server.seats.some((each) => each.connected)) this.server.end()
		}, after * 1000)
	}

	/** Someone came back to the game, or it ended: it is not abandoned */
	keep(): void {
		clearTimeout(this.abandoned)
		this.abandoned = undefined
	}

	/**
	 * A line of where the host's time went since the last one: ticks a second against the game's rate, how long a tick
	 * of the simulation takes on average and at most, against the time a tick lasts, and the same for sending
	 */
	private printStats(): void {
		const { host, world, server } = this
		const timing = host.takeTiming()
		const budget = 1000 / world.tickRate
		const average = (total: number, count: number) => (count ? total / count : 0)
		const tick = average(timing.tickTime, timing.ticks)
		const send = average(timing.sendTime, timing.sends)
		const busy = ((timing.tickTime + timing.sendTime) / (timing.seconds * 1000)) * 100
		server.logger.info(
			'server',
			[
				`ticks ${(timing.ticks / timing.seconds).toFixed(1)}/s of ${world.tickRate}`,
				`step avg ${tick.toFixed(2)} ms, max ${timing.tickMax.toFixed(2)} ms (${((tick / budget) * 100).toFixed(1)}% of ${budget.toFixed(1)} ms)`,
				`send avg ${send.toFixed(2)} ms, max ${timing.sendMax.toFixed(2)} ms, ${(timing.sends / timing.seconds).toFixed(1)}/s`,
				`busy ${busy.toFixed(1)}%`,
				`${world.entities.size} entities, ${server.seats.filter((seat) => seat.connected).length} players and ${server.watching} watching`
			].join(' | ')
		)
	}

	/** Its timers stopped: no pause, no end looked out for or counted down to, no line of its time */
	stop(): void {
		this.keep()
		this.unpause()
		clearInterval(this.watcher)
		clearInterval(this.statsTimer)
	}

	/** The game is over: its timers stopped, the result told to everyone and kept. The game goes on being shown */
	async end(): Promise<GameResult> {
		const { server, world } = this
		const { options } = server
		this.stop()
		const result: GameResult = {
			game: options.mode.rules.id,
			mode: options.mode.id,
			winner: world.winner,
			duration: world.time,
			...((world.failure || this.failed) && { failed: world.failure?.message ?? this.failed }),
			seats: server.seats.map((seat) => {
				const team = world.player(seat.player).team
				return {
					...server.publicSeat(seat),
					outcome: world.winner === null ? 'none' : world.winner === team ? 'victory' : 'defeat'
				}
			})
		}
		this.hooks.onGameEnd?.(world, result)
		server.tellAll({ type: 'result', result })
		server.logger.info('server', `the game ended: ${result.seats.map((seat) => `${seat.name} ${seat.outcome}`).join(', ')}`)
		try {
			if (this.hooks.saveResult) await this.hooks.saveResult(result)
			else if (options.resultsDir) await writeResult(options.resultsDir, result)
		} catch (error) {
			server.logger.error('server', 'the result could not be kept', { error: errorFields(error) })
		}
		try {
			await options.ratings?.record(result)
		} catch (error) {
			server.logger.error('server', 'the ratings could not be kept', { error: errorFields(error) })
		}
		return result
	}
}
