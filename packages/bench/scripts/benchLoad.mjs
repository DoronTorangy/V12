/**
 * What it costs to open the built page and start a game in it, in a real browser with the service worker off: the
 * requests and bytes (as served, and gzipped, which is what a network carries) of the menu and of a scene, the time
 * from the click to a game that draws frames on time, and the long tasks (the page's thread held for 50 ms or more).
 *
 *     npm run build -w example                       first: it measures what is built (`vite preview`)
 *     node scripts/benchLoad.mjs                     the dev sandbox, three rounds, the medians
 *     node scripts/benchLoad.mjs --scene Lanes --rounds 1 --json out.json
 *
 * `--scene` is the text of the button that opens the scene on the menu.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { arg, launchBrowser, report, serve } from './benchShared.mjs'

if (!existsSync(new URL('../../../apps/example/dist/index.html', import.meta.url)))
	throw new Error('nothing is built: run `npm run build -w example` first')
const PORT = Number(arg('port', 4179))
const SCENE = arg('scene', 'Dev sandbox')
const ROUNDS = Number(arg('rounds', 3))
const server = await serve(PORT, ['preview'])
const browser = await launchBrowser()
const runs = []
const kind = (url) =>
	/\.glb/.test(url) ? 'models' : /\.(mp3|ogg|wav)/.test(url) ? 'sounds' : /\.wasm/.test(url) ? 'wasm' : /\.js/.test(url) ? 'js' : 'other'
try {
	for (let round = 0; round < ROUNDS; round++) {
		const context = await browser.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' })
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error('page error:', error.message))
		const requests = []
		const bodies = []
		page.on('response', (response) => {
			const entry = { url: response.url().replace(`http://localhost:${PORT}/`, ''), size: 0, gzipped: 0 }
			requests.push(entry)
			bodies.push(
				response.body().then(
					(body) => {
						entry.size = body.length
						entry.gzipped = /\.(js|css|json|html|wasm|glb|svg)$/.test(entry.url) || entry.url === '' ? gzipSync(body).length : body.length
					},
					() => {}
				)
			)
		})
		await page.addInitScript(() => {
			window.__long = []
			new PerformanceObserver((list) => {
				for (const entry of list.getEntries()) window.__long.push(entry.duration)
			}).observe({ entryTypes: ['longtask'] })
		})
		await page.goto(`http://localhost:${PORT}/`)
		await page.waitForLoadState('networkidle')
		await Promise.all(bodies)
		const menu = {
			requests: requests.length,
			size: requests.reduce((sum, r) => sum + r.size, 0),
			gzipped: requests.reduce((sum, r) => sum + r.gzipped, 0)
		}
		const clicked = Date.now()
		await page
			.locator('button', { hasText: SCENE.startsWith('^') ? new RegExp(SCENE) : SCENE })
			.first()
			.click()
		// (a game held out of sight while it loads is not yet there: `LD1`)
		await page.waitForSelector('[data-scene-layer="shown"] canvas', { timeout: 120_000 })
		// the game is up when the page draws thirty frames in a row on time
		await page.evaluate(
			() =>
				new Promise((done) => {
					let run = 0
					let last = performance.now()
					const frame = (now) => {
						run = now - last < 40 ? run + 1 : 0
						last = now
						if (run >= 30) done()
						else requestAnimationFrame(frame)
					}
					requestAnimationFrame(frame)
				})
		)
		const ready = Date.now() - clicked
		// what was fetched before the game ran, apart from what it fetches as it plays
		const atReady = requests.length
		await page.waitForTimeout(3000)
		await page.waitForLoadState('networkidle')
		await Promise.all(bodies)
		const long = await page.evaluate(() => window.__long)
		const by = (name) => requests.filter((r) => kind(r.url) === name)
		const sum = (list, key) => list.reduce((total, r) => total + r[key], 0)
		runs.push({
			menuRequests: menu.requests,
			menuMB: menu.size / 1e6,
			menuGzippedMB: menu.gzipped / 1e6,
			requests: requests.length,
			MB: sum(requests, 'size') / 1e6,
			gzippedMB: sum(requests, 'gzipped') / 1e6,
			modelsMB: sum(by('models'), 'size') / 1e6,
			charactersRequests: requests.filter((r) => r.url.includes('models/characters/')).length,
			charactersMB:
				sum(
					requests.filter((r) => r.url.includes('models/characters/')),
					'size'
				) / 1e6,
			soundsRequests: by('sounds').length,
			soundsMB: sum(by('sounds'), 'size') / 1e6,
			modelsBeforeRequests: requests.slice(0, atReady).filter((r) => kind(r.url) === 'models').length,
			modelsBeforeMB:
				sum(
					requests.slice(0, atReady).filter((r) => kind(r.url) === 'models'),
					'size'
				) / 1e6,
			soundsBeforeRequests: requests.slice(0, atReady).filter((r) => kind(r.url) === 'sounds').length,
			soundsBeforeMB:
				sum(
					requests.slice(0, atReady).filter((r) => kind(r.url) === 'sounds'),
					'size'
				) / 1e6,
			wasmMB: sum(by('wasm'), 'size') / 1e6,
			jsMB: sum(by('js'), 'size') / 1e6,
			ready,
			longTasks: long.length,
			longMs: long.reduce((total, ms) => total + ms, 0)
		})
		console.log(`round ${round}: ${requests.length} requests, ${(sum(requests, 'size') / 1e6).toFixed(1)} MB, running ${ready} ms after the click`)
		await context.close()
	}
} finally {
	await browser.close()
	server.kill()
}
const result = report(
	`${SCENE}, loading (built page)`,
	[
		['menu requests', 'menuRequests', 0],
		['menu MB', 'menuMB', 2],
		['menu MB gzipped', 'menuGzippedMB', 2],
		['requests, menu and game', 'requests', 0],
		['MB', 'MB', 1],
		['MB gzipped', 'gzippedMB', 1],
		['  models MB', 'modelsMB', 1],
		['    characters requests', 'charactersRequests', 0],
		['    characters MB', 'charactersMB', 2],
		['  sounds requests', 'soundsRequests', 0],
		['  models requests before running', 'modelsBeforeRequests', 0],
		['  models MB before running', 'modelsBeforeMB', 1],
		['  sounds MB', 'soundsMB', 1],
		['  sounds requests before running', 'soundsBeforeRequests', 0],
		['  sounds MB before running', 'soundsBeforeMB', 1],
		['  wasm MB', 'wasmMB', 1],
		['  js MB', 'jsMB', 1],
		['click to running ms', 'ready', 0],
		['long tasks', 'longTasks', 0],
		['long tasks ms', 'longMs', 0]
	],
	runs,
	{ scene: SCENE }
)
const out = arg('json', '')
if (out) writeFileSync(out, JSON.stringify(result, null, '\t'))
