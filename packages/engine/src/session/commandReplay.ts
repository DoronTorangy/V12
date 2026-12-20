/**
 * Replays of commands (determinism D4): a game kept as where it started and what its players told it, tick by tick,
 * and played back by running it again. A world comes out the same from the same start and the same commands (D1–D3),
 * so this is the whole game, from every side, in a few kilobytes where the frames a watcher was sent are megabytes.
 * Its hash every few seconds is kept with it: played back, a hash that differs says the game came apart there (rules
 * changed since, or a system a save does not bring back), and from then it is the game the rules make now
 */
import { decodeSave, encodeSave, saveWorld } from '#engine/save'
import { type Apart, saveDifference, worldFingerprint } from '#engine/determinism'
import { type Rules, loadWorld } from '#engine/game'
import type { NavigationBuilds } from '#engine/navigation/builds'
import type { Component } from '#engine/components'
import type { IssuedCommand } from '#engine/commands'
import type { PlayerId } from '#engine/entity'
import type { World } from '#engine/world'
import { connect, type RemoteSession, SessionHost, type Transport } from './remote'

/**
 * A game recorded as its start and its commands (`recordGame`'s `kind: 'commands'`), to run again (`playReplay`)
 *
 * @beta
 */
export interface CommandReplay {
	/** The replay's file format, always 2; another is not read */
	format: 2
	/** Marks this replay as one of commands, as opposed to a recording of snapshots */
	kind: 'commands'
	/** The game it is of, by id: a page plays back what it has */
	game: string
	/** The rules it was played with exactly (`registry.hash`): other rules may play it otherwise */
	rules: string
	/** Whose side it is seen from when played back; any side can be, as all of the game is in it */
	player: PlayerId
	/** Ticks per second the game ran at, for the replay to run at again */
	tickRate: number
	/** The tick it started and ended at */
	from: number
	/** The tick the recording ended at */
	to: number
	/** The world as it was at `from`, as a save (`encodeSave`) */
	start: string
	/** What its players told it, each at the tick it was given at, before that tick ran */
	commands: [tick: number, command: IssuedCommand][]
	/** The ticks it was saved at: a save puts the crowd back as a load does (D2), so playing back does it there too */
	saves: number[]
	/** The world's fingerprint (`worldFingerprint`) every `every` ticks, to tell where a game played back came apart */
	hashes: [tick: number, hash: string][]
	/**
	 * The world as it was every so many ticks (`recordCommands`' `checkpoints`), as saves: a replay played from a moment
	 * starts from the last one before it, not from its start. None in a replay made before there were any @beta
	 */
	checkpoints?: [tick: number, save: string][]
	/**
	 * The players who could use the debug commands as it was recorded (`World.debugPlayers`, which no save keeps): played
	 * back, they may again, so a game whose cheats were used (the editor's Play here, its map edits pushed) comes to the
	 * same. None when left out
	 */
	debug?: PlayerId[]
}

/**
 * A game being recorded as its commands
 *
 * @beta
 */
export interface CommandRecorder {
	/** How many ticks have been recorded so far */
	readonly ticks: number
	/** Ends the recording and gives back the `CommandReplay` of what was recorded */
	stop(): CommandReplay
}

/**
 * Records a world from now as its start and the commands given to it from outside a tick (the players', by a
 * session or a server; a computer player's are its system's, which runs again), with its hash every `every` ticks
 * (300, ten seconds at 30 a second, when left out). Starting takes a save of the world, as saving does (it puts the
 * crowd back as a load does)
 *
 * @beta
 */
export function recordCommands(world: World, options: { player: PlayerId; every?: number; checkpoints?: number }): CommandRecorder {
	const every = options.every ?? 300
	// a save of the world every so many ticks, to play from a moment without running all before it: none when not asked
	// (a save of a full melee is a megabyte, where the whole replay without is a few hundred kilobytes)
	const checkpointEvery = options.checkpoints ?? 0
	const checkpoints: [tick: number, save: string][] = []
	const from = world.tick
	// a save to start from: it puts the crowd back as loading it does, so the two go on the same from here
	const start = encodeSave(saveWorld(world))
	const commands: CommandReplay['commands'] = []
	const saves: number[] = []
	const hashes: CommandReplay['hashes'] = []
	const unwatch = world.watch({
		command: (command) => void commands.push([world.tick, structuredClone(command)]),
		saved: () => void saves.push(world.tick),
		stepped: () => {
			if ((world.tick - from) % every === 0) hashes.push([world.tick, worldFingerprint(world)])
			// taken as a save is: played back, a save is taken at that tick too, so the game goes on the same
			if (checkpointEvery > 0 && (world.tick - from) % checkpointEvery === 0) checkpoints.push([world.tick, encodeSave(saveWorld(world))])
		}
	})
	let replay: CommandReplay | undefined
	return {
		get ticks() {
			return world.tick - from
		},
		stop() {
			if (replay) return replay
			unwatch()
			replay = {
				format: 2,
				kind: 'commands',
				game: world.registry.game,
				rules: world.registry.hash,
				player: options.player,
				tickRate: world.tickRate,
				from,
				to: world.tick,
				start,
				commands,
				saves,
				hashes,
				...(checkpoints.length && { checkpoints }),
				...(world.debugPlayers.size > 0 && { debug: [...world.debugPlayers] })
			}
			return replay
		}
	}
}

/**
 * A replay of commands run again, to its end or a tick, with no screen: the world as it is then, the first tick whose
 * hash differs from the one kept (none when all were the same), and what differed first at the first checkpoint
 * (`recordCommands`' `checkpoints`) where the world was not the one recorded: the entity and its field
 * (`entities[id 11].pos.x`), and what each held. A replay with no checkpoints says the tick alone. What a test of a
 * replay, and a server checking one, use
 *
 * @beta
 */
export async function runReplay(
	replay: CommandReplay,
	options: { rules: Rules; to?: number; from?: number; components?: readonly Component<unknown, unknown>[] }
): Promise<{ world: World; apart: number | null; difference: Apart | null }> {
	const run = await replayRun(replay, options.rules, options.from, options.components)
	run.stepTo(options.to ?? replay.to)
	return { world: run.world, apart: run.apart, difference: run.difference }
}

/** A replay of commands being run: its world, stepped on to a tick with what the replay says given at each */
interface ReplayRun {
	readonly world: World
	/** The first tick whose hash differed from the replay's, or whose checkpoint did, or null */
	readonly apart: number | null
	/** What differed first at the first checkpoint the world was not the one recorded at, or null */
	readonly difference: Apart | null
	/** Runs the world on to a tick, or until `deadline` (`performance.now()`'s) is past: whether it got there */
	stepTo(tick: number, deadline?: number): boolean
}

/**
 * `components`: those the app kept in the world recorded beside the game's (`CreateWorldOptions.components`: where the
 * screen was played from), without which its saves do not load
 */
async function replayRun(
	replay: CommandReplay,
	game: Rules,
	at = replay.from,
	components?: readonly Component<unknown, unknown>[],
	navigation?: NavigationBuilds
): Promise<ReplayRun> {
	// from the last checkpoint at or before the moment asked for, else from the start
	let checkpoint: [number, string] = [replay.from, replay.start]
	for (const kept of replay.checkpoints ?? []) if (kept[0] <= at && kept[0] > checkpoint[0]) checkpoint = kept
	const [startTick, save0] = checkpoint
	const world = await loadWorld(decodeSave(save0), { rules: game, anyVersion: true, components, ...(navigation && { navigation: { builds: navigation } }) })
	// who could use the debug tools as it was recorded may again: what they did is done the same
	for (const player of replay.debug ?? []) world.debugPlayers.add(player)
	// what came before it is in it: the commands given at its tick are still to come (it was taken after the step to it)
	let command = replay.commands.findIndex(([tick]) => tick >= startTick)
	if (command < 0) command = replay.commands.length
	let save = replay.saves.findIndex((tick) => tick > startTick)
	if (save < 0) save = replay.saves.length
	let hash = replay.hashes.findIndex(([tick]) => tick > startTick)
	if (hash < 0) hash = replay.hashes.length
	// the checkpoints after the one started from, to compare the whole world with: the hash says when, these say what
	const ahead = (replay.checkpoints ?? []).filter(([tick]) => tick > startTick)
	let next = 0
	let apart: number | null = null
	let difference: Apart | null = null
	const cameApart = (tick: number, what?: string) => {
		if (apart === null) apart = tick
		world.log.warn('replay', `The replay comes apart at tick ${tick}${what ?? ''}: the game is played on as these rules play it`, { tick })
	}
	return {
		world,
		get apart() {
			return apart
		},
		get difference() {
			return difference
		},
		stepTo(target, deadline = Infinity) {
			let steps = 0
			while (world.tick < Math.min(target, replay.to) && !world.failure) {
				// the clock looked at every few steps: a step is a fraction of a millisecond, a look is not free
				if (++steps % 8 === 0 && performance.now() > deadline) return false
				// what was given before this tick ran, and a save taken then, as they were
				while (command < replay.commands.length && replay.commands[command][0] <= world.tick)
					world.issue(structuredClone(replay.commands[command++][1]))
				while (save < replay.saves.length && replay.saves[save] <= world.tick) {
					saveWorld(world)
					save++
				}
				world.step()
				while (hash < replay.hashes.length && replay.hashes[hash][0] < world.tick) hash++
				if (hash < replay.hashes.length && replay.hashes[hash][0] === world.tick) {
					if (apart === null && worldFingerprint(world) !== replay.hashes[hash][1]) cameApart(world.tick)
					hash++
				}
				while (next < ahead.length && ahead[next][0] < world.tick) next++
				if (difference === null && next < ahead.length && ahead[next][0] === world.tick) {
					// the world as a file keeps it, beside the one recorded: the first thing they differ in, by entity and field
					const now = decodeSave(encodeSave(saveWorld(world, { reseat: false })))
					const found = saveDifference(decodeSave(ahead[next][1]), now, world.registry)
					if (found) {
						difference = { tick: world.tick, ...found }
						cameApart(world.tick, `, first at ${found.path} (${JSON.stringify(found.a)} recorded, ${JSON.stringify(found.b)} now)`)
					}
					next++
				}
			}
			return true
		}
	}
}

/**
 * Two ends of a connection in the page, each message given to the other end once what runs now is done (a microtask):
 * in order, with no clock, and never inside the call that sent it
 */
function pair(): [Transport, Transport] {
	const end = () => {
		let handler: (message: string) => void = () => {}
		let open = true
		const transport: Transport & { deliver(message: string): void } = {
			send: (message) => {
				if (open) queueMicrotask(() => other(transport).deliver(message))
			},
			onMessage: (on) => void (handler = on),
			onClose: () => {},
			close: () => void (open = false),
			deliver: (message) => {
				if (open) handler(message)
			}
		}
		return transport
	}
	const a = end()
	const b = end()
	const other = (one: typeof a) => (one === a ? b : a)
	return [a, b]
}

/** How often a replay being played looks whether its game is due a tick, a second */
const LOOKS = 30

/**
 * Milliseconds of a look a replay being played spends running its game on, at most: what a seek has to catch up on
 * (minute 15 is 27,000 ticks from the start) is run a slice a look, the page drawn between them
 *
 * @beta
 */
export const REPLAY_SLICE = 12

/**
 * Plays a replay of commands as a watcher's session: its world run again, `speed` times as fast, and served to the
 * session as a host serves one who watches (`SessionHost`), from `player`'s side, or `options.player`'s. A moment
 * asked for (`at`, `skipTo`) is run to a slice a look (`REPLAY_SLICE`), from the last checkpoint before it
 * (`recordCommands`' `checkpoints`) where it is behind: going back starts the world again from there, and the session
 * takes it up where it is (`RemoteSession.resume`). `behind` is how many ticks are still to run to it. `apart` is the
 * tick it came apart from the game recorded at, if it did, and `difference` what differed first at the first
 * checkpoint the world was not the one recorded (`runReplay`)
 *
 * @internal
 */
export function playCommands(
	replay: CommandReplay,
	options: { rules: Rules; at?: number; player?: PlayerId; components?: readonly Component<unknown, unknown>[]; navigation?: NavigationBuilds }
): {
	session: Promise<RemoteSession>
	readonly tick: number
	speed: number
	skipTo(tick: number): void
	readonly behind: number
	readonly ended: boolean
	readonly apart: number | null
	readonly difference: Apart | null
	stop(): void
} {
	let run: ReplayRun | undefined
	let host: SessionHost | undefined
	let timer: ReturnType<typeof setInterval> | undefined
	let stopped = false
	const within = (tick: number) => Math.min(Math.max(tick, replay.from), replay.to)
	let due = within(options.at ?? replay.from)
	/** The world made again for a moment behind it, while it is made */
	let going: Promise<void> | undefined
	const watcher = options.player ?? replay.player
	/** A host for a world, with the watcher's end of a connection to it: the welcome goes out at once */
	const serve = (world: World) => {
		const [served, watching] = pair()
		// its watcher is in this page and answers as the page draws: a seek runs on faster than frames come, and is no line gone silent
		const serving = new SessionHost(world, { sendRate: 10, dropSilentAfter: Infinity })
		serving.connect(watcher, served, { readOnly: true, observer: true })
		return { serving, watching }
	}
	const made = replayRun(replay, options.rules, due, options.components, options.navigation).then((first) => {
		run = first
		const { serving, watching } = serve(first.world)
		host = serving
		return connect(watching, { rules: options.rules })
	})
	/** Back to a moment before the world: made again from the last checkpoint before it, and the session taken there */
	const rewind = (session: RemoteSession, to: number) => {
		going = replayRun(replay, options.rules, to, options.components, options.navigation)
			.then((again) => {
				if (stopped) return again.world.dispose()
				const { serving, watching } = serve(again.world)
				// the welcome is on its way: the session hears it as it takes the new end up
				const resumed = session.resume(watching)
				host?.dispose()
				run?.world.dispose()
				run = again
				host = serving
				return resumed
			})
			.catch((error: unknown) => run?.world.log.warn('replay', 'The replay could not go back', { error: String(error) }))
			.finally(() => (going = undefined))
	}
	const player = {
		session: made.then((session) => {
			if (stopped) return session
			let last = performance.now()
			timer = setInterval(() => {
				const now = performance.now()
				const seconds = (now - last) / 1000
				last = now
				if (going || !run) return
				// a moment behind the world: it is made again for it
				if (Math.floor(due) < run.world.tick) return rewind(session, Math.floor(due))
				// played on from where it is once it is where it was asked to be; what is still to run, a slice a look
				if (run.world.tick >= Math.floor(due)) due = Math.min(due + seconds * replay.tickRate * player.speed, replay.to)
				run.stepTo(Math.floor(due), now + REPLAY_SLICE)
				host!.publish(seconds)
			}, 1000 / LOOKS)
			return session
		}),
		get tick() {
			return run?.world.tick ?? replay.from
		},
		speed: 1,
		skipTo(tick: number) {
			due = within(tick)
		},
		get behind() {
			if (going) return Math.max(Math.floor(due) - replay.from, 1)
			return Math.max(Math.floor(due) - (run?.world.tick ?? replay.from), 0)
		},
		get ended() {
			return (run?.world.tick ?? replay.from) >= replay.to
		},
		get apart() {
			return run?.apart ?? null
		},
		get difference() {
			return run?.difference ?? null
		},
		stop() {
			stopped = true
			clearInterval(timer)
			host?.dispose()
			run?.world.dispose()
		}
	}
	return player
}
