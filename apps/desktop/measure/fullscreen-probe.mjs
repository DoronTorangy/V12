// The game's full screen on macOS, read back inside the app as a player meets it (the plan's FS3 checks, in Electron since
// FS5): the app started over the screen, Free play begun, Esc, another app and back, the Windowed setting on and off by its
// toggle in the pause menu's settings, and Quit. macOS refuses an agent real keys and a moved pointer, so Esc is an
// AppKit event posted inside the app (the addon's `postKey`), and what is read of the Dock and the menu bar is the
// presentation options (0xa: HideDock | HideMenuBar). After `npm run package` (or a `vite build`): `npx electron
// measure/fullscreen-probe.mjs`. About 40 s; it quits by itself, and writes what it read to V12_PROBE_OUT. In a data
// folder of its own, which it removes.
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, screen } from 'electron'
import { startShell } from '../electron/app.mjs'

const OUT = process.env.V12_PROBE_OUT ?? join(tmpdir(), 'v12-fullscreen-probe.json')
const results = { steps: [] }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ESC = 53
const userData = mkdtempSync(join(tmpdir(), 'v12-fullscreen-probe-'))

/** The names of the bits of `NSApplicationPresentationOptions` */
const BITS = [
	'AutoHideDock',
	'HideDock',
	'AutoHideMenuBar',
	'HideMenuBar',
	'DisableAppleMenu',
	'DisableProcessSwitching',
	'DisableForceQuit',
	'DisableSessionTermination',
	'DisableHideApplication',
	'DisableMenuBarTransparency',
	'FullScreen',
	'AutoHideToolbar'
]
const named = (options) => `0x${options.toString(16)}${options ? ` ${BITS.filter((_, at) => options & (1 << at)).join('|')}` : ''}`

const end = (code) => {
	writeFileSync(OUT, JSON.stringify(results, null, '\t'))
	rmSync(userData, { recursive: true, force: true })
	app.exit(code)
}
setTimeout(() => {
	results.timedOut = true
	end(2)
}, 120_000).unref()

async function main() {
	const { win, native, isOver } = await startShell({ userData })
	if (!native) throw new Error('No presentation addon: npm run package (or npm run app) compiles it')
	const page = (code) => win.webContents.executeJavaScript(code, true)
	await page(`window.__keys = []; window.__changes = 0;
		addEventListener('keydown', (event) => window.__keys.push(event.code), true);
		document.addEventListener('fullscreenchange', () => window.__changes++);`)
	const buttons = () => page(`[...document.querySelectorAll('button')].map((each) => each.textContent.trim()).filter(Boolean)`)
	const press = (label) =>
		page(
			`(() => { const found = [...document.querySelectorAll('button')].find((each) => each.textContent.trim().startsWith(${JSON.stringify(label)})); found?.click(); return !!found })()`
		)
	const until = async (what, test, seconds = 60) => {
		for (const by = Date.now() + seconds * 1000; Date.now() < by; await sleep(100)) if (await test()) return
		throw new Error(`No ${what} within ${seconds} s`)
	}

	const read = async (name) => {
		const bounds = win.getBounds()
		const display = screen.getDisplayMatching(bounds).bounds
		const inPage = await page(
			`({ keys: window.__keys.splice(0), changes: window.__changes, pageFullscreen: !!document.fullscreenElement, pageFocus: document.hasFocus(), windowed: window.__windowed?.() })`
		)
		const step = {
			name,
			own: named(native.ownOptions()),
			system: named(native.systemOptions()),
			over: isOver(),
			focused: win.isFocused(),
			simpleFullScreen: win.isSimpleFullScreen(),
			coversScreen: bounds.width === display.width && bounds.height === display.height,
			bounds,
			buttons: (await buttons()).slice(0, 8),
			...inPage
		}
		results.steps.push(step)
		console.log(JSON.stringify(step))
		return step
	}
	const postEsc = async () => {
		win.webContents.focus()
		await sleep(200)
		native.postKey(ESC)
		await sleep(600)
	}
	win.focus()
	await until('the start menu', async () => (await buttons()).includes('Exit'))
	await read('started: over the screen')

	await press('Free play')
	await until('the game', async () => (await buttons()).some((label) => label.startsWith('Menu')), 90)
	await sleep(1500)
	await read('Free play')
	await postEsc()
	await read('Esc posted: the pause menu')

	await new Promise((done) => execFile('open', ['-a', 'Finder'], done))
	await sleep(800)
	await read('another app active')
	app.focus({ steal: true })
	win.focus()
	await sleep(800)
	await read('back in it')

	// the Windowed setting, by its toggle, as the player turns it: the pause menu's Settings
	await press('Settings')
	await until(
		'the settings',
		() => page(`[...document.querySelectorAll('label, [role=switch], button')].some((each) => each.textContent.includes('Windowed'))`),
		10
	)
	const toggle = `(() => {
		const all = [...document.querySelectorAll('[role=switch], input[type=checkbox], label, button')]
		const found = all.find((each) => each.textContent.trim().startsWith('Windowed') || each.getAttribute('aria-label') === 'Windowed')
		const control = found?.matches('[role=switch], input, button') ? found : found?.querySelector('[role=switch], input, button') ?? found
		control?.click()
		return control ? control.outerHTML.slice(0, 160) : 'none'
	})()`
	results.toggle = await page(toggle)
	await sleep(2500)
	await read('Windowed on')
	results.settingsFile = (() => {
		try {
			return JSON.parse(readFileSync(join(userData, 'settings/settings.json'), 'utf8')).values
		} catch (error) {
			return String(error)
		}
	})()
	results.windowFile = JSON.parse(readFileSync(join(userData, 'window.json'), 'utf8'))
	await page(toggle)
	await sleep(2500)
	await read('Windowed off')
	await sleep(2000)
	await read('  2 s on')

	end(0)
}

main().catch((error) => {
	results.error = String(error?.stack ?? error)
	console.error(results.error)
	end(1)
})
