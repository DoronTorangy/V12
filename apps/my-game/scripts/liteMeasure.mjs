// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// What a frame of a mission costs on each of the client's renderers, at vsync, at the mission's opening view: with
// `?lite` in the address (the library's own renderer) and without (Babylon). The mission is opened as `lite.mjs`
// opens it, its opening cinematics skipped, the view put over the player's hero on both; then a CPU profile of some
// seconds (CDP), its samples sorted by the file of their function: the simulation, what draws (the renderer and
// Lite, or Babylon), the client (the world's views, the HUD's side), the HUD's components, the browser's own. Frames
// are counted by `requestAnimationFrame`. The card's time where the path reads one. Says how busy the machine and the
// card were before the browser opened: on a shared machine the numbers are sizes.
// With `--stage`, the mission (`--mission b1-saltground`) is given every one of the game's own renderers to draw first
// (`liteOpen.mjs`: `stageAll`, as `lite.mjs` stages them), and the view is the stage's.
//   node scripts/liteMeasure.mjs [--paths lite,babylon] [--seconds 8] [--rounds 2] [--mission b2-moot] [--stage] [--port 3100]
import { execSync } from 'node:child_process'
import { loadavg } from 'node:os'
import { chromium } from '@playwright/test'
import { BROWSER, H, openMission, stageAll, W } from './liteOpen.mjs'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PATHS = arg('paths', 'lite').split(',')
const SECONDS = Number(arg('seconds', 8))
const ROUNDS = Number(arg('rounds', 2))
const MISSION = arg('mission', 'b2-moot')
const STAGED = process.argv.includes('--stage')
const PORT = arg('port', '3100')
const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const card = () => Number(execSync('ioreg -r -d 1 -w 0 -c IOAccelerator').toString().match(/"Device Utilization %"=(\d+)/)?.[1] ?? -1)
/** Whose a sample is, by its function's file */
const whose = (url) =>
	/\/packages\/engine\/|\/my-game\/src\/(game|rules|missions)/.test(url)
		? 'simulate'
		: /\/packages\/render\/|babylonjs|\/\.vite\/deps\//.test(url)
			? 'draws'
			: /\/packages\/client\/src\/ui\/|solid|ark-ui|zag-js|\/my-game\/src\/look\//.test(url)
				? 'hud'
				: /\/packages\/client\//.test(url)
					? 'client'
					: url
						? 'page'
						: 'browser'

console.log(`before a browser: load ${f(loadavg()[0], 1)}, the card ${card()}% busy`)
const browser = await chromium.launch(BROWSER)
try {
	for (let round = 0; round < ROUNDS; round++)
		for (const path of round % 2 ? [...PATHS].reverse() : PATHS) {
			const lite = path === 'lite'
			const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
			const page = await context.newPage()
			const errors = []
			page.on('pageerror', (error) => errors.push(error.message))
			const busy = card()
			await openMission(page, lite, MISSION, PORT)
			if (STAGED) await page.evaluate(stageAll)
			// the same view on both: over the player's hero, as far and as steep as the camera starts
			const view = await page.evaluate((staged) => {
				const game = window.game
				const hero = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.def.hero) ?? { pos: game.camera.focus }
				if (!staged) game.camera.setPose({ x: hero.pos.x, z: hero.pos.z, distance: 26, yaw: 0, pitch: game.camera.pose().pitch })
				window.__frames = []
				let last = performance.now()
				const count = (now) => {
					window.__frames.push(now - last)
					last = now
					requestAnimationFrame(count)
				}
				requestAnimationFrame(count)
				return game.camera.pose()
			}, STAGED)
			await page.waitForTimeout(5000)
			const cdp = await context.newCDPSession(page)
			await cdp.send('Profiler.enable')
			await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
			await page.evaluate(() => (window.__frames.length = 0))
			await cdp.send('Profiler.start')
			await page.waitForTimeout(SECONDS * 1000)
			const { profile } = await cdp.send('Profiler.stop')
			const data = await page.evaluate(() => {
				const game = window.game
				const stats = game.lite?.stats?.()
				const perf = game.lite ? undefined : game.debugTools?.perf?.sample?.()
				return {
					frames: window.__frames.slice(),
					gpu: stats?.gpuMs ?? perf?.gpuTime,
					draws: stats?.draws ?? perf?.drawCalls,
					triangles: stats?.triangles ?? perf?.activeTriangles,
					entities: game.state.entities.size,
					tick: game.state.tick
				}
			})
			const byId = new Map(profile.nodes.map((node) => [node.id, node]))
			let busyTime = 0
			let gc = 0
			const self = new Map()
			const parts = { simulate: 0, draws: 0, client: 0, hud: 0, page: 0, browser: 0 }
			for (let i = 0; i < profile.samples.length; i++) {
				const frame = byId.get(profile.samples[i]).callFrame
				const fn = frame.functionName || '(anonymous)'
				if (fn === '(idle)') continue
				busyTime += profile.timeDeltas[i]
				if (fn === '(garbage collector)') gc += profile.timeDeltas[i]
				parts[fn === '(program)' || fn === '(garbage collector)' ? 'browser' : whose(frame.url)] += profile.timeDeltas[i]
				const key = `${fn} ${frame.url.split('/').pop()?.split('?')[0] ?? ''}`
				self.set(key, (self.get(key) ?? 0) + profile.timeDeltas[i])
			}
			const frames = data.frames.slice(2).sort((a, b) => a - b)
			const rendered = frames.length || 1
			const mean = frames.reduce((a, b) => a + b, 0) / rendered
			const per = (micros) => f(micros / 1000 / rendered)
			console.log(
				`${path.padEnd(8)} ${round + 1}/${ROUNDS}: fps ${f(1000 / mean, 1)} p99 ${f(frames[Math.floor(frames.length * 0.99)])} max ${f(frames.at(-1), 1)} | cpu ${per(busyTime)} (gc ${f(gc / 1000 / rendered, 3)}) | simulate ${per(parts.simulate)} draws ${per(parts.draws)} client ${per(parts.client)} hud ${per(parts.hud)} page ${per(parts.page)} browser ${per(parts.browser)} | gpu ${f(data.gpu)} | ${data.draws ?? '-'} draws, ${f((data.triangles ?? NaN) / 1e6)}M triangles | ${data.entities} entities, tick ${data.tick} | view ${f(view.x, 0)},${f(view.z, 0)} from ${f(view.distance, 0)} | machine ${f(loadavg()[0], 1)} card ${busy}%${errors.length ? ` | ${errors.length} errors: ${errors[0]}` : ''}`
			)
			console.log(
				`   ${[...self.entries()]
					.sort((a, b) => b[1] - a[1])
					.slice(0, 10)
					.map(([fn, micros]) => `${fn} ${(micros / 1000 / rendered).toFixed(3)}`)
					.join(' | ')}`
			)
			await context.close()
		}
} finally {
	await browser.close()
}
