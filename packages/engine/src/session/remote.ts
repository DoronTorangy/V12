import { commandHandled, worldFailed } from '#engine/engineEvents'
import { hasGroundSpeeds, navigationSpeedOn } from '#engine/groundSpeed'
import { type DataKind, type DataValues, type GameData, mergeValues, redefineIn, redefinitions, restoreRedefinitions } from '#engine/gameData'
import { type GameCommandMessage, type GameHostMessage, type HostToPlayer, isServerMessage, readHostMessage, type ServerToPlayer } from './wire'
import { errorFields } from '#engine/log'
import type { GameMap, MapCamera, MapDoodad, MapEnvironment, MapPath, MapRegion } from '#engine/map'
import { footprintOf } from '#engine/defs'
import type { EntityId, PlayerId } from '#engine/entity'
import { formationPreview, type FormationUnit } from '#engine/formation'
import type { Rules } from '#engine/game'
import { createRegistry } from '#engine/game'
import { BuildGrid } from '#engine/grid'
import type { Vec2 } from '#engine/math'
import { AirNavigation } from '#engine/navigation/air'
import type { Navigation } from '#engine/navigation/navigation'
import { RecastNavigation, type RecastNavigationOptions } from '#engine/navigation/recast'
import { placementCells, siteOf } from '#engine/orders/build'
import type { Registry } from '#engine/registry'
import { loadTerrain, saveTerrain, type TerrainSave } from '#engine/terrainSave'
import {
	applyTerrainPatch,
	groundOf,
	isGroundChanges,
	MissingGround,
	savedGround,
	type SavedGround,
	terrainPatchProblem,
	applyGroundChanges
} from '#engine/ground'
import type { Terrain } from '#engine/terrain'
import { groundKnownTo } from '#engine/cellLayers'
import type { World } from '#engine/world'
import { type MessageRef, toMessage } from '#engine/messages'
import { LocalSession, endSharedCaptures, shareCaptures } from './local'
import { askDebug, DEBUG_EVERY, LocalDebug, RemoteDebug } from './debug'
import { type MotionReport, motionOf, type UnitMotion } from './motion'
import { type PredictedPlace, type PredictUnits, Predictor } from './predict'
import { apply, bytesByKey, type Delta, diff, type FogMessage, type Frame, quantize } from './delta'
import {
	type CampInfo,
	type EntityState,
	type FogState,
	type GameSession,
	isFiniteNumber,
	type PlayerCommand,
	PROTOCOL_VERSION,
	protocolMismatch,
	readMessage,
	type SessionEvent,
	type Snapshot,
	type SessionCan,
	type SessionDebug
} from './protocol'

/*
 * A session over a wire. The simulation runs on one side (`SessionHost`, a server or a page standing in for one), each
 * player's screen on the other (`RemoteSession`). Between them only text goes, as it would over a WebSocket: what the
 * host sends a player is what that player's `LocalSession` seat would give, as JSON, and what a player sends is their
 * commands. Everything the screen asks besides (the fog, whether it can build somewhere, the way a unit would walk) is
 * answered on its own side, from what it has been told
 */

/**
 * One end of a connection: text in, text out, in order
 *
 * @beta
 */
export interface Transport {
	/** Sends one text message to the other end */
	send(message: string): void
	/** What comes in from the other end. One handler: a later one takes the place of the one before */
	onMessage(handler: (message: string) => void): void
	/** Told when the other end closes */
	onClose(handler: () => void): void
	/** Closes the connection; the other end's `onClose` handler is told */
	close(): void
}

/**
 * An end of a `loopback`, which counts what it sends: for a budget of bandwidth
 *
 * @beta
 */
export interface LoopbackEnd extends Transport {
	/** Characters sent, a byte each as the JSON goes over a WebSocket of mostly ASCII */
	readonly bytesSent: number
	/** How many messages have been sent through this end */
	readonly messagesSent: number
}

/**
 * A connection inside the page, standing in for a network (`loopback`)
 *
 * @beta
 */
export interface LoopbackOptions {
	/** Milliseconds each message takes, one way */
	latency?: number
	/** Milliseconds a message may take on top of that, at random: never out of order, the way a WebSocket keeps it */
	jitter?: number
	/**
	 * The share of the snapshots that never arrive, 0..1, for what a lossy connection does to the screen. Only from the
	 * host: the welcome and the player's commands always do. The events of a snapshot lost are lost with it
	 */
	loss?: number
	/** Random numbers for jitter and loss: `Math.random` when left out (the simulation does not use it) */
	random?: () => number
}

/**
 * Two ends of a connection in the page, `[client, host]`: everything sent is text, delivered after the latency the
 * options give. The whole networked way, in one page and in tests
 *
 * @beta
 */
export function loopback(options: LoopbackOptions = {}): [LoopbackEnd, LoopbackEnd] {
	const { latency = 0, jitter = 0, loss = 0, random = Math.random } = options

	/** One end: what it is handed to deliver, and the transport its side holds */
	class End implements LoopbackEnd {
		peer!: End
		bytesSent = 0
		messagesSent = 0
		private handler: (message: string) => void = () => {}
		private closed: () => void = () => {}
		private open = true
		/** When the last message sent is due: none overtakes the one before */
		private last = 0

		constructor(private readonly lossy: boolean) {}

		send(message: string): void {
			if (!this.open) return
			this.bytesSent += message.length
			this.messagesSent++
			// snapshots only: the welcome comes first, and commands go the other way
			if (this.lossy && loss > 0 && message.startsWith('{"type":"delta"') && random() < loss) return
			const due = Math.max(performance.now() + latency + random() * jitter, this.last)
			this.last = due
			const { peer } = this
			setTimeout(() => peer.deliver(message), Math.max(due - performance.now(), 0))
		}

		deliver(message: string): void {
			if (this.open) this.handler(message)
		}

		onMessage(handler: (message: string) => void): void {
			this.handler = handler
		}

		onClose(handler: () => void): void {
			this.closed = handler
		}

		close(): void {
			this.shut()
			// the other end hears of it once what was on its way has arrived
			const { peer } = this
			setTimeout(() => peer.shut(), Math.max(this.last - performance.now(), latency, 0))
		}

		shut(): void {
			if (!this.open) return
			this.open = false
			this.closed()
		}
	}

	const client = new End(false)
	const host = new End(true)
	client.peer = host
	host.peer = client
	return [client, host]
}

// ---- what goes over the wire: `wire.ts`

/** Whether what a player sent as a command is one to look at: an object with a type. Its fields are its definition's to check */
const isCommand = (value: unknown): value is PlayerCommand =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as { type?: unknown }).type === 'string'

/**
 * Runs of equal values: how many 0s, then how many 1s, and so on
 *
 * @internal
 */
export function toRuns(cells: Uint8Array): number[] {
	const runs: number[] = []
	let value = 0
	let count = 0
	for (let i = 0; i < cells.length; i++) {
		const cell = cells[i] ? 1 : 0
		if (cell === value) count++
		else {
			runs.push(count)
			value = cell
			count = 1
		}
	}
	runs.push(count)
	return runs
}

/**
 * Cells back from `toRuns`, into `out`
 *
 * @internal
 */
export function fromRuns(runs: readonly number[], out: Uint8Array): Uint8Array {
	let at = 0
	let value = 0
	for (const run of runs) {
		out.fill(value, at, Math.min(at + run, out.length))
		at += run
		value ^= 1
	}
	return out
}

/** The fog for the wire: nothing of its cells when the whole map is lit, which they say nothing about then */
const fogMessage = (fog: FogState): FogMessage =>
	fog.revealed ? { revealed: true, visible: [], explored: [] } : { revealed: false, visible: toRuns(fog.visible), explored: toRuns(fog.explored) }

/** The runs of a team's fog, by its cells, as they were at a version of the fog: the seats of a team share them */
const fogRuns = new WeakMap<Uint8Array, { version: number; message: FogMessage }>()
const revealedFog: FogMessage = { revealed: true, visible: [], explored: [] }

/** The fog for the wire, its runs made once for every seat of a team while it stays as it is */
function fogMessageOf(fog: FogState): FogMessage {
	if (fog.revealed) return revealedFog
	const known = fogRuns.get(fog.visible)
	if (known && known.version === fog.version) return known.message
	const message = fogMessage(fog)
	fogRuns.set(fog.visible, { version: fog.version, message })
	return message
}

/**
 * What each state told was rounded to (`quantize`), by the very object: a state that did not change is the object it
 * was (`LocalSession` hands back what it told while it still says the truth), so it is rounded once and stays the same
 * object round after round, which the diff then passes over without looking inside (`diff`)
 */
const quantizedStates = new WeakMap<EntityState, EntityState>()
function quantizedOf(state: EntityState): EntityState {
	let made = quantizedStates.get(state)
	if (!made) quantizedStates.set(state, (made = quantize(state)))
	return made
}

/**
 * The entities of a frame as the wire has them (`quantize`), one list between the seats of a round told the very same
 * (the seats of a side, the observers: what they are told of an entity is one object between them, `LocalSession`), so
 * that it is rounded once and a diff of the same two lists is worked out once (`diff`). `made` is this round's so far
 */
function quantizedList(entities: readonly EntityState[], made: { told: readonly EntityState[]; sent: EntityState[] }[]): EntityState[] {
	for (const { told, sent } of made) {
		if (told.length !== entities.length) continue
		let alike = true
		for (let i = 0; i < told.length; i++) {
			if (told[i] !== entities[i]) {
				alike = false
				break
			}
		}
		if (alike) return sent
	}
	const sent = entities.map(quantizedOf)
	made.push({ told: entities, sent })
	return sent
}

/** How many units a player may predict, at most (`ConnectOptions.predict`) */
const MOST_PREDICTED = 16

/** Milliseconds between two pings, to measure the time to the host and back */
const PING_EVERY = 2000

/** Seconds of jitter the interpolation buffer makes room for, at most */
export const MAX_JITTER = 0.2

/**
 * Seconds with no snapshot after which the host is taken to have gone quiet, at the least (three of its usual gaps
 * between two where they are longer), as it does while its world stands still (a replay held, a game paused): the
 * screen then comes to the newest snapshot it has, there being nothing to make room for
 */
const QUIET = 0.5

/**
 * What a player's side keeps and how often it asks, set by `ConnectOptions`: each the number it has always been when
 * left out
 *
 * @beta
 */
export interface PlayerLimits {
	/** Milliseconds between two pings, to measure the time to the host and back. 2000 when left out */
	pingEvery?: number
	/** Seconds of jitter the interpolation buffer makes room for, at most: a spike of lateness is not waited out for good. 0.2 when left out */
	maxJitter?: number
	/**
	 * How many snapshots the screen is kept behind the newest, besides the room for jitter: 2 when left out, one of them
	 * in hand for a line that stalls. Nearer 1 a click is seen sooner, and a late snapshot is a moment's stop: for a game
	 * of one hero, told thirty times a second (`SessionHostOptions.sendRate`). Not under 1
	 */
	buffer?: number
	/** Snapshots waiting for the screen, at most: past that the oldest is folded into the next. 64 when left out */
	keptSnapshots?: number
	/** Events the folded snapshots carry together, at most: the newest kept. 2000 when left out */
	keptScreenEvents?: number
}

/**
 * Where a host's time went over a while: see `SessionHost.takeTiming`
 *
 * @beta
 */
export interface HostTiming {
	/** When the counting started, `performance.now()` */
	since: number
	/** How many simulation ticks were stepped in the period */
	ticks: number
	/** Milliseconds the ticks took, added up, and the longest */
	tickTime: number
	/** The longest a single tick took, in milliseconds */
	tickMax: number
	/** Rounds of sending everyone what changed */
	sends: number
	/** Milliseconds the rounds of sending took, added up */
	sendTime: number
	/** The longest a single round of sending took, in milliseconds */
	sendMax: number
	/**
	 * Where the sending's milliseconds went, added up over the seats: what each player may know taken from the world
	 * (`capture`), its positions rounded (`quantize`), the fog made runs (`fog`), what changed since the frame they
	 * have (`diff`), made text (`stringify`)
	 *
	 * @beta
	 */
	parts: { capture: number; quantize: number; fog: number; diff: number; stringify: number }
	/**
	 * Characters of the rounds' text, to every seat, before any compression of the wire
	 *
	 * @beta
	 */
	bytes: number
	/**
	 * Those characters by what they carry, when the host counts them (`SessionHostOptions.bytesByKey`): each field of
	 * the entities added and changed (`entity.health`, `entity.own.abilities`), the other parts (`rest.players`, `rest.fog`),
	 * `events`, `removed`, and the rest (ids, brackets) as `other`. They add up to `bytes`
	 *
	 * @beta
	 */
	keys?: Record<string, number>
}

const emptyTiming = (since: number, byKey = false): HostTiming => ({
	since,
	ticks: 0,
	tickTime: 0,
	tickMax: 0,
	sends: 0,
	sendTime: 0,
	sendMax: 0,
	parts: { capture: 0, quantize: 0, fog: 0, diff: 0, stringify: 0 },
	bytes: 0,
	...(byKey && { keys: {} })
})

/** Frames kept on either side, at most: more than a second and a half of ticks a player has not said it got */
const KEPT_FRAMES = 64

/**
 * Bytes of the frames kept for one player, at most (`SessionHostOptions.keptBytes`): 8 MB, some thirty frames of a
 * thousand units (a frame of them is about 250 KB). A player who has said nothing for longer is sent everything again
 */
const KEPT_BYTES = 8 * 1024 * 1024

/** What each list of entities a frame keeps takes as the wire writes it: one list between the seats of a side (`quantizedList`) */
const listBytes = new WeakMap<object, number>()

/** Entities of a list written out to tell what the list takes: the rest are taken to be as big */
const SAMPLED = 8

/**
 * What a frame kept for a player takes, about: its entities as the wire writes them (some of them written out, the rest
 * taken to be as big: writing out all of a thousand units' at every send costs more than the send itself), its fog,
 * its players
 */
function frameBytes(frame: Frame): number {
	const { entities, players } = frame.snapshot
	let bytes = listBytes.get(entities)
	if (bytes === undefined) {
		const sampled = Math.min(entities.length, SAMPLED)
		let written = 0
		for (let i = 0; i < sampled; i++) written += JSON.stringify(entities[Math.floor((i * entities.length) / sampled)]).length
		listBytes.set(entities, (bytes = sampled ? Math.round((written / sampled) * entities.length) : 0))
	}
	let fog = listBytes.get(frame.fog)
	if (fog === undefined) listBytes.set(frame.fog, (fog = JSON.stringify(frame.fog).length))
	let told = listBytes.get(players)
	if (told === undefined) listBytes.set(players, (told = JSON.stringify(players).length))
	return bytes + fog + told
}

/**
 * Snapshots waiting for the screen, at most (`RemoteSession.update`): three seconds of them at 20 a second. A page
 * whose screen stops asking (a tab in the background) folds the oldest into the next, their events kept, rather than
 * keeping every one for as long as it is away
 */
const KEPT_SNAPSHOTS = 64

/** Events the folded snapshots carry together, at most: the newest kept. What is the screen's only (the state is in the snapshot) */
const KEPT_SCREEN_EVENTS = 2000

// ---- the host

/** A player connected to a host */
interface Seat {
	transport: Transport
	session: LocalSession
	/** The debug tools' view of the world, for a player who may use them and asked (`debug`), and when it last went */
	debug?: { view: LocalDebug; sentAt: number }
	/** What was sent at each tick, until the player has said it got a later one */
	frames: Map<number, Frame>
	/** What each of those frames takes (`frameBytes`), and all of them together */
	frameSizes: Map<number, number>
	keptBytes: number
	/** The last tick the player said it got whose frame was still kept: deltas are made against it. None yet before the first */
	acked: number
	/** The last tick the player said it got at all, kept or not: what it has heard up to */
	heardUpTo: number
	/**
	 * The whole frame (a delta against nothing) last sent and not yet said to be had, and when it went: no other whole
	 * one goes until it is, or its answer is overdue (RV11)
	 */
	whole?: { tick: number; at: number }
	/**
	 * Events the player has not said it got: each batch by its own number (`n`, as talk goes out between ticks too, RV14),
	 * the tick it went out with, and when it last was sent
	 */
	events: { tick: number; n: number; events: SessionEvent[]; sentAt?: number }[]
	/** The number of the last batch of events made for the player */
	eventsMade: number
	/** When the frame of each tick went out, for the time an answer takes */
	sentAt: Map<number, number>
	/** Milliseconds from sending a frame to hearing it got there, evened out */
	roundTrip: number
	/** The tick of the world when the player last said it got something, or connected */
	heard: number
	/** What the host answers of its own, with the next snapshot: commands the limit let go, refused (`allow`) */
	answers: SessionEvent[]
	/** The parts of the ground sent: each goes once */
	groundSent: Set<number>
	/** The units whose movement the player predicts: how they move goes with each delta (`Delta.motion`). None before it asks */
	predicts?: EntityId[]
	/** The last of its commands that was carried out in a tick, and the tick: told with the movement */
	done?: [seq: number, tick: number]
	/** The number of the last command carried out between ticks (talk), which says nothing of those waiting for one */
	aside?: number
	/** The transport loses nothing and keeps the order (`connect`'s `inOrder`): what went is had, with no answer waited for */
	inOrder: boolean
}

/**
 * What a `SessionHost` is made with: its send rate, catching-up limit, watchdog and error callbacks and whether it owns its world
 *
 * @beta
 */
export interface SessionHostOptions {
	/** Snapshots a second sent to each player, at most: the simulation runs at its tick rate all the same. 20 when left out */
	sendRate?: number
	/**
	 * Ticks one update catches up at most. A host that fell further behind (a stall, a machine too slow for the game)
	 * lets the rest go, and the game runs slower for a moment, rather than spiralling. 8 when left out
	 */
	maxTicksPerUpdate?: number
	/** Told of a tick that took longer than a tick lasts, with how many milliseconds: the watchdog */
	onSlowTick?: (milliseconds: number, tick: number) => void
	/**
	 * Told when stepping the world threw, running by the clock (`start`): the host has stopped by then, and what
	 * becomes of the game is whoever runs it's to say. Said in the world's log, and nothing more, when left out. An
	 * error is never a reason for the process to go
	 */
	onError?: (error: unknown) => void
	/**
	 * The world is the host's, and goes with it (`dispose`): for a server's game, or a game run in the page behind a
	 * wire. Not for a world the page plays itself and only lets others watch (`recordGame`, `shareGame`). No when left out
	 */
	ownsWorld?: boolean
	/**
	 * Seconds of the game a player may go without saying it got what it was sent, before its seat is closed: what is
	 * kept for it to send again (the events it has not said it got) would grow for as long as it says nothing. 15 when
	 * left out; `Infinity` never closes one
	 */
	dropSilentAfter?: number
	/**
	 * Ticks of events kept for a player who has not said they got them, at most: past that the oldest that already went
	 * are let go, not sent again. They are there already over a transport that loses nothing (a worker, a WebSocket),
	 * so this bounds only a player who goes on hearing but has stopped answering (a page frozen in the background). 600
	 * when left out
	 *
	 * @beta
	 */
	keptEvents?: number
	/**
	 * Frames kept for each player to make a delta against, at most: a player who says nothing for longer is sent
	 * everything again, once, and nothing more until it answers (or its answer is overdue); an answer to a frame let go
	 * still says the player is there. 64 when left out (more than a second and a half of ticks)
	 *
	 * @beta
	 */
	keptFrames?: number
	/**
	 * Bytes of the frames kept for each player, at most, summed (what each takes as the wire writes it): a player who
	 * says nothing while a thousand units fight is sent everything again sooner than `keptFrames` would. 8 MB when left
	 * out
	 *
	 * @beta
	 */
	keptBytes?: number
	/**
	 * Characters of the ground in one message, for a player who does not have the map and asks for it a part at a
	 * time: well under what a connection holds. 262144 when left out
	 *
	 * @beta
	 */
	groundPart?: number
	/**
	 * Whether `takeTiming` says what the characters sent were spent on, field by field (`HostTiming.keys`): what a
	 * measure of the wire asks for (`net.bench.ts`), at the cost of writing each field again. No when left out
	 *
	 * @beta
	 */
	bytesByKey?: boolean
}

/**
 * Runs a world for players connected to it over transports: the server's job, done anywhere. It steps the world by
 * the clock (`start`) or by hand (`update`), and at most `sendRate` times a second sends every player what changed in
 * what they may know (`Delta`), as their `LocalSession` seat sees it: against the last tick they said they got, with
 * the events they have not. Their commands come in as they arrive, and go in at the next tick
 *
 * @beta
 */
export class SessionHost {
	private readonly seats = new Set<Seat>()
	private accumulator = 0
	private sinceSent = Infinity
	private timer?: ReturnType<typeof setInterval>
	private last = 0
	private readonly sendEvery: number
	/** Simulation speed multiplier, 0 pauses */
	speed = 1

	constructor(
		/** The world the host steps and sends its players views of */
		readonly world: World,
		options: SessionHostOptions = {}
	) {
		this.sendEvery = 1 / (options.sendRate ?? 20)
		this.maxTicks = options.maxTicksPerUpdate ?? 8
		this.onSlowTick = options.onSlowTick
		this.ownsWorld = options.ownsWorld ?? false
		this.dropSilentAfter = options.dropSilentAfter ?? 15
		this.keptEvents = options.keptEvents ?? 600
		this.keptFrames = Math.max(2, options.keptFrames ?? KEPT_FRAMES)
		this.keptBytes = Math.max(1, options.keptBytes ?? KEPT_BYTES)
		this.groundPart = Math.max(1, options.groundPart ?? GROUND_PART)
		this.byKey = options.bytesByKey ?? false
		this.timing = emptyTiming(performance.now(), this.byKey)
		this.onError = options.onError
		// a game that ends on an error says so to everyone at it, once
		this.stopFailed = world.events.on(worldFailed, (failure) => {
			for (const seat of this.seats) this.post(seat, { type: 'failed', message: failure.message })
		})
		// (told once the tick is over: the world's tick is the one it was done in)
		this.stopHandled = world.events.on(commandHandled, ({ player, seq }) => {
			for (const seat of this.seats) if (seat.predicts && seat.session.playerId === player && seat.aside !== seq) seat.done = [seq, world.tick]
		})
	}

	private readonly onError?: (error: unknown) => void
	private readonly stopFailed: () => void
	private readonly stopHandled: () => void

	private readonly dropSilentAfter: number
	private readonly keptFrames: number
	private readonly keptBytes: number
	private readonly groundPart: number
	private readonly keptEvents: number
	/** Whether the characters sent are counted by what they carry (`bytesByKey`) */
	private readonly byKey: boolean

	private readonly ownsWorld: boolean

	private readonly maxTicks: number
	private readonly onSlowTick?: (milliseconds: number, tick: number) => void

	/**
	 * Seats a player at the world, on the host's end of a transport. The welcome goes out at once: everything the player
	 * may know, also to one who comes back. `readOnly` for who only watches: their commands go nowhere but their lines
	 * of chat and their pings, which go to who watches alone (`observers`, said by `name`); and with `observer` they see
	 * everything, from `player`'s side. `allow` decides on each command before it goes in: a limit of how many, a game
	 * paused. One it lets go is answered, refused (the `command` event of its `seq`): with what it gives for why, or
	 * `cannotDoThat` for `false`. `inOrder` for a transport that loses nothing and keeps the order (a worker's messages):
	 * each frame is the base of the next once it went, with no answer waited for, so the player always gets what changed
	 * since the frame it has, and takes it in without looking over the rest
	 */
	connect(
		player: PlayerId,
		transport: Transport,
		options: { readOnly?: boolean; observer?: boolean; allow?: () => boolean | MessageRef; name?: string; inOrder?: boolean } = {}
	): void {
		const session = new LocalSession(this.world, player, { observer: options.observer })
		const seat: Seat = {
			transport,
			session,
			frames: new Map(),
			frameSizes: new Map(),
			keptBytes: 0,
			acked: -1,
			heardUpTo: -1,
			events: [],
			eventsMade: 0,
			sentAt: new Map(),
			roundTrip: 100,
			heard: this.world.tick,
			answers: [],
			groundSent: new Set(),
			inOrder: options.inOrder ?? false
		}
		this.seats.add(seat)
		transport.onMessage((text) => {
			// the player's word, of any shape: what is not as it should be is dropped (a command's fields are checked
			// further on, by its definition)
			const message = readMessage(text)
			if (!message) return
			if (message.type === 'ack') {
				if (isFiniteNumber(message.tick)) this.acknowledge(seat, message.tick, isFiniteNumber(message.events) ? message.events : undefined)
			} else if (message.type === 'ping') {
				if (isFiniteNumber(message.at)) this.post(seat, { type: 'pong', at: message.at })
			} else if (message.type === 'ground') {
				// a part of the ground the world started as, one at a time as asked: never more than a part waits to go
				// (each part once: a screen asks for each once, and the ground is many times what asks for it, RV37)
				const parts = this.groundParts()
				const { part } = message
				if (parts && Number.isInteger(part) && (part as number) >= 0 && (part as number) < parts.length && !seat.groundSent.has(part as number)) {
					seat.groundSent.add(part as number)
					this.post(seat, { type: 'ground', part: part as number, parts: parts.length, text: parts[part as number] })
				}
			} else if (message.type === 'predict') {
				// how units move goes to who may command them, and a few at the most: an army is not predicted
				const { units } = message
				if (!options.readOnly && Array.isArray(units)) seat.predicts = units.filter(isFiniteNumber).slice(0, MOST_PREDICTED)
			} else if (message.type === 'debug') {
				// only a player the world lets use the debug tools (`world.debugPlayers`): anyone can send anything
				if (!this.world.debugPlayers.has(player)) return
				seat.debug ??= { view: new LocalDebug(this.world), sentAt: -Infinity }
				askDebug(seat.debug.view, message)
				seat.debug.sentAt = -Infinity
			} else if (message.type === 'command' && options.readOnly) {
				// who watches says a line or marks a spot, for who watches alone: nothing else of theirs goes in
				const { command } = message
				if (!isCommand(command) || (command.type !== 'chat' && command.type !== 'ping')) return
				session.send({ ...command, to: 'observers', by: options.name ?? 'A watcher' } as PlayerCommand)
				this.heardOutside = true
			} else if (message.type === 'command') {
				// every command counts against the limit, one of no shape as well (RV37)
				const allowed = options.allow?.() ?? true
				const seq = isFiniteNumber(message.seq) ? message.seq : undefined
				if (!isCommand(message.command)) return
				// what who watches says is theirs: a player's line to them would tell them what the side knows
				if ((message.command.type === 'chat' || message.command.type === 'ping') && (message.command as { to?: unknown }).to === 'observers') return
				if (allowed === true) {
					const aside = !!this.world.registry.command(message.command.type)?.outsideTick
					if (aside) seat.aside = seq
					session.send(message.command, seq)
					// talk, carried out at once: told now, a paused game's too (RV14)
					if (aside) this.heardOutside = true
				}
				// one let go is answered, refused: a screen waits on its number otherwise (RV14)
				else if (seq !== undefined) seat.answers.push({ type: 'command', seq, refusal: allowed ? toMessage(allowed) : { key: 'cannotDoThat' } })
			}
		})
		transport.onClose(() => this.leave(seat))
		const { registry } = this.world
		this.post(seat, {
			type: 'welcome',
			protocol: PROTOCOL_VERSION,
			player,
			tickRate: this.world.tickRate,
			game: registry.game,
			hash: registry.dataHash,
			// the cells changed out of the player's sight as their team last saw them (RV7)
			terrain: savedGround(
				groundKnownTo(this.world, options.observer ? undefined : this.world.player(player).team),
				this.world.ground,
				this.world.registry.module?.maps,
				this.world.registry.module ?? {}
			),
			...(this.world.map.environment && { environment: this.world.map.environment }),
			...(this.world.map.doodads.length > 0 && { doodads: [...this.world.map.doodads] }),
			...(this.world.map.regions.length > 0 && { regions: [...this.world.map.regions] }),
			...(this.world.map.cameras.length > 0 && { cameras: [...this.world.map.cameras] }),
			...(this.world.map.paths.length > 0 && { paths: [...this.world.map.paths] }),
			// (looked at, not made: a world nothing was changed of has none, nor its save)
			...(this.world.states.has(redefinitions) && { redefinitions: structuredClone(this.world.state(redefinitions)) }),
			first: this.deltaFor(seat),
			...(options.observer ? { observer: true } : {}),
			...(this.world.debugPlayers.has(player) && { debug: true })
		})
	}

	/** The ground the world started as, whole, in parts small enough to go one at a time: made the first time one is asked for */
	private groundParts(): string[] | undefined {
		const base = this.world.ground
		if (!base) return undefined
		if (!this.ground) {
			const text = JSON.stringify(saveTerrain(base.terrain))
			this.ground = []
			for (let i = 0; i < text.length; i += this.groundPart) this.ground.push(text.slice(i, i + this.groundPart))
		}
		return this.ground
	}

	private ground?: string[]

	/** The player has the frame of `tick`: what comes next is made against it, and what it has is not sent again */
	private acknowledge(seat: Seat, tick: number, events?: number): void {
		// the batches of events it says it got, the talk between two ticks too
		if (events !== undefined) seat.events = seat.events.filter((sent) => sent.n > events)
		// (never a tick not there yet: what is said to be had is let go)
		if (tick <= seat.heardUpTo || tick > this.world.tick) return
		// heard, whether the frame it got is still kept or was let go: a player whose answers take longer than the frames
		// kept last still answers, and is not let go as silent (RV11)
		seat.heardUpTo = tick
		seat.heard = this.world.tick
		const sent = seat.sentAt.get(tick) ?? (seat.whole?.tick === tick ? seat.whole.at : undefined)
		if (sent !== undefined) seat.roundTrip += (performance.now() - sent - seat.roundTrip) * 0.2
		if (seat.whole && tick >= seat.whole.tick) seat.whole = undefined
		for (const kept of seat.sentAt.keys()) if (kept <= tick) seat.sentAt.delete(kept)
		seat.events = seat.events.filter((sent) => sent.tick > tick)
		// a base for the deltas from now on, where its frame is still kept
		if (!seat.frames.has(tick)) return
		seat.acked = tick
		for (const kept of [...seat.frames.keys()]) if (kept < tick) this.forget(seat, kept)
	}

	/**
	 * Whether a player is sent nothing this round: it has no frame kept to make a delta against, and the whole one it
	 * was sent last is on its way still. Another would be as big, and come no sooner than the answer to the first
	 */
	private holding(seat: Seat, now: number): boolean {
		return !!seat.whole && !seat.frames.has(seat.acked) && now - seat.whole.at <= seat.roundTrip * 1.5 + this.sendEvery * 1000
	}

	private leave(seat: Seat): void {
		if (!this.seats.delete(seat)) return
		seat.session.dispose()
		seat.debug?.view.dispose()
		// running by the clock for nobody: stops, until someone connects and it is started again
		if (this.seats.size === 0) this.stop()
	}

	/** How many players are connected */
	get players(): number {
		return this.seats.size
	}

	/**
	 * How much the host keeps for each connected player, for a test of its limits (`keptFrames`, `keptEvents`): the
	 * frames it may make a delta against, when each was sent, and the events not yet said to be had
	 *
	 * @internal
	 */
	kept(): { frames: number; bytes: number; sentAt: number; events: number }[] {
		return [...this.seats].map((seat) => ({ frames: seat.frames.size, bytes: seat.keptBytes, sentAt: seat.sentAt.size, events: seat.events.length }))
	}

	private post(seat: Seat, message: GameHostMessage): void {
		seat.transport.send(JSON.stringify(message))
	}

	/** Lets `dt` seconds pass: the ticks that fit into it, then what changed to everyone, when it is time to send */
	update(dt: number): void {
		const { world } = this
		let stepped = false
		this.accumulator += dt * this.speed * world.cheats.speed
		if (world.cheats.speed === 0 && this.speed > 0 && world.debugWaiting) this.accumulator += world.dt
		this.sinceSent += dt
		let ticks = 0
		while (this.accumulator >= world.dt) {
			if (ticks++ >= this.maxTicks) {
				// too far behind to catch up: the rest is let go
				this.accumulator = 0
				break
			}
			const began = performance.now()
			world.step()
			const took = performance.now() - began
			const { timing, totals } = this
			timing.ticks++
			timing.tickTime += took
			timing.tickMax = Math.max(timing.tickMax, took)
			totals.ticks++
			totals.tickTime += took
			totals.lastTick = took
			if (took > world.dt * 1000) this.onSlowTick?.(took, world.tick)
			this.accumulator -= world.dt
			stepped = true
		}
		// talk heard between ticks goes out with no tick to wait for: a paused game's too (RV14)
		if (stepped || this.heardOutside) this.sendDue()
	}

	/** What the debug tools of a seat follow, as the world stands: when they follow, list or log anything */
	private sendDebug(seat: Seat, debug: NonNullable<Seat['debug']>, now: number): void {
		debug.sentAt = now
		const { view } = debug
		view.refresh()
		if (!view.inspection && !view.world && !view.logging) return
		this.post(seat, { type: 'debug', inspection: view.inspection, world: view.world, log: view.logging ? [...view.log()] : [] })
	}

	/** Moves the game on by `ticks` at the next update, however fast it goes: a step of a held game (`speed` 0) */
	advance(ticks = 1): void {
		this.accumulator += this.world.dt * Math.max(0, Math.floor(ticks))
	}

	/**
	 * Sends everyone what changed, when it is time to, for a world something else steps: the page's own game, shared with
	 * those who watch it (`shareGame`). `dt` is the seconds since the last call. Nothing goes while the world stands still
	 */
	publish(dt: number): void {
		this.sinceSent += dt
		if (this.world.tick !== this.sentTick || this.heardOutside) this.sendDue()
	}

	/** The tick what changed went out at last */
	private sentTick = -1
	/** Talk was carried out since what changed went out last: it goes out with no tick to wait for (RV14) */
	private heardOutside = false

	/** What changed to everyone, when the rate allows */
	private sendDue(): void {
		if (this.sinceSent < this.sendEvery) return
		this.sentTick = this.world.tick
		this.heardOutside = false
		// what was over carries on to the next: updates a tick apart still send at the rate asked, on average
		this.sinceSent = Math.min(this.sinceSent - this.sendEvery, this.sendEvery)
		const began = performance.now()
		const silent = this.dropSilentAfter * this.world.tickRate
		// every seat is captured from the same world: what everyone is told of an entity is described once between them
		shareCaptures(this.world)
		this.roundEntities = []
		try {
			for (const seat of [...this.seats]) {
				// one who has said nothing for long is let go: everything it was not sent again would pile up for it
				if (this.world.tick - seat.heard > silent) {
					seat.transport.close()
					this.leave(seat)
				} else if (this.holding(seat, began)) {
					// it is owed this tick: told at the next round though the world stands still by then (`publish`)
					this.sentTick = -1
				} else {
					const delta = this.deltaFor(seat)
					const made = performance.now()
					const text = JSON.stringify({ type: 'delta', ...delta } satisfies GameHostMessage)
					this.timing.parts.stringify += performance.now() - made
					this.timing.bytes += text.length
					if (this.timing.keys) bytesByKey(delta, text, this.timing.keys)
					seat.transport.send(text)
				}
				if (seat.debug && began - seat.debug.sentAt >= DEBUG_EVERY) this.sendDebug(seat, seat.debug, began)
			}
		} finally {
			endSharedCaptures(this.world)
			this.roundEntities = []
		}
		const took = performance.now() - began
		const { timing, totals } = this
		timing.sends++
		timing.sendTime += took
		timing.sendMax = Math.max(timing.sendMax, took)
		totals.sends++
		totals.sendTime += took
	}

	/**
	 * Where the host's time went since it was last asked (`takeTiming`): ticks of the simulation, and rounds of sending
	 * everyone what changed (the snapshots, the diffs, the JSON), each in milliseconds, added up and at most
	 */
	private timing: HostTiming

	/**
	 * Where the host's time went since it started, never counted anew: ticks and rounds of sending, with the
	 * milliseconds they took, and how long the last tick took. What a server's numbers are made of (`/metrics`)
	 */
	readonly totals = { ticks: 0, tickTime: 0, lastTick: 0, sends: 0, sendTime: 0 }

	/** Where the time went since the last call, and starts counting anew: for a server to print */
	takeTiming(): HostTiming & { seconds: number } {
		const now = performance.now()
		const timing = { ...this.timing, seconds: (now - this.timing.since) / 1000 }
		this.timing = emptyTiming(now, this.byKey)
		return timing
	}

	/** The lists of entities told this round so far, and what each was sent as, for the seats told the same to share one (`quantizedList`) */
	private roundEntities: { told: readonly EntityState[]; sent: EntityState[] }[] = []

	/** What the player knows now, as what changed since the tick they last said they got */
	private deltaFor(seat: Seat): Delta {
		const { session } = seat
		const { parts } = this.timing
		const began = performance.now()
		const snapshot = session.snapshot()
		const captured = performance.now()
		const told = seat.answers.length ? [...snapshot.events, ...seat.answers.splice(0)] : snapshot.events
		if (told.length) seat.events.push({ tick: snapshot.tick, n: ++seat.eventsMade, events: told })
		// a player who hears but does not answer: the oldest that went already are let go
		let over = seat.events.length - this.keptEvents
		while (over-- > 0 && seat.events[0].sentAt !== undefined) seat.events.shift()
		const entities = quantizedList(snapshot.entities, this.roundEntities)
		const quantized = performance.now()
		const fog = fogMessageOf(session.fog())
		const fogged = performance.now()
		const frame: Frame = {
			snapshot: { ...snapshot, entities, events: [] },
			fog,
			camps: session.camps().map((camp) => ({ ...camp })),
			team: session.team
		}
		// events go once, and again only when the answer that they got there is overdue: lost on the way
		const now = performance.now()
		const overdue = seat.roundTrip * 1.5 + this.sendEvery * 1000
		const events = seat.events.filter((sent) => sent.sentAt === undefined || now - sent.sentAt > overdue)
		for (const sent of events) sent.sentAt = now
		const base = seat.frames.get(seat.acked)
		const delta: Delta = {
			...diff(base, frame, this.world.registry),
			events: events.map(({ tick, n, events }) => ({ tick, n, events })),
			...(seat.predicts && { motion: this.motionFor(seat, seat.predicts) })
		}
		if (!base) seat.whole = { tick: frame.snapshot.tick, at: now }
		parts.capture += captured - began
		parts.quantize += quantized - captured
		parts.fog += fogged - quantized
		parts.diff += performance.now() - fogged
		this.keep(seat, frame)
		// what goes is had (`inOrder`): the base of the next, the frames before it let go
		if (seat.inOrder) {
			seat.acked = frame.snapshot.tick
			seat.whole = undefined
			for (const kept of [...seat.frames.keys()]) if (kept < seat.acked) this.forget(seat, kept)
		}
		seat.sentAt.set(frame.snapshot.tick, now)
		if (seat.sentAt.size > this.keptFrames) seat.sentAt.delete(seat.sentAt.keys().next().value!)
		return delta
	}

	/** How the units move that a player predicts: its own, or those it may command, alive and on the map */
	private motionFor(seat: Seat, ids: readonly EntityId[]): MotionReport {
		const units: UnitMotion[] = []
		for (const id of ids) {
			const entity = this.world.get(id)
			const motion = entity && this.world.mayCommand(seat.session.playerId, entity) ? motionOf(this.world, entity) : undefined
			if (motion) units.push(motion)
		}
		return { ...(seat.done && { done: seat.done }), units }
	}

	/**
	 * Keeps the frame a player was sent, to make the next delta against: the oldest let go past `keptFrames` of them or
	 * `keptBytes` together, the newest kept whatever it takes. A player who says nothing for long is sent everything
	 * again, once its base is no longer kept
	 */
	private keep(seat: Seat, frame: Frame): void {
		const { tick } = frame.snapshot
		const bytes = frameBytes(frame)
		seat.frames.set(tick, frame)
		seat.frameSizes.set(tick, bytes)
		seat.keptBytes += bytes
		while (seat.frames.size > 1 && (seat.frames.size > this.keptFrames || seat.keptBytes > this.keptBytes))
			this.forget(seat, seat.frames.keys().next().value!)
	}

	/** Lets go of a frame kept for a player */
	private forget(seat: Seat, tick: number): void {
		if (!seat.frames.delete(tick)) return
		seat.keptBytes -= seat.frameSizes.get(tick) ?? 0
		seat.frameSizes.delete(tick)
	}

	/** Runs the world by the clock, `rate` updates a second, until `stop` or `dispose` */
	start(rate = this.world.tickRate): void {
		this.stop()
		this.last = performance.now()
		this.timer = setInterval(() => {
			const now = performance.now()
			// a tab in the background is held back: it catches up a little at a time, not all at once
			const dt = Math.min((now - this.last) / 1000, 0.25)
			this.last = now
			try {
				this.update(dt)
			} catch (error) {
				// thrown out of a timer, it would end the process, and every other game with it: the host stops here
				this.stop()
				if (this.onError) this.onError(error)
				else this.world.log.error('server', 'stepping the game threw: it is stopped', { error: errorFields(error) })
			}
		}, 1000 / rate)
	}

	/** Stops stepping the world by the clock; does nothing if it was not started */
	stop(): void {
		if (this.timer !== undefined) clearInterval(this.timer)
		this.timer = undefined
	}

	/** Whether it runs by the clock */
	get running(): boolean {
		return this.timer !== undefined
	}

	/** Stops, and closes every connection. The world goes too, when it is the host's (`ownsWorld`) */
	/**
	 * Stops, and lets every player go: their connections closed, unless `closeTransports` is false (a server that keeps
	 * them for its lobby, after the game)
	 */
	dispose(options: { closeTransports?: boolean } = {}): void {
		this.stop()
		this.stopFailed()
		this.stopHandled()
		for (const seat of [...this.seats]) {
			if (options.closeTransports !== false) seat.transport.close()
			this.leave(seat)
		}
		if (this.ownsWorld) this.world.dispose()
	}
}

// ---- the player's side

/** A structure the player knows of, as it stands on their copy of the map */
interface Known {
	cellX: number
	cellZ: number
	w: number
	d: number
	/** The kind of resource it is, for a resource: what a building that goes up on one looks for (`builtOn`) */
	resource?: string
}

/**
 * What the player's side keeps of the map, to answer the screen without asking the host: a placement grid and the
 * ways to walk of the map as it was made, with the structures the player has seen on them. What they have not seen
 * is not there: a path preview never goes around a building in the dark, and gives it away
 */
export class ClientWorld {
	readonly grid: BuildGrid
	private readonly known = new Map<number, Known>()
	private readonly seen = new Set<number>()

	constructor(
		readonly terrain: Terrain,
		private readonly registry: Registry,
		readonly nav: Navigation,
		readonly air: Navigation
	) {
		this.grid = new BuildGrid(terrain)
	}

	/** Whether a resource of a kind that it knows of covers just this ground, with nothing it knows of standing on it */
	resourceAt(kind: string, cellX: number, cellZ: number, w: number, d: number): boolean {
		let found = false
		for (const structure of this.known.values()) {
			if (structure.cellX !== cellX || structure.cellZ !== cellZ || structure.w !== w || structure.d !== d) continue
			if (structure.resource !== kind) return false
			found = true
		}
		return found
	}

	/** Brings the structures up to date with a snapshot: those in it stand, those no longer in it are gone */
	sync(snapshot: Snapshot): void {
		const { seen, known } = this
		seen.clear()
		let changed = false
		for (const entity of snapshot.entities) {
			if (!this.registry.units.has(entity.type)) continue
			if (!this.registry.unit(entity.type).footprint) continue
			seen.add(entity.id)
			if (this.stand(entity)) changed = true
		}
		const gone: number[] = []
		for (const id of known.keys()) if (!seen.has(id)) gone.push(id)
		this.settle(gone, changed)
	}

	/**
	 * Brings the structures up to date with a snapshot made on the one before it, from what came and went alone: the
	 * last `added` of its entities (`apply` puts those that came after the rest), and the ids of those `removed`. What
	 * `sync` does, without looking over every entity of the map
	 */
	change(snapshot: Snapshot, added: number, removed: readonly number[]): void {
		const { entities } = snapshot
		let changed = false
		// gone first: one whose type changed under its id (a building upgraded) went and came again
		const gone = removed.filter((id) => this.known.has(id))
		for (const id of gone) this.release(id)
		for (let i = entities.length - added; i < entities.length; i++) {
			const entity = entities[i]
			if (!this.registry.units.has(entity.type) || !this.registry.unit(entity.type).footprint) continue
			if (this.stand(entity)) changed = true
		}
		this.settle([], changed || gone.length > 0, gone.length > 0)
	}

	/** Puts a structure on the map, where it is not on it yet: whether it was put */
	private stand(entity: EntityState): boolean {
		const { known, grid, nav } = this
		if (known.has(entity.id)) return false
		const def = this.registry.unit(entity.type)
		const site = siteOf(def, entity)
		const { w, d } = footprintOf(def)
		known.set(entity.id, { cellX: site.cellX, cellZ: site.cellZ, w, d, ...(def.resource && { resource: def.resource.id }) })
		grid.occupy(site.cellX, site.cellZ, w, d, entity.id)
		// what blocks the way is what the host treats as an obstacle: every structure, trees and mines too
		nav.addObstacle(entity.id, site)
		return true
	}

	/** Takes a structure off the map */
	private release(id: number): void {
		const structure = this.known.get(id)!
		this.known.delete(id)
		this.grid.release(structure.cellX, structure.cellZ, structure.w, structure.d, id)
		this.nav.removeObstacle(id)
	}

	/** Takes off those gone, gives the ground back to what stood on them, and has the navmesh take in what changed */
	private settle(gone: readonly number[], changed: boolean, released = false): void {
		for (const id of gone) this.release(id)
		released ||= gone.length > 0
		// what stood on another (a cursed mine on a gold mine) gave it its ground back
		if (released) for (const [id, structure] of this.known) this.grid.occupy(structure.cellX, structure.cellZ, structure.w, structure.d, id)
		// the navmesh takes in what changed as it updates
		if (changed || released) this.nav.update(0)
	}
}

/**
 * The host said no, with why: to come back to a game that is over, or a player let go. Trying again does not help
 *
 * @beta
 */
export class SessionRefused extends Error {
	constructor(
		/** Why the host refused, in words */
		readonly reason: string
	) {
		super(reason)
		this.name = 'SessionRefused'
	}
}

/**
 * A player's seat at a world that runs elsewhere, over a transport (see `connect`). It rebuilds what the host sends
 * as changes (`Delta`) into whole snapshots, keeping the objects of what did not change, says which ticks it got, and
 * answers the screen's questions from those and its own copy of the map (`ClientWorld`). No debug access, and no
 * checkpoints: those belong to a simulation in the page
 *
 * @beta
 */
export class RemoteSession implements GameSession {
	/**
	 * A seat over a wire can none of what a game in this page can (`SessionCan`), but the debug tools' view of the world
	 * for a player the host lets use them (`inspect`, said over the wire)
	 */
	readonly can: SessionCan
	/** The debug tools' view of the world, for a player the host lets use them (the welcome's `debug`) */
	protected get debugView(): SessionDebug | undefined {
		return this.remoteDebug
	}
	private readonly remoteDebug?: RemoteDebug
	/** The player this seat plays, as the host welcomed it */
	readonly playerId: PlayerId
	/** The team of that player; updated when a snapshot says it changed */
	team: number
	/** The ground, built from the welcome and the parts the host sent */
	readonly terrain: Terrain
	/** The map's look (sky, mist, light) from the welcome, when it has one */
	readonly environment?: MapEnvironment
	/** The map's scenery objects from the welcome */
	readonly doodads: readonly MapDoodad[]
	/** The map's named regions from the welcome */
	readonly regions: readonly MapRegion[]
	/** The map's named camera positions from the welcome */
	readonly cameras: readonly MapCamera[]
	/** The map's named paths from the welcome */
	readonly paths: readonly MapPath[]
	/** The definitions of the game, from the rules the player connected with */
	readonly registry: Registry
	/** Simulation ticks per second the host runs at, from the welcome */
	readonly tickRate: number
	/** How far, 0..1, the shown tick is between the last two snapshots, for blending the drawing */
	alpha = 1

	/** What the player knows by tick, for the deltas to come: from the base of the last one on */
	private readonly frames = new Map<number, Frame>()
	private latest: Frame
	private readonly incoming: Snapshot[] = []
	/** What the host's definitions were changed to while it ran (`world.redefine`), as this screen heard it */
	private readonly redefined: GameData = {}

	/** The number of the last batch of events that went to the screen (`Delta.events`): those sent again are not applied twice */
	private eventsUpTo = -1
	private readonly fogState: FogState
	private closed = false

	/*
	 * The interpolation buffer. The screen is shown a little behind the newest snapshot (`delay` ticks), always between
	 * two it has, so that what moves goes on moving smoothly however unevenly the snapshots arrive. Its own clock
	 * (`renderTick`) follows the host's: a little faster when it falls behind, a little slower when it gets ahead, and
	 * a jump ahead when it is far behind (never back: what was shown is not taken back). Once the host goes quiet (`QUIET`)
	 * it comes to the newest snapshot
	 */
	/** The tick the screen shows, between the last two snapshots given out */
	private renderTick?: number
	/** The tick of the snapshot given out last, and of the one before it */
	private shownTick: number
	private shownBefore: number
	/** Ticks between two snapshots, evened out */
	protected interval = 1
	/** How far off the time snapshots arrive at is from the ticks between them, in seconds, evened out */
	protected jitter = 0
	/** Seconds between two snapshots' arrivals, evened out: a seek's come as often as any, their ticks far apart */
	private gap = 0
	/** When the last snapshot arrived, and its tick */
	private arrival?: { at: number; tick: number }

	constructor(
		private transport: Transport,
		welcome: Extract<GameHostMessage, { type: 'welcome' }>,
		registry: Registry,
		private readonly map: ClientWorld,
		/** How much it keeps and how often it asks (`ConnectOptions`) */
		protected readonly limits: PlayerLimits = {},
		/** Which of the player's units are shown where they will be (`ConnectOptions.predict`) */
		predict?: PredictUnits
	) {
		this.playerId = welcome.player
		this.tickRate = welcome.tickRate
		this.observer = welcome.observer ?? false
		this.remoteDebug = welcome.debug ? new RemoteDebug((ask) => this.tell({ type: 'debug', ...ask })) : undefined
		this.can = this.remoteDebug ? { inspect: this.remoteDebug } : {}
		this.registry = registry
		this.terrain = map.terrain
		this.environment = welcome.environment
		this.doodads = welcome.doodads ?? []
		this.regions = welcome.regions ?? []
		this.cameras = welcome.cameras ?? []
		this.paths = welcome.paths ?? []
		// what the definitions were changed to before this player came, before anything is made of them
		restoreRedefinitions(registry, welcome.redefinitions)
		this.heardRedefined(welcome.redefinitions)
		const cells = this.terrain.width * this.terrain.depth
		this.fogState = {
			width: this.terrain.width,
			depth: this.terrain.depth,
			version: 0,
			revealed: false,
			visible: new Uint8Array(cells),
			explored: new Uint8Array(cells)
		}
		if (predict && !this.observer)
			this.predictor = new Predictor(
				{
					playerId: this.playerId,
					registry,
					tickRate: this.tickRate,
					findPath: (from, to) => map.nav.findPath(from, to),
					closestPoint: (point, reach) => map.nav.closestPoint(point, reach)
				},
				predict,
				(units) => this.closed || this.transport.send(JSON.stringify({ type: 'predict', units } satisfies GameCommandMessage))
			)
		const first = this.take(welcome.first)!
		this.latest = first
		this.team = first.team
		// the events that came with it are in the first snapshot the screen asks for
		this.incoming.length = 0
		this.shownTick = this.shownBefore = first.snapshot.tick
		this.attach(transport)
	}

	/** The player's own units that are shown where they will be, where the page asked for it */
	private readonly predictor?: Predictor

	/**
	 * Where the units are to be drawn that the page predicts (`ConnectOptions.predict`), as of the last `update`. Nothing
	 * where it predicts none
	 *
	 * @beta
	 */
	get predicted(): readonly PredictedPlace[] | undefined {
		return this.predictor?.places
	}

	/**
	 * The tick the predicted units are shown at, for a test that holds them against the host's
	 *
	 * @internal
	 */
	get predictedAt(): number | undefined {
		return this.predictor?.at
	}

	/** Talks through a transport from now on: what comes in is taken, and its closing is a drop */
	private attach(transport: Transport): void {
		this.transport = transport
		this.closed = false
		this.leaving = false
		transport.onMessage((text) => {
			const message = readHostMessage(text)
			if (message) this.receive(message)
		})
		transport.onClose(() => {
			// one closed before it is not this one's to say
			if (this.transport !== transport) return
			this.closed = true
			clearInterval(this.pinger)
			if (!this.leaving) this.onDisconnect?.()
		})
		this.sendPing()
		clearInterval(this.pinger)
		this.pinger = setInterval(() => this.sendPing(), this.limits.pingEvery ?? PING_EVERY)
	}

	/** Whether the host has gone */
	get disconnected(): boolean {
		return this.closed
	}

	/**
	 * Told when the connection drops, not by this side's leaving (`dispose`): to try again (`resume`), or to say the
	 * game is lost
	 */
	onDisconnect?: () => void
	/** This side closed it: not a drop */
	private leaving = false

	/**
	 * Goes on with the same game over a new connection, once the host has welcomed it there again (a server does, to who
	 * comes back with their seat's token): everything known sent again, and the screen catches up. What the host says
	 * besides the game before the welcome goes to `onServer`; a `refused` fails it with the reason, as does a connection
	 * that closes first, or a host that runs another game
	 */
	async resume(transport: Transport): Promise<void> {
		const welcome = await new Promise<Extract<GameHostMessage, { type: 'welcome' }>>((resolve, reject) => {
			transport.onClose(() => reject(new Error('The host closed the connection before it took the player back')))
			transport.onMessage((text) => {
				const message = readHostMessage(text)
				if (!message) return
				if (message.type === 'welcome') resolve(message)
				else if (message.type === 'refused') reject(new SessionRefused(String(message.reason ?? 'refused')))
				else if (isServerMessage(message)) this.onServer?.(message)
			})
		})
		const problem = welcomeProblem(welcome as unknown as Record<string, unknown>)
		if (problem) {
			transport.close()
			throw new Error(problem)
		}
		if (welcome.game !== this.registry.game || welcome.hash !== this.registry.dataHash || welcome.player !== this.playerId) {
			transport.close()
			throw new Error('The host took the player back to another game')
		}
		// what the definitions were changed to while this side was away
		restoreRedefinitions(this.registry, welcome.redefinitions)
		this.heardRedefined(welcome.redefinitions)
		// a seat of its own on the host: its batches of events are numbered from the first again
		this.eventsUpTo = -1
		// talked through first, so that the host hears this side got the welcome
		this.attach(transport)
		// everything again, from nothing: the frames before are no base for what comes
		this.frames.clear()
		this.incoming.length = 0
		// and the arrival clock with them: the first snapshot after the outage is not one tick after the last before it
		this.arrival = undefined
		this.interval = 1
		this.jitter = 0
		this.gap = 0
		// taken back to before what was shown (a replay gone back to its start): shown from there, and its events heard
		// again, or nothing older than what was shown would come out (`update`) and every event up to it would be skipped
		if (welcome.first.tick < this.shownTick) {
			this.shownTick = this.shownBefore = welcome.first.tick
			this.renderTick = undefined
			this.eventsUpTo = welcome.first.tick - 1
		}
		this.take(welcome.first)
		this.predictor?.again()
		// the debug tools follow on the host it is served from now
		this.remoteDebug?.askAgain()
	}

	/** Keeps what the host's definitions were changed to, over what was kept before */
	private heardRedefined(data: GameData | undefined): void {
		for (const [kind, byId] of Object.entries(data ?? {}) as [DataKind, Record<string, DataValues>][])
			for (const [id, values] of Object.entries(byId)) {
				const kept = (this.redefined[kind] ??= {})
				kept[id] = mergeValues(kept[id] ?? {}, values)
			}
	}

	/**
	 * Takes a new version of the game into this screen's registry (hot reload, a game in a worker): its definitions as
	 * the new version has them, what the host changed of them while it ran over them again
	 */
	takeGame(game: Rules): void {
		this.registry.takeFrom(createRegistry(game))
		restoreRedefinitions(this.registry, this.redefined)
	}

	/** Takes in a message of the host's: what the transport hands it, and what came in while the session was made */
	receive(message: HostToPlayer): void {
		if (message.type === 'delta') this.take(message)
		else if (message.type === 'debug') this.remoteDebug?.take(message)
		else if (message.type === 'pong') {
			const took = performance.now() - message.at
			// evened out, from the first answer on
			this.ping = this.ping === undefined ? took : this.ping + (took - this.ping) * 0.3
		} else if (message.type === 'failed') {
			if (typeof message.message === 'string') this.failure = { message: message.message }
		} else if (isServerMessage(message)) {
			// a server's pause: who asked for it, and until when at most
			if (message.type === 'paused') {
				this.pause =
					message.paused === true
						? {
								...(typeof message.player === 'number' && { player: message.player }),
								...(typeof message.seconds === 'number' && { until: Date.now() + message.seconds * 1000 })
							}
						: null
				this.onPause?.(this.pause)
			}
			this.onServer?.(message)
		}
	}

	/**
	 * The game paused by the server, for everyone: by a player (`player`, until a time at most, in `Date.now()`'s
	 * milliseconds) or an admin (neither). Null while it goes on
	 */
	pause: { player?: PlayerId; until?: number } | null = null
	/** Told each time the server pauses the game or lets it go on */
	onPause?: (pause: { player?: PlayerId; until?: number } | null) => void

	/** Says something to the server beside the game: a lobby's message (`{ type: 'resume' }`) */
	tell(message: { type: string } & Record<string, unknown>): void {
		if (!this.closed) this.transport.send(JSON.stringify(message))
	}

	/** Why the game ended on an error in its rules, once the host said so */
	failure: { message: string } | null = null

	/** Milliseconds a message takes to the host and back, evened out: measured every couple of seconds */
	ping?: number
	/** Whether the player only watches, and sees everything */
	readonly observer: boolean
	private pinger?: ReturnType<typeof setInterval>

	/** Asks the host to answer at once, to measure the time there and back */
	private sendPing(): void {
		if (!this.closed) this.transport.send(JSON.stringify({ type: 'ping', at: performance.now() } satisfies GameCommandMessage))
	}

	/** Told of what the host says besides the game: a server's messages (see `ConnectOptions.onServer`) */
	onServer?: ConnectOptions['onServer']

	/** Rebuilds the frame a delta makes, says it got it, and has its snapshot wait for the screen */
	private take(delta: Delta): Frame | undefined {
		const base = delta.base === null ? undefined : this.frames.get(delta.base)
		// made against a frame this side no longer has: wait for one against what it said it got
		if (delta.base !== null && !base) return undefined
		// what did not change keeps the objects of the frame before, which the screen tells changes by
		const frame = apply(base, delta, this.latest)
		const { snapshot } = frame
		this.frames.set(snapshot.tick, frame)
		// the host makes nothing against anything older than this base from now on
		for (const tick of this.frames.keys()) if (delta.base !== null && tick < delta.base) this.frames.delete(tick)
		if (delta.rest.fog) this.takeFog(delta.rest.fog)
		if (delta.rest.team !== undefined) this.team = delta.rest.team
		// each batch of events once, however often it was sent: by its number, as talk goes between ticks too (RV14)
		const events: SessionEvent[] = []
		for (const sent of delta.events) {
			if (sent.n <= this.eventsUpTo) continue
			events.push(...sent.events)
			this.eventsUpTo = sent.n
			// what the ground says it is now: the cells of the game's layers set as the game runs; and the definitions
			for (const event of sent.events) {
				if (event.type === 'redefined') {
					redefineIn(this.registry, event.kind, event.definition, event.values)
					this.heardRedefined({ [event.kind]: { [event.definition]: event.values } })
				}
				if (event.type === 'ground' && !terrainPatchProblem(this.terrain, event.patch)) applyTerrainPatch(this.terrain, event.patch)
				if (event.type !== 'cells') continue
				const layer = this.terrain.cellLayer(event.layer)
				for (const c of event.at) if (c >= 0 && c < layer.length) layer[c] = event.value
			}
		}
		this.incoming.push({ ...snapshot, events })
		if (this.incoming.length > (this.limits.keptSnapshots ?? KEPT_SNAPSHOTS)) this.fold()
		this.arrived(snapshot.tick)
		// made on the frame before: what came and went is all that changed of the structures (a worker's game, a line
		// that keeps up). Made on an older one, the whole of it is looked over: what came and went since is not in the delta
		if (base && base === this.latest) this.map.change(snapshot, delta.added.length, delta.removed)
		else this.map.sync(snapshot)
		this.latest = frame
		if (this.predictor) {
			for (const event of events) if (event.type === 'command' && event.refusal) this.predictor.refused(event.seq)
			this.predictor.take(snapshot, delta.motion, this.hostTick, ((this.ping ?? 0) / 1000) * this.tickRate)
		}
		if (!this.closed) this.transport.send(JSON.stringify({ type: 'ack', tick: snapshot.tick, events: this.eventsUpTo } satisfies GameCommandMessage))
		return frame
	}

	/**
	 * The oldest snapshot waiting let go, its events put before the next one's: the screen, when it asks again, jumps
	 * to the newest anyway. The state is in every snapshot; the events (deaths, sounds, lines said) are what would be lost
	 */
	private fold(): void {
		const oldest = this.incoming.shift()!
		if (!oldest.events.length) return
		const next = this.incoming[0]
		const events = oldest.events.concat(next.events)
		const mostEvents = this.limits.keptScreenEvents ?? KEPT_SCREEN_EVENTS
		this.incoming[0] = { ...next, events: events.length > mostEvents ? events.slice(-mostEvents) : events }
	}

	/**
	 * Snapshots come in and not yet given to the screen (`update`): a few normally, never more than a few seconds of
	 * them, however long the screen does not ask
	 *
	 * @beta
	 */
	get waiting(): number {
		return this.incoming.length
	}

	private takeFog(message: FogMessage): void {
		const fog = this.fogState
		fog.revealed = message.revealed
		fromRuns(message.visible, fog.visible)
		fromRuns(message.explored, fog.explored)
		fog.version++
	}

	/** The newest snapshot the host sent */
	snapshot(): Snapshot {
		return this.latest.snapshot
	}

	/** The tick the screen is shown at, between two snapshots: behind the newest by `delay` */
	get shownAt(): number {
		return this.renderTick ?? this.shownTick
	}

	/**
	 * The ticks between two snapshots, and the jitter the interpolation makes room for, as it has them evened out. A
	 * test may set the jitter, as a late line would have
	 *
	 * @internal
	 */
	get pacing(): { interval: number; jitter: number } {
		return { interval: this.interval, jitter: this.jitter }
	}

	/** @internal */
	set pacing(pacing: { jitter: number }) {
		this.jitter = pacing.jitter
	}

	/** How far behind the newest snapshot the screen is shown, in ticks: about two snapshots (`PlayerLimits.buffer`), and room for the jitter */
	get delay(): number {
		// a spike of lateness (a tab in the background, a line that stalled) is not waited out for good: a fifth of a second at most
		return this.interval * Math.max(this.limits.buffer ?? 2, 1) + Math.min(this.jitter, this.limits.maxJitter ?? MAX_JITTER) * this.tickRate * 2
	}

	/** The newest tick the host is taken to have sent, its lateness evened out: the screen's clock, and what it is kept behind */
	private get hostTick(): number {
		return this.renderTick === undefined ? this.latest.snapshot.tick : this.renderTick + this.delay
	}

	/** Takes note of when a snapshot arrived, for how far apart they come and how unevenly */
	private arrived(tick: number): void {
		const now = performance.now()
		const last = this.arrival
		this.arrival = { at: now, tick }
		if (!last || tick <= last.tick) return
		const ticks = tick - last.tick
		this.interval += (ticks - this.interval) * 0.1
		this.gap += ((now - last.at) / 1000 - this.gap) * 0.1
		const off = Math.abs((now - last.at) / 1000 - ticks / this.tickRate)
		this.jitter += (off - this.jitter) * 0.1
	}

	/**
	 * Lets the screen's clock go on by `dt`, and gives out the snapshots it has come to, oldest first: the screen draws
	 * between the last two (`alpha`). The time is the host's: the clock follows the snapshots, not the other way around
	 */
	update(dt: number): Snapshot[] {
		const newest = this.incoming.length ? this.incoming[this.incoming.length - 1].tick : this.shownTick
		// the host gone quiet, its world standing still (a replay held, at the moment it was taken to): nothing is coming
		// to make room for, so the screen comes to what it was last sent. Behind it by the delay, it stood where it was for
		// good: a seek's snapshots come far apart, and their delay was eight seconds of the game short of the moment
		const quiet = !!this.arrival && performance.now() - this.arrival.at > Math.max(QUIET, this.gap * 3) * 1000
		const target = quiet ? newest : newest - this.delay
		// far behind, a jump ahead; far ahead (the delay grew, as by a seek's snapshots), slower until it is behind again:
		// a jump back would show again what was shown
		if (this.renderTick === undefined || target - this.renderTick > this.tickRate) this.renderTick = target
		else {
			// a tenth faster or slower at most: nobody sees a clock catch up that way
			const rate = 1 + Math.max(-0.1, Math.min((target - this.renderTick) * 0.05, 0.1))
			this.renderTick += dt * this.tickRate * rate
		}
		// never past what has come in
		this.renderTick = Math.min(this.renderTick, newest)
		const out: Snapshot[] = []
		// the next one goes out once the screen has come to the one before it: it is drawn towards from there
		while (this.incoming.length && this.renderTick >= this.shownTick) {
			const next = this.incoming.shift()!
			this.shownBefore = this.shownTick
			this.shownTick = next.tick
			out.push(next)
		}
		const span = this.shownTick - this.shownBefore
		this.alpha = span > 0 ? Math.max(0, Math.min((this.renderTick - this.shownBefore) / span, 1)) : 1
		if (this.predictor) {
			for (const snapshot of out) this.predictor.shows(snapshot)
			this.predictor.frame(dt, this.hostTick, this.alpha)
		}
		return out
	}

	/** Sends a command to the host and returns the number it was given, which the host's answer names; does nothing once closed */
	send(command: PlayerCommand): number {
		const seq = ++this.lastSeq
		if (this.closed) return seq
		this.transport.send(JSON.stringify({ type: 'command', seq, command } satisfies GameCommandMessage))
		this.predictor?.gave(seq, command)
		return seq
	}

	/** The number of the last command sent */
	private lastSeq = 0

	/** The team's fog as built from what the host sent */
	fog(): FogState {
		return this.fogState
	}

	/** The creep camps as the newest frame has them */
	camps(): readonly CampInfo[] {
		return this.latest.camps
	}

	/**
	 * Whether the player could build this here, as far as they can tell: on their copy of the map, with the structures
	 * they know, on ground they have explored. The game's own say (the `canPlace` hook) is the host's: it may still refuse
	 */
	canPlace(unitType: string, point: Vec2): boolean {
		if (!this.registry.units.has(unitType)) return false
		const def = this.registry.unit(unitType)
		const site = siteOf(def, point)
		const { w, d } = footprintOf(def)
		// on a resource of its kind that it knows of, with nothing on it yet; anywhere else, on free ground
		if (
			def.builtOn !== undefined
				? !this.map.resourceAt(def.builtOn, site.cellX, site.cellZ, w, d)
				: !this.map.grid.canPlace(site.cellX, site.cellZ, w, d)
		)
			return false
		const fog = this.fogState
		if (fog.revealed) return true
		const explored = (x: number, z: number) => fog.explored[Math.floor(z) * fog.width + Math.floor(x)] === 1
		return (
			explored(site.x - site.hw + 0.5, site.z - site.hd + 0.5) &&
			explored(site.x + site.hw - 0.5, site.z - site.hd + 0.5) &&
			explored(site.x - site.hw + 0.5, site.z + site.hd - 0.5) &&
			explored(site.x + site.hw - 0.5, site.z + site.hd - 0.5)
		)
	}

	/** Which cells of a building's ground are in the way, as `canPlace` sees them: on the player's copy of the map, explored */
	placeCells(unitType: string, point: Vec2): readonly boolean[] | undefined {
		if (!this.registry.units.has(unitType)) return undefined
		const fog = this.fogState
		return placementCells(
			this.registry.unit(unitType),
			point,
			(x, z) => this.map.grid.canPlace(x, z, 1, 1),
			fog.revealed ? undefined : (x, z) => fog.explored[z * fog.width + x] === 1
		)
	}

	/** The way a unit would walk, on the player's copy of the map: around the structures they know, and no others */
	/** Where a group would stand sent to a point in a formation, `rows` when none is named: the rules are the host's (`GameSession.formationPlaces`) */
	formationPlaces(
		units: readonly (FormationUnit & { readonly flying?: boolean })[],
		point: Vec2,
		facing?: number,
		formation = 'rows'
	): Map<EntityId, Vec2> {
		return formationPreview(this.registry, units, point, this.map, formation, facing)
	}

	/** A path over the ground the player has, on the air layer when `flying`; null when there is none */
	findPath(from: Vec2, to: Vec2, flying = false): Vec2[] | null {
		return (flying ? this.map.air : this.map.nav).findPath(from, to)
	}

	/** Stops pinging, closes the connection and frees the navigation made from the ground */
	dispose(): void {
		clearInterval(this.pinger)
		this.leaving = true
		if (!this.closed) this.transport.close()
		this.closed = true
		this.map.nav.dispose()
		this.map.air.dispose()
	}
}

/**
 * What `connect` is given: the rules, navigation settings, maps, limits and a handler for the host's other messages
 *
 * @beta
 */
export interface ConnectOptions {
	/**
	 * The game module the host runs: the player's side needs its data, and checks it is the very same version. Or the
	 * games the player has, by id, for a host that says which it runs
	 */
	rules: Rules | Record<string, Rules>
	/** Settings for the navigation the player's side builds of the ground */
	navigation?: RecastNavigationOptions
	/** The maps the welcome's ground may be one of (S36): the game's own (`Rules.maps`) when left out */
	maps?: readonly GameMap[]
	/**
	 * What the player's side keeps and how often it asks: `pingEvery`, `maxJitter`, `buffer`,
	 * `keptSnapshots`, `keptScreenEvents` (`PlayerLimits`)
	 *
	 * @beta
	 */
	limits?: PlayerLimits
	/**
	 * Which of the player's own units answer an order at once, rather than once the host has carried it out and said so:
	 * each is shown where it will be when an order given now gets there, walked on along the way the host will take it.
	 * For the one or few units a player drives by hand (`(unit, def) => !!def.hero`), 16 at the most, not for an army. The
	 * host stays the only authority: where it disagrees, the unit shown goes back to the truth over a moment. Nothing is
	 * predicted when left out. A host that does not know it predicts nothing, and all is as without it
	 *
	 * @beta
	 */
	predict?: PredictUnits
	/** What else the host says, before the game and during it: a server's lobby, a pause, the result */
	onServer?: (message: ServerToPlayer) => void
}

/** How much of the ground goes in one message, for a player who does not have its map: well under what a connection holds */
const GROUND_PART = 256 * 1024

/**
 * The ground of a welcome: all of it, or the map it started as among the player's (S36), the changes put on it. A
 * player without that map asks the host for it, a part at a time, and puts the changes on what it is sent
 */
async function groundOfWelcome(
	transport: Transport,
	ground: SavedGround,
	maps: readonly GameMap[] | undefined,
	game: Rules,
	early: string[],
	/** Told of a close while the ground is sent, as the caller's own handler is put aside meanwhile */
	dropped: () => void
): Promise<Terrain> {
	try {
		return groundOf(ground, maps, game).terrain
	} catch (error) {
		if (!(error instanceof MissingGround) || !isGroundChanges(ground)) throw error
	}
	const whole = await new Promise<TerrainSave>((resolve, reject) => {
		const parts: string[] = []
		transport.onClose(() => {
			dropped()
			reject(new Error('The host closed the connection while the ground was sent'))
		})
		transport.onMessage((text) => {
			const message = readHostMessage(text)
			if (message?.type !== 'ground') {
				early.push(text)
				return
			}
			parts[message.part] = message.text
			if (message.part + 1 < message.parts) transport.send(JSON.stringify({ type: 'ground', part: message.part + 1 }))
			else {
				transport.onMessage((later) => early.push(later))
				resolve(JSON.parse(parts.join('')) as TerrainSave)
			}
		})
		transport.send(JSON.stringify({ type: 'ground', part: 0 }))
	})
	return applyGroundChanges(loadTerrain(whole), ground)
}

/**
 * What is wrong with a welcome, before anything of it is used: another version of the wire (`PROTOCOL_VERSION`), or a
 * shape that is not one. What comes after it is the host's word, trusted as the welcome said it would be
 */
function welcomeProblem(welcome: Record<string, unknown>): string | undefined {
	if (welcome.protocol !== PROTOCOL_VERSION) return protocolMismatch(welcome.protocol)
	const good =
		Number.isInteger(welcome.player) &&
		isFiniteNumber(welcome.tickRate) &&
		(welcome.tickRate as number) > 0 &&
		typeof welcome.game === 'string' &&
		typeof welcome.hash === 'string' &&
		typeof welcome.terrain === 'object' &&
		welcome.terrain !== null &&
		typeof welcome.first === 'object' &&
		welcome.first !== null
	return good ? undefined : 'The host sent a welcome this player cannot read'
}

/**
 * Connects to a host over a transport (the player's end of it), and waits for the welcome: what the session is
 * made of. Fails when the host runs another version of the game, or of the engine's wire (`PROTOCOL_VERSION`), and
 * when the connection closes before the session is made: while the map is made from the welcome too
 *
 * @public
 */
export function connect(transport: Transport, options: ConnectOptions): Promise<RemoteSession> {
	return connectAs(transport, options, (...made) => new RemoteSession(...made))
}

/** `connect`, for a session of a kind of its own: `make` is given what a `RemoteSession` is made of */
export async function connectAs<S extends RemoteSession>(
	transport: Transport,
	options: ConnectOptions,
	make: (...made: ConstructorParameters<typeof RemoteSession>) => S
): Promise<S> {
	// a drop after the welcome, until the session is made, is heard here: the session's own handler is not on yet, and a
	// transport says it once (RV9)
	let dropped = false
	const drop = () => {
		dropped = true
	}
	const welcome = await new Promise<Extract<GameHostMessage, { type: 'welcome' }>>((resolve, reject) => {
		transport.onClose(() => {
			drop()
			reject(new Error('The host closed the connection before the game started'))
		})
		transport.onMessage((text) => {
			const message = readHostMessage(text)
			if (!message) return
			if (message.type === 'welcome') resolve(message)
			else if (isServerMessage(message)) options.onServer?.(message)
		})
	})
	const problem = welcomeProblem(welcome as unknown as Record<string, unknown>)
	if (problem) {
		transport.close()
		throw new Error(problem)
	}
	const game =
		'id' in options.rules && typeof options.rules.id === 'string' ? (options.rules as Rules) : (options.rules as Record<string, Rules>)[welcome.game]
	// a game of the same base with other packs of content (or mods): which, said (campaign plan RC6)
	const own = 'id' in options.rules && typeof options.rules.id === 'string' ? (options.rules as Rules).id : undefined
	const others = otherPacks(welcome.game, game?.id ?? own)
	if (!game) {
		transport.close()
		throw new Error(others ?? `The host runs ${welcome.game}, which this player does not have`)
	}
	const registry = createRegistry(game)
	if (welcome.game !== registry.game || welcome.hash !== registry.dataHash) {
		transport.close()
		throw new Error(others ?? `The host runs ${welcome.game} (${welcome.hash}), this is ${registry.game} (${registry.dataHash}): not the same game`)
	}
	// what comes in while the map is made waits for the session
	const early: string[] = []
	transport.onMessage((text) => early.push(text))
	transport.onClose(drop)
	const lost = 'The host closed the connection while the map was made'
	// (its ground asked for of a host already gone would never come)
	if (dropped) throw new Error(lost)
	const terrain = await groundOfWelcome(transport, welcome.terrain, options.maps ?? game.maps, game, early, drop)
	transport.onClose(drop)
	// weighing slow ground as the host's does (EN2): the ways it shows are the ones its units take
	const speedAt = hasGroundSpeeds(registry) ? (x: number, z: number) => navigationSpeedOn(registry, terrain, x, z) : undefined
	const nav = await RecastNavigation.create(terrain, { agentRadius: 0.5, ...(speedAt && { speedAt }), ...options.navigation })
	if (dropped) {
		nav.dispose()
		throw new Error(lost)
	}
	const map = new ClientWorld(terrain, registry, nav, new AirNavigation(terrain.width, terrain.depth))
	const session = make(transport, welcome, registry, map, options.limits, options.predict)
	session.onServer = options.onServer
	for (const text of early) {
		const message = readHostMessage(text)
		if (message) session.receive(message)
	}
	return session
}

/**
 * What a player is told who joins a game of the same base as theirs with other packs of content or mods
 * (`melee+gnomes` against `melee`): the host's and theirs. Nothing for games of other bases, or the same
 */
function otherPacks(host: string, own: string | undefined): string | undefined {
	if (own === undefined || own === host) return undefined
	const [hostBase, ...hostPacks] = host.split('+')
	const [ownBase, ...ownPacks] = own.split('+')
	if (hostBase !== ownBase) return undefined
	const list = (packs: string[]) => (packs.length ? packs.join(', ') : 'none')
	return `The host plays ${hostBase} with the packs ${list(hostPacks)}, this player with ${list(ownPacks)}: the host's are the game's`
}
