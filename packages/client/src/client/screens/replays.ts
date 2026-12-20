import { type Accessor, createSignal } from 'solid-js'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import type { Replay, ReplayPlayer } from '@v12-engine/engine'
import { deleteReplay, downloadReplay, listReplays, type ReplaySummary, unpack } from '#client/client/replays'

/**
 * The replays this browser kept: listed, watched, kept as a file, thrown away, and one opened from a file. What the
 * replays' screen shows (`replaysScene`)
 *
 * @beta
 */
export interface ReplaysController {
	/** The replays kept, newest first */
	readonly list: Accessor<ReplaySummary[]>
	/** What went wrong last, in words: a file that is not a replay. Empty when nothing did */
	readonly said: Accessor<string>
	/** Reads the list again */
	refresh(): Promise<void>
	/** Plays one of them */
	watch(id: string): void
	/** Plays a replay from a file. `said` says why when it is not one */
	open(file: Blob): Promise<void>
	/** Hands one of them to the player as a file */
	download(id: string): Promise<void>
	/** Throws one away, and reads the list again */
	remove(id: string): Promise<void>
}

/**
 * The replays this browser kept (see `ReplaysController`). `play` opens one: by its id, or as it was read from a file
 *
 * @beta
 */
export function createReplays(options: {
	play: (what: { id: string } | { replay: Replay }) => void
	/** Where they are kept: the app's (`ClientRuntime.storage`), the page's when left out */
	storage?: KeptStorage
}): ReplaysController {
	const storage = options.storage ?? pageStorage
	const [list, setList] = createSignal<ReplaySummary[]>([])
	const [said, setSaid] = createSignal('')
	const refresh = async () => {
		setList(await listReplays(storage).catch(() => []))
	}
	return {
		list,
		said,
		refresh,
		watch: (id) => options.play({ id }),
		async open(file) {
			try {
				options.play({ replay: await unpack(file) })
				setSaid('')
			} catch (error) {
				setSaid(error instanceof Error ? error.message : String(error))
			}
		},
		download: (id) => downloadReplay(id, storage),
		async remove(id) {
			await deleteReplay(id, storage).catch(() => undefined)
			await refresh()
		}
	}
}

/**
 * How fast a replay can be played, against the game as it was
 *
 * @internal
 */
export const REPLAY_SPEEDS = [0.5, 1, 2, 4, 8] as const

/**
 * A replay being played: held and let go, faster or slower, and taken to any moment of it. What the bar over a
 * replay shows (`replayScene`)
 *
 * @beta
 */
export interface ReplayPlayback {
	/** How long the replay is, in seconds of the game */
	readonly length: number
	/** The speeds there are to pick from (`REPLAY_SPEEDS`) */
	readonly speeds: readonly number[]
	/** Whether it is running, or held */
	readonly playing: Accessor<boolean>
	/** How fast it runs when it does */
	readonly speed: Accessor<number>
	/** Where it is, in seconds from its start */
	readonly seconds: Accessor<number>
	/** Holds it, or lets it go on */
	toggle(): void
	/** Sets the speed of the replay, one of `speeds` */
	setSpeed(speed: number): void
	/**
	 * Goes to a moment of it, in seconds from its start, ahead or back, in the same game: run a slice at a time, the
	 * screen going on meanwhile (`catchingUp`); back from the last checkpoint before it
	 */
	seek(seconds: number): void
	/**
	 * How far it has come to the moment asked, 0 to 1, while there is more than half a second of the game still to run
	 * to it (a seek, a fast speed); null while it keeps up @beta
	 */
	readonly catchingUp: Accessor<number | null>
	/** Holds it, and goes on by one tick of the game @beta */
	step(): void
	/**
	 * Where the game played back came apart from the one recorded, in seconds from its start: its hash differed there
	 * (the rules changed since), and from then it is the game these rules make. Null while it has not @beta
	 */
	readonly apart: Accessor<number | null>
	/** Stops following the replay: with the game that plays it */
	dispose(): void
}

/**
 * What plays a replay (see `ReplayPlayback`), over the engine's player of it
 *
 * @beta
 */
export function createReplayPlayback(player: ReplayPlayer, replay: Replay): ReplayPlayback {
	const [speed, setSpeed] = createSignal(player.speed || 1)
	const [playing, setPlaying] = createSignal(player.speed > 0)
	const seconds = () => (player.tick - replay.from) / replay.tickRate
	const [at, setAt] = createSignal(seconds())
	const apartAt = () => (player.apart === null || player.apart === undefined ? null : (player.apart - replay.from) / replay.tickRate)
	const [apart, setApart] = createSignal(apartAt())
	const [catchingUp, setCatchingUp] = createSignal<number | null>(null)
	/** The most it was behind since it last kept up: what how far it has come is out of */
	let most = 0
	const lookBehind = () => {
		const behind = player.behind
		if (behind <= replay.tickRate / 2) {
			most = 0
			setCatchingUp(null)
			return
		}
		most = Math.max(most, behind)
		setCatchingUp(1 - behind / most)
	}
	// the replay goes on by itself: where it is, is looked at a few times a second
	const timer = setInterval(() => {
		setAt(seconds())
		setApart(apartAt())
		lookBehind()
	}, 250)
	return {
		length: (replay.to - replay.from) / replay.tickRate,
		speeds: REPLAY_SPEEDS,
		playing,
		speed,
		seconds: at,
		toggle() {
			player.speed = player.speed ? 0 : speed()
			setPlaying(player.speed > 0)
		},
		setSpeed(value) {
			setSpeed(value)
			player.speed = value
			setPlaying(true)
		},
		seek(to) {
			player.skipTo(Math.round(replay.from + to * replay.tickRate))
			// where it goes, said at once; how far it has come, as it runs there
			most = 0
			setAt(to)
			lookBehind()
		},
		catchingUp,
		step() {
			player.speed = 0
			setPlaying(false)
			player.skipTo(player.tick + 1)
			setAt(seconds())
		},
		apart,
		dispose: () => clearInterval(timer)
	}
}
