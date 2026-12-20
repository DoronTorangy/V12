// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Plays a game of a starter's making on both of the client's renderers: with `?lite` in the address (the library's own
// renderer, `@v12-engine/render`) and without (Babylon). Each scene asked for is opened by its id (`/?play`,
// `/?footmen`), its game let run, and pictured; then said: whether its game ran, the modules of Babylon's the page
// fetched (none of `@babylonjs/core`, `gui` or `loaders` may be among them with `?lite`), its page errors, and any
// WebGPU validation error. The test game's own, and the gallery's and the desktop app's page too (`--scenes play`):
//   npx vite --port 3031 --strictPort            (in the app's folder; a server that reloads nothing is best)
//   node scripts/lite.mjs [--port 3031] [--scenes play,footmen] [--paths lite,babylon] [--wait 4000] [--out <folder>]
// Exits 1 when a step fails.
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', '3031')
const SCENES = arg('scenes', 'play,footmen').split(',')
const PATHS = arg('paths', 'lite').split(',')
/** Milliseconds the game is let draw once it runs, before its picture */
const WAIT = Number(arg('wait', 4000))
const OUT = arg('out') && resolve(arg('out'))
if (OUT) mkdirSync(OUT, { recursive: true })

const BROWSER = {
	headless: false,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU']
}

/** How many modules of Babylon's a page fetched, by package */
const babylonModules = (urls) => {
	const count = (name) => urls.filter((url) => url.includes(`@babylonjs_${name}`) || url.includes(`@babylonjs/${name}`)).length
	return { core: count('core'), gui: count('gui'), loaders: count('loaders') }
}

/** Errors that are not the game's: a resource the browser could not fetch, the machine's audio */
const ownErrors = (errors) => errors.filter((each) => !/Failed to load resource|AudioContext|audio device|NotAllowedError/.test(each))

const browser = await chromium.launch(BROWSER)
let failed = 0
try {
	for (const scene of SCENES) {
		for (const path of PATHS) {
			const lite = path === 'lite'
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
			const page = await context.newPage()
			const urls = []
			const errors = []
			const validation = []
			page.on('request', (request) => urls.push(request.url()))
			page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
			page.on('console', (message) => {
				const text = message.text()
				if (/validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) validation.push(text.slice(0, 300))
				else if (message.type() === 'error') errors.push(`console: ${text.slice(0, 300)}`)
			})
			await page.goto(`http://localhost:${PORT}/?${scene}`)
			const ran = await page
				.waitForFunction(() => (window.game?.state?.tick ?? 0) > 20, undefined, { timeout: 120_000 })
				.then(() => true)
				.catch(() => false)
			await page.waitForTimeout(WAIT)
			const seen = await page.evaluate(() => ({
				tick: window.game?.state?.tick ?? 0,
				entities: window.game?.state?.entities?.size ?? 0,
				canvas: [...document.querySelectorAll('canvas')].some((canvas) => canvas.width > 0 && canvas.height > 0)
			}))
			if (OUT) await page.screenshot({ path: `${OUT}/${scene}-${path}.jpg`, type: 'jpeg', quality: 80 })
			const babylon = babylonModules(urls)
			const own = ownErrors(errors)
			const fine = ran && seen.canvas && own.length === 0 && validation.length === 0 && (!lite || babylon.core + babylon.gui + babylon.loaders === 0)
			if (!fine) failed++
			console.log(
				`${fine ? 'ok  ' : 'FAIL'} ${scene} on ${path}: ${ran ? `ran to tick ${seen.tick}, ${seen.entities} entities` : 'its game never ran'}; ` +
					`Babylon's modules core ${babylon.core}, gui ${babylon.gui}, loaders ${babylon.loaders}; ` +
					`${own.length} errors, ${validation.length} WebGPU validation errors`
			)
			for (const each of [...own, ...validation].slice(0, 8)) console.log(`     ${each}`)
			await context.close()
		}
	}
} finally {
	await browser.close()
}
process.exit(failed ? 1 : 0)
