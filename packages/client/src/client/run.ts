import type { WarmLook } from './warmLook'
import { framesDrawn } from './framesDrawn'
import { browserSaves } from './saves'
import { type KeptStorage, pageStorage } from './storage'
import { type Accessor, createSignal } from 'solid-js'
import {
	createLogRing,
	errorFields,
	type ErrorPolicy,
	LocalSession,
	recordGame,
	type Replay,
	type ReplayRecorder,
	type WorldSave
} from '@v12-engine/engine'
import type { SaveControls } from './screens/saves'
import { type CrashReport, crashReport, type ErrorActions } from './crash'
import type { GameClient, GameClientOptions } from './GameClient'
import { clientLog } from './log'
import { keepReplay } from './replays'
import { resizeLoop } from './pageErrors'
import type { PreloadProgress } from './preloadFiles'
import type { FilmAsked } from './film/asked'
import type { PreparedGame } from './prepare'
import { PRESET_LABELS, slownessWords } from './quality'
import { listSaves, loadSave } from './saves'
import { watch } from './watch'

/**
 * Shows a game made ready (`prepareGame`): the one `GameClient.create` of the client's scenes and of `launch` (design
 * review U1). The seat, the debug tools, where the view starts and the map's files are the prepared game's; the rest
 * (the canvas, the view, the settings, how a dropped connection comes back) is the page's
 *
 * @beta
 */
export async function assembleClient(
	prepared: PreparedGame,
	options: Omit<GameClientOptions, 'session' | 'debug' | 'lookAt' | 'startView' | 'pack'>
): Promise<GameClient> {
	const asked = {
		...options,
		session: prepared.session,
		debug: prepared.debug ? prepared.local : undefined,
		lookAt: prepared.lookAt,
		startView: prepared.startView,
		pack: prepared.pack,
		// the game's view with its packs' looks laid over it, where it has packs of content
		...(prepared.view && { view: prepared.view })
	}
	// the client that draws is fetched here, as the first game opens: a page shows its menus without it
	const client = await (await import('../lite/client/LiteGameClient')).createLiteClient(asked)
	// opened by `v12 film`: the first game of the page is what it films
	const page = globalThis as { v12Film?: FilmAsked }
	const film = page.v12Film
	if (film) {
		page.v12Film = undefined
		await (await import('./film/asked')).attend(client, film)
	}
	return client
}

/**
 * Ticks between the checkpoints a game played in the page keeps in its replay when nothing says (a minute at 30 ticks a
 * second): going back in it and opening it halfway run from the last one before, not from its start
 *
 * @beta
 */
export const REPLAY_CHECKPOINTS = 1800

/**
 * Whether a game played in the page is recorded and kept as a replay (see `recordGame`): in this browser (`true`), not
 * at all (`false`), or as said: `checkpoints` keeps the world every so many ticks (`REPLAY_CHECKPOINTS` when left out,
 * 0 for none), so going back in it and opening it halfway are quick (`RecordOptions.checkpoints`; a save each, so
 * bigger), and `keep` is handed the replay in place of this browser
 *
 * @beta
 */
export type ReplayChoice = boolean | { checkpoints?: number; keep?: (replay: Replay) => void }

/**
 * What a replay choice comes to for a run (`GameRunOptions.replays`): kept in this browser under the game's name where
 * nothing else keeps it
 */
/** @internal */
export function replaysOf(
	choice: ReplayChoice | undefined,
	name: string,
	log = clientLog,
	/** Where it is kept: the app's (`ClientRuntime.storage`), the page's when left out */
	storage: KeptStorage = pageStorage
): GameRunOptions['replays'] {
	if (!choice) return undefined
	const own = typeof choice === 'object' ? choice : {}
	return {
		checkpoints: own.checkpoints ?? REPLAY_CHECKPOINTS,
		keep:
			own.keep ??
			((replay) =>
				void keepReplay(replay, name, storage).catch((error: unknown) =>
					log.warn('client', 'the replay was not kept', { error: errorFields(error) })
				))
	}
}

/** Seconds a game has to last for its replay to be handed over */
const KEPT_AFTER = 10

/**
 * Where a run's game is drawn: the two canvases the client draws on, in the game's element (`root`), and what says
 * something over it for a moment (`toast`: what draws the game has one; the run offers a lower quality on it)
 *
 * @beta
 */
export interface GameRunPlace {
	/** The canvas the game's 3D picture is drawn on */
	canvas: HTMLCanvasElement
	/** The canvas laid over it that the HUD's marks and the order lines are drawn on */
	overlay: HTMLCanvasElement
	/** The element the game fills; the pointer and the keys are read on it */
	root: HTMLElement
	/** Says something over the game for a moment, with an optional button; the run offers a lower quality on it, and none where the game has no toast */
	toast?: (text: string, options: { seconds: number; action?: { label: string; run: () => void } }) => void
}

/**
 * What a run's `load` is given: where the game is drawn, and what the run asks of the client it makes, as
 * `GameClientOptions` takes it (`assembleClient(prepared, { ...context.client, canvas, overlay, root, view })`)
 *
 * @beta
 */
export interface GameRunContext {
	/** The canvas the game's 3D picture is drawn on */
	canvas: HTMLCanvasElement
	/** The canvas laid over it that the HUD's marks and the order lines are drawn on */
	overlay: HTMLCanvasElement
	/** The element the game fills; the pointer and the keys are read on it */
	root: HTMLElement
	/** The run's saves and what the game comes to when its rules throw: for the client, as it is made */
	client: Pick<GameClientOptions, 'saves' | 'errorPolicy' | 'keepsMusic' | 'behind' | 'runtime'>
	/** How far the game is in being got ready, for the loading screen: its packs of content fetched (`GameSource.progress`) */
	progress?: (done: number, total: number) => void
}

/**
 * A game run on a page (`runGame`), from loading it to taking it away: what `launch`, a scene of a game and the
 * editor's Play here each say of theirs. What draws it (`GameMount`) is told nothing else
 *
 * @beta
 */
export interface GameRunOptions {
	/** What the game is called: on its loading screen, its error screen, its pause menu, the debug panel */
	name: string
	/**
	 * Makes the game's client where the run says (`GameRunContext`): `prepareGame` and `assembleClient`, most of the
	 * time. The client is the run's from then on: loaded, started, and disposed when the run is
	 */
	load(context: GameRunContext): Promise<GameClient>
	/** The same game again, as it was opened: from the start, or from a save (a checkpoint) */
	restart(from?: WorldSave): void
	/** The HUD's way out of the game, and its pause menu's. None without */
	leave?: { label: string; run: () => void }
	/** The error screen's way out of the game. The HUD's (`leave`) when left out */
	back?: { label: string; run: () => void }
	/** Saving and loading from the HUD (`SaveControls`). Neither without */
	saves?: SaveControls
	/**
	 * A game played in the page is recorded (`recordGame`, with `checkpoints` every so many ticks), and its replay
	 * handed to `keep` once it ends, when it lasted more than a few seconds. Not recorded without
	 */
	replays?: { keep: (replay: Replay) => void; checkpoints?: number }
	/** What a game played in the page comes to when its rules throw (`GameClientOptions.errorPolicy`) */
	errorPolicy?: ErrorPolicy
	/** The music playing goes on, and the game starts none (`GameClientOptions.keepsMusic`) */
	keepsMusic?: boolean
	/** The game only plays behind a menu (`GameClientOptions.behind`) */
	behind?: boolean
	/** Told the client once the game is on */
	onLoaded?: (client: GameClient) => void
	/**
	 * The warm-up behind the loading screen for this run (`client.prepare`): `false` for none, or what (`WarmLook`)
	 * over the map's and the game's (`GameView.world.warm`)
	 */
	warm?: false | WarmLook
	/** Told when the game could not be loaded, and when it stopped after */
	onError?: (error: unknown) => void
	/**
	 * Told the same, with what is known of it and the last things said: for a crash report of the game's own. The
	 * library sends it nowhere
	 */
	onCrash?: (report: CrashReport) => void
}

/**
 * A game being run (`runGame`): how far it has loaded, its client once it is on, why it could not be loaded, and what
 * the error screen offers. Plain signals: what draws it reads them, in Solid or not
 *
 * @beta
 */
export interface GameRun {
	/** The name the run goes by: the scene, or the app, it was started for */
	readonly name: string
	/** The client, once the game is on */
	readonly client: Accessor<GameClient | undefined>
	/** Files of the game there and to come, while it loads them: nothing to count until the world is made */
	readonly progress: Accessor<{ done: number; total: number; parts?: PreloadProgress['parts'] }>
	/** Why the game could not be loaded: its report (`CrashReport`, `kind: 'load'`) */
	readonly failed: Accessor<CrashReport | undefined>
	/**
	 * What there is to do about a game that stopped (`from`: where it stood) or could not be loaded: the error screen's
	 * buttons
	 */
	actions(from?: WorldSave): ErrorActions
	/** Loads the game where it is drawn, and starts it once its first frames are ready: once */
	start(place: GameRunPlace): void
	/** Ends it: its client, its listeners, its recording (whose replay is handed over, when it lasted) */
	dispose(): void
}

/** How many ticks a game's rules are given to ask for what they open with (a sequence's first steps), the loading screen still up */
const OPENING_TICKS = 4
/** The longest the loading screen waits for them, in milliseconds: a page that draws nothing ticks nothing */
const OPENING_WAIT = 1500
/** The longest it waits for a cinematic that began to show its first shot, in milliseconds */
const OPENING_SHOT = 8000
/** The longest it waits for one that says it is getting ready (`Cut.prepares`): after it, what is left of that is behind black */
const OPENING_READY = 60000

/**
 * Keeps the loading screen up over a game just started until what its rules open with is on the screen: a cinematic
 * asked for in their first ticks has cut to its first shot and drawn it, so nobody sees the map as it lies before.
 * Nothing is heard meanwhile, and a cinematic that holds the game holds it from its start. A game that opens with none
 * waits those few ticks and no more. One that played already as the game started (`already`: its scene began it while
 * loading, as `cinematicScene` does) is waited for only while it says that it gets ready: it is not the rules', and it
 * need never take the camera. Not for a save loaded in the middle (its opening is long over), nor for a game of several,
 * which cannot wait
 */
async function opening(made: GameClient, already?: object | null): Promise<void> {
	const { session } = made
	if (!(session instanceof LocalSession) || session.world.tick > 0) return
	const readyBy = performance.now() + OPENING_READY
	const preparing = () => !!made.cinematics?.current?.cut?.preparing && performance.now() < readyBy && !made.disposed
	made.hush(true)
	const until = performance.now() + OPENING_WAIT
	// (a game held from its start has nothing to wait for: its ticks do not come)
	const waits = () => !made.cinematics.current && session.speed > 0 && session.world.tick < OPENING_TICKS && performance.now() < until
	while (waits() && !made.disposed) await framesDrawn(1)
	// it may fetch what it plays with before its first shot: the map lies under its bars until then. Two frames after, the screen has it
	const taken = performance.now() + OPENING_SHOT
	const theirs = () => made.cinematics.current && made.cinematics.current !== already
	while (theirs() && !made.cinematics.shown && performance.now() < taken && !made.disposed) await framesDrawn(1)
	if (theirs()) await framesDrawn(2)
	// (it begins while this waits: heard from its first sound, so no frame more)
	while (preparing()) await framesDrawn(1)
	made.hush(false)
}

/**
 * Runs a game on a page, from its load to its end, with nothing drawn (design review U10): loads its client, preloads
 * and prepares it behind the loading screen, starts it, records it, offers a lower quality where it keeps running
 * slowly, and says why it could not be loaded or stopped. `launch`, a scene of a game and the editor's Play here each
 * make one, and `GameMount` draws it: its loading screen, its HUD, its error screen. A page with a screen of its own
 * draws it itself
 *
 * @beta
 */
export function runGame(options: GameRunOptions): GameRun {
	const [client, setClient] = createSignal<GameClient>()
	const [failed, setFailed] = createSignal<CrashReport>()
	const [progress, setProgress] = createSignal<{ done: number; total: number; parts?: PreloadProgress['parts'] }>({ done: 0, total: 0 })
	const back = options.back ?? options.leave
	const scene = { name: options.name, leave: options.leave, restart: options.restart }
	let started = false
	let disposed = false
	let loaded: GameClient | undefined
	/** What stops the offer of a lower quality, once the game is there */
	let stopOffer: (() => void) | undefined
	/** What is played in the page is recorded, and handed over as a replay when it was more than a few seconds */
	let recorder: ReplayRecorder | undefined
	// what the client says while the game loads, for the report of a game that could not be
	const said = createLogRing()
	const stopListening = clientLog.to(said.sink)
	// an error nothing caught in the page, or a promise nobody waited on, while the game is on: said in its log, where a
	// crash report finds it. The game goes on: it may be the page's and not the game's
	const log = () => loaded?.log ?? clientLog
	const thrown = (event: ErrorEvent) =>
		!resizeLoop(event) &&
		log().error('page', `an error nothing caught: ${event.message}`, {
			error: errorFields(event.error ?? event.message),
			file: event.filename,
			line: event.lineno
		})
	const rejected = (event: PromiseRejectionEvent) =>
		log().error('page', 'a promise failed and nothing waited on it', { error: errorFields(event.reason) })
	const crashed = (report: CrashReport, error?: unknown) => {
		options.onCrash?.(report)
		options.onError?.(error ?? new Error(report.message))
	}

	async function run(place: GameRunPlace) {
		const made = await options.load({
			canvas: place.canvas,
			overlay: place.overlay,
			root: place.root,
			client: {
				saves: options.saves,
				errorPolicy: options.errorPolicy,
				...(options.keepsMusic && { keepsMusic: true }),
				...(options.behind && { behind: true })
			},
			progress: (done, total) => setProgress({ done, total })
		})
		if (disposed) return made.dispose()
		stopListening()
		loaded = made
		// what the pause menu, the HUD's parts and the saves may do with where the game is played: told before any part is
		// drawn, with or without the client's HUD
		made.menu.setScene(scene)
		// what it needs is there before it starts: nothing pops in, and the first sounds are not late
		await made.preload(undefined, (progress) => setProgress(progress))
		if (disposed) return
		// its first frames ready: its levels, its crowds, its shaders (the loading screen stays meanwhile)
		await made.prepare(undefined, { scene: options.name, ...(options.warm !== undefined && { warm: options.warm }) })
		if (disposed) return
		// a game that stops says so: the error screen shows it (`client.ui.stopped`), and whoever asked hears of it. A
		// device that came back loads the game again from where it stood
		made.onStop((stop) => {
			if (stop.restored) options.restart(stop.save)
			else crashed(stop.report)
		})
		// (its first save made before the first frame, behind the loading screen: 40 ms of the intro's first frame on the Well)
		if (made.session instanceof LocalSession && options.replays) {
			recorder = recordGame(made.session.world, { player: made.session.playerId, checkpoints: options.replays.checkpoints })
			// what a crash report's replay is (RV79)
			made.recorder = recorder
		}
		// (a cinematic its scene began as it loaded is the scene's own to wait for, and may never cut: a menu's backdrop holds one for good)
		const already = made.cinematics?.current
		made.start()
		// what the game opens with is drawn before the loading screen goes: no look at the map before its opening cinematic
		await opening(made, already)
		if (disposed) return
		// the game keeps missing its frame budget: a lower preset offered, unless the game says it itself
		const { toast } = place
		// an achievement earned, said over the game for a moment (`GameView.achievements`)
		// (the tracker goes with the client: nothing to take off after)
		// in the player's language: its name and words are the game's own, a key each (`achievement.<id>` where a table has it)
		const { words } = made
		if (toast && made.achievements)
			made.achievements.onEarned((earned) =>
				toast(words.text('ui.achievement.earned', { name: words.textOr(`achievement.${earned.id}`, words.text(earned.name)) }), { seconds: 6 })
			)
		if (toast)
			stopOffer = watch(
				() => made.quality?.slow(),
				(lower) => {
					if (!lower) return
					const preset = words.textOr(`setting.quality.${lower}`, PRESET_LABELS[lower])
					// why, where the card's passes were timed: the heaviest of them
					const slowness = made.quality?.slowness()
					const why = slowness?.pass ? ` (${slownessWords(slowness)})` : ''
					toast(words.text('ui.settings.slow.toast', { why, preset }), {
						seconds: 12,
						action: { label: words.text('ui.settings.slow.use', { preset }), run: () => made.quality.set(lower) }
					})
				}
			)
		// a first run measures the card behind the loading screen, the game held: it starts at the preset the card suits
		const probed = await made.quality?.probe()
		if (disposed) return
		setClient(made)
		if (probed && toast)
			toast(words.text('ui.settings.probed', { preset: words.textOr(`setting.quality.${probed}`, PRESET_LABELS[probed]) }), { seconds: 8 })
		options.onLoaded?.(made)
	}

	return {
		name: options.name,
		client,
		progress,
		failed,
		actions: (from) => ({
			loadAgain: () => options.restart(from),
			restart: (save) => options.restart(save),
			async lastSave() {
				// the rules' last checkpoint, where the game was played in the page; else the newest save in this browser
				const shown = client()
				const checkpoint = shown?.session.can.saves?.checkpoint
				if (checkpoint) return { label: shown.words.message(checkpoint.label), save: checkpoint.save }
				const { saves } = options
				if (!saves) return undefined
				// the newest the game still loads: one it does not is no way back
				// the game's store, else the app's (`RuntimeOptions.stores`), else the browser's under the app's name
				const store = saves.store ?? shown?.runtime.stores.saves ?? browserSaves(shown?.runtime.storage)
				const list = await listSaves([saves.slot], shown?.session.registry, store)
				const newest = list.find((saved) => !saved.problem)
				const kept = newest && (await loadSave(newest.id, store))
				return kept ? { label: newest.name, save: kept.from } : undefined
			},
			...(back && { back })
		}),
		start(place) {
			if (started || disposed) return
			started = true
			window.addEventListener('error', thrown)
			window.addEventListener('unhandledrejection', rejected)
			run(place).catch((reason: unknown) => {
				if (disposed) return
				clientLog.error('client', 'the game could not be loaded', { error: errorFields(reason) })
				const message = reason instanceof Error ? reason.message : String(reason)
				const report = crashReport('load', message, { error: reason, game: { name: options.name }, logs: said.entries() })
				setFailed(report)
				crashed(report, reason)
			})
		},
		dispose() {
			if (disposed) return
			disposed = true
			stopListening()
			stopOffer?.()
			window.removeEventListener('error', thrown)
			window.removeEventListener('unhandledrejection', rejected)
			const replay = recorder?.stop()
			if (replay && replay.to - replay.from > replay.tickRate * KEPT_AFTER) options.replays?.keep(replay)
			loaded?.dispose()
		}
	}
}
