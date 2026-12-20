// The shell: a window with the page in it. Its full screen is the game's, on macOS a plain window over the screen
// (`setSimpleFullScreen`), no Space (`fullscreenable: false`), and the Dock and the menu bar hidden by the app's
// presentation options, which Electron's API has no way to say: the small addon `presentation.m` says them
// (`npm run app` and `npm run package` compile it). Without the addon the bars auto-hide, as `setSimpleFullScreen` leaves
// them. Esc is then a key of the page's, the game's pause menu. Elsewhere it is the window's own full screen.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, autoUpdater, BrowserWindow, ipcMain, Menu, protocol, shell } from 'electron'
import { IDENTIFIER, NAME, UPDATES } from './config.mjs'
import { logFiles, recordFiles } from './files.mjs'
import { answer, contentPolicy } from './serve.mjs'
import { feedOf, updatesOf } from './updates.mjs'

const here = dirname(fileURLToPath(import.meta.url))

/** `NSApplicationPresentationHideDock | NSApplicationPresentationHideMenuBar` */
export const HIDE_BARS = 0x2 | 0x8
/** How long the page has to save the game as the window closes, past which the window closes anyway */
const CLOSE_WITHIN = 6000
/** What AppKit's move of the window over the screen and back takes, and a little */
const ANIMATION = 600

// (before the app is ready, as the scheme has to be: `app:` is a page's origin like `https:`)
protocol.registerSchemesAsPrivileged([
	{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }
])

/** The addon, where it is built and the system is macOS */
export function presentation() {
	const file = join(here, 'presentation.node')
	if (process.platform !== 'darwin' || !existsSync(file)) return undefined
	try {
		return createRequire(import.meta.url)(file)
	} catch (error) {
		console.error('The presentation options cannot be said:', error)
		return undefined
	}
}

/**
 * Starts the shell. `main.mjs` gives no option but `page` while developing; the rest are for checks of the shell
 * (`apps/desktop/measure`). `page`: the dev server's address, in the place of the built page. `dist`: the built page.
 * `query`: what its address asks. `connect`: other addresses its policy lets it ask. `window`: said over the window's
 * options. `over`: whether it starts over the screen. `userData`: the app's folder. `prepared`: told of the window
 * before the page is asked for
 */
export async function startShell(options = {}) {
	const { page, dist = join(here, '..', 'dist'), query = '', connect = [], window: asked = {}, over: startsOver = true, userData, prepared } = options
	app.setName(NAME)
	app.setPath('userData', userData ?? join(app.getPath('appData'), IDENTIFIER))
	await app.whenReady()

	// the keys a player expects of the system, and none of the browser's (reload, its tools, its full screen) but while developing
	Menu.setApplicationMenu(
		Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, ...(page ? [{ role: 'viewMenu' }] : []), { role: 'windowMenu' }])
	)
	const policy = contentPolicy(connect)
	protocol.handle('app', (request) => answer(dist, request, policy))
	/** Whether an address is the page's own: the app's scheme, or the dev server's (Node's URL gives a scheme of its own no origin) */
	const ours = (address) => (page ? new URL(address).origin === new URL(page).origin : new URL(address).protocol === 'app:')

	const records = recordFiles(app.getPath('userData'))
	const logs = logFiles(app.getPath('logs'))
	const native = presentation()
	const sizeFile = join(app.getPath('userData'), 'window.json')
	const kept = readKept(sizeFile)
	const updates = updatesOf(autoUpdater, feedOf(UPDATES), app.isPackaged)

	const win = new BrowserWindow({
		width: kept?.width ?? 1280,
		height: kept?.height ?? 800,
		...(kept && { x: kept.x, y: kept.y }),
		useContentSize: true,
		minWidth: 960,
		minHeight: 600,
		title: NAME,
		show: false,
		// AppKit's own way in (the green button, Ctrl+Cmd+F): a Space, with the bars back at its edges, would be a second full screen
		fullscreenable: process.platform !== 'darwin',
		backgroundColor: '#000000',
		// (macOS takes the bundle's; Windows and Linux the window's)
		...(process.platform !== 'darwin' && { icon: join(here, 'icons/icon.png') }),
		webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
		...asked
	})

	let over = false
	/** The window's place while it is over the screen */
	let windowed
	let closing = false
	let closeIsHeard = false

	/** The window's size and place kept for the next start: a window's, never the screen's */
	const keep = () => {
		if (over || win.isDestroyed()) return
		try {
			mkdirSync(dirname(sizeFile), { recursive: true })
			writeFileSync(sizeFile, JSON.stringify(win.getContentBounds()))
		} catch (error) {
			console.error('The window size cannot be kept:', error)
		}
	}

	const hideBars = () => {
		if (over) native?.setOptions(HIDE_BARS)
	}

	const setOver = (on) => {
		if (on === over) return
		if (on) {
			keep()
			windowed = win.getContentBounds()
		}
		over = on
		if (process.platform === 'darwin') {
			win.setSimpleFullScreen(on)
			hideBars()
			// (the window's style changes under the page, which is left without the keyboard: read back `document.hasFocus()` false)
			win.webContents.focus()
			setTimeout(() => win.isDestroyed() || win.webContents.focus(), ANIMATION)
			// (AppKit animates the way there, and a way back asked during it ends at a size of its own: the size is put back when it is done)
			if (!on && windowed) {
				const back = windowed
				setTimeout(() => over || win.isDestroyed() || win.setContentBounds(back), ANIMATION)
			}
		} else {
			win.setFullScreen(on)
		}
	}

	win.on('focus', hideBars)
	win.on('resize', () => win.webContents.send('v12:resized'))
	win.on('close', (event) => {
		keep()
		if (closing || !closeIsHeard) return
		// held until the page has saved the game: it destroys the window, or the time is up
		event.preventDefault()
		closing = true
		win.webContents.send('v12:close-requested')
		setTimeout(() => win.isDestroyed() || win.destroy(), CLOSE_WITHIN).unref()
	})
	app.on('window-all-closed', () => app.quit())

	// a question is the app's own page's, and only that
	const own = (event) => {
		try {
			return ours(event.senderFrame?.url ?? 'about:blank')
		} catch {
			return false
		}
	}
	const allowed =
		(handler) =>
		(event, ...rest) => {
			if (!own(event)) throw new Error('Asked by something other than the page of the app')
			return handler(...rest)
		}
	ipcMain.handle(
		'v12:fullscreen',
		allowed((on) => {
			if (typeof on === 'boolean') setOver(on)
			return over
		})
	)
	ipcMain.handle(
		'v12:close',
		allowed(() => win.close())
	)
	ipcMain.handle(
		'v12:destroy',
		allowed(() => win.destroy())
	)
	ipcMain.handle(
		'v12:records',
		allowed((action, ...rest) => {
			if (!Object.hasOwn(records, action)) throw new Error(`Nothing is called ${action}`)
			return records[action](...rest)
		})
	)
	ipcMain.handle(
		'v12:log',
		allowed((action, ...rest) => {
			if (!Object.hasOwn(logs, action)) throw new Error(`Nothing is called ${action}`)
			return logs[action](...rest)
		})
	)
	ipcMain.handle(
		'v12:open-folder',
		allowed(async (folder) => {
			if (folder !== 'saves' && folder !== 'logs') throw new Error(`"${folder}" is not a folder of the app's`)
			const path = folder === 'logs' ? app.getPath('logs') : join(app.getPath('userData'), 'saves')
			mkdirSync(path, { recursive: true })
			await shell.openPath(path)
		})
	)
	ipcMain.handle(
		'v12:update-check',
		allowed(() => updates.check())
	)
	ipcMain.handle(
		'v12:update-install',
		allowed(() => {
			// the page saved the game before it asked: the window is not held again
			closing = true
			updates.install()
		})
	)
	ipcMain.on('v12:close-is-heard', (event, heard) => {
		if (own(event)) closeIsHeard = heard === true
	})

	// the page stays where it is: another address is for the player's browser, or for nothing
	win.webContents.on('will-navigate', (event, url) => {
		if (!ours(url)) event.preventDefault()
	})
	win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

	prepared?.(win)
	if (startsOver) setOver(true)
	const shown = new Promise((resolve) => win.webContents.once('did-finish-load', resolve))
	await win.loadURL(page ? new URL(query, page).href : `app://game/${query}`)
	await shown.catch(() => undefined)
	if (!asked.paintWhenInitiallyHidden) win.show()
	hideBars()
	return { win, native, setOver, isOver: () => over }
}

function readKept(file) {
	try {
		const kept = JSON.parse(readFileSync(file, 'utf8'))
		return Number.isFinite(kept.width) && Number.isFinite(kept.height) ? kept : undefined
	} catch {
		return undefined
	}
}
