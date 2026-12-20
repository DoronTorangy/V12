/**
 * The install test's project in a real browser (S57, `npm run install-test -- --browser`): its built page served as a
 * host would serve it, and each of its games opened in Chromium (Playwright's, from this repository: the project does
 * not install it), with WebGPU drawn in software. The main project's game and the campaign's draw and their map editors
 * open; each other project's game draws and its editor opens (`checkPages`). A file a page asks for that is missing fails it
 */
import { spawn, spawnSync } from 'node:child_process'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

/**
 * Where the built page is served, and the dev server beside it on the next port (`V12_BROWSER_PORT` another), on
 * 127.0.0.1: `localhost` is ::1 first to Vite on Linux and 127.0.0.1 to Node's fetch, which then finds nobody there
 */
const PORT = Number(process.env.V12_BROWSER_PORT ?? 4317)

/** Whether a picture of a canvas has something drawn on it: many colours, not all near black (as `apps/example/browser/pixels.ts`) */
async function drawn(png) {
	const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
	const colours = new Set()
	let bright = 0
	for (let i = 0; i < data.length; i += info.channels * 7) {
		const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
		colours.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3))
		if (r + g + b > 60) bright++
	}
	return colours.size > 50 && bright > (data.length / info.channels / 7) * 0.2
}

/** Waits for a canvas to have something drawn on it, or says it never did */
async function draws(page, what) {
	const canvas = page.locator('canvas').first()
	await canvas.waitFor({ state: 'visible', timeout: 60_000 })
	for (let i = 0; i < 60; i++) {
		if (await drawn(await canvas.screenshot())) return
		await page.waitForTimeout(500)
	}
	throw new Error(`${what} drew nothing`)
}

/** The name of the HUD's button of the debug panel (`ui.hud.debug.open`), there where the page is being developed */
const DEBUG_BUTTON = 'The debug panel: speed, cheats, the tools'
/** And of the button beside it, which every page has (`ui.hud.layout`) */
const LAYOUT_BUTTON = 'HUD layout: move, scale and fold its parts'

/**
 * Whether the console has a handle on the game (`window.game`, the client, on a page being developed). Not the page's
 * element of id `game`, which a browser names on `window` by itself
 */
const consoleHandle = () => window.game !== undefined && !(window.game instanceof Element)

/**
 * Launches Chromium as the checks draw in it: WebGPU in software, SwiftShader's Vulkan (headless Chromium has no
 * adapter unless WebGPU is let on, and on Linux with no card its device is lost at the first frame unless Vulkan is
 * SwiftShader's), the same on a machine with a graphics card or none (CI's Linux): as `apps/example/playwright.config.ts`
 */
const WEBGPU_ARGS = [
	'--enable-unsafe-webgpu',
	'--enable-features=Vulkan',
	'--use-vulkan=swiftshader',
	'--use-webgpu-adapter=swiftshader',
	'--disable-vulkan-surface',
	'--use-angle=swiftshader',
	'--enable-unsafe-swiftshader',
	'--ignore-gpu-blocklist'
]
const launchChromium = () => chromium.launch({ args: WEBGPU_ARGS })

/**
 * The main project's game on its dev server (`npm run dev`), in Chromium: the page is one being developed, as the
 * project's Vite says (E2E plan B41: the installed client's `isDev()`), so the HUD has the debug panel's button and
 * the console a handle on the game (`window.game`). Its built page has neither (`checkPages`, `debug: false`)
 */
export async function checkDevPage(project) {
	const port = PORT + 1
	const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
		cwd: project,
		stdio: 'pipe',
		detached: true
	})
	const browser = await launchChromium()
	try {
		const base = `http://127.0.0.1:${port}`
		await served(base, 'the dev server')
		const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
		// (drawn in software: the renderer waited for longer than a player's 8 s, `v12RendererWait` in the client)
		await page.addInitScript(() => (globalThis.v12RendererWait = 60_000))
		const errors = []
		page.on('pageerror', (error) => errors.push(error.message))
		// (a dev server that finds a package to prebundle only as the game loads it loads the page again: once more then)
		for (let tries = 1; ; tries++) {
			try {
				await page.goto(base)
				await page.getByRole('button', { name: 'Play', exact: true }).click({ timeout: 120_000 })
				await draws(page, "the project's game on its dev server")
				break
			} catch (error) {
				if (tries === 3) throw error
				errors.length = 0
			}
		}
		await page.getByRole('button', { name: DEBUG_BUTTON }).waitFor({ state: 'visible', timeout: 60_000 })
		if (!(await page.evaluate(consoleHandle))) throw new Error("the dev page's console has no handle on the game (window.game)")
		console.log("the project's game on its dev server has the debug panel's button and the console's handle (window.game)")
		if (errors.length) throw new Error(`the dev page threw: ${errors.join('; ')}`)
	} finally {
		await browser.close()
		if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
		else process.kill(-server.pid, 'SIGINT')
	}
}

/** Waits for a server to answer at `base` */
async function served(base, what) {
	for (let i = 0; ; i++) {
		if (
			await fetch(base).then(
				(response) => response.ok,
				() => false
			)
		)
			return
		if (i > 240) throw new Error(`${what} did not start`)
		await new Promise((resolve) => setTimeout(resolve, 250))
	}
}

/** Opens the built page of the main project in Chromium: its game and the campaign's draw, their editors open */
export const checkInBrowser = (project) =>
	checkPages(project, [
		// built, the page is not one being developed: no debug panel's button (`checkDevPage`, E2E plan B41)
		{ path: '/', what: "the project's game", play: 'Play', debug: false },
		{ path: '/campaign.html', what: "the campaign's siege" },
		{ path: '/?editor', what: "the project's map editor", editor: true },
		{ path: '/campaign.html?editor', what: "the campaign's map editor", editor: true }
	])

/**
 * Serves a project's built page as a host would, and opens each of `pages` in Chromium: a game draws (`launched`, or
 * the start screen's button `play` pressed), an editor opens (`editor`: `opened`, or the app's editor scene). Throws
 * for what does not work: a page that threw, a file it asked for that is not there, a game that drew nothing
 */
export async function checkPages(project, pages) {
	const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: project, stdio: 'pipe' })
	const browser = await launchChromium()
	try {
		const base = `http://127.0.0.1:${PORT}`
		await served(base, 'vite preview')
		const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
		// (drawn in software: the renderer waited for longer than a player's 8 s, `v12RendererWait` in the client)
		await page.addInitScript(() => (globalThis.v12RendererWait = 60_000))
		const errors = []
		page.on('pageerror', (error) => errors.push(error.message))
		// a model, a sound, a picture the page asks for and the host does not have. But the list of shared sounds: a game
		// with none has none (the shared art has no sounds), which the client takes as it is
		page.on('response', (response) => {
			const path = new URL(response.url()).pathname
			if (response.status() >= 400 && !path.endsWith('/sounds/sounds.json')) errors.push(`${response.status()} ${path}`)
		})
		for (const { path, what, editor, play, debug } of pages) {
			await page.goto(base + path)
			if (editor) {
				// an editor opened by itself (`openEditor`), or a scene of the app's
				await page.waitForFunction(() => window.opened !== undefined || !!document.querySelector('[data-editor-shell]'), undefined, {
					timeout: 60_000
				})
				await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 60_000 })
				console.log(`${what} opens`)
			} else if (play) {
				// a page that starts on its start screen: the game is what its button opens
				await page.getByRole('button', { name: play, exact: true }).click({ timeout: 60_000 })
				await draws(page, what)
				console.log(`${what} draws, from its start screen`)
				if (debug === false) {
					// (the button beside it, which every page has, there first: the HUD's tray is drawn)
					await page.getByRole('button', { name: LAYOUT_BUTTON }).waitFor({ state: 'visible', timeout: 60_000 })
					if (await page.getByRole('button', { name: DEBUG_BUTTON }).count()) throw new Error(`${what}, built, has the debug panel's button`)
					if (await page.evaluate(consoleHandle)) throw new Error(`${what}, built, gives the console a handle on the game`)
					console.log(`${what}, built, has no debug panel's button and no window.game`)
				}
			} else {
				await page.waitForFunction(() => window.launched !== undefined, undefined, { timeout: 60_000 })
				await page.evaluate(() => window.launched.ready)
				await draws(page, what)
				console.log(`${what} draws`)
			}
		}
		if (errors.length) throw new Error(`the page threw, or asked for what is not there: ${errors.join('; ')}`)
	} finally {
		await browser.close()
		server.kill()
	}
}
