import { type CommandReplay, playCommands, recordCommands, REPLAY_SLICE } from './commandReplay'
import type { PlayerId } from '#engine/entity'
import type { Rules } from '#engine/game'
import type { NavigationBuilds } from '#engine/navigation/builds'
import type { Component } from '#engine/components'
import type { World } from '#engine/world'
import { connect, type RemoteSession, SessionHost, type Transport } from './remote'

/*
 * Replays: a game as an observer saw it, recorded, and played back. What is recorded is what a host sends someone who
 * watches (the welcome, and what changed after it), with the tick each went out at: played back through the same
 * remote session a watcher has, it shows the game as it was, at any speed. Not the commands run again: the engine does
 * not come back exactly from a save (ground paths), and a run again would drift
 */

/**
 * A game recorded (`recordGame`), to play back (`playReplay`): its commands, run again (`CommandReplay`), or the frames
 * a watcher of it was sent (`FramesReplay`)
 *
 * @beta
 */
export type Replay = FramesReplay | CommandReplay

/**
 * A game recorded as the frames a watcher of it was sent: only what `player` saw, and what it was sent of it
 *
 * @beta
 */
export interface FramesReplay {
	/** The replay's file format, always 1 for a frames replay */
	format: 1
	/** The game it is of, by id: a page plays back what it has */
	game: string
	/** Whose side it was seen from: their lines and cinematics, everything in sight besides */
	player: PlayerId
	/** Ticks per second the game ran at */
	tickRate: number
	/** The tick it started and ended at */
	from: number
	/** The tick the recording ended at */
	to: number
	/** What the host sent, as it sent it, with the tick of the world then */
	frames: [tick: number, message: string][]
}

/**
 * A game being recorded
 *
 * @beta
 */
export interface ReplayRecorder {
	/** Ticks recorded so far */
	readonly ticks: number
	/** Stops, and gives what was recorded */
	stop(): Replay
}

/**
 * How a game is recorded (`recordGame`): whose side it is seen from when played back, and which kind of replay.
 * `commands` (the default) keeps the start and what the players told it, and plays it back by running it again: a few
 * kilobytes, every side of it, and the same to the last bit while the rules are (determinism D4). `frames` keeps what a
 * watcher from `player`'s side was sent, `sendRate` times a second: for a game whose rules cannot be run again
 *
 * @beta
 */
export interface RecordOptions {
	/** The player whose side the replay is seen from when played back */
	player: PlayerId
	/** Which kind of replay to make: `commands` (the default) or `frames` */
	kind?: 'commands' | 'frames'
	/** Frames a second, of a `frames` replay: 10 when left out */
	sendRate?: number
	/** Ticks between the hashes a `commands` replay keeps: 300 when left out */
	every?: number
	/**
	 * Ticks between the checkpoints a `commands` replay keeps (the world as a save, to be played from a moment without
	 * running all before it: going back, opening it halfway). None when left out: each is as big as a save @beta
	 */
	checkpoints?: number
}

/** How often the recorder looks whether the world went on, a second: it keeps what changed at its own rate */
const LOOKS = 30

/**
 * The tick a message says it brings, to answer that it got there: of a delta, from the head of its text where it comes
 * first; of the welcome, of the first frame it carries
 */
const tickOf = (message: string): number | undefined => {
	const found =
		/^\{"type":"delta","tick":(\d+)/.exec(message) ?? (message.startsWith('{"type":"welcome"') ? /"first":\{"tick":(\d+)/.exec(message) : null)
	return found ? Number(found[1]) : undefined
}

/**
 * Records a game played in the page (`RecordOptions`): as its start and its players' commands (`kind: 'commands'`,
 * the default: `recordCommands`), or as an observer from `player`'s side sees it, what changed `sendRate` times a
 * second (`kind: 'frames'`). Frames are answered at once, as by a watcher who missed nothing, so what is kept is what
 * changed and not the whole world again
 *
 * @beta
 */
export function recordGame(world: World, options: RecordOptions): ReplayRecorder {
	if ((options.kind ?? 'commands') === 'commands') return recordCommands(world, options)
	const host = new SessionHost(world, { sendRate: options.sendRate ?? 10 })
	const frames: FramesReplay['frames'] = []
	const from = world.tick
	let answer: (text: string) => void = () => {}
	const transport: Transport = {
		send(message) {
			frames.push([world.tick, message])
			const tick = tickOf(message)
			if (tick !== undefined) answer(JSON.stringify({ type: 'ack', tick }))
		},
		onMessage: (handler) => (answer = handler),
		onClose: () => {},
		close: () => {}
	}
	host.connect(options.player, transport, { readOnly: true, observer: true })
	let last = performance.now()
	const timer = setInterval(() => {
		const now = performance.now()
		host.publish((now - last) / 1000)
		last = now
	}, 1000 / LOOKS)
	let replay: FramesReplay | undefined
	return {
		get ticks() {
			return world.tick - from
		},
		stop() {
			if (replay) return replay
			clearInterval(timer)
			host.dispose()
			replay = { format: 1, game: world.registry.game, player: options.player, tickRate: world.tickRate, from, to: world.tick, frames }
			return replay
		}
	}
}

/**
 * A replay playing (`playReplay`): its session, and its clock
 *
 * @beta
 */
export interface ReplayPlayer {
	/** The game as it was, once the welcome is in */
	session: Promise<RemoteSession>
	/** The tick of the game it is at */
	readonly tick: number
	/** How fast it plays: 1 as it was played, 0 holds it */
	speed: number
	/**
	 * Goes to a tick, ahead or back, run (or handed over) a slice a look (`REPLAY_SLICE`) so that the page goes on
	 * meanwhile: `behind` says how much is left. Back starts again in the same session (`RemoteSession.resume`): a
	 * replay of commands from the last checkpoint before the tick, one of frames from its start
	 */
	skipTo(tick: number): void
	/** Ticks still to run (or hand over) to come to the moment asked, by a seek or a fast speed: 0 while it keeps up */
	readonly behind: number
	/** Whether all of it has played */
	readonly ended: boolean
	/**
	 * Of a replay of commands, the tick it came apart from the game recorded at (its hash differed: the rules changed
	 * since), or null while it has not. Never for a replay of frames
	 */
	readonly apart?: number | null
	/** Stops playing the replay and lets go of what it holds */
	stop(): void
}

/**
 * Plays a replay back, as a watcher's session (`connect`): a replay of commands run again (`playCommands`), or what the
 * host sent coming in as it came, by the replay's ticks; `speed` times as fast. `game` is the game module it is of, or
 * the modules the page has, by id
 *
 * @beta
 */
export function playReplay(
	replay: Replay,
	options: {
		rules: Rules | Record<string, Rules>
		at?: number
		/** What the app kept in the world beside the game's (`CreateWorldOptions.components`): a replay of commands loads its saves with them */
		components?: readonly Component<unknown, unknown>[]
		/** Who builds the navigation of the world a replay of commands runs again, and where what was built is kept: its own thread when left out */
		navigation?: NavigationBuilds
	}
): ReplayPlayer {
	if (replay.format === 2) {
		const games = options.rules
		const game = 'units' in games && typeof games.id === 'string' ? (games as Rules) : (games as Record<string, Rules>)[replay.game]
		if (!game) throw new Error(`This page does not have the game the replay is of (${replay.game})`)
		return playCommands(replay, { rules: game, at: options.at, components: options.components, navigation: options.navigation })
	}
	let deliver: (text: string) => void = () => {}
	// what a watcher says back (that it got a tick, a ping) goes nowhere: nothing is playing at the other end
	const watching = (): Transport => ({ send: () => {}, onMessage: (handler) => void (deliver = handler), onClose: () => {}, close: () => {} })
	const within = (tick: number) => Math.min(Math.max(tick, replay.from), replay.to)
	let next = 0
	/** The moment it is asked to be at: the clock, or where a seek goes */
	let due = within(options.at ?? replay.from)
	let last = performance.now()
	/** The tick of the last frame handed to the session */
	const shown = () => (next > 0 ? replay.frames[next - 1][0] : replay.from)
	/** Whether frames are still to be handed over to come to the moment asked */
	const pending = () => next < replay.frames.length && replay.frames[next][0] <= due
	let session: RemoteSession | undefined
	const player: ReplayPlayer = {
		session: connect(watching(), { rules: options.rules }),
		get tick() {
			return pending() ? shown() : due
		},
		speed: 1,
		skipTo(target) {
			due = within(target)
			// back: what changed is told against what came before it, so the session takes it all again from the welcome
			if (session && due < shown()) {
				next = 0
				void session.resume(watching()).catch(() => undefined)
				deliver(replay.frames[next++]?.[1] ?? '')
			}
		},
		get behind() {
			return pending() ? Math.max(Math.floor(due) - shown(), 1) : 0
		},
		get ended() {
			return next >= replay.frames.length
		},
		stop() {
			stopped = true
			clearInterval(timer)
		}
	}
	/** Hands the session the frames up to the moment asked, until `deadline` is past */
	const flush = (deadline: number) => {
		let handed = 0
		while (pending()) {
			deliver(replay.frames[next++][1])
			if (++handed % 16 === 0 && performance.now() > deadline) return
		}
	}
	// the welcome at once; the rest once the session has made its map of it, from where it is to start, a slice a look
	let timer: ReturnType<typeof setInterval> | undefined
	let stopped = false
	deliver(replay.frames[next++]?.[1] ?? '')
	player.session.then(
		(made) => {
			if (stopped) return
			session = made
			last = performance.now()
			timer = setInterval(() => {
				const now = performance.now()
				if (!pending()) due = Math.min(due + ((now - last) / 1000) * replay.tickRate * player.speed, replay.to)
				last = now
				flush(now + REPLAY_SLICE)
			}, 1000 / LOOKS)
		},
		() => undefined
	)
	return player
}
