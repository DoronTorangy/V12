import { type Game, navigationWorker, type NavigationWorkerLike, type WorldWorkerLike } from '@v12-engine/engine'
import { gameName, type LoadedGame } from '#client/client/game'
import { appScenes, sceneAsked } from './appScenes'
import { ClientRuntime, type RuntimeOptions } from '#client/client/runtime'
import { createOverlays, type Overlays, render } from '#client/ui/kit/index'
import type { UiSounds } from '#client/client/uiSounds'
import { App } from './App'
import { type Languages, showLanguage, Words } from '#client/client/language'
import { browserSettings, useKeptLanguage } from '#client/client/settings'
import { createScenes, missingScenes, type Scenes } from './scenes'
import type { Scene, SceneArgs, SceneEntry, SceneKind, SceneRef, SceneTransition } from './types'
import type { AppGuards } from './appGuards'
import type { KeepPointer } from '#client/client/locks'
import type { OverlayLooks } from '#client/client/overlays'
import type { GameClient } from '#client/client/GameClient'
import { runAsked, watchRunLater } from '#client/client/runAsked'
import { sceneKind } from './gameSceneShape'
import { type FullscreenHost, setFullscreenHost } from '#client/client/fullscreenHost'

/**
 * What an app of scenes is started with
 *
 * @public
 */
export interface StartAppOptions extends RuntimeOptions {
	/** Where on the page the app goes: an element, or a selector of one. The app fills it */
	target: HTMLElement | string
	/**
	 * The game the app is of (`createGame`): its name over the app (`title`), and, where `scenes` is left out, the
	 * scenes `appScenes` makes of it alone (the start screen, the game, the settings, a random map), started on the one
	 * the address asks for (`sceneAsked`) or the start screen
	 */
	game?: Game<unknown> | LoadedGame
	/**
	 * The scenes the app can open: a list of them, with the lines of the list it starts with (`entries`), or scenes
	 * made already (`createScenes`), to add to and look into from code. `appScenes({ game })` when left out, with a game
	 */
	scenes?: readonly Scene[] | Scenes
	/** The list the app starts with: a line for each scene to pick from. With `scenes` as a list */
	entries?: readonly SceneEntry[]
	/** What is over the list. The game's name, or `Scenes`, when left out */
	title?: string
	/** The scene the app starts with, in the place of the list: a game's own menu */
	start?: string
	/**
	 * What floats over the app's own screens (its menus, its list), as the app draws it: the box of a tooltip, a
	 * toast, a dialog, a menu (`OverlayLooks`). The kit's where one is left out. A game's own are its view's
	 * (`GameView.hud.overlays`)
	 */
	overlays?: OverlayLooks
	/**
	 * A worker that builds the navigations of its worlds (S37), so that the page does not stand still while a large map
	 * is made: a worker of the page's own, whose file calls `serveNavigationBuilds()` (see `navigationWorker`). On
	 * the page's thread without. What was built is kept either way, and a world made again on the same ground reads it.
	 * Given as what makes it (`() => new Worker(…)`), it is made at the first build: the menu fetches none of it
	 */
	navigationWorker?: NavigationWorkerLike | (() => NavigationWorkerLike)
	/**
	 * The worker its campaigns' missions run their simulation in (architecture plan C7a), so that a long tick is not a
	 * late frame: a worker of the page's own, whose file calls `serveCampaign(rules, { missions })` of
	 * `@v12-engine/client/campaign-worker` with the campaign's missions' code. What a mission does on its world runs
	 * there, and the page hears back what it won as plain data. Given as what makes it (`() => new Worker(…)`), it is
	 * made as the first mission starts and kept for the app's life, one game at a time. The app's other games (free
	 * play, a random map, the editor's Play here) and a campaign that says `worker: false` are played in the page. In the
	 * page when left out
	 */
	worker?: WorldWorkerLike | (() => WorldWorkerLike)
	/**
	 * The game's languages (`GameView.languages`, campaign plan LO1), for the app's own screens (its menus, the
	 * campaign's, the settings before a game): said in the one the player chose (the setting `language`), the browser's
	 * where the game has it. A game played says things in its view's
	 */
	languages?: Languages
	/**
	 * Told of each game the app plays, once it is on: its client, a mission's, a free game's, a replay's. What it gives
	 * back is called as the game ends (its scene left). What a shell around the page needs of the game playing now: a
	 * desktop app that saves it as its window closes
	 */
	onGame?: (client: GameClient) => void | (() => void)
	/**
	 * How a scene comes in over the one before, once it is ready, unless it says itself (`Scene.transition`): `fade`
	 * when left out, `cut`, or a component of the game's own (`SceneTransition`)
	 */
	transition?: SceneTransition
	/**
	 * The sounds of the app's own screens as they move, by the addresses of their files (`UiSounds`: `open` as a menu
	 * comes, `hover` as the pointer comes onto a button, `press` as one is pressed), heard through the app's mixer on the
	 * `interface` bus. A game's HUD has its own (`GameView.hud.sounds`). Silent when left out
	 */
	sounds?: UiSounds
	/**
	 * How many seconds the scene shown is held for one not ready yet, before that comes in as it is, its loading screen
	 * and all: a long load says something, and one that hangs does not hold a dead page. 8 when left out
	 */
	patience?: number
	/**
	 * Whether the page is kept from behaving like a page while the app is played (campaign plan FS1): no zoom of it
	 * (Ctrl and the wheel, Ctrl with + - 0, a pinch), no pull or swipe at its edges, no back swipe, no context menu of
	 * the browser (text keeps its own), and on the app's own screens Esc kept from leaving full screen and the pointer
	 * kept as the setting `keepPointer` says. Fetched after the app starts. On when left out
	 */
	guards?: boolean
	/** When the pointer is kept in the app's own screens until the player chooses (the setting `keepPointer`): `fullscreen` when left out */
	keepPointer?: KeepPointer
	/** Whether the app's menus show a button for full screen (`StartedApp.fullscreen`). On when left out */
	fullscreenButton?: boolean
	/**
	 * A full screen of a shell around the page, in place of the page's: what `StartedApp.fullscreen`, the menus' button and
	 * a game's corner button then ask (a desktop app's, whose web view has no lock of the keys). The page's when left out
	 */
	fullscreenHost?: FullscreenHost
}

/**
 * An app started: its scenes, to add to in code, and what takes it off the page
 *
 * @public
 */
export interface StartedApp {
	/** The app's scenes, to add to in code after it has started */
	readonly scenes: Scenes
	/**
	 * What floats over the app's own screens: a toast, a dialog, a menu opened from code outside of any component
	 * (`app.overlays.toast('Saved')`). A component reaches the ones of where it is with `useOverlays()`: a game's own,
	 * inside a game
	 */
	readonly overlays: Overlays
	/** What the app runs with (`ClientRuntime`): where it keeps things in the browser, its own (`storagePrefix`) */
	readonly runtime: ClientRuntime
	/**
	 * Full screen for the whole app: its element, so that it stays through the scenes, menus and games alike (a game's
	 * own button asks for this one too). On, off, or the other when left out; true once it is on. A browser asks for a
	 * press or a key first
	 */
	fullscreen(on?: boolean): Promise<boolean>
	/**
	 * Fetches a scene ahead of its opening, by its id or itself: its code and the code that plays a game, then the files it
	 * starts with (`Scene.warmFiles`; `GameView.files.preload` says which), with nothing drawn. Once for the same scene and `args`.
	 * Settles once they are there, or have failed and been said in the log. `MenuDef.warm` says it of a menu
	 */
	warm(scene: string | SceneRef<any>, args?: SceneArgs<any>): Promise<void>
	/** Takes the app off the page and releases what it holds */
	dispose(): void
}

/**
 * Starts an app of scenes on the page: menus, games, map editors and screens of a game's own, one shown at a time,
 * each going to the next with `goTo`. What a game that is more than one launch is made of: a menu before the game, a
 * campaign's map between its missions, an editor that plays its maps.
 *
 *     startApp({ target: '#root', scenes: [menu, game, editor], start: 'menu' })
 *
 *     startApp({ target: '#game', game })
 *
 * One game on a page needs none of it: that is `launch`
 *
 * @public
 */
export function startApp(options: StartAppOptions): StartedApp {
	const target = typeof options.target === 'string' ? document.querySelector<HTMLElement>(options.target) : options.target
	if (!target) throw new Error(`startApp: there is no element "${String(options.target)}" on the page`)
	// what this app runs with, its own: two apps on one page keep apart
	const runtime = new ClientRuntime(options)
	// one worker for every world its scenes make (`SceneContext.navigation`), made at the first build
	const navigation = options.navigationWorker ? { builder: navigationWorker(options.navigationWorker) } : undefined
	// one worker for its campaigns' missions (`serveCampaign`), made as the first starts, ended with the app
	const simulation = options.worker
	if (simulation) {
		let made: WorldWorkerLike | undefined
		runtime.simulation = () => (made ??= typeof simulation === 'function' ? simulation() : simulation)
		runtime.onDispose(() => (made as { terminate?: () => void } | undefined)?.terminate?.())
	}
	const { game } = options
	if (!options.scenes && !game) throw new Error('startApp: say the game (`game`), or the scenes the app opens (`scenes`)')
	// the scenes of the game alone, where none are said, started where the address asks (`/?settings`) or on its start screen
	const given = options.scenes ?? appScenes({ game: game! })
	const start = options.start ?? (options.scenes ? undefined : sceneAsked(given as readonly Scene[], 'home'))
	const scenes: Scenes = Array.isArray(given) ? createScenes(given as readonly Scene[], options.entries) : (given as Scenes)
	// a scene named that is not there is said now, not when its button is pressed
	const missing = missingScenes(scenes, start)
	if (missing.length) throw new Error(`startApp: the app names scenes it does not have: ${missing.join(', ')}`)
	const overlays = createOverlays()
	// the app's words in the language the player chose, as the settings keep it; on the page, which way it is written
	const words = new Words({ languages: options.languages })
	const show = () => showLanguage(target, words)
	words.onChange(show)
	void useKeptLanguage(words, runtime.stores.settings ?? browserSettings(runtime.storage))
	// a page being developed, opened from the editor's Run panel, starts where it asks and says how it goes (EDF5)
	const run = runtime.dev ? runAsked() : undefined
	const startsAsked = run?.scene !== undefined && scenes.find(run.scene) !== undefined
	let shown: string | undefined
	// (what a game's own full screen button asks for: the app's element, and not the game's)
	target.dataset.vgApp = ''
	const host = options.fullscreenHost
	if (host) setFullscreenHost(target, host)
	const fullscreen = async (on?: boolean): Promise<boolean> => {
		if (host) return host(on ?? !(await host()))
		on ??= !document.fullscreenElement
		if (on && !document.fullscreenElement) await target.requestFullscreen?.().catch(() => undefined)
		else if (!on && document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
		return !!document.fullscreenElement
	}
	// the page kept from behaving like a page, fetched apart from the first load
	let guards: AppGuards | undefined
	let disposed = false
	let kind: SceneKind | undefined
	if (options.guards !== false)
		void import('./appGuards').then((module) => {
			if (disposed) return
			guards = module.guardApp(target, runtime.stores.settings ?? browserSettings(runtime.storage), options.keepPointer)
			guards.scene(kind)
		})
	// its menus by a controller, where there is one (fetched apart too)
	let menus: (() => void) | undefined
	void import('#client/client/pad/menus').then(({ padMenus }) => !disposed && (menus = padMenus.use()))
	const unwatch = run && watchRunLater(run.id, () => shown)
	const unmount = render(target, App, {
		scenes,
		title: options.title ?? (game && gameName(game)),
		start: startsAsked ? run.scene : start,
		...(startsAsked && run.map !== undefined && { startArgs: { map: run.map } }),
		onScene: (id: string | undefined) => {
			shown = id
			const scene = id === undefined ? undefined : scenes.find(id)
			kind = scene ? sceneKind(scene) : 'screen'
			guards?.scene(kind)
		},
		overlays,
		looks: options.overlays,
		navigation,
		runtime,
		words,
		onGame: options.onGame,
		transition: options.transition,
		...(options.sounds && { sounds: options.sounds }),
		patience: options.patience,
		fullscreen: options.fullscreenButton === false ? undefined : () => void fullscreen(),
		fullscreenHost: host
	})
	const dispose = () => {
		disposed = true
		guards?.dispose()
		menus?.()
		delete target.dataset.vgApp
		unwatch?.()
		unmount()
		runtime.dispose()
	}
	return {
		scenes,
		overlays,
		runtime,
		fullscreen,
		warm: (scene, args) => import('./warm').then((module) => module.warmNamed(scenes, scene, args, runtime)),
		dispose
	}
}
