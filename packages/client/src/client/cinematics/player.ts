import type { CinematicOutcome, Logger } from '@v12-engine/engine'
import { errorFields } from '@v12-engine/engine'
import { type Cinematic, Cut, type CutHooks, type PlayOptions, Skipped, type Stage } from '#client/client/cinematic'
import type { CameraPose } from '#client/client/RtsCamera'
import { DEFAULT_SCREEN } from '#client/client/screenState'
import type { CinematicInfo } from '#client/client/ui'
import type { HudWidget } from '#client/client/view'
import { CutClock } from './clock'
import { seedOf } from './following'
import type { FilmedStage, FilmMade, FilmOptions, FilmSink } from '#client/client/film/film'
import { type CinematicDef, cinematicDefOf, type CinematicEntry, cinematicScriptOf, isCinematicDef } from './def'

/**
 * The director: what plays cinematics on the client (`client.cinematics`). It makes the cut for each on a clock of
 * its own, makes way for it (the game held, the player's hands off, the HUD away, the letterbox and the skip hint on
 * screen) and puts things back after; hands out a `Playing` to pause, resume, seek, slow and stop it by; keeps a queue
 * of what is to play next; and loads ahead what a cinematic will need. The client calls `frame` every frame to move the
 * one playing, and holds it while the pause menu is open
 *
 * `client.play` is a thin call on it: the one everything played until now, kept as it was
 */

/**
 * What a cinematic asked to play while another plays does: takes its place (as `play` does), waits its turn, or is
 * not played at all
 *
 * @beta
 */
export type Interrupt = 'replace' | 'queue' | 'ignore'

/**
 * A cinematic playing: what to pause, resume, seek, slow and stop it by, and when and how it ended
 *
 * @beta
 */
export interface Playing {
	/** Its id among the view's, where it is one of those */
	readonly id?: string
	/** The cut that runs the cinematic's script and lanes */
	readonly cut: Cut
	/** The clock it runs on */
	readonly clock: CutClock
	/** How it is played: hold, skippable and the rest */
	readonly options: PlayOptions
	/** Settles when it is over, with how */
	readonly done: Promise<CinematicOutcome>
	/** Whether its clock is held (by `pause`; the pause menu holds it apart from this) */
	readonly paused: boolean
	/** Holds its clock: the camera stands, the lines stay, nothing goes off until `resume` */
	pause(): void
	/** Lets its clock run again after `pause` */
	resume(): void
	/** Jumps to a time of it (see `Cut.seek`) */
	seek(time: number): void
	/** How fast it goes against the screen: 0.5 is slow motion */
	rate(rate: number): void
	/** Ends it now, as the player skipping it does (`skipped`) or code stopping it (`stopped`, when left out) */
	stop(reason?: 'skipped' | 'stopped'): void
}

/**
 * What the director asks of the client: the stage, how to make way for a cinematic, and what to load ahead. The
 * editor's preview is another host: its camera, its scene, no game
 *
 * @beta
 */
export interface CinematicHost {
	/** The stage the cinematic plays on: the camera, the units, the screen and the sound */
	readonly stage: Stage
	/** The logger the director says problems in */
	readonly log: Logger
	/** One of the view's cinematics by id */
	entry(id: string): CinematicEntry | undefined
	/** Holds the game where it runs in this page. What it returns lets it go */
	hold(): () => void
	/** Takes the player's hands off. What it returns gives them back */
	lockInput(): () => void
	/** Hides the HUD but the parts named. What it returns shows it again */
	hideHud(kept?: readonly HudWidget[]): () => void
	/** Puts the letterbox and the skip hint on the screen, or takes them off (null) */
	frame(info: CinematicInfo | null): void
	/** What a video of a cinematic is made from (`record`): none where the host has no picture of its own to film */
	filmed?(): FilmedStage
	/** The camera: its pose read and set at once, and eased to a pose */
	readonly camera: { pose(): CameraPose; setPose(pose: CameraPose): void; easeTo(pose: CameraPose): void }
	/** Whether something holds every cinematic: the pause menu open */
	held(): boolean
	/** Loads what a cinematic will need: the voices and sounds it names */
	preload(def: CinematicDef): Promise<void>
}

/** A cinematic as the director plays it: its id, if it has one, its script, how, and the hooks of the view's entry */
interface Resolved {
	id?: string
	script: Cinematic
	options: PlayOptions
	hooks?: CutHooks
}

/**
 * A cinematic the rules play (the engine's `cinematic` event, `playCinematic`): which of the view's, and how
 *
 * @beta
 */
export interface RulesCinematic {
	/** The id of the view's cinematic to play */
	cinematic: string
	/** Whether the game is held while it plays */
	hold: boolean
	/** Whether the player may skip it */
	skippable: boolean
	/** What is handed to it as its params */
	params?: Record<string, unknown>
}

/**
 * The director (`client.cinematics`): see the top of this file
 *
 * @beta
 */
export class CinematicPlayer {
	/** The one playing now */
	current: Playing | null = null
	/** Ends the one playing with any outcome: `Playing.stop` is the player's part of it */
	private stopCurrent: ((reason: CinematicOutcome) => void) | null = null
	/** Those waiting their turn, in order */
	private readonly waiting: { resolved: Resolved; start: (playing: Playing) => void }[] = []
	/** Where the camera was and what held the game before the cinematic playing now, or the one it replaced, began */
	private started: { pose: CameraPose; release?: () => void } | null = null
	private readonly listeners = new Set<(playing: Playing | null) => void>()

	constructor(private readonly host: CinematicHost) {}

	/**
	 * Whether the one playing has made the picture its own: covered the screen (a fade), or taken the camera from where
	 * the game had it. Until then what is drawn is still the game as it lay before, under the bars: what a loading
	 * screen waits out (`runGame`), as a cinematic may fetch what it needs before its first shot
	 */
	get shown(): boolean {
		const { current, started, host } = this
		if (!current || !started) return false
		if ((host.stage.screen?.get().fade.opacity ?? 0) > 0) return true
		const [was, now] = [started.pose, host.camera.pose()]
		return (['x', 'z', 'distance', 'yaw', 'pitch'] as const).some((part) => Math.abs(was[part] - now[part]) > 1e-4)
	}

	/** What waits its turn: the ids of those that have one */
	get queued(): readonly (string | undefined)[] {
		return this.waiting.map(({ resolved }) => resolved.id)
	}

	/**
	 * Plays a cinematic: one of the view's by id (with how the view says it is played, and `options` over that), a
	 * def, or a script. One playing makes way for it (`replaced`). Gives what to pause, seek and stop it by, and when
	 * it ended: for one the view has not, one already over (`stopped`), and the log says so
	 */
	play(what: Cinematic | CinematicDef | string, options: PlayOptions = {}): Playing {
		const resolved = this.resolve(what, options)
		return resolved ? this.start(resolved) : this.finished('stopped', options)
	}

	/**
	 * Plays a cinematic as `play` does, or, while another plays, does with it what `interrupt` says: takes the other's
	 * place (`replace`, as `play` does), waits for it and those already waiting (`queue`), or is not played
	 * (`ignore`: over at once, `ignored`). Settles with the playing once it starts
	 */
	queue(what: Cinematic | CinematicDef | string, options: PlayOptions & { interrupt?: Interrupt } = {}): Promise<Playing> {
		const { interrupt = 'queue', ...rest } = options
		const resolved = this.resolve(what, rest)
		if (!resolved) return Promise.resolve(this.finished('stopped', rest))
		if (!this.current || interrupt === 'replace') return Promise.resolve(this.start(resolved))
		if (interrupt === 'ignore') return Promise.resolve(this.finished('ignored', rest))
		return new Promise((start) => {
			this.waiting.push({ resolved, start })
			this.changed()
		})
	}

	/**
	 * Plays a cinematic the rules played (the engine's `cinematic` event), and tells the rules how it ended once it has:
	 * the `cinematic` command, sent as the player (`stage.send`), which the rules hear as `cinematicEnded`. The client
	 * calls it for the event; the editor's preview and a test may too
	 */
	fromRules(cue: RulesCinematic): Playing {
		const { cinematic, hold, skippable, params } = cue
		const playing = this.play(cinematic, { hold, skippable, ...(params && { params }) })
		void playing.done.then((outcome) => this.host.stage.send({ type: 'cinematic', cinematic, outcome }))
		return playing
	}

	/**
	 * Cues the cinematic playing (see `Cut.cue`): the rules' cues (`cueCinematic`) come here. Whether one was playing to
	 * hear it
	 */
	cue(name: string, params?: Record<string, unknown>): boolean {
		const playing = this.current
		if (!playing) {
			this.host.log.debug('cinematic', `the cue "${name}" came with no cinematic playing`, { cue: name })
			return false
		}
		playing.cut.cue(name, params)
		return true
	}

	/** Loads ahead what a cinematic of the view's, or a def, will need, so it plays without a wait */
	preload(what: string | CinematicDef): Promise<void> {
		const def = typeof what === 'string' ? cinematicDefOf(this.host.entry(what)) : what
		return def ? this.host.preload(def) : Promise.resolve()
	}

	/** Hears when a cinematic starts or ends, is paused, resumed, seeked or slowed: for a transport on the HUD */
	onChange(listener: (playing: Playing | null) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** Moves the cinematic playing on by a frame of the screen, unless something holds it (the pause menu) */
	frame(dt: number): void {
		const playing = this.current
		if (!playing || this.host.held() || this.beforeFrame?.(playing) === false) return
		playing.cut.frame(dt)
	}

	/**
	 * Told before each frame of a cinematic; `false` holds it back: what films one that plays by itself starts here
	 *
	 * @internal
	 */
	beforeFrame?: (playing: Playing) => boolean

	/**
	 * Plays a cinematic as `play` does and makes a video of it, an MP4 (H.264 and AAC): every frame drawn in its turn at the
	 * size asked and sent to the file, with the whole mix of the sound, however long the drawing takes. What moves in the
	 * page goes by the film's time until it is done. Needs WebGPU and WebCodecs, on a page of `https` or `localhost`
	 *
	 *     const film = await client.cinematics.record('intro', { width: 1920, height: 1080, fps: 60 })
	 *     link.href = URL.createObjectURL(film)
	 *
	 * The film is kept in memory: `recordTo` writes a long one out as it is made
	 */
	async record(what: Cinematic | CinematicDef | string, options: FilmOptions = {}): Promise<Blob> {
		const { Mp4Memory } = await import('#client/client/film/mp4')
		const memory = new Mp4Memory()
		await this.recordTo(what, memory, options)
		return memory.file()
	}

	/** Makes a video of a cinematic as `record` does, handing the file over in pieces as it is made. Gives what was made */
	async recordTo(what: Cinematic | CinematicDef | string, sink: FilmSink, options: FilmOptions = {}): Promise<FilmMade> {
		const stage = this.stage()
		const { recordCinematic } = await import('#client/client/film/record')
		return recordCinematic(this, stage, what, sink, options)
	}

	/**
	 * What a video is made from here
	 *
	 * @internal
	 */
	stage(): FilmedStage {
		const stage = this.host.filmed?.()
		if (!stage) throw new Error('There is no picture here to make a video of')
		return stage
	}

	/** Stops the one playing and empties the queue: the game is over, or the scene is left */
	stopAll(): void {
		for (const { resolved, start } of this.waiting.splice(0)) start(this.finished('stopped', resolved.options))
		this.current?.stop('stopped')
	}

	private resolve(what: Cinematic | CinematicDef | string, options: PlayOptions): Resolved | undefined {
		if (typeof what === 'string') {
			const entry = this.host.entry(what)
			const scripted = entry && cinematicScriptOf(entry)
			if (!scripted) {
				const why = entry ? 'is neither data nor a script' : 'is not among GameView.cinematics.defs'
				this.host.log.error('cinematic', `the view has no cinematic "${what}": it ${why}`, { cinematic: what })
				return undefined
			}
			return { id: what, script: scripted.script, options: { ...scripted.options, ...options }, hooks: scripted.hooks }
		}
		if (isCinematicDef(what)) {
			// a def of one of the view's (the editor's version of it, played in the game) is heard by that one's hooks
			const entry = what.id ? this.host.entry(what.id) : undefined
			const hooks = entry && cinematicScriptOf(entry)?.hooks
			return { id: what.id, script: (cut) => cut.play(what), options: { ...what.play, ...options }, hooks }
		}
		return { script: what, options }
	}

	/** A playing that is already over: for what could not or would not be played */
	private finished(outcome: CinematicOutcome, options: PlayOptions): Playing {
		const cut = new Cut(this.host.stage)
		cut.skip()
		return {
			cut,
			clock: cut.clock,
			options,
			done: Promise.resolve(outcome),
			paused: false,
			pause: () => {},
			resume: () => {},
			seek: () => {},
			rate: () => {},
			stop: () => {}
		}
	}

	private start(resolved: Resolved): Playing {
		const { host } = this
		const { script, options, id, hooks } = resolved
		// one that takes the place of another goes back to where the first came from: the view, and the speed of the
		// game before anything held it
		const replaced = this.current
		// made way for this one: its outcome says so, not that it was stopped
		this.stopCurrent?.('replaced')
		const clock = new CutClock()
		if (options.rate !== undefined) clock.setRate(options.rate)
		const cut = new Cut(host.stage, { clock })
		cut.log = host.log
		// what is random to look at is the same on every screen: the seed given, or one of its id
		cut.seed = options.seed ?? seedOf(id ?? 'cinematic')
		cut.id = id
		// what it was handed, and the code of the view's entry answering its refs and conditions
		cut.params = { ...options.params }
		const entry = id ? host.entry(id) : undefined
		if (entry && typeof entry === 'object' && !isCinematicDef(entry)) {
			for (const [name, resolver] of Object.entries(entry.resolve ?? {})) cut.resolve(name, resolver)
			for (const [name, answer] of Object.entries(entry.conditions ?? {})) cut.condition(name, answer)
			for (const [name, part] of Object.entries(entry.ui ?? {})) cut.uiParts.set(name, part)
		}
		for (const [name, hook] of Object.entries(hooks ?? {})) cut.on(name, hook)
		if (!replaced) this.started = { pose: host.camera.pose() }
		const started = this.started!
		const { hold = false, skippable = true, letterbox = true, back = false, holdInput = false, hud } = options
		if (hold && !started.release) started.release = host.hold()
		const unlock = host.lockInput()
		// the HUD makes way as a whole, or but for the parts kept; with the hands held only, it stays
		const show = holdInput && !hud ? () => {} : host.hideHud(hud)
		host.frame({ letterbox, skippable })
		let outcome: CinematicOutcome | null = null
		const stop = (reason: CinematicOutcome) => {
			if (outcome) return
			outcome = reason
			if (reason === 'skipped') {
				cut.emit('skip')
				// skipped inside a fade of its own, the step that would clear it never runs: clear, unless what ends it says otherwise
				host.stage.screen?.set({ fade: DEFAULT_SCREEN.fade })
			}
			cut.skip()
		}
		let settle!: (outcome: CinematicOutcome) => void
		const done = new Promise<CinematicOutcome>((resolve) => (settle = resolve))
		const playing: Playing = {
			id,
			cut,
			clock,
			options,
			done,
			get paused() {
				return clock.paused
			},
			pause: () => clock.pause(),
			resume: () => clock.resume(),
			seek: (time) => cut.seek(time),
			rate: (rate) => clock.setRate(rate),
			stop: (reason = 'stopped') => stop(reason)
		}
		const changed = () => this.changed()
		const unhear = [clock.onPause(changed), clock.onRate(changed), clock.onSeek(changed)]
		this.current = playing
		this.stopCurrent = stop
		void (async () => {
			let ended: CinematicOutcome
			try {
				// the rules hear that it plays here, for its director's commands to be taken (CI1)
				if (id) host.stage.directing?.(id, true)
				cut.emit('start')
				const run = script(cut, options.params)
				// the def a script plays as it starts is scheduled by now: a start part way in is a seek of it
				if (options.startAt) cut.seek(options.startAt)
				await run
				// what the hooks still do on screen (a marker's effect, its wait) is part of the cinematic
				await cut.settled()
				ended = outcome ?? 'ended'
			} catch (error) {
				if (!(error instanceof Skipped)) host.log.error('cinematic', 'the cinematic failed', { error: errorFields(error) })
				ended = outcome ?? 'stopped'
			}
			try {
				stop(ended)
				// over: its hooks hear how, and what they return is waited for (the cut's steps are over by now)
				cut.emit('end', { outcome: ended })
				await cut.settled()
				return ended
			} finally {
				// and that it is over, before the game it held goes on
				if (id) host.stage.directing?.(id, false)
				for (const off of unhear) off()
				unlock()
				show()
				if (this.current === playing) {
					this.current = null
					this.stopCurrent = null
					host.frame(null)
					if (back) host.camera.setPose(started.pose)
					else host.camera.easeTo(started.pose)
					// the screen as the cinematic dressed it goes with it (its fade stays: a game that ends on black)
					const screen = host.stage.screen
					if (screen) {
						const { fade } = screen.get()
						screen.reset()
						screen.set({ fade })
					}
					// the picture as the game and the map have it
					host.stage.picture?.reset()
					started.release?.()
					this.started = null
					this.changed()
					this.next()
				}
			}
		})().then(settle)
		this.changed()
		return playing
	}

	/** Starts the next one waiting, once nothing plays */
	private next(): void {
		if (this.current) return
		const waiting = this.waiting.shift()
		if (waiting) waiting.start(this.start(waiting.resolved))
	}

	private changed(): void {
		for (const listener of [...this.listeners]) listener(this.current)
	}
}
