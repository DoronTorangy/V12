import type { CinematicOutcome, GameSession, MapEnvironment, PlayerCommand, SessionEvent, Snapshot, Vec2 } from '@v12-engine/engine'
import { Logger, Registry, Terrain } from '@v12-engine/engine'
import type { Cinematic, CutHooks, PlayOptions, Stage } from '#client/client/cinematic'
import { nullCinematicStage } from '#client/client/cinematic'
import { type CinematicEntry, type CinematicDef, cinematicDefOf } from '#client/client/cinematics/def'
import { type CinematicHost, CinematicPlayer, type Playing } from '#client/client/cinematics/player'
import { type AnyLane, LaneRegistry } from '#client/client/cinematics/lanes'
import { BUILT_IN_LANES } from '#client/client/cinematics/lanes/index'
import { EaseRegistry } from '#client/client/cinematics/eases'
import type { CutInput } from '#client/client/cinematics/waits'
import type { ChoiceMenu } from '#client/client/cinematics/choice'
import type { CinematicPicture } from '#client/client/picture'
import type { CinematicPose, CameraPose } from '#client/client/RtsCamera'
import { DEFAULT_SCREEN, type ScreenState } from '#client/client/screenState'
import type { CutEntity } from '#client/client/cinematics/refs'
import type { CutWorld } from '#client/client/cinematics/worldWaits'
import type { GameView, HudWidget, HudWidgetDef, HudPortraits, ViewUnits } from '#client/client/view'
import { createUi, type CinematicInfo } from '#client/client/ui'
import { createHudEvents } from '#client/client/hudEvents'
import { Words } from '#client/client/language'
import { Actions } from '#client/client/actions'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import type { CommandButton } from '#client/client/ui'
import type { GameClientApi } from '#client/client/clientApi'
import type { LiteRenderKit as RenderKit } from '#client/lite/kit/kit'
import { pageRuntime } from '#client/client/runtime'
import type { HudClient, PlayerActions } from '#client/client/hudClient'
import { Portraits, type PortraitHost } from '#client/client/cinematics/portrait'
import type { Ease } from '#client/client/viewTimers'

/*
 * `@v12-engine/client/testing`: what a game's tests play its cinematics with, with no page and no renderer (cinematic plan
 * F1). `testStage` is a stage of plain data that writes down everything a cinematic does to it (`calls`: the camera
 * set, a line said, a clip played, a command sent, the screen and the picture changed, music...), with units of the
 * test's own to name, follow and query. `stepCinematic` plays a def or a script on the client's own director
 * (`CinematicPlayer`, what `client.cinematics` is) on such a stage, steps its clock frame by frame for so many seconds,
 * and gives back what happened and the means to go on: more seconds, a key, a click, an event of the game's, a choice
 * picked, a skip. What it plays is what the game plays: the same director, the same cut, the same lanes.
 *
 * ```ts
 * // stepCinematic, of `@v12-engine/client/testing`
 * const run = await stepCinematic(intro, { seconds: 3, units: [{ id: 7, name: 'hero', type: 'footman', x: 10, z: 10 }] })
 * expect(run.said()).toEqual(['td.commander: Hold the line.'])
 * expect(run.stage.pose().x).toBeCloseTo(60)
 * await run.step(10)
 * expect(run.outcome).toBe('ended')
 * ```
 */

/**
 * Something a cinematic did to the stage: what (`camera`, `say`, `clip`, `send`, `screen`, `picture`, `music`...),
 * with what, at what time of the cinematic's clock
 *
 * @beta
 */
export interface StageCall {
	/** The kind of call: `camera`, `say`, `clip`, `send`, `screen`, `picture`, `music`... */
	what: string
	/** The arguments the cinematic gave the call, in order */
	args: unknown[]
	/** The cinematic's clock time in seconds when it was made, rounded to the millisecond */
	at: number
}

/**
 * A unit of a test's stage: what it is, whose, where, and the name the map gave it
 *
 * @beta
 */
export interface TestUnit {
	/** The unit's id on the test stage, which cinematic lanes and `TestStage.units` refer to */
	id: number
	/** The unit type's id (`UnitTypeDef`) the unit is of */
	type?: string
	/** Its player: 1, the player's own, when left out */
	owner?: number
	/** Its position along the map's x axis, in cells */
	x: number
	/** Its position along the map's z axis, in cells */
	z: number
	/** The name the map gave it, for a cinematic that finds a unit by name */
	name?: string
}

/**
 * How a test's stage is made: its units, the map's views and paths and regions by name, the lanes and eases of the
 * game's, the camera's pose to begin with, and the player it plays as
 *
 * @beta
 */
export interface TestStageOptions {
	/** The units on the stage to begin with; none when left out */
	units?: TestUnit[]
	/** The map's camera views by name (`cinematic.camera` takes them by that name) */
	views?: Record<string, CameraPose>
	/** The map's paths by name, each a list of points in cells, for lanes that walk or fly a path */
	paths?: Record<string, Vec2[]>
	/** The map's regions by name, each the point (in cells) a lane sends a unit or the camera to */
	regions?: Record<string, Vec2>
	/** The lane kinds the cinematic may use, the game's own on top of the built-in ones */
	lanes?: AnyLane[]
	/** The game's easing curves by name, for keys that name an ease */
	eases?: Record<string, Ease>
	/** The camera's pose when the test begins */
	pose?: CinematicPose
	/** The player the screen is: 1 when left out. The others are its enemies */
	player?: number
	/** The game's cinematics as data by id, for one another includes (`stage.cinematic`) */
	cinematics?: Record<string, CinematicDef>
	/** The world the waits tied to it read (`Stage.world`, `cutWorldOf`): none when left out, and they are taken to have come */
	world?: CutWorld
}

/**
 * A stage of plain data (`testStage`): a `Stage` that writes down what is done to it, and what is on it now
 *
 * @beta
 */
export interface TestStage extends Stage {
	/** Everything done to it, in order */
	readonly calls: StageCall[]
	/** The calls of one kind (`camera`, `say`, `clip`, `send`...) */
	of(what: string): StageCall[]
	/** Where the camera is now */
	pose(): CinematicPose
	/** The commands sent as the player */
	readonly sent: PlayerCommand[]
	/** The units as they are now: hidden ones, tinted ones */
	readonly units: (who: 'me' | 'enemy' | 'everyone') => number[]
	/** The ids of the units hidden now (by a unit lane), which `units` leaves out */
	readonly hidden: ReadonlySet<number>
	/** The menu of a choice showing now, and the way to pick */
	readonly choosing: { menu: ChoiceMenu; pick: (id: string) => void } | undefined
	/** A key or a click, as the player's while the hands are off */
	input(input: CutInput): void
	/** An event of the game's, as the session tells it */
	event(event: SessionEvent): void
	/** The time on the clock of the cinematic playing, for what is written down (`at`) */
	clockTime: () => number
}

/**
 * A stage of plain data a cinematic plays on in a test: see `TestStage`
 *
 * @beta
 */
export function testStage(options: TestStageOptions = {}): TestStage {
	const calls: StageCall[] = []
	const sent: PlayerCommand[] = []
	const hidden = new Set<number>()
	const inputs = new Set<(input: CutInput) => void>()
	const events = new Set<(event: SessionEvent) => void>()
	const me = options.player ?? 1
	const units = options.units ?? []
	let pose: CinematicPose = options.pose ?? { x: 0, z: 0, distance: 30, yaw: 0, pitch: 0.9 }
	let screen: ScreenState = { ...DEFAULT_SCREEN }
	let picture: CinematicPicture = {}
	let music: string[] = []
	let choosing: TestStage['choosing']
	const eases = new EaseRegistry()
	for (const [name, ease] of Object.entries(options.eases ?? {})) eases.add(name, ease)
	const stage: TestStage = {
		// what it has no say over (tracks, props, the HUD...): none, as the null parts give it
		...nullCinematicStage(),
		world: options.world ?? null,
		calls,
		sent,
		hidden,
		clockTime: () => 0,
		get choosing() {
			return choosing
		},
		of: (what) => calls.filter((call) => call.what === what),
		pose: () => pose,
		camera: {
			pose: () => pose,
			setPose: (next) => {
				pose = next
				note('camera', next)
			},
			shake: (strength) => note('shake', strength)
		},
		eases,
		lanes: new LaneRegistry([...BUILT_IN_LANES, ...(options.lanes ?? [])]),
		view: (name) => options.views?.[name],
		cinematic: (id) => options.cinematics?.[id],
		path: (name) => options.paths?.[name],
		region: (name) => options.regions?.[name],
		named: (name) => units.find((unit) => unit.name === name)?.id,
		entities: (): CutEntity[] =>
			units
				.filter((unit) => !hidden.has(unit.id))
				.map((unit) => {
					const owner = unit.owner ?? me
					return { id: unit.id, type: unit.type ?? '', owner, x: unit.x, z: unit.z, mine: owner === me, enemy: owner !== me, name: unit.name }
				}),
		units: (who) =>
			units
				.filter((unit) => (who === 'everyone' ? true : who === 'me' ? (unit.owner ?? me) === me : (unit.owner ?? me) !== me))
				.map((unit) => unit.id),
		where: (id) => {
			const unit = units.find((each) => each.id === id)
			return unit && !hidden.has(id) ? { x: unit.x, z: unit.z } : undefined
		},
		playClip: (id, clip, clipOptions) => (note('clip', id, clip, clipOptions), true),
		releaseClip: (id) => note('release', id),
		stopClip: (id) => note('stopClip', id),
		hide: (id, on) => {
			if (on) hidden.add(id)
			else hidden.delete(id)
			note('hide', id, on)
		},
		tint: (id, color) => note('tint', id, color),
		ink: (id, look) => note('ink', id, look),
		flash: (id, color, seconds) => note('flash', id, color, seconds),
		fx: (name, fxOptions) => {
			note('fx', name, fxOptions)
			// going on until it is stopped, never held as far as a test sees
			return { stop: () => note('fx.stop', name), hold: () => {}, held: false, length: Infinity, done: new Promise<void>(() => {}) } as never
		},
		send: (command) => {
			sent.push(command)
			note('send', command)
		},
		say: (speaker, text, waits) => {
			note('say', speaker, text, waits)
			return () => note('unsay', speaker, text)
		},
		fade: (opacity, seconds) => note('fade', opacity, seconds),
		ping: (at, color) => note('ping', at, color),
		words: (text) => (typeof text === 'string' ? text : text.key),
		screen: {
			get: () => screen,
			set: (state) => {
				screen = { ...screen, ...state }
				note('screen', state)
			},
			reset: () => {
				screen = { ...DEFAULT_SCREEN }
				note('screen.reset')
			}
		},
		transition: {
			begin: (def, transitionOptions) => note('transition', def.id, transitionOptions),
			set: (t) => note('transition.set', t),
			end: () => note('transition.end')
		},
		picture: {
			get: () => picture,
			set: (state) => {
				picture = state
				note('picture', state)
			},
			reset: () => {
				picture = {}
				note('picture.reset')
			},
			now: () => ({}),
			finished: () => true
		},
		time: { local: true, rate: (rate, run) => (run ? note('time', rate, run) : note('time', rate)) },
		env: {
			hourNow: 12,
			hour: (hour) => note('hour', hour),
			look: (change: Partial<MapEnvironment>, seconds: number) => note('look', change, seconds),
			restore: (seconds) => note('look.restore', seconds)
		},
		audio: {
			music: (tracks, musicOptions) => {
				music = tracks
				note('music', tracks, musicOptions)
			},
			musicNow: () => music,
			musicVolume: (level, seconds) => note('music.volume', level, seconds),
			play: (name, playOptions) => note('sound', name, playOptions),
			scale: (bus, level, seconds) => note('bus', bus, level, seconds)
		},
		choice: {
			show: (menu, pick) => {
				choosing = { menu, pick }
				note(
					'choice',
					menu.name,
					menu.options.map((option) => option.id)
				)
				return () => {
					if (choosing?.menu === menu) choosing = undefined
				}
			}
		},
		onInput: (listener) => (inputs.add(listener), () => void inputs.delete(listener)),
		onEvent: (listener) => (events.add(listener), () => void events.delete(listener)),
		input: (input) => {
			for (const listener of [...inputs]) listener(input)
		},
		event: (event) => {
			for (const listener of [...events]) listener(event)
		}
	}
	function note(what: string, ...args: unknown[]): void {
		calls.push({ what, args, at: Math.round(stage.clockTime() * 1000) / 1000 })
	}
	return stage
}

/**
 * How `stepCinematic` plays: on a stage of its own (`testStage` with `units` and the rest) or one handed in, so many
 * seconds in frames of `dt`, with what the game would hand it (`params`), its hooks, and the options of the play (hold,
 * skippable...). `entries` are the view's cinematics by id, for one played by id or included by another
 *
 * @beta
 */
export interface StepOptions extends TestStageOptions {
	/** A stage to play on, kept across runs; a new `testStage` made from the other options when left out */
	stage?: TestStage
	/** How many seconds of the cinematic's clock to play; the whole run until it ends when left out */
	seconds?: number
	/** The length in seconds of each frame the run steps by */
	dt?: number
	/** The parameters the game would hand the cinematic when it plays it (`CinematicDef.params`) */
	params?: Record<string, unknown>
	/** The cinematic's hooks (`CutHooks`): what the game does when it asks to hold, lock the player or hide the HUD */
	hooks?: CutHooks
	/** The options of the play: hold, skippable and the rest (`PlayOptions`) */
	play?: PlayOptions
	/** The view's cinematics by id, for a cinematic played by id or included by another */
	entries?: Record<string, CinematicEntry>
}

/**
 * A cinematic played in a test (`stepCinematic`): what happened, and the means to go on
 *
 * @beta
 */
export interface CinematicRun {
	/** The stage the cinematic plays on, with the calls it recorded */
	readonly stage: TestStage
	/** The cinematic's running play, whose clock `step` advances */
	readonly playing: Playing
	/** How it ended, once it has */
	readonly outcome: CinematicOutcome | undefined
	/** The time on its clock */
	readonly time: number
	/** What the director asked of the game: hold, lock, hide the HUD, the letterbox, and the camera put back */
	readonly host: string[]
	/** The lines said, as `speaker: text` */
	said(): string[]
	/** Plays on for so many seconds (in frames of the run's `dt`) */
	step(seconds: number): Promise<void>
	/** A key pressed while it plays (`Enter`, `KeyE`): Enter moves a line on as the game's does, else its waits hear it */
	key(code: string): Promise<void>
	/** Picks an answer of the choice showing */
	pick(id: string): Promise<void>
	/** The player's skip (Esc) */
	skip(): Promise<void>
}

/** Lets what a frame started settle: promises of steps, hooks, waits */
const settle = async () => {
	for (let i = 0; i < 4; i++) await Promise.resolve()
}

/**
 * Plays a cinematic (a def or a script) as the game does, on a test's stage, for `seconds` (a 60th of a second a
 * frame): see the top of this file
 *
 * @beta
 */
export async function stepCinematic(what: CinematicDef | Cinematic | string, options: StepOptions = {}): Promise<CinematicRun> {
	// the view's cinematics as data are the stage's too, for an include
	const defs: Record<string, CinematicDef> = {}
	for (const [id, entry] of Object.entries(options.entries ?? {})) {
		const def = cinematicDefOf(entry)
		if (def) defs[id] = def
	}
	const stage = options.stage ?? testStage({ ...options, cinematics: { ...defs, ...options.cinematics } })
	const dt = options.dt ?? 1 / 60
	const host: string[] = []
	const log = new Logger({ level: 'error' })
	// hooks as the view's entry gives them: heard from the start
	const asEntry = options.hooks && typeof what !== 'string'
	const entries: Record<string, CinematicEntry> = { ...options.entries }
	if (asEntry) {
		const id = typeof what === 'function' ? 'test' : (what as CinematicDef).id
		entries[id] = typeof what === 'function' ? { play: what, hooks: options.hooks } : { def: what as CinematicDef, hooks: options.hooks }
	}
	const director = new CinematicPlayer({
		stage,
		log,
		entry: (id) => entries[id],
		hold: () => (host.push('hold'), () => host.push('release')),
		lockInput: () => (host.push('lock'), () => host.push('unlock')),
		hideHud: (kept?: readonly HudWidget[]) => (host.push(kept?.length ? `hide but ${kept.join(', ')}` : 'hide'), () => host.push('show')),
		frame: (info: CinematicInfo | null) => host.push(info ? `frame${info.letterbox ? ' letterbox' : ''}` : 'unframe'),
		camera: {
			pose: () => stage.pose(),
			setPose: (next) => (host.push('camera back'), stage.camera.setPose(next)),
			easeTo: (next) => (host.push('camera eased back'), stage.camera.setPose(next))
		},
		held: () => false,
		preload: () => Promise.resolve()
	} satisfies CinematicHost)
	const played = asEntry ? (typeof what === 'function' ? 'test' : (what as CinematicDef).id) : what
	const playing = director.play(played, { ...options.play, ...(options.params && { params: options.params }) })
	stage.clockTime = () => playing.clock.time
	let outcome: CinematicOutcome | undefined
	void playing.done.then((how) => (outcome = how))
	const step = async (seconds: number) => {
		const frames = Math.round(seconds / dt)
		for (let i = 0; i < frames && outcome === undefined; i++) {
			director.frame(dt)
			await settle()
		}
		await settle()
	}
	await settle()
	if (options.seconds) await step(options.seconds)
	return {
		stage,
		playing,
		host,
		get outcome() {
			return outcome
		},
		get time() {
			return playing.clock.time
		},
		said: () => stage.of('say').map((call) => `${call.args[0]}: ${call.args[1]}`),
		step,
		key: async (code) => {
			if (!(code === 'Enter' && playing.cut.dialog.next())) stage.input({ kind: 'key', code, key: code.replace(/^Key/, '').toLowerCase() })
			await settle()
		},
		pick: async (id) => {
			stage.choosing?.pick(id)
			await settle()
		},
		skip: async () => {
			playing.stop('skipped')
			await settle()
			await playing.done
			await settle()
		}
	}
}

/**
 * A stage for a test that needs a stage and a few members of its own: the plain-data one (`testStage`), with these
 * members in place of its own
 *
 * @beta
 */
export function fakeStage(members: Partial<Stage> = {}, options: TestStageOptions = {}): Stage {
	return { ...testStage(options), ...members }
}

/**
 * What a test of a HUD part gets: the client the part reads, and what the player's hands were asked to do
 *
 * @beta
 */
export interface TestHudClient extends HudClient {
	/** What the HUD did on the player's behalf, in order: the action's name and what it was given */
	readonly done: { what: string; args: unknown[] }[]
}

/** The portraits of a test's HUD: nobody has a model, so every face is its picture (`testHudClient`) */
const noPortraits = new Portraits({
	resolve: () => undefined,
	typeOf: () => undefined,
	look: () => undefined,
	still: async () => undefined
} as unknown as PortraitHost)

/**
 * A `HudClient` for a test of a HUD part, with no page and no renderer: a real `createUi()` model, a real `HudEvents`
 * told from it, empty keys, the given `view` (`visuals` left empty when not given), and hands (`controller`) that write
 * down what they are asked to do (`done`) and answer nothing, and portraits with no models (the faces show their
 * pictures). Whatever else a test needs of the client is passed in `members`, and replaces the stand-in
 *
 * ```ts
 * // testHudClient, of `@v12-engine/client/testing`
 * const client = testHudClient({ view: { hud: { hide: ['clock'] } } })
 * client.ui.setIdleWorkers(3)
 * client.controller.selectIdleWorker()
 * expect(client.done).toEqual([{ what: 'selectIdleWorker', args: [] }])
 * ```
 *
 * @beta
 */
export function testHudClient(members: Omit<Partial<HudClient>, 'view'> & { view?: Partial<GameView> } = {}): TestHudClient {
	const { view, ...rest } = members
	const ui = members.ui ?? createUi()
	const done: TestHudClient['done'] = []
	if (view?.hud?.portraits) ui.setPortraits(view.hud.portraits)
	if (view?.hud?.console) ui.setHudConsole(view.hud.console)
	const state: Record<string | symbol, unknown> = { selectionLocked: false, quickCast: false, formation: undefined, hovered: undefined }
	// what the setters set, read back as the controller's own would be
	const setters: Record<string | symbol, string> = {
		setSelectionLocked: 'selectionLocked',
		setQuickCast: 'quickCast',
		setFormation: 'formation',
		hover: 'hovered'
	}
	const controller = new Proxy({} as PlayerActions, {
		get: (_, name) =>
			name in state
				? state[name]
				: (...args: unknown[]) => {
						if (name in setters) state[setters[name]!] = args[0]
						done.push({ what: String(name), args })
					}
	})
	return {
		ui,
		view: {
			units: { looks: {} },
			...view
		} as GameView,
		keys: new Actions<GameClientApi>([]),
		// the client's words, in the view's first language: a test puts another to use (`words.use`)
		words: new Words({ languages: view?.languages, messages: () => view?.hud?.messages as never }),
		// the HUD's events, its faces (`portraits`), and its widgets as the view has them and as they are added
		hud: Object.assign(createHudEvents(ui), {
			portraits: () => ui.portraits(),
			setPortraits: (portraits: HudPortraits) => ui.setPortraits(portraits),
			widgets: {
				add: (part: HudWidgetDef) => {
					ui.setAddedParts([...ui.addedParts(), part])
					return () => ui.setAddedParts(ui.addedParts().filter((other) => other !== part))
				},
				list: () => [...(view?.hud?.widgets ?? []), ...ui.addedParts()]
			}
		}),
		controller,
		done,
		// no stage, no models: the HUD's faces show their pictures, as where a unit has no model; a test of the faces passes its own
		portraits: noPortraits,
		...rest
	} as TestHudClient
}

/**
 * What a test gives a fake of `T`: any of its members, each as far as the test needs it. A function takes what `T`'s
 * takes, or less of it (a method's), and gives back what the test wants (a mesh of the two fields the code reads); an
 * object is a fake of its own, or the real one. A name `T` does not have is an error, as is an argument of another type
 *
 * @beta
 */
export type FakeOf<T> = {
	[K in keyof T]?: NonNullable<T[K]> extends (...args: infer A) => unknown
		? { fake(...args: A): unknown }['fake']
		: NonNullable<T[K]> extends object
			? FakeOf<NonNullable<T[K]>> | T[K]
			: T[K]
}

/**
 * A fake of `T` for a test: the members given (`FakeOf`), nothing else. What the code under test reads that is not
 * given is `undefined`, as in a literal; the names and the arguments are checked against `T`'s
 *
 * ```ts
 * // fake, of `@v12-engine/client/testing`
 * const ground = fake<Terrain>({ heightAt: () => 2 })
 * ```
 *
 * @beta
 */
export function fake<T>(members: NoInfer<FakeOf<T>>): T {
	return members as T
}

/**
 * A client for a test of a part that is handed one (`GameClientApi`: a game's hook, a setting, a line of the pause menu,
 * the hands, the minimap), with no page and no renderer: a real `createUi()` model, empty keys whose context it is, a log
 * nobody reads, the page's storage, the given `view` (`visuals` empty when not given); the rest as the test gives it
 * (`FakeOf`), and nothing where it gives none. `More` is what the part's host takes of `GameClient` besides
 * (`mapPings` for the minimap)
 *
 * ```ts
 * // testClient, of `@v12-engine/client/testing`
 * const client = testClient({ camera: { edgePan: true }, sounds: { level: () => 1 } })
 * const settings = new Settings(client, undefined)
 * ```
 *
 * @beta
 */
export function testClient<More extends object = object>(
	members: Omit<FakeOf<GameClientApi>, 'view'> & { view?: Partial<GameView> } & FakeOf<More> = {}
): GameClientApi & More {
	const { view, ...rest } = members as { view?: Partial<GameView> }
	const client: Record<string, unknown> = {
		ui: createUi(),
		view: {
			units: { looks: {} },
			...view
		},
		keys: new Actions<GameClientApi>([]),
		words: new Words({ languages: view?.languages, messages: () => view?.hud?.messages as never }),
		log: new Logger(),
		runtime: pageRuntime,
		...rest
	}
	;(client.keys as Actions<GameClientApi>).context = client as unknown as GameClientApi
	return client as unknown as GameClientApi & More
}

/**
 * The buttons of a selection's command card, as the client lays them out for the player of a session, with no page: what
 * a game's test reads to see that every button has a key and a place, and no two the same. Where `press` names
 * buttons (a build menu, a hero's skills), they are pressed first, one after the other, if the card has them
 *
 * ```ts
 * // commandCard, of `@v12-engine/client/testing`
 * const card = commandCard(new LocalSession(world, 1), [worker.id], { press: ['build-menu'] })
 * expect(card.map((button) => button.hotkey)).toContain('B')
 * ```
 *
 * @beta
 */
export function commandCard(session: GameSession, units: number[], options: { view?: Partial<GameView>; press?: string[] } = {}): CommandButton[] {
	const snapshot = session.snapshot()
	const team = snapshot.players.find((player) => player.id === session.playerId)?.team ?? 0
	const state = new GameState(session.registry, session.playerId, team)
	state.apply(snapshot)
	const hands = new Hands(session, state, createUi(), { units: { looks: {} }, ...options.view })
	hands.select(units)
	for (const id of options.press ?? []) hands.press(id)
	return hands.card()
}

/**
 * The render kit (`LiteRenderKit`) for a test of a game's own renderer made of one, with no renderer: only the members
 * the test gives (`FakeOf`), `ring` doing nothing where it gives none
 *
 * ```ts
 * // fakeKit, of `@v12-engine/client/testing`
 * const kit = fakeKit({ drawn: () => ({ x: 1, y: 0, z: 1, visible: true }) })
 * const shield = shieldRenderer(kit)
 * ```
 *
 * @beta
 */
export function fakeKit(members: FakeOf<RenderKit> = {}): RenderKit {
	return { ring: () => {}, ...members } as unknown as RenderKit
}

/**
 * A session that plays the snapshots it is given, one each `update`, for a test of what the screen makes of them: the
 * first is `snapshot()`, what a snapshot leaves out is empty (`tick` its place in the list), and the commands sent are
 * kept (`sent`) and answered with their number. The map is flat (`terrain`, 64 by 64 cells where not given) and the
 * game's data is `registry` (empty where not given); the rest of the session as the test gives it
 *
 * ```ts
 * // scriptedSession, of `@v12-engine/client/testing`
 * const session = scriptedSession([{ entities: [] }, { entities: [soldier] }], { registry: world.registry })
 * state.apply(session.snapshot())
 * for (const snapshot of session.update(0.1)) state.apply(snapshot)
 * ```
 *
 * @beta
 */
export interface ScriptedSession extends GameSession {
	/** The commands sent, in order */
	readonly sent: PlayerCommand[]
	/** Snapshots more, played after those left */
	push(...snapshots: Partial<Snapshot>[]): void
}

/**
 * See `ScriptedSession`
 *
 * @beta
 */
export function scriptedSession(snapshots: Partial<Snapshot>[], members: FakeOf<GameSession> = {}): ScriptedSession {
	let tick = 0
	const whole = (snapshot: Partial<Snapshot>): Snapshot => ({
		tick: tick++,
		outcome: 'playing',
		entities: [],
		players: [],
		projectiles: [],
		missiles: [],
		items: [],
		reveals: [],
		events: [],
		...snapshot
	})
	const queue = snapshots.map(whole)
	const first = queue.shift() ?? whole({})
	const sent: PlayerCommand[] = []
	const terrain = (members.terrain as Terrain | undefined) ?? new Terrain(64, 64, new Float32Array(65 * 65))
	const cells = terrain.width * terrain.depth
	// the whole map seen: what a test of the screen wants unless it says otherwise
	const fog = {
		width: terrain.width,
		depth: terrain.depth,
		version: 0,
		revealed: true,
		visible: new Uint8Array(cells).fill(1),
		explored: new Uint8Array(cells).fill(1)
	}
	const session = {
		playerId: 1,
		team: 1,
		terrain,
		doodads: [],
		regions: [],
		cameras: [],
		paths: [],
		registry: new Registry(),
		tickRate: 20,
		alpha: 0,
		can: {},
		snapshot: () => first,
		update: () => (queue.length ? [queue.shift()!] : []),
		send: (command: PlayerCommand) => sent.push(command),
		fog: () => fog,
		camps: () => [],
		canPlace: () => true,
		findPath: (from: Vec2, to: Vec2) => [from, to],
		...members,
		sent,
		push: (...more: Partial<Snapshot>[]) => queue.push(...more.map(whole))
	}
	return session as unknown as ScriptedSession
}

/**
 * The view of `fixtureGame()` (of `@v12-engine/engine/testing`): a `GameView` with a plain look for each of its unit
 * types, a box of the size the type's radius gives, tall for a building and a hero. For a test that needs a renderer or
 * a HUD to have something to draw for the fixture's soldiers, buildings and trees, with no model to load. `over` is
 * put over it (`visuals` merged by type, the rest replaced)
 *
 * ```ts
 * // fixtureView, of `@v12-engine/client/testing`
 * const view = fixtureView({ hud: { hide: ['clock'] } })
 * expect(view.units.visuals.soldier!.parts).toHaveLength(1)
 * ```
 *
 * @beta
 */
export function fixtureView(over: Partial<GameView> = {}): GameView {
	const box = (size: number, height: number, color: [number, number, number]) => ({
		height,
		shapes: [
			{ shape: 'box' as const, size: [size, height, size] as [number, number, number], offset: [0, height / 2, 0] as [number, number, number], color }
		]
	})
	const looks: ViewUnits['looks'] = {
		worker: box(0.8, 1.2, [0.8, 0.7, 0.3]),
		soldier: box(0.9, 1.6, [0.3, 0.5, 0.9]),
		archer: box(0.8, 1.5, [0.3, 0.8, 0.4]),
		hero: box(1.1, 2.2, [0.9, 0.8, 0.2]),
		creep: box(1, 1.4, [0.7, 0.3, 0.3]),
		hall: box(4, 3, [0.6, 0.6, 0.6]),
		keep: box(4, 4, [0.5, 0.5, 0.6]),
		supply: box(2, 2, [0.6, 0.5, 0.4]),
		barracks: box(3, 2.5, [0.5, 0.4, 0.4]),
		tower: box(1.5, 4, [0.6, 0.6, 0.7]),
		altar: box(3, 2, [0.5, 0.3, 0.6]),
		mine: box(3, 2, [0.9, 0.8, 0.2]),
		tree: box(1, 3, [0.2, 0.5, 0.2])
	}
	return { ...over, units: { ...over.units, looks: { ...looks, ...over.units?.looks } } }
}

/*
 * The page's handles for its browser tests (X9): `window.__v12`, with `?test` in the page's address. A spec types
 * its `page.evaluate` callbacks with them (`GameTestHandle`; the editor's, `EditorTestHandles` of
 * `@v12-engine/editor/testing`). The page shows them with `showForTests` of `@v12-engine/client`
 */
export type { GameTestHandle, TestHandles } from '#client/client/testHandles'
