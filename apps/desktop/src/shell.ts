/**
 * What the page asks of the desktop shell, each with what it does in a browser, where the same page runs while it is
 * developed (`npm run dev`): the page never names Electron outside this file, and asks the main process
 * (`electron/app.mjs`) only through what `electron/preload.cjs` puts on the window
 */
import type { GameClient, Store } from '@v12-engine/client'

/** What the preload script puts on the window */
export interface ShellBridge {
	fullscreen(on?: boolean): Promise<boolean>
	close(): Promise<void>
	destroy(): Promise<void>
	onResized(listener: () => void): () => void
	onCloseRequested(listener: () => void): () => void
	openFolder(folder: string): Promise<void>
	records: {
		list(folder: string): Promise<string[]>
		read(folder: string, id: string): Promise<string | undefined>
		write(folder: string, id: string, text: string): Promise<void>
		remove(folder: string, id: string): Promise<void>
	}
	log: {
		append(file: string, text: string): Promise<void>
		size(file: string): Promise<number>
		rename(from: string, to: string): Promise<void>
	}
	updates: {
		check(): Promise<{ version: string; notes?: string } | undefined>
		install(): Promise<void>
	}
}

/** The bridge, in the shell */
const bridge = (): ShellBridge => (window as unknown as { v12Shell: ShellBridge }).v12Shell

/** Whether the page is in the shell (the preload script says so on the window), not in a browser's tab */
export const inShell = (): boolean => 'v12Shell' in window

/** How long the window takes over going over the screen or back: what it says meanwhile is not what the player asked */
const SETTLES_IN = 2000
/** Until when the window is being changed by `setWindowed`, and `watchWindowed` listens to none of it */
let settlingUntil = 0

/**
 * The game over the whole screen with no frame, or a window with one, by the shell (`electron/app.mjs`: on macOS no Dock
 * or menu bar at the edges, and Esc is the game's), or told which it is when `on` is left out. This is `startApp`'s
 * `fullscreenHost`, so that nothing of the page asks for the page's own full screen. False in a browser
 */
export async function gameFullscreen(on?: boolean): Promise<boolean> {
	if (!inShell()) return false
	return bridge().fullscreen(on)
}

/**
 * A window with its frame, or the game over the whole screen with none (as the shell starts it): the shell's own
 * window, where a browser has only the page's
 */
export async function setWindowed(on: boolean): Promise<void> {
	if (inShell()) {
		settlingUntil = Date.now() + SETTLES_IN
		await gameFullscreen(!on)
		settlingUntil = Date.now() + SETTLES_IN
		return
	}
	// a browser gives it to a click only: as a setting is applied when the game starts, it may say no
	if (!on) await document.documentElement.requestFullscreen().catch(() => undefined)
	else if (document.fullscreenElement) await document.exitFullscreen()
}

/**
 * Whether the game can be quit from its menu: in the shell only. A page cannot close its own tab (`window.close` does
 * nothing for a tab the page did not open), so a browser's menu has no Quit
 */
export const canQuit = (): boolean => inShell()

/** Out of the game: the window closed (which saves the game first, `autosaveOnClose`), and the app with its last one. Nothing in a browser */
export async function quit(): Promise<void> {
	if (inShell()) return bridge().close()
}

/** What `watchWindowed` needs of a client: the settings, in which the window's state is kept */
type WithSettings = Pick<GameClient, 'settings'>

/** What `watchWindowed` needs of a window */
interface Resizable {
	onResized(handler: () => void): Promise<() => void>
}

/**
 * Keeps the "Windowed" setting, the one control of it (the HUD's own button is left out, `GameView.hud.hide`), true to
 * the window: a window that was put in or out of full screen by anything else (`StartedApp.fullscreen`) sets it, so that
 * the toggle shows what the window is. What the window says while the setting itself moves it is passed over: it is not
 * there yet, and would put the setting back
 */
export async function watchWindowed(
	client: WithSettings,
	window: Resizable = { onResized: async (handler) => bridge().onResized(handler) },
	isOn: () => Promise<boolean> = gameFullscreen
): Promise<() => void> {
	return window.onResized(async () => {
		if (Date.now() < settlingUntil) return
		const windowed = !(await isOn())
		if (Date.now() < settlingUntil) return
		if (client.settings.get('windowed') !== windowed) client.settings.set('windowed', windowed)
	})
}

/** The game's name for the save made as the window closes: the one before it is replaced, so there is one */
export const AUTOSAVE = 'Autosave'

/** What an autosave needs of a client: its saves (not there when the game is launched with none) */
type WithSaves = { readonly saves?: Pick<NonNullable<GameClient['saves']>, 'canSave' | 'list' | 'refresh' | 'save' | 'remove'> }

/** The game saved as "Autosave", the one made before taken away. Nothing when there is no game to save; whether it was saved */
export async function autosave(client: WithSaves | undefined): Promise<boolean> {
	const saves = client?.saves
	if (!saves || !saves.canSave()) return false
	await saves.refresh()
	const before = saves.list().filter((saved) => saved.name === AUTOSAVE)
	const saved = await saves.save(AUTOSAVE)
	if (!saved) return false
	// only once the new one is kept are the old ones given up
	for (const old of before) await saves.remove(old.id)
	return true
}

/** What `autosaveOnClose` needs of a window */
interface Closable {
	onCloseRequested(handler: () => void | Promise<void>): Promise<() => void>
	destroy(): Promise<void>
}

/**
 * The window's closing (its X, Cmd+Q, the menu's Quit) saves the game first: the shell holds the close until the page
 * destroys the window, which it does once the save is done, but no more than `limit` ms (a save that hangs does not
 * keep the app open; the shell's own limit is longer), and a save that fails is logged, not the end of the player's wish
 * to leave
 */
export async function autosaveOnClose(
	getClient: () => WithSaves | undefined,
	options: { window?: Closable; limit?: number; log?: (error: unknown) => void } = {}
): Promise<() => void> {
	const {
		window = { onCloseRequested: async (handler) => bridge().onCloseRequested(handler), destroy: () => bridge().destroy() },
		limit = 4000,
		log
	} = options
	return window.onCloseRequested(async () => {
		try {
			await Promise.race([autosave(getClient()), new Promise((resolve) => setTimeout(resolve, limit))])
		} catch (error) {
			log?.(error)
		}
		await window.destroy()
	})
}

/** The folders the app keeps things in: the saves under its own folder of the system, the logs in the system's place for them */
export const FOLDERS = { saves: 'saves', logs: 'logs' } as const

/** Opens one of the app's folders in the system's file manager (made first, so that there is something to open) */
export async function openFolder(folder: keyof typeof FOLDERS): Promise<void> {
	if (inShell()) await bridge().openFolder(folder)
}

/** What the error log asks of the files: append to one, its size, and a move (the shell's are `logFiles`) */
export interface LogFiles {
	append(file: string, text: string): Promise<void>
	size(file: string): Promise<number>
	rename(from: string, to: string): Promise<void>
}

/** The files of the app's log folder, the system's own (`~/Library/Logs/<name>`, `%APPDATA%\<identifier>\logs`): `errors.log` and `errors.old.log` only */
export const logFiles: LogFiles = {
	append: (file, text) => bridge().log.append(file, text),
	size: (file) => bridge().log.size(file),
	rename: (from, to) => bridge().log.rename(from, to)
}

/** What an error log is: a line for each, written to `errors.log`; when that is over `maxBytes` it becomes `errors.old.log` (one generation kept) */
export interface ErrorLog {
	write(where: string, error: unknown): Promise<void>
}

/** The text of whatever was thrown: an Error with its stack, a string, anything else as JSON */
export function describeError(error: unknown): string {
	if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`
	if (typeof error === 'string') return error
	try {
		return JSON.stringify(error) ?? String(error)
	} catch {
		return String(error)
	}
}

/**
 * The error log: what went wrong in the page, as lines of a file the player can send. A failing log never throws (an
 * error while logging one is lost, not the game), and writes are in order
 */
export function createErrorLog(files: LogFiles, options: { maxBytes?: number; now?: () => Date } = {}): ErrorLog {
	const { maxBytes = 512 * 1024, now = () => new Date() } = options
	let chain: Promise<void> = Promise.resolve()
	return {
		write(where, error) {
			chain = chain.then(async () => {
				try {
					if ((await files.size('errors.log')) > maxBytes) await files.rename('errors.log', 'errors.old.log')
					const text = describeError(error).replace(/\r?\n/g, '\n    ')
					await files.append('errors.log', `${now().toISOString()} [${where}] ${text}\n`)
				} catch {
					// nothing more can be done about it
				}
			})
			return chain
		}
	}
}

/** The page's uncaught errors and rejected promises go to the log. Gives back what takes them off again */
export function logPageErrors(log: ErrorLog, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
	const onError = (event: Event) => void log.write('error', (event as ErrorEvent).error ?? (event as ErrorEvent).message)
	const onRejection = (event: Event) => void log.write('unhandledrejection', (event as PromiseRejectionEvent).reason)
	target.addEventListener('error', onError)
	target.addEventListener('unhandledrejection', onRejection)
	return () => {
		target.removeEventListener('error', onError)
		target.removeEventListener('unhandledrejection', onRejection)
	}
}

/**
 * A store of records as files: one JSON file for each, `<folder>/<id>.json`, in the app's own data folder of the system
 * (under its identifier, `electron/config.mjs`), written by the main process (`electron/files.mjs`, which checks every
 * name, and writes a record whole or not at all). What a player saves and sets is there the next time the app is
 * opened, and can be found, copied or backed up with the rest of the app's folder. A file that does not read as a
 * record (cut short, edited by hand) is left out. A browser has none of these and keeps them in its own storage
 */
export function fileStore<R extends { id: string }>(folder: string): Store<R> {
	const parsed = (text: string | undefined): R | undefined => {
		if (text === undefined) return undefined
		try {
			return JSON.parse(text) as R
		} catch {
			return undefined
		}
	}
	return {
		async list() {
			const texts = await bridge().records.list(folder)
			return texts.flatMap((text) => parsed(text) ?? [])
		},
		read: async (id) => parsed(await bridge().records.read(folder, id)),
		write: (record) => bridge().records.write(folder, record.id, JSON.stringify(record)),
		remove: (id) => bridge().records.remove(folder, id)
	}
}

/** A new version of the app, found at the address of `electron/config.mjs` (`UPDATES`) and downloaded */
export interface AppUpdate {
	/** The version it is, as its feed names it */
	version: string
	/** Its notes, as its feed says: none where it says none */
	notes?: string
	/** The app quit, the new version put in its place and started (the game is the caller's to save first) */
	install(): Promise<void>
}

/**
 * A newer version of the app, where there is one, by Electron's `autoUpdater` (`electron/updates.mjs`): downloaded before
 * it is offered. None in a browser, none in an app run from the project or whose address is the placeholder, none when the
 * app is the newest. A feed that cannot be had, or an update that does not hold (Squirrel.Mac checks the new app's
 * signature against this one's), throws: the caller logs it
 */
export async function checkForUpdate(): Promise<AppUpdate | undefined> {
	if (!inShell()) return undefined
	const found = await bridge().updates.check()
	if (!found) return undefined
	return { version: found.version, ...(found.notes && { notes: found.notes }), install: () => bridge().updates.install() }
}
