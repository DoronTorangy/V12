import { navigationWorker, type NavigationWorkerLike, type WorldSave } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { Assets } from '#client/client/assets'
import type { GameClient } from '#client/client/GameClient'
import { type GameSource, prepareGame } from '#client/client/prepare'
import { assembleClient, type ReplayChoice, replaysOf, runGame } from '#client/client/run'
import type { SavedGame } from '#client/client/saves'
import type { SettingsStore } from '#client/client/settings'
import type { Store } from '#client/client/store'
import { ClientRuntime, type RuntimeOptions } from '#client/client/runtime'
import { checkSolid } from '#client/client/solidCheck'
import { runAsked, watchRunLater } from '#client/client/runAsked'
import { loadGame as loadMount } from './loadGame'
import type { GameView } from '#client/client/view'
import { gameName, type LoadedGame, readyGame } from '#client/client/game'
import { type Game, isGame, startOf } from '@v12-engine/engine'

/** Whether what a game is played from is said (a map, a world, a seat elsewhere…): else a game's own first map */
const hasSource = (options: Omit<GameSource, 'game'>) =>
	!!(options.map || options.world || options.session || options.editing || options.generated || options.from || options.worker)
import type { CrashReport } from '#client/client/crash'
import type { ErrorLook } from './ErrorScreen'
import type { GameMountProps, LoadingLook } from './GameMount'

/**
 * What a game is played with, wherever it is (`launch`, `gameScene`): where it comes from (`GameSource`), its name, its
 * look, its files, and its screens while it loads and when it could not be loaded or stopped
 *
 * @beta
 */
export interface GamePlayOptions extends Omit<GameSource, 'game'> {
	/**
	 * The game (`createGame`): its view fetched as the game is got ready. Or one loaded already (`loadGame`,
	 * `loadedGame(rules, view)`)
	 */
	game: Game<unknown> | LoadedGame
	/** What the game is called: on its loading screen, its saves, a list of scenes. The game's name when left out */
	name?: string
	/** The game's look here: another one, or its own changed (`(view) => ({ ...view, theme: 'night' })`) */
	view?: GameView | ((view: GameView) => GameView)
	/** Where the game's files are: the address they are under, or the `Assets` to find them with */
	assets?: { base?: string } | Assets
	/** The screen while the game loads: words of its own, a background (CSS), or all of it drawn by the game */
	loading?: LoadingLook
	/**
	 * The screen that says the game could not be loaded, or stopped (a frame that threw, a lost device, its rules that
	 * threw): words of its own, worked out in code, a component, or an element of the game's own (`ErrorLook`)
	 */
	error?: ErrorLook
	/**
	 * Told when the game could not be loaded or stopped, with what is known of it and the last things said
	 * (`CrashReport`): for a crash report the game sends where it likes. The library sends nothing anywhere by itself
	 */
	onCrash?: (report: CrashReport) => void
}

/**
 * What a game is launched with: what it is played with (`GamePlayOptions`), where on the page, and what the page does
 * around it
 *
 * @beta
 */
export interface LaunchOptions extends GamePlayOptions, RuntimeOptions {
	/**
	 * Where on the page the game goes: an element, or a selector of one. The game fills it, so it has a size of its
	 * own: a height, most of all
	 */
	target: HTMLElement | string
	/**
	 * A worker that builds the navigations of its worlds (S37), so that the page does not stand still while a large map
	 * is made: a worker of the page's own, whose file calls `serveNavigationBuilds()` (see `navigationWorker`). On
	 * the page's thread without. What was built is kept either way, and a world made again on the same ground reads it.
	 * Given as what makes it (`() => new Worker(…)`), it is made at the first build: the menu fetches none of it
	 */
	navigationWorker?: NavigationWorkerLike | (() => NavigationWorkerLike)
	/** Whether the HUD is shown. Yes when left out */
	hud?: boolean
	/** The HUD's button out of the game: what it says, and what it does. No button without */
	leave?: { label: string; run: () => void }
	/**
	 * Whether the game is saved and loaded from its HUD. In this browser by default; `store` keeps them where the game
	 * says instead (a file of a desktop app, a cloud). `slot` is the place its saves are kept under, the game's id when
	 * left out: two pages that launch the same game apart give each its own
	 */
	saves?: boolean | { slot?: string; name?: () => string; store?: Store<SavedGame> }
	/**
	 * Where what the player sets is kept, in place of this browser (`Store`, the record of `SettingsRecord`): a desktop
	 * app's file, an account's cloud. The browser's when left out
	 */
	settings?: { store?: SettingsStore }
	/** Whether what is played is kept as a replay (`ReplayChoice`). Not when left out */
	replays?: ReplayChoice
	/** Told the client once the game is on: also after each `restart` */
	onLoaded?: (client: GameClient) => void
	/**
	 * Told when the game could not be loaded, and when it stopped after (a frame that threw, a lost device, its rules
	 * that threw). Its error screen says so too
	 */
	onError?: (error: unknown) => void
}

/**
 * A game launched: what the page holds of it
 *
 * @beta
 */
export interface Launched {
	/** The game's own element, inside the target */
	readonly element: HTMLElement
	/** The client once the game is on: of the game shown now, after a `restart` too. Rejects when it could not be loaded */
	readonly ready: Promise<GameClient>
	/** The client, once the game is on */
	readonly client: GameClient | undefined
	/** The same game again: from the start, or from a save */
	restart(from?: WorldSave): void
	/** Ends the game and takes it off the page: its engine, its sounds, its world, its element */
	dispose(): void
}

/**
 * Shows a game on the page and lets the player play it: the world made from the map (or loaded, made in code, or
 * joined: `GameSource`), the engine that draws it, the client, the loading screen, then the HUD and what floats over
 * it, all inside `target`. What it gives back ends it again.
 *
 *     launch({ target: '#game', game })
 *
 * A game made with `createGame` is played on its first map, and its start (`Game.onStart`) run, where the options say
 * neither; its view is fetched as it is got ready.
 *
 * Each step it takes is there on its own for a page that puts a game together another way: `prepareGame`,
 * `assembleClient`, `runGame` (the game from its load to its end, nothing drawn), and `GameMount`
 * (`@v12-engine/client/app`, which draws a run).
 *
 * The HUD is loaded when a game is launched, not when this is imported: a game's view names `@v12-engine/client`, and is
 * read where there is no page too (a server that checks it, a tool that draws a map)
 *
 * @public
 */
export function launch(options: LaunchOptions): Launched {
	const target = typeof options.target === 'string' ? document.querySelector<HTMLElement>(options.target) : options.target
	if (!target) throw new Error(`launch: there is no element "${String(options.target)}" on the page`)
	// what this game runs with, its own: two launched on one page keep apart
	const runtime = new ClientRuntime(options)
	// one worker for every world it makes, made at the first build
	const navigation = options.navigationWorker ? { builder: navigationWorker(options.navigationWorker) } : undefined
	const { game } = options
	// the game got ready (its view fetched), and known to the page: what arrives naming it (a replay kept of it, a save) finds it
	const gotReady = readyGame(game)
	// a game that could not be got ready says so as it is loaded
	gotReady.catch(() => undefined)
	const name = options.name ?? gameName(game)
	const log = options.log ?? clientLog
	// one Solid on the page, while it is developed: two break the HUD quietly (`solidCheck`)
	checkSolid(log, runtime.dev)
	// a page being developed, opened from the editor's Run panel, says how it goes (EDF5)
	const run = runtime.dev ? runAsked() : undefined
	const unwatch = run && watchRunLater(run.id, () => game.id)
	const element = document.createElement('div')
	element.dataset.vgGame = game.id
	Object.assign(element.style, { position: 'relative', width: '100%', height: '100%' })
	target.append(element)
	// a game in an element with no height is a game nobody sees: said once, where it can be read
	if (target.isConnected && target.clientHeight === 0) {
		log.warn('client', `launch: "${name}" was launched into an element that has no height. Give it one (height: 100vh, or a size of its own)`, {
			game: name
		})
	}

	let client: GameClient | undefined
	let ready!: Promise<GameClient>
	let unmount = () => {}
	let disposed = false
	/** Which mount is the one shown: one that was started over or ended while the HUD loaded shows nothing */
	let round = 0
	/** What shows a game: its element, loading screen and HUD, loaded the first time one is launched */
	const hud = loadMount
	const viewOf = (loaded: LoadedGame) => (typeof options.view === 'function' ? options.view(loaded.view) : (options.view ?? loaded.view))
	const saves = options.saves && typeof options.saves === 'object' ? options.saves : {}

	const mount = (from: WorldSave | undefined) => {
		let loaded!: (client: GameClient) => void
		let failed!: (error: unknown) => void
		ready = new Promise<GameClient>((resolve, reject) => {
			loaded = resolve
			failed = reject
		})
		// whoever waits for it hears of a failure; nobody having to is not an error of its own
		ready.catch(() => undefined)
		const run = runGame({
			name,
			load: async ({ canvas, overlay, root, client: asked }) => {
				const loaded = await gotReady
				// a game (`createGame`) given alone is played on its first map, its start run (`Game.onStart`)
				const own = isGame(game) && !hasSource(options) ? { map: await game.loadMap() } : {}
				const prepared = await prepareGame({
					...own,
					...options,
					game: loaded,
					onStart: options.onStart ?? (isGame(game) ? startOf(game) : undefined),
					from,
					...(navigation && { navigation })
				})
				const view = viewOf(loaded)
				return assembleClient(prepared, {
					...asked,
					log: options.log,
					canvas,
					overlay,
					root,
					view,
					assets: options.assets,
					settingsStore: options.settings?.store,
					runtime
				})
			},
			leave: options.leave,
			restart: (again) => handle.restart(again),
			saves: options.saves
				? {
						slot: saves.slot ?? game.id,
						args: {},
						name: saves.name ?? (() => name),
						open: (_slot, _args, save) => handle.restart(save),
						store: saves.store
					}
				: undefined,
			replays: replaysOf(options.replays, name, log, runtime.storage),
			// a game played in the page, whose rules throw: it ends there and the player is told (`Failure`), unless the game
			// says otherwise (`Rules.onError`). A picture that stands still is not an answer
			errorPolicy: 'end',
			onCrash: options.onCrash,
			onLoaded(made) {
				client = made
				loaded(made)
				options.onLoaded?.(made)
			},
			onError(error) {
				failed(error)
				options.onError?.(error)
			}
		})
		const props: GameMountProps = { run, loading: options.loading, error: options.error, hud: options.hud }
		const mine = ++round
		hud().then(
			({ mountGame }) => {
				if (mine === round && !disposed) unmount = mountGame(element, props)
			},
			(error: unknown) => {
				failed(error)
				options.onError?.(error)
			}
		)
	}

	const handle: Launched = {
		element,
		get ready() {
			return ready
		},
		get client() {
			return client
		},
		restart(from) {
			if (disposed) return
			unmount()
			unmount = () => {}
			client = undefined
			// the save the game was launched from is where it was, not where it starts over
			mount(from)
		},
		dispose() {
			if (disposed) return
			disposed = true
			unwatch?.()
			round++
			unmount()
			client = undefined
			element.remove()
			runtime.dispose()
		}
	}
	mount(options.from)
	return handle
}
