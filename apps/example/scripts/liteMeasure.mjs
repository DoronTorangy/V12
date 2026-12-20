// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// What a frame of the example costs on each of the client's renderers, at vsync: with `?lite` in the address (the
// library's own renderer) and without (Babylon). Three cases, each from the same view on both:
// - `sandbox`: the Dev sandbox at its base, by day;
// - `night`: the same at 23:00, the map's lamps lit (the world's own clock turned forward);
// - `fight`: a game of melee (a random map), a hundred footmen of each side put down beside the base (the world's
//   own `spawn`) and fighting: walking, swinging, dying, their corpses lying.
// - `stress`: the sandbox's old map (`?stress`: thousands of trees, 204 lamps all over it, lit whatever the hour),
//   from its base. With `?lite`, the lamps per tile of the screen (64 by 64 tiles: what a pixel's loop reads) as the
//   renderer sent them, and on both, the card's time again with every lamp of the map out: what the lamps cost.
// A CPU profile of some seconds (CDP), its samples sorted by the file of their function: the simulation, what draws
// (the renderer and Lite, or Babylon), the client (the world's views, the HUD's side), the HUD's components, the
// browser's own. Frames are counted by `requestAnimationFrame`. The card's time: the renderer's own timer with
// `?lite`, the client's perf sample on Babylon (`game.debugTools.perf`, as the bench's `migration` scenario reads
// it). The lamps with `?lite`: how many there are, how many the frame lit, what binning them took. Says how busy the
// machine and the card were before the browser opened: on a shared machine the numbers are sizes.
//   node scripts/liteMeasure.mjs [--paths lite,babylon] [--cases sandbox,night,fight,stress] [--seconds 8] [--rounds 2] [--port 3000]
import { execSync } from 'node:child_process'
import { loadavg } from 'node:os'
import { chromium } from '@playwright/test'
import { BROWSER, openPage, openScene } from './liteOpen.mjs'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PATHS = arg('paths', 'lite').split(',')
const CASES = arg('cases', 'sandbox,night,fight,stress').split(',')
const SECONDS = Number(arg('seconds', 8))
const ROUNDS = Number(arg('rounds', 2))
const PORT = arg('port', process.env.PORT ?? '3000')
const ARMY = Number(arg('army', 100))
const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const card = () =>
	Number(
		execSync('ioreg -r -d 1 -w 0 -c IOAccelerator')
			.toString()
			.match(/"Device Utilization %"=(\d+)/)?.[1] ?? -1
	)
/** Whose a sample is, by its function's file */
const whose = (url) =>
	/\/packages\/engine\/|\/example\/src\/games\/[^/]+\/[^/]+\.ts|\/example\/src\/scenes\/sandbox/.test(url)
		? 'simulate'
		: /\/packages\/render\/|babylonjs|\/\.vite[^/]*\/deps\//.test(url)
			? 'draws'
			: /\/packages\/client\/src\/ui\/|solid|ark-ui|zag-js/.test(url)
				? 'hud'
				: /\/packages\/client\//.test(url)
					? 'client'
					: url
						? 'page'
						: 'browser'
/** The client's files a frame spends the most in, a folder each: where the lite views' time goes */
const folderOf = (url) => /\/packages\/client\/src\/(lite\/[^/]+|client\/[^/]+|[^/]+)/.exec(url)?.[1]

console.log(`before a browser: load ${f(loadavg()[0], 1)}, the card ${card()}% busy`)
const browser = await chromium.launch(BROWSER)
try {
	for (let round = 0; round < ROUNDS; round++)
		for (const which of CASES)
			for (const path of round % 2 ? [...PATHS].reverse() : PATHS) {
				const lite = path === 'lite'
				const busy = card()
				const { page, context, errors } = await openPage(browser)
				// (the lamps' tiles as the renderer sends them: the one write of 64 by 64 tiles of eight words, kept when asked)
				if (lite)
					await page.addInitScript(() => {
						const write = GPUQueue.prototype.writeBuffer
						GPUQueue.prototype.writeBuffer = function (buffer, offset, data, from = 0, size) {
							const bytes = size ?? (data.byteLength ?? 0) - from
							if (window.__wantTiles && bytes === 64 * 64 * 8 * 4) {
								window.__wantTiles = false
								window.__tiles = new Uint32Array((data.buffer ?? data).slice((data.byteOffset ?? 0) + from, (data.byteOffset ?? 0) + from + bytes))
							}
							return write.call(this, buffer, offset, data, from, size)
						}
					})
				if (which === 'fight') {
					await page.goto(`http://localhost:${PORT}/`)
					await page
						.getByRole('button', { name: /^Melee, a random map/ })
						.first()
						.click()
					await page.getByRole('button', { name: 'Play', exact: true }).click()
					await page.waitForFunction(() => window.game && window.game.state.tick > 30, undefined, { timeout: 180_000 })
				} else await openScene(page, lite, { scene: 'Dev sandbox', port: PORT, query: which === 'stress' ? 'stress' : '' })
				const view = await page.evaluate(
					({ which, army }) => {
						const game = window.game
						const world = game.session.world
						const me = game.session.playerId
						const hall = [...game.state.entities.values()].find((entity) => entity.owner === me && /townhall|gravehold/.test(entity.def.id))
						const base = hall?.pos ?? game.camera.focus
						let at = { x: base.x, z: base.z }
						if (which === 'night') world.clock.setHour(23)
						if (which === 'fight') {
							// a hundred of each side in two blocks a little apart: they see each other and fight where they stand
							const foe = [...game.state.players.values()].find(
								(player) => player.id !== me && player.id !== 0 && player.team !== game.state.players.get(me).team
							)?.id
							const columns = Math.ceil(Math.sqrt(army))
							for (let i = 0; i < army; i++) {
								const [column, row] = [i % columns, Math.floor(i / columns)]
								world.spawn('footman', me, { x: base.x + 8 + column * 1.1, z: base.z + 6 + row * 1.1 })
								world.spawn('footman', foe, { x: base.x + 8 + column * 1.1, z: base.z + 9 + columns * 1.1 + row * 1.1 })
							}
							at = { x: base.x + 8 + columns * 0.55, z: base.z + 7.5 + columns * 1.1 }
						}
						game.camera.setPose({ x: at.x, z: at.z, distance: which === 'fight' ? 34 : 40, yaw: 0, pitch: game.camera.pose().pitch })
						const perf = game.lite ? undefined : game.debugTools?.perf
						if (perf) {
							perf.enabled = true
							perf.timePasses?.(true)
						}
						window.__frames = []
						let last = performance.now()
						const count = (now) => {
							window.__frames.push(now - last)
							last = now
							requestAnimationFrame(count)
						}
						requestAnimationFrame(count)
						return game.camera.pose()
					},
					{ which, army: ARMY }
				)
				// (a fight measured once it is joined: the first die some seconds in)
				await page.waitForTimeout(which === 'fight' ? 9000 : 6000)
				const cdp = await context.newCDPSession(page)
				await cdp.send('Profiler.enable')
				await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
				await page.evaluate(() => (window.__frames.length = 0))
				await cdp.send('Profiler.start')
				// the card's time read while the profile runs: a sample every half second
				const gpu = []
				for (let waited = 0; waited < SECONDS * 2; waited++) {
					await page.waitForTimeout(500)
					gpu.push(
						await page.evaluate(() => {
							const game = window.game
							return game.lite ? game.lite.stats().gpuMs : game.debugTools?.perf?.sample?.(game.state.entities.size)?.gpuTime
						})
					)
				}
				const { profile } = await cdp.send('Profiler.stop')
				const data = await page.evaluate(() => {
					const game = window.game
					const stats = game.lite?.stats?.()
					const perf = game.lite ? undefined : game.debugTools?.perf?.sample?.(game.state.entities.size)
					const lamps = game.lite?.lamps
					const units = game.world?.units?.stats
					return {
						frames: window.__frames.slice(),
						draws: stats?.draws ?? perf?.drawCalls,
						triangles: stats?.triangles ?? perf?.activeTriangles,
						lamps: lamps && { count: lamps.count, lit: lamps.lit, max: lamps.max, binMs: lamps.binMs, sendMs: lamps.sendMs },
						units: units && { units: units.units, dying: units.dying, skeletons: units.bodies?.skeletons, copies: units.bodies?.copies },
						entities: game.state.entities.size,
						hour: game.state.hour,
						tick: game.state.tick
					}
				})
				// the lamps per tile, and the card's time with the map's lamps out
				let tiles
				let lampsOut
				if (which === 'stress') {
					if (lite) {
						await page.evaluate(() => (window.__wantTiles = true))
						await page.waitForTimeout(200)
						tiles = await page.evaluate(() => {
							const words = window.__tiles
							if (!words) return undefined
							const counts = []
							for (let tile = 0; tile < 64 * 64; tile++) {
								let lamps = 0
								for (let word = 0; word < 8; word++) {
									let bits = words[tile * 8 + word]
									while (bits) {
										bits &= bits - 1
										lamps++
									}
								}
								counts.push(lamps)
							}
							counts.sort((a, b) => a - b)
							return {
								mean: counts.reduce((a, b) => a + b, 0) / counts.length,
								median: counts[counts.length >> 1],
								p90: counts[Math.floor(counts.length * 0.9)],
								max: counts.at(-1),
								lit: counts.filter((c) => c > 0).length / counts.length
							}
						})
					}
					await page.evaluate(() => {
						const game = window.game
						const lights = game.lite ? game.world.lights : game.lights
						window.__lampsWere = { ...(lights.lamps ?? {}) }
						lights.lamps = { ...window.__lampsWere, brightness: 0 }
					})
					await page.waitForTimeout(1500)
					const out = []
					for (let waited = 0; waited < SECONDS; waited++) {
						await page.waitForTimeout(500)
						out.push(
							await page.evaluate(() => {
								const game = window.game
								return game.lite ? game.lite.stats().gpuMs : game.debugTools?.perf?.sample?.(game.state.entities.size)?.gpuTime
							})
						)
					}
					const sorted = out.filter((value) => typeof value === 'number' && value > 0).sort((a, b) => a - b)
					lampsOut = sorted[sorted.length >> 1]
				}
				const byId = new Map(profile.nodes.map((node) => [node.id, node]))
				let busyTime = 0
				let gc = 0
				const folders = new Map()
				const self = new Map()
				const parts = { simulate: 0, draws: 0, client: 0, hud: 0, page: 0, browser: 0 }
				for (let i = 0; i < profile.samples.length; i++) {
					const frame = byId.get(profile.samples[i]).callFrame
					const fn = frame.functionName || '(anonymous)'
					if (fn === '(idle)') continue
					busyTime += profile.timeDeltas[i]
					if (fn === '(garbage collector)') gc += profile.timeDeltas[i]
					const part = fn === '(program)' || fn === '(garbage collector)' ? 'browser' : whose(frame.url)
					parts[part] += profile.timeDeltas[i]
					const folder = part === 'client' && folderOf(frame.url)
					if (folder) folders.set(folder, (folders.get(folder) ?? 0) + profile.timeDeltas[i])
					if (part === 'client') {
						const key = `${fn} ${frame.url.split('/').pop()?.split('?')[0] ?? ''}`
						self.set(key, (self.get(key) ?? 0) + profile.timeDeltas[i])
					}
				}
				const frames = data.frames.slice(2).sort((a, b) => a - b)
				const rendered = frames.length || 1
				const mean = frames.reduce((a, b) => a + b, 0) / rendered
				const per = (micros) => f(micros / 1000 / rendered)
				const cardTimes = gpu.filter((value) => typeof value === 'number' && value > 0).sort((a, b) => a - b)
				console.log(
					`${which.padEnd(8)} ${path.padEnd(8)} ${round + 1}/${ROUNDS}: fps ${f(1000 / mean, 1)} p99 ${f(frames[Math.floor(frames.length * 0.99)])} max ${f(frames.at(-1), 1)} | cpu ${per(busyTime)} (gc ${f(gc / 1000 / rendered, 3)}) | simulate ${per(parts.simulate)} draws ${per(parts.draws)} client ${per(parts.client)} hud ${per(parts.hud)} page ${per(parts.page)} browser ${per(parts.browser)} | gpu ${f(cardTimes[0])} to ${f(cardTimes.at(-1))} (median ${f(cardTimes[Math.floor(cardTimes.length / 2)])}) | ${data.draws ?? '-'} draws, ${f((data.triangles ?? NaN) / 1e6)}M triangles | ${data.entities} entities, hour ${f(data.hour, 1)}${data.lamps ? ` | lamps ${data.lamps.lit} lit of ${data.lamps.count} (${data.lamps.max} at most), binned in ${f(data.lamps.binMs, 3)} ms` : ''}${data.units ? ` | units ${JSON.stringify(data.units)}` : ''} | view ${f(view.x, 0)},${f(view.z, 0)} from ${f(view.distance, 0)} | machine ${f(loadavg()[0], 1)} card ${busy}%${errors.length ? ` | ${errors.length} errors: ${errors[0].slice(0, 160)}` : ''}`
				)
				if (which === 'stress')
					console.log(
						`   lamps: per tile mean ${f(tiles?.mean, 1)} median ${tiles?.median ?? '-'} p90 ${tiles?.p90 ?? '-'} max ${tiles?.max ?? '-'}, tiles reached ${f((tiles?.lit ?? NaN) * 100, 0)}% | the card with the map's lamps out: median ${f(lampsOut)} ms`
					)
				console.log(
					`   the client by folder: ${[...folders.entries()]
						.sort((a, b) => b[1] - a[1])
						.slice(0, 8)
						.map(([folder, micros]) => `${folder} ${(micros / 1000 / rendered).toFixed(3)}`)
						.join(' | ')}`
				)
				console.log(
					`   its functions: ${[...self.entries()]
						.sort((a, b) => b[1] - a[1])
						.slice(0, 8)
						.map(([fn, micros]) => `${fn} ${(micros / 1000 / rendered).toFixed(3)}`)
						.join(' | ')}`
				)
				await context.close()
			}
} finally {
	await browser.close()
}
console.log(`after: load ${f(loadavg()[0], 1)}, the card ${card()}% busy`)
