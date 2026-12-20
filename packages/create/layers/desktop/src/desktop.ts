/**
 * What the desktop app adds to the game, in a file of its own: the rest of `src/` is the game's, and hands its view and
 * its app to this file where a project is made with `--desktop` (`desktopView` where the view is given to the game,
 * `desktop()` in `main.ts`). It asks the shell only through `shell.ts`, so the same page runs in a browser's tab while it
 * is developed (`npm run dev`), where each of these is nothing
 */
import type { GameClient, GameView, SavedGame, SettingsRecord, SettingsStore } from '@v12-engine/client'
import type { AppShell, StartAppOptions, StartedApp } from '@v12-engine/client/app'
import {
	autosave,
	autosaveOnClose,
	canQuit,
	checkForUpdate,
	createErrorLog,
	type ErrorLog,
	fileStore,
	gameFullscreen,
	inShell,
	logFiles,
	logPageErrors,
	openFolder,
	quit,
	setWindowed,
	watchWindowed
} from './shell'

/**
 * The pause menu's lines of the app's own: in the shell, the folders of the saves and of the error log, and Quit; a page
 * in a browser can close nothing and open no folder, so it has none of them
 */
export function menuEntries(): { id: string; label: string; run: () => void }[] {
	return [
		...(inShell()
			? [
					{ id: 'savesFolder', label: 'Open the saves folder', run: () => void openFolder('saves') },
					{ id: 'logFolder', label: 'Open the error log folder', run: () => void openFolder('logs') }
				]
			: []),
		...(canQuit() ? [{ id: 'quit', label: 'Quit', run: () => void quit() }] : [])
	]
}

/**
 * The game's view with what a desktop game has that a page does not, said with what every game has: a setting of its
 * own (Windowed, kept with the client's), lines of its own on the pause menu, and the HUD's own full
 * screen button left out (the window's is the one: a second would disagree). The rest of the view is the game's, as
 * it was
 */
export function desktopView<V extends GameView<any, any, any>>(view: V): V {
	const hud = view.hud ?? {}
	const entries = hud.menu?.entries
	return {
		...view,
		hud: {
			...hud,
			hide: [...(hud.hide ?? []), 'fullscreen'],
			menu: {
				...hud.menu,
				entries:
					typeof entries === 'function'
						? (client: Parameters<typeof entries>[0]) => [...entries(client), ...menuEntries()]
						: [...(entries ?? []), ...menuEntries()]
			},
			settings: {
				...hud.settings,
				add: [
					...(hud.settings?.add ?? []),
					{
						id: 'windowed',
						label: 'Windowed',
						hint: 'The game in a window with its frame, and not over the whole screen',
						section: 'view',
						kind: 'toggle',
						// an app starts as a game does, over the whole screen; a page in a tab as a page
						default: !inShell(),
						apply: (_client: unknown, on: boolean) => void setWindowed(on)
					}
				],
				// the app's window is the game, full screen or not (the shell's full screen is not the page's, which the client's
				// "in full screen" looks at): the pointer stays in it, as in any game of the system's own
				change: { ...hud.settings?.change, keepPointer: { default: inShell() ? 'always' : 'fullscreen' } }
			}
		}
	}
}

/** What `desktop()` gives `main.ts`: the options `startApp` is given, what is done once the app is started, and what the start menu's Exit asks (`exitButton`) */
export interface Desktop extends AppShell {
	options: Pick<StartAppOptions, 'stores' | 'onGame' | 'fullscreenButton' | 'fullscreenHost' | 'keepPointer'>
	started(app: StartedApp): void
}

/**
 * The app in its shell. What the player saves and sets is files in the app's own folder of the system (`fileStore`),
 * there the next time it is opened; what goes wrong is a line of `errors.log`; closing the window saves the game
 * being played first; the window's full screen is the Windowed setting's, both ways; the start menu has an Exit; and a
 * new version, where the shell finds one, is offered in a toast. In a browser: nothing, the browser keeps what it keeps
 */
export function desktop(): Desktop {
	if (!inShell()) return { options: {}, canQuit, quit, started: () => {} }
	const errors = createErrorLog(logFiles)
	logPageErrors(errors)
	const settings: SettingsStore = fileStore<SettingsRecord>('settings')
	/** The game played now: the one the window's closing saves */
	let playing: GameClient | undefined
	void autosaveOnClose(() => playing, { log: (error) => void errors.write('autosave', error) }).catch((error) => errors.write('window', error))
	// the window as the player left it the last time: over the screen, or a window (whose size and place the shell keeps)
	void startWindow(settings, errors)
	return {
		canQuit,
		quit,
		options: {
			// the window's full screen is the shell's, which the Windowed setting has: a button for the page's would disagree; and the
			// pointer stays in the window on the app's own screens too, as in its game
			fullscreenButton: false,
			// and what a game of its own asks (`app.fullscreen()`, a corner button of its HUD) is that one too
			fullscreenHost: gameFullscreen,
			keepPointer: 'always',
			stores: { saves: fileStore<SavedGame>('saves'), settings },
			onGame(client) {
				playing = client
				let unwatch: (() => void) | undefined
				let ended = false
				void watchWindowed(client).then(
					(off) => (ended ? off() : (unwatch = off)),
					(error) => errors.write('window', error)
				)
				return () => {
					ended = true
					unwatch?.()
					if (playing === client) playing = undefined
				}
			}
		},
		started(app) {
			void offerUpdate(app, () => playing, errors)
		}
	}
}

/** The window as the setting says as the app starts: over the whole screen where it was never set */
async function startWindow(settings: SettingsStore, errors: ErrorLog): Promise<void> {
	try {
		await setWindowed((await settings.read('settings'))?.values.windowed === true)
	} catch (error) {
		await errors.write('window', error)
	}
}

/**
 * A new version offered, where the shell finds one: a toast says which, and its button saves the game being played,
 * installs it and starts the app again. Only in a release built to have one (`VITE_DESKTOP_UPDATES=on`): an app built
 * here has no address to ask (`UPDATES` in `electron/config.mjs` is a placeholder until the docs' Updates are done). What fails (no network, a signature that does not hold) is
 * a line of the error log, not the player's business
 */
export async function offerUpdate(app: Pick<StartedApp, 'overlays'>, playing: () => GameClient | undefined, errors: ErrorLog): Promise<void> {
	if (import.meta.env.VITE_DESKTOP_UPDATES !== 'on') return
	try {
		const update = await checkForUpdate()
		if (!update) return
		app.overlays.toast(`Version ${update.version} is ready`, {
			seconds: 30,
			action: {
				label: 'Install and restart',
				run: () =>
					void autosave(playing())
						.catch((error) => errors.write('autosave', error))
						.then(() => update.install())
						.catch((error) => errors.write('update', error))
			}
		})
	} catch (error) {
		await errors.write('update', error)
	}
}
