import { checkpoint as checkpointEvent } from '#engine/engineEvents'
import { reloadGame } from '#engine/hotReload'
import { randomSeed } from '#engine/session/seed'
import { paceOf, savesOf } from './can'
import type { PlayerId } from '#engine/entity'
import { createWorldFromMap, type Rules, loadWorld } from '#engine/game'
import { errorFields, type LogEntry, Logger, rootLogger } from '#engine/log'
import type { GameMap } from '#engine/map'
import type { Message } from '#engine/messages'
import { type NavigationBuild, navigationData } from '#engine/navigation/builds'
import { saveWorld, type WorldSave } from '#engine/save'
import type { World } from '#engine/world'
import type { SystemTiming } from '#engine/scheduler'
import type { SessionCan, SessionDebug } from './protocol'
import { type ConnectOptions, connectAs, MAX_JITTER, RemoteSession, SessionHost, type Transport } from './remote'

/*
 * The simulation off the page's thread (S54). A game played alone steps its world on the thread that draws: a tick that
 * takes long is a frame that is late. Here the world runs in a worker the page gives, and the page has a seat at it as
 * it would at a server's game: snapshots one way, commands the other, over the worker's messages. The game's code has to
 * be in the worker, and only the game's developer can put it there: the worker's file is theirs, one call
 * (`serveWorld(game, { onStart })`), made into a worker the way their bundler wants it; the library makes none. What
 * the page did by reaching into the world (holding the game for a menu, a step, a save, the checkpoint to retry from,
 * the debug tools' view, what the game says in its log) goes over the same messages.
 */

/**
 * What a worker is, as far as a game goes: a page's `Worker`, or Node's `worker_threads` one
 *
 * @beta
 */
export interface WorldWorkerLike {
	/** Sends a message to the worker, with objects to transfer rather than copy */
	postMessage(message: unknown, transfer?: unknown[]): void
	/** Listens for the worker's messages or errors, where the worker is a page's `Worker` */
	addEventListener?(type: 'message' | 'error', listener: (event: { data?: unknown; message?: string }) => void): void
	/** Stops a listener added with `addEventListener` */
	removeEventListener?(type: 'message' | 'error', listener: (event: { data?: unknown; message?: string }) => void): void
	/** Listens for the worker's messages or errors, where the worker is Node's `worker_threads` one */
	on?(type: 'message' | 'error', listener: (value: unknown) => void): void
	/** Stops a listener added with `on` */
	off?(type: 'message' | 'error', listener: (value: unknown) => void): void
}

/**
 * Where a worker hears and answers: a page's worker scope, or Node's `parentPort`
 *
 * @beta
 */
export interface WorldPort {
	/** Sends a message to the page, with objects to transfer rather than copy */
	postMessage(message: unknown, transfer?: unknown[]): void
	/** Listens for the page's messages, where the port is a worker scope */
	addEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void
	/** Listens for the page's messages, where the port is Node's `parentPort` */
	on?(type: 'message', listener: (value: unknown) => void): void
}

/**
 * What the page says a game in a worker is made from: plain data, which is all that crosses
 *
 * @beta
 */
export interface WorkerGame {
	/** A map of the game: the world is made from it. Or a save to go on from (`from`); or neither, where the worker makes its world in code */
	map?: GameMap
	/** A save to continue the game from, in place of a map */
	from?: WorldSave
	/** Who the player at the screen is: as the worker says (`ServeWorldOptions.player`), then the map's first with a start, when left out */
	player?: PlayerId
	/** The seed the world's random generator starts with */
	seed?: number
	/** Whether the player may use the debug tools, and sees everything from the start */
	debug?: boolean
	/** Whether the player sees the whole map from the start */
	reveal?: boolean
	/** Anything else the worker's own code is to know (`start`, `world`): plain data */
	args?: unknown
}

/**
 * What the worker's code that runs on a world is given (`ServeWorldOptions.onStart`, `beforePlay`): the player at the
 * screen, the map, what the page sent (`WorkerGame.args`), and a way to tell the page something
 *
 * @beta
 */
export interface WorkerGameContext {
	/** The player at the screen */
	player: PlayerId
	/** The map the world was made from, where it was made from one (or sent with a save) */
	map?: GameMap
	/** What the page sent for the worker's own code (`WorkerGame.args`): plain data */
	args: unknown
	/**
	 * Tells the page something, while this game lasts: plain data, as it crosses (a mission won and what it carries on).
	 * The page hears it on its session (`WorkerSession.onTold`), in order with the game's ticks: what is told in a tick
	 * is heard before the snapshot of that tick. Said for nothing once the game has ended
	 */
	tell(data: unknown): void
}

/**
 * What the worker's file gives besides the game: its code that runs on the world, which cannot be sent
 *
 * @beta
 */
export interface ServeWorldOptions {
	/** A world made in code, where the page gives neither a map nor a save: generated ground, players of its own */
	world?: (context: { rules: Rules; seed: number; args: unknown; log: Logger }) => World | Promise<World>
	/** What the game does once a new world is made, before anyone plays: as `launch`'s `start`, which a worker's game has here */
	onStart?: (world: World, context: WorkerGameContext) => void | Promise<void>
	/**
	 * What the game does before anyone plays, a new world or one loaded from a save (`fresh`), after `onStart`: as
	 * `prepareGame`'s `beforePlay`, which a worker's game has here. What it listens to on the world it listens to for
	 * this game alone, as a loaded game has none of what the game before listened to
	 */
	beforePlay?: (world: World, context: WorkerGameContext & { fresh: boolean }) => void | Promise<void>
	/** Who the player at the screen is, where the page does not say */
	player?: (world: World, map?: GameMap) => PlayerId
	/**
	 * What the page is told of the world as the game starts, which it cannot reach into: where the player's base is, who
	 * the other side is. Plain data, as it crosses; the page reads it on its session (`WorkerSession.about`). Asked once
	 * the world is made and started (`onStart`), for a new game and for one loaded
	 */
	about?: (world: World, context: { player: PlayerId; map?: GameMap; args: unknown }) => unknown
	/** Where it hears: the worker's own scope when left out (a page's worker); Node's `parentPort` in a worker thread */
	port?: WorldPort
	/**
	 * A new version of the game, loaded again in the worker as the page asks (hot reload: the page's game took one, and
	 * a worker has no hot reload of its own). The game's module imported anew, so that the dev server gives it as it is
	 * now: `(version) => import(/* @vite-ignore *\/ `./index.ts?t=${version}`).then((module) => module.myGame)` (a path
	 * from the worker's file). Only ever asked for in the dev server. Without it, a game in the worker keeps the version it began with
	 */
	reload?: (version: number) => Promise<Rules | undefined> | Rules | undefined
}

/** What goes between the page and the worker besides the session's own text */
type ToWorker =
	| ({ vg: 'start' } & WorkerGame)
	| { vg: 'stop' }
	| { vg: 'reload' }
	| { vg: 'speed'; speed: number }
	| { vg: 'advance'; ticks: number }
	| { vg: 'save'; id: number }
	| { vg: 'navigation'; id: number; build: NavigationBuild }
	| { vg: 'profile'; on: boolean }

type FromWorker =
	| { vg: 'ready'; player: PlayerId; about?: unknown }
	| { vg: 'refused'; message: string; stack?: string }
	| { vg: 'saved'; id: number; save?: WorldSave; error?: string }
	| { vg: 'built'; id: number; data?: Uint8Array; error?: string }
	| { vg: 'checkpoint'; label: Message; save: WorldSave }
	| { vg: 'log'; entry: LogEntry }
	| { vg: 'timing'; tick: number; tickMax: number; send: number; systems: SystemTiming[] }
	| { vg: 'told'; data: unknown }

/** Milliseconds between two words of where the time went */
const TIMING_EVERY = 1000

const firstOfMap = (map: GameMap): PlayerId | undefined => (map.players.find((player) => player.start) ?? map.players[0])?.id

function firstOfWorld(world: World): PlayerId {
	for (const player of world.players.values()) if (!player.neutral && !player.creeps) return player.id
	throw new Error('The world has no player to play: every one of its players is neutral')
}

/**
 * What a game's worker file does: `serveWorld(game, { onStart })`. It waits for the page to say what to play (a map, a
 * save, or nothing for a world made here in code), makes the world, runs it by the clock, and seats the page's player
 * at it. A new game asked for ends the one before: a restart is the same worker, its navigation built already
 *
 * @public
 */
export function serveWorld(first: Rules, options: ServeWorldOptions = {}): void {
	/** The game's version now: the one it began with, or the one it took last (`reload`) */
	let game = first
	const port = options.port ?? (globalThis as unknown as WorldPort)
	const post = (message: FromWorker | string, transfer?: unknown[]) => port.postMessage(message, transfer)
	/** The game running now, and what ends it */
	let running: { host: SessionHost; hear: (text: string) => void; end: () => void } | undefined
	/** Whether the systems are measured, as the page's stats ask: off until they do */
	let profiling = false
	/** Each start has a number: one overtaken while its world was made is let go */
	let starts = 0

	const start = async (asked: WorkerGame) => {
		const mine = ++starts
		running?.end()
		running = undefined
		// what the world says goes to the page, which says it where it says its own: not twice, here too
		const log = new Logger()
		const stopLog = log.to((entry) => post({ vg: 'log', entry }))
		let world: World | undefined
		try {
			const seed = asked.seed ?? randomSeed()
			world = asked.from
				? await loadWorld(asked.from, { rules: game, log })
				: asked.map
					? await createWorldFromMap({ map: asked.map, rules: game, seed, log })
					: options.world
						? await options.world({ rules: game, seed, args: asked.args, log })
						: undefined
			if (!world) throw new Error('A game in a worker needs a map, a save to go on from, or a world made in the worker (serveWorld world)')
			if (mine !== starts) return world.dispose()
			world.errorPolicy ??= 'end'
			const player = asked.player ?? options.player?.(world, asked.map) ?? (asked.map && firstOfMap(asked.map)) ?? firstOfWorld(world)
			// what the game's code tells the page, while this game is the one played
			const context: WorkerGameContext = {
				player,
				map: asked.map,
				args: asked.args,
				tell: (data) => {
					if (mine === starts) post({ vg: 'told', data })
				}
			}
			// only a new game is started: one loaded goes on as it was
			if (!asked.from) await options.onStart?.(world, context)
			if (mine !== starts) return world.dispose()
			await options.beforePlay?.(world, { ...context, fresh: !asked.from })
			if (mine !== starts) return world.dispose()
			if (asked.reveal) world.fog.setRevealed(world.player(player).team, true)
			if (asked.debug) world.debugPlayers.add(player)

			const made = world
			// every tick goes to the page: there is no wire to spare, and the screen is as close to the world as it gets
			const host = new SessionHost(made, { ownsWorld: true, sendRate: made.tickRate, dropSilentAfter: Infinity })
			let hear: (text: string) => void = () => {}
			const transport: Transport = { send: (text) => post(text), onMessage: (handler) => (hear = handler), onClose: () => {}, close: () => {} }
			// the checkpoint to start again from, as the world stood at the end of the tick that marked it
			const stopCheckpoint = made.events.on(checkpointEvent, ({ label }) => {
				setTimeout(() => {
					if (running?.host === host) post({ vg: 'checkpoint', label, save: saveWorld(made) })
				}, 0)
			})
			// measured as the page's stats ask (`profile`): the next game as the one before
			made.scheduler.profiling = profiling
			const timingTimer = setInterval(() => {
				const timing = host.takeTiming()
				post({
					vg: 'timing',
					tick: timing.ticks ? timing.tickTime / timing.ticks : 0,
					tickMax: timing.tickMax,
					send: timing.sends ? timing.sendTime / timing.sends : 0,
					systems: made.scheduler.timing()
				})
			}, TIMING_EVERY)
			running = {
				host,
				hear: (text) => hear(text),
				end: () => {
					clearInterval(timingTimer)
					stopCheckpoint()
					stopLog()
					host.dispose()
				}
			}
			post({ vg: 'ready', player, about: options.about?.(made, { player, map: asked.map, args: asked.args }) })
			// a worker's messages are never lost nor reordered: each frame is the base of the next as it goes
			host.connect(player, transport, { inOrder: true })
			host.start()
		} catch (error) {
			stopLog()
			world?.dispose()
			if (mine === starts)
				post({
					vg: 'refused',
					message: error instanceof Error ? error.message : String(error),
					stack: error instanceof Error ? error.stack : undefined
				})
		}
	}

	const heard = (message: unknown) => {
		// the session's own words are text; everything else is said as an object
		if (typeof message === 'string') return running?.hear(message)
		const said = message as ToWorker
		if (typeof said !== 'object' || said === null) return
		switch (said.vg) {
			case 'start':
				return void start(said)
			case 'reload':
				return void (async () => {
					const world = running?.host.world
					if (!options.reload) {
						world?.log.warn('game', `${game.id} in a worker has no reload (serveWorld reload): it keeps the version it began with`)
						return
					}
					try {
						const next = await options.reload(Date.now())
						if (!next) return
						game = next
						if (world && running?.host.world === world) reloadGame(world, next)
					} catch (error) {
						world?.log.error(
							'game',
							`${game.id}'s new version could not be taken in the worker: ${error instanceof Error ? error.message : String(error)}`
						)
					}
				})()
			case 'stop':
				starts++
				running?.end()
				running = undefined
				return
			case 'speed':
				if (running) running.host.speed = said.speed
				return
			case 'advance':
				return running?.host.advance(said.ticks)
			case 'save':
				try {
					if (!running) throw new Error('There is no game to save')
					post({ vg: 'saved', id: said.id, save: saveWorld(running.host.world) })
				} catch (error) {
					post({ vg: 'saved', id: said.id, error: error instanceof Error ? error.message : String(error) })
				}
				return
			case 'navigation':
				// the page's own navigation (the ways it shows): built here, where the world's was, or kept from it
				return void navigationData(said.build).then(
					(data) => post({ vg: 'built', id: said.id, data }),
					(error: unknown) => post({ vg: 'built', id: said.id, error: error instanceof Error ? error.message : String(error) })
				)
			case 'profile':
				profiling = said.on
				if (running) running.host.world.scheduler.profiling = said.on
				return
		}
	}
	if (port.on) port.on('message', heard)
	else port.addEventListener?.('message', (event) => heard(event.data))
}

/**
 * A seat at a game run in a worker of this page (`workerSession`): a `RemoteSession` whose host is a message away,
 * with what a game played in the page has besides: its pace held and stepped (`speed`, `advance`), a save of it
 * (`save`), the checkpoint to start again from, what it says in its log, the debug tools' view, and where its time went
 *
 * @beta
 */
export class WorkerSession extends RemoteSession {
	/** What the world says (`World.log`), said again here: the page shows it with its own */
	log!: Logger
	/** The label and save of the last checkpoint the worker's game took, to retry from */
	checkpoint?: { label: Message; save: WorldSave }
	/** What the worker's file said of the world as the game started (`ServeWorldOptions.about`): plain data, none where it says nothing */
	about?: unknown
	/** The debug tools' view of the world, where they are on: over the session's own words, as a server's is */
	get debug(): SessionDebug | undefined {
		return this.debugView
	}
	/** Its pace held and stepped, saves of it, the debug tools' view where they are on, and where its time went and in which systems */
	override readonly can: SessionCan = {
		pace: paceOf(this),
		saves: savesOf(this),
		inspect: this.debugView,
		timing: { timing: () => this.timing(), profile: (on) => this.postToWorker({ vg: 'profile', on }) }
	}
	private pace = 1
	private timed?: { tick: number; tickMax: number; send: number; systems: SystemTiming[] }
	/** Milliseconds the page took to take in what the worker sent, each time, evened out: its share of a game run there */
	received = 0
	private postToWorker: (message: ToWorker) => void = () => {}
	private readonly saves = new Map<number, { done: (save: WorldSave) => void; failed: (error: Error) => void }>()
	private nextSave = 0
	private stopHearing: () => void = () => {}
	/** Who hears what the worker's code tells (`onTold`), and what it told before anyone listened */
	private readonly listening = new Set<(data: unknown) => void>()
	private readonly toldBefore: unknown[] = []

	/** What `workerSession` gives it once it is made: the way to the worker, and what stops hearing it */
	wire(post: (message: ToWorker) => void, log: Logger, stop: () => void): void {
		this.postToWorker = post
		this.log = log
		this.stopHearing = stop
	}

	/** What the worker said that is not the session's own text */
	heard(said: FromWorker): void {
		if (said.vg === 'checkpoint') this.checkpoint = { label: said.label, save: said.save }
		else if (said.vg === 'told') {
			if (this.listening.size) for (const listener of this.listening) listener(said.data)
			else this.toldBefore.push(said.data)
		} else if (said.vg === 'timing') this.timed = { tick: said.tick, tickMax: said.tickMax, send: said.send, systems: said.systems }
		else if (said.vg === 'saved') {
			const waiting = this.saves.get(said.id)
			this.saves.delete(said.id)
			if (said.save) waiting?.done(said.save)
			else waiting?.failed(new Error(said.error ?? 'The game could not be saved'))
		}
	}

	/**
	 * Hears what the worker's code tells the page (`WorkerGameContext.tell`): plain data, in order with the ticks. What
	 * it told before anyone listened is heard by the first listener, at once. Gives back what stops hearing it
	 */
	onTold(listener: (data: unknown) => void): () => void {
		this.listening.add(listener)
		for (const data of this.toldBefore.splice(0)) listener(data)
		return () => this.listening.delete(listener)
	}

	/**
	 * How far behind the newest tick the screen is shown, in ticks: one, and room for how unevenly they come (a tick
	 * that took long comes late). Less than over a wire, where two are kept in hand: there is no line to stall here
	 */
	override get delay(): number {
		return this.interval + Math.min(this.jitter, this.limits.maxJitter ?? MAX_JITTER) * this.tickRate * 2
	}

	/** The simulation speed multiplier the worker's game runs at, 0 pauses; setting it tells the worker */
	get speed(): number {
		return this.pace
	}

	set speed(speed: number) {
		this.pace = speed
		this.postToWorker({ vg: 'speed', speed })
	}

	/** Asks the worker to step the held game by this many ticks */
	advance(ticks = 1): void {
		this.postToWorker({ vg: 'advance', ticks })
	}

	/**
	 * Asks the worker to take a new version of the game (hot reload): it loads the game again itself, as its file says
	 * (`serveWorld` `reload`), and puts it into its world
	 */
	reloadGame(): void {
		this.postToWorker({ vg: 'reload' })
	}

	/** Asks the worker for a save of its world and resolves with it; rejects if the game ends first */
	save(): Promise<WorldSave> {
		return new Promise((done, failed) => {
			const id = ++this.nextSave
			this.saves.set(id, { done, failed })
			this.postToWorker({ vg: 'save', id })
		})
	}

	/** Where the worker's time went (tick, send and receive milliseconds and each system's), or undefined until it has said */
	timing(): { tick: number; tickMax: number; send: number; receive: number; systems: SystemTiming[] } | undefined {
		return this.timed && { ...this.timed, receive: this.received }
	}

	/** Ends the game in the worker. The worker is the page's: it stays, for the next game, until the page ends it */
	override dispose(): void {
		this.postToWorker({ vg: 'stop' })
		this.stopHearing()
		for (const waiting of this.saves.values()) waiting.failed(new Error('The game ended'))
		this.saves.clear()
		super.dispose()
	}
}

/**
 * What a seat at a worker's game is asked for: what to play (`WorkerGame`), and what `connect` takes
 *
 * @beta
 */
export interface WorkerSessionOptions extends WorkerGame, Pick<ConnectOptions, 'navigation' | 'maps'> {
	/** The game module's rules the worker's game runs, which the page needs the data of */
	rules: Rules
	/** The logger what the world says is said under, in the page: the root one when left out */
	log?: Logger
}

/** What cuts off the seat at the game a worker plays now, by the worker: a new game there ends it */
const lines = new WeakMap<object, () => void>()

/**
 * Plays a game in a worker, and seats this page's player at it: the worker's file calls `serveWorld` with the same
 * game. Settles once the world is made there and its welcome is in; fails with what the worker said went wrong
 *
 *     const session = await workerSession(new Worker(new URL('./game.worker.ts', import.meta.url), { type: 'module' }), { rules: game, map })
 *
 * @beta
 */
export async function workerSession(worker: WorldWorkerLike, options: WorkerSessionOptions): Promise<WorkerSession> {
	const { rules: game, navigation, maps, log: under, ...asked } = options
	let toSession: (text: string) => void = () => {}
	let closed: () => void = () => {}
	let session: WorkerSession | undefined
	const builds = new Map<number, { done: (data: Uint8Array) => void; failed: (error: Error) => void }>()
	let nextBuild = 0
	/** What the worker said of its world as it was ready, before there is a session to keep it */
	let about: unknown
	/** What the worker's code told before there is a session to hear it */
	const early: FromWorker[] = []
	// what the world says, with the game and the tick it said it in
	let saying: LogEntry | undefined
	const log = (under ?? rootLogger).child({ context: () => ({ game: saying?.game, tick: saying?.tick }) })
	// the game before on this worker is over as this one starts (`start` ends it there): its seat neither speaks to the
	// worker nor hears it from now on, though its page goes on showing it a while (an app's scene before the next is in)
	lines.get(worker)?.()
	let cut = false
	const post = (message: ToWorker | string) => {
		if (!cut) worker.postMessage(message)
	}

	let refuse: (error: Error) => void = () => {}
	const refused = new Promise<never>((_, reject) => (refuse = reject))
	// nobody may be waiting on it: a game that started is not refused
	refused.catch(() => {})

	const heard = (message: unknown) => {
		if (typeof message === 'string') {
			const began = performance.now()
			toSession(message)
			if (session) session.received += (performance.now() - began - session.received) * 0.1
			return
		}
		const said = message as FromWorker
		if (typeof said !== 'object' || said === null) return
		if (said.vg === 'refused') {
			const error = new Error(said.message)
			if (said.stack) error.stack = said.stack
			refuse(error)
		} else if (said.vg === 'log') {
			saying = said.entry
			log.log(said.entry.level, said.entry.category, said.entry.message, said.entry.fields)
			saying = undefined
		} else if (said.vg === 'built') {
			const waiting = builds.get(said.id)
			builds.delete(said.id)
			if (said.data) waiting?.done(said.data)
			else waiting?.failed(new Error(said.error ?? 'The navigation could not be built'))
		} else if (said.vg === 'ready') about = said.about
		else if (!session && said.vg === 'told') early.push(said)
		else session?.heard(said)
	}
	const broke = (error: unknown) => {
		const reason = new Error(
			`The game's worker stopped: ${error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error)}`
		)
		log.error('game', reason.message, { error: errorFields(error) })
		refuse(reason)
		closed()
	}
	const onMessage = (event: { data?: unknown }) => heard(event.data)
	if (worker.on) {
		worker.on('message', heard)
		worker.on('error', broke)
	} else {
		worker.addEventListener?.('message', onMessage)
		worker.addEventListener?.('error', broke)
	}
	const stop = () => {
		if (worker.off) {
			worker.off('message', heard)
			worker.off('error', broke)
		} else {
			worker.removeEventListener?.('message', onMessage)
			worker.removeEventListener?.('error', broke)
		}
	}

	lines.set(worker, () => {
		cut = true
		stop()
	})

	const transport: Transport = {
		send: (text) => post(text),
		onMessage: (handler) => (toSession = handler),
		onClose: (handler) => (closed = handler),
		close: () => {}
	}
	post({ vg: 'start', ...asked })
	try {
		session = await Promise.race([
			connectAs(
				transport,
				{
					rules: game,
					maps,
					// the page's own navigation is built in the worker, where the world's was: the page is never held for it
					navigation: {
						...navigation,
						builds: {
							builder: (build) =>
								new Promise<Uint8Array>((done, failed) => {
									const id = ++nextBuild
									builds.set(id, { done, failed })
									post({
										vg: 'navigation',
										id,
										build: {
											positions: build.positions.slice(),
											indices: build.indices.slice(),
											config: build.config,
											...(build.speeds && { speeds: { ...build.speeds, values: build.speeds.values.slice() } })
										}
									})
								})
						}
					}
				},
				(...made) => new WorkerSession(...made)
			),
			refused
		])
	} catch (error) {
		post({ vg: 'stop' })
		stop()
		throw error
	}
	session.wire(post, log, stop)
	session.about = about
	for (const said of early.splice(0)) session.heard(said)
	return session
}
