import type { GameData, GameMap, Rules, Logger, Navigation, PlayerCommand, PlayerId, Snapshot, WorldSave } from '@v12-engine/engine'
import { cloneMap, type LocalSession, saveWorld, withoutEditor } from '@v12-engine/engine'
import type { CutWorld, GameView, MapPack } from '@v12-engine/client'
import { cutWorldOf, prepareGame } from '@v12-engine/client/common'
import type { GameState } from '@v12-engine/client/common'

/*
 * The world the cinematic preview runs (E2E plan CN3, decision 8): a `LocalSession` of the map as it is being edited,
 * made as Play here makes its game (`prepareGame` with the map, its files and what the Data panel changed, from the
 * seat Play here plays as, seeing the whole map, with the debug tools, so that the director takes the cinematic being
 * made whatever the game's list says), but with no screen of its own: its snapshots are drawn on the editor's stage
 * (`EditorDrawing.showSnapshot`), where the cinematic's clips, tints and effects find its units by their ids.
 *
 * It runs in lockstep with the cinematic: the preview moves it on by the seconds of the cinematic's screen (`advance`),
 * a tick at a time, so that an order the cinematic sends lands on the same tick whether the cinematic is played or run
 * again after a scrub. Nothing else plays in it: no computer player is seated, and the world's own pace is off
 * (`speed` 0): every tick is one the preview asked for. Its seed is fixed, so the same map gives the same world.
 *
 * A **checkpoint** (`checkpoint`) is a save of it at a moment of the cinematic's clock; the preview takes one a tick
 * after every whole second the clock passes. A scrub loads the nearest one before the moment asked (`load`), or makes
 * the world anew for the start (`make`), and the preview runs the cinematic on from there.
 */

/** The seed of the preview's world: fixed, so the same map and cinematic give the same preview */
const SEED = 12

/**
 * A save of the preview's world at a moment of the cinematic's clock, to run on from (`PreviewWorld.checkpoint`)
 *
 * @beta
 */
export interface PreviewCheckpoint {
	/** The clock's time it was taken at */
	at: number
	/** The world as it stood (`saveWorld`) */
	save: WorldSave
	/** How far into its next tick the world was (`advance`'s seconds not yet a tick) */
	accumulator: number
	/** The number of the last command sent to it, so that the commands after a load are numbered as they would have been */
	seq: number
}

/**
 * What the preview's world is made of, and what it tells of itself
 *
 * @internal
 */
export interface PreviewWorldHost {
	/** The game: its rules and view, as the editor was given them */
	game(): { rules: Rules; view: GameView }
	/** The map as it is now: copied as the world is made */
	map(): GameMap
	/** The files the map brings with it */
	pack(): MapPack
	/** What the Data panel changed of the game's data, over its code */
	data(): GameData | undefined
	/** The seat: whom Play here plays as, or the map's first player with a start when left out */
	player(): PlayerId | undefined
	/** What is drawn of the world: fed its snapshots, and what the cinematic's waits read */
	readonly state: GameState
	/** A snapshot to draw (none: the world moved on between ticks), and how far between the last two ticks the next frame is */
	show(snapshot: Snapshot | undefined, alpha: number): void
	/** Says why no world could be made, once */
	say(text: string): void
	/** Where the cinematic world writes its messages */
	log: Logger
}

/**
 * The world the cinematic preview runs (see the top of this file)
 *
 * @beta
 */
export class PreviewWorld {
	private session: LocalSession | undefined
	private making: Promise<boolean> | undefined
	/** Seconds of the world's not yet a tick: `advance` runs a tick each time they reach one */
	private accumulator = 0
	/**
	 * The world's seconds for every second of the cinematic's screen: 1, or slow motion's (`StageTime.rate`); nothing
	 * moves at 0
	 */
	rate = 1
	/** How many cinematics hold the world still (`PlayOptions.hold`): it moves on a tick only for a command (`direct`) */
	holds = 0
	/** Whether it runs on while held (`StageTime.rate`'s `run`) */
	runsHeld = false
	/** A command of the director's was sent while held: the world goes on a tick, so that it lands at once */
	private tickAsked = false
	private checkpoints: PreviewCheckpoint[] = []
	/** Whether the map or the game changed since the world was made: it is made anew at the next `ready` */
	private stale = true
	/** Why no world could be made of the map as it is: not tried again until the map changes (`forget`) */
	private failed: string | undefined
	/** What the cinematic's waits read of it: the snapshots as drawn, and the seat's sight (the whole map) */
	get cutWorld(): CutWorld {
		return (this.cut ??= cutWorldOf({
			entity: (id) => this.host.state.get(id)?.state,
			tick: () => this.host.state.tick,
			tickRate: this.tickRate,
			fog: () => this.session?.fog() ?? { width: 0, depth: 0, version: 0, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }
		}))
	}
	private cut: CutWorld | undefined
	/** Counts the worlds made: one made for a preview put away meanwhile is let go */
	private generation = 0

	/** @internal */
	constructor(private readonly host: PreviewWorldHost) {}

	/** The navigation of the world made (`make`), to read: none before */
	get nav(): Navigation | undefined {
		return this.session?.world.nav
	}

	/** Whether a world runs: made, and not to be made anew */
	get ready(): boolean {
		return !!this.session && !this.stale
	}

	/** Ticks a second of the world's */
	get tickRate(): number {
		return this.session?.world.tickRate ?? 30
	}

	/** The seat the world is played from */
	get playerId(): PlayerId | undefined {
		return this.session?.playerId
	}

	/** The world's own id of a unit by the name the map or the cinematic gave it, as it is drawn now */
	named(name: string): number | undefined {
		for (const view of this.host.state.entities.values()) if (view.state.name === name) return view.id
		return undefined
	}

	/** Whether the game takes a director's commands (`directorPack`) */
	directs(): boolean {
		return !!this.session?.registry.commands.has('director')
	}

	/** Sends a command as the seat's player: the cinematic's orders */
	send(command: PlayerCommand): void {
		this.session?.send(command)
	}

	/** Sends a director's command for a cinematic; held still, the world goes on a tick so that it lands at once */
	direct(command: Record<string, unknown>): void {
		if (!this.session) return
		this.session.send({ type: 'director', ...command } as PlayerCommand)
		if (this.holds > 0 && !this.runsHeld) this.tickAsked = true
	}

	/**
	 * The map or the game changed: the world is one of another map now, and is made anew (from the start, with no
	 * checkpoint kept) as it is next wanted (`ready`)
	 */
	forget(): void {
		this.stale = true
		this.failed = undefined
		this.checkpoints = []
	}

	/** The world's seconds a second of the cinematic's screen moves it by now */
	private get pace(): number {
		return this.holds > 0 && !this.runsHeld ? 0 : Math.max(this.rate, 0)
	}

	/**
	 * Seconds of the cinematic's screen until its next tick, at its pace: what the preview steps the cinematic by, so
	 * that an order sent in the step lands on that tick. None where it stands still
	 */
	untilTick(): number {
		if (!this.session) return Infinity
		if (this.tickAsked) return 0
		const { pace } = this
		if (pace <= 0) return Infinity
		return Math.max(this.session.world.dt - this.accumulator, 0) / pace
	}

	/**
	 * Moves the world on by `seconds` of the cinematic's screen, at its pace: the ticks that fall in them run, and what
	 * they changed is drawn (`host.show`). Whether a tick ran
	 */
	advance(seconds: number): boolean {
		const session = this.session
		if (!session) return false
		const { dt } = session.world
		this.accumulator += Math.max(seconds, 0) * this.pace
		let ticks = 0
		while (this.accumulator >= dt - 1e-9) {
			this.accumulator -= dt
			ticks++
		}
		if (this.accumulator < 1e-9) this.accumulator = 0
		if (this.tickAsked) {
			this.tickAsked = false
			if (ticks === 0) ticks = 1
		}
		const alpha = this.pace > 0 ? this.accumulator / dt : 1
		if (ticks === 0) {
			this.host.show(undefined, alpha)
			return false
		}
		session.advance(ticks)
		const snapshots = session.update(0)
		this.host.show(snapshots.at(-1), alpha)
		return true
	}

	/** Saves the world as it stands, at a moment of the cinematic's clock, to run on from after a scrub */
	checkpoint(at: number): void {
		const session = this.session
		if (!session) return
		let save: WorldSave
		try {
			save = saveWorld(session.world)
		} catch (error) {
			this.host.log.warn('cinematic', 'the preview’s world could not be saved for a scrub', { error: String(error) })
			return
		}
		// one a moment: a second time is the same moment again
		this.checkpoints = this.checkpoints.filter((each) => Math.abs(each.at - at) > 1e-6)
		this.checkpoints.push({ at, save, accumulator: this.accumulator, seq: session.lastSeq })
		this.checkpoints.sort((a, b) => a.at - b.at)
	}

	/** The checkpoints kept, by the clock's time, for a look @internal */
	get saved(): readonly PreviewCheckpoint[] {
		return this.checkpoints
	}

	/** The latest checkpoint at or before a moment of the clock that `usable` takes, or none: the start */
	nearest(at: number, usable: (time: number) => boolean = () => true): PreviewCheckpoint | undefined {
		for (let i = this.checkpoints.length - 1; i >= 0; i--) {
			const each = this.checkpoints[i]
			if (each.at <= at + 1e-6 && usable(each.at)) return each
		}
		return undefined
	}

	/**
	 * A world of the map as it is now, from its start, made anew as Play here makes its game (the one there was goes).
	 * Whether there is one: a map that cannot be played (said once) has none, and the preview plays with no world
	 */
	make(): Promise<boolean> {
		// the map could not be played as it is: not tried again until it changes (`forget`)
		if (this.failed !== undefined) return Promise.resolve(false)
		return this.remake(undefined)
	}

	/** The world as a checkpoint had it, to run on from */
	load(checkpoint: PreviewCheckpoint): Promise<boolean> {
		return this.remake(checkpoint)
	}

	private remake(from: PreviewCheckpoint | undefined): Promise<boolean> {
		// one at a time: a second ask while one is made waits for it, and makes its own after
		const after = this.making ?? Promise.resolve(false)
		const made = after.then(() => this.build(from))
		this.making = made.finally(() => {
			if (this.making === made) this.making = undefined
		})
		return made
	}

	private async build(from: PreviewCheckpoint | undefined): Promise<boolean> {
		const { host } = this
		const { rules, view } = host.game()
		const editing = {
			map: withoutEditor(cloneMap(host.map())),
			pack: host.pack(),
			...(Object.keys(host.data() ?? {}).length && { data: host.data() }),
			player: host.player(),
			reveal: true
		}
		let session: LocalSession | undefined
		const generation = this.generation
		try {
			const prepared = await prepareGame({
				game: { id: rules.id, rules, view },
				editing,
				...(from && { from: from.save }),
				debug: true,
				seed: SEED,
				log: host.log
			})
			session = prepared.local
			if (!session) throw new Error('the game was not made in the page')
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error)
			if (this.said !== why) {
				this.said = why
				host.say(`The preview has no world: the map cannot be played here. ${why}`)
			}
			this.failed = why
			return false
		}
		this.failed = undefined
		// put away while it was made: not wanted after all
		if (generation !== this.generation) {
			session.dispose()
			return false
		}
		this.session?.dispose()
		this.session = session
		this.cut = undefined
		// every tick is one the preview asks for: nothing of its own pace
		session.speed = 0
		this.accumulator = from?.accumulator ?? 0
		session.lastSeq = from?.seq ?? 0
		this.tickAsked = false
		this.stale = false
		this.refresh()
		return true
	}

	/** Draws the world as it stands now (`host.show`): as it is first shown on the stage, and again after a load */
	refresh(): void {
		const session = this.session
		if (!session) return
		this.host.show(session.snapshot(), this.pace > 0 ? this.accumulator / session.world.dt : 1)
	}

	/** Why no world could be made, as it was last said: said once */
	private said: string | undefined

	/** Puts the world away, its checkpoints with it: the preview is stopped, or taken off. Another is made as one is next wanted */
	dispose(): void {
		this.generation++
		this.session?.dispose()
		this.session = undefined
		this.cut = undefined
		this.checkpoints = []
		this.stale = true
		this.holds = 0
		this.rate = 1
		this.runsHeld = false
	}
}
