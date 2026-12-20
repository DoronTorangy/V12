/**
 * Measures the fight of `bench.html` in a real browser, with the graphics card (S54): frames, where the frame's time
 * goes (the simulation, the client, the drawing, the GPU), memory and long tasks, with the simulation in the page's
 * thread and in a worker. It starts a dev server of its own.
 *
 *     node scripts/benchPage.mjs                 both ways, 300, 600 and 1000 footmen a side, three rounds, the medians
 *     node scripts/benchPage.mjs --n 400 --only main --seconds 20 --rounds 1 --quality high --json out.json
 *     node scripts/benchPage.mjs --scenario battle --n 150 --only main --quality low,medium,high
 *     node scripts/benchPage.mjs --scenario battle --n 300 --only main --warm 30 --pose 56,80,40   (the red outposts)
 *
 * `--scenario battle` measures the battle of effects plan H1 instead of the fight that does not die: `n` units a side
 * dying and topped up, outposts falling and put back, farms going up (`battleStart`), with the live particles, the
 * particle systems and the deaths a second besides. `--quality` takes a list: each preset is measured in turn.
 *
 * `--quality` is how much is asked of the graphics card (low when left out: with thousands of units drawn it is the
 * card that sets the frame rate otherwise, and the simulation's thread is what is being measured). The two ways are
 * run one after the other for each size, in rounds, and the middle of the rounds is what is said: other things the
 * machine does (another browser on the same card) move a single run a lot
 */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { arg, launchBrowser, median } from './benchShared.mjs'

const PORT = Number(arg('port', 3219))
const SECONDS = Number(arg('seconds', 12))
const WARM = Number(arg('warm', 6))
const sizes = String(arg('n', '300,600,1000')).split(',').map(Number)
const ROUNDS = Number(arg('rounds', 3))
const QUALITIES = String(arg('quality', 'low')).split(',')
const SCENARIO = arg('scenario', '')
const only = arg('only', '')
// where the camera looks while it measures, `x,z,distance` (the battle's outposts burning and coming down): where the
// game puts it when left out
const POSE = arg('pose', '')
// a third of the ground in bushes: tall grass drawn, and hidden in (features-plan G)
const BUSHES = process.argv.includes('--bushes')
const modes = ['main', 'worker'].filter((mode) => !only || mode === only)

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((resolve, reject) => {
	server.stdout.on('data', (data) => String(data).includes('Local') && resolve())
	server.on('exit', () => reject(new Error('the dev server did not start')))
})

// (WebGPU, with its timestamp queries: the time the GPU takes)
const browser = await launchBrowser()
const results = []
try {
	for (let turn = 0; turn < ROUNDS; turn++)
		for (const n of sizes)
			for (const QUALITY of QUALITIES) {
				for (const mode of modes) {
					const page = await browser.newPage({ viewport: { width: 1400, height: 860 } })
					page.on('pageerror', (error) => console.error('page error:', error.message))
					await page.goto(
						`http://localhost:${PORT}/bench.html?n=${n}&quality=${QUALITY}${mode === 'worker' ? '&worker=1' : ''}${BUSHES ? '&bushes=1' : ''}${SCENARIO ? `&scenario=${SCENARIO}` : ''}`
					)
					await page.waitForFunction(() => window.game && window.game.state.tick > 30, undefined, { timeout: 120_000 })
					await page.evaluate(() => (window.game.debugTools.perf.enabled = true))
					if (POSE) {
						const [x, z, distance] = POSE.split(',').map(Number)
						await page.evaluate(([x, z, distance]) => window.game.camera.setPose({ ...window.game.camera.pose(), x, z, distance }), [x, z, distance])
					}
					await page.waitForTimeout(WARM * 1000)
					const cdp = await page.context().newCDPSession(page)
					const result = await page.evaluate(async (seconds) => {
						const game = window.game
						const frames = []
						const samples = []
						let longTasks = 0
						let longest = 0
						const observer = new PerformanceObserver((list) => {
							for (const entry of list.getEntries()) {
								longTasks++
								longest = Math.max(longest, entry.duration)
							}
						})
						observer.observe({ entryTypes: ['longtask'] })
						// what dies, where the world is in the page's thread
						let deaths = 0
						const stopDeaths = game.session.world?.events.on('entityDied', () => void deaths++)
						const tick0 = game.state.tick
						const start = performance.now()
						let last = start
						await new Promise((done) => {
							const sampler = setInterval(() => {
								const sample = game.debugTools.perf.sample(game.state.entities.size)
								// the particles in the air, of every system in the scene: the looks' sparks, smoke, weather
								const systems = game.scene.particleSystems
								const particles = systems.reduce((sum, system) => sum + (system.getActiveCount?.() ?? 0), 0)
								if (sample) samples.push({ ...sample, worker: game.session.timing?.(), particles, systems: systems.length })
							}, 1000)
							const frame = (now) => {
								frames.push(now - last)
								last = now
								if (now - start < seconds * 1000) requestAnimationFrame(frame)
								else {
									clearInterval(sampler)
									done()
								}
							}
							requestAnimationFrame(frame)
						})
						observer.disconnect()
						stopDeaths?.()
						const took = (performance.now() - start) / 1000
						frames.sort((a, b) => a - b)
						const at = (part) => frames[Math.min(Math.floor(frames.length * part), frames.length - 1)]
						const mean = (list) => list.reduce((sum, value) => sum + value, 0) / (list.length || 1)
						const of = (key) => mean(samples.map((sample) => sample[key] ?? 0))
						const worker = samples.map((sample) => sample.worker).filter(Boolean)
						return {
							gpu: samples[0]?.gpu,
							renderer: samples[0]?.renderer,
							entities: samples[0]?.entities,
							fps: frames.length / took,
							frame: { mean: mean(frames), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: frames[frames.length - 1] },
							late: {
								over20: frames.filter((ms) => ms > 20).length,
								over33: frames.filter((ms) => ms > 33.4).length,
								over50: frames.filter((ms) => ms > 50).length
							},
							longTasks: { count: longTasks, longest },
							ticksPerSecond: (game.state.tick - tick0) / took,
							deaths: game.session.world ? deaths / took : undefined,
							particles: of('particles'),
							particlesMax: Math.max(...samples.map((sample) => sample.particles ?? 0)),
							systems: of('systems'),
							// how far behind the newest tick the screen is shown: a tick at most in the page's thread, the buffer of a worker's seat
							behind: ((game.session.delay ?? 1) / game.session.tickRate) * 1000,
							cpu: of('cpuTime'),
							simulation: of('simulationTime'),
							client: of('clientTime'),
							scene: of('sceneTime'),
							render: of('renderTime'),
							shadows: of('shadowsTime'),
							animations: of('animationsTime'),
							gpuTime: of('gpuTime'),
							drawCalls: of('drawCalls'),
							triangles: of('activeTriangles') / 1e6,
							heap: { mean: of('heapUsed'), max: Math.max(...samples.map((sample) => sample.heapUsed ?? 0)) },
							worker: worker.length
								? {
										tick: mean(worker.map((each) => each.tick)),
										tickMax: Math.max(...worker.map((each) => each.tickMax)),
										send: mean(worker.map((each) => each.send)),
										receive: mean(worker.map((each) => each.receive))
									}
								: undefined
						}
					}, SECONDS)
					// the memory outside the JS heap (pixels, vertices, WebAssembly): after a collection
					await cdp.send('HeapProfiler.enable')
					await cdp.send('HeapProfiler.collectGarbage')
					result.arrayBuffers = (await cdp.send('Runtime.getHeapUsage')).backingStorageSize / 1e6
					results.push({ n, mode, quality: QUALITY, round: turn, ...result })
					const round = (value, digits = 1) => (value === undefined ? '-' : Number(value).toFixed(digits))
					console.log(
						`${String(n).padStart(4)} a side, ${mode.padEnd(6)} ${QUALITY.padEnd(6)} [${result.renderer}]: ${round(result.fps)} fps, frame ${round(result.frame.mean)} ms (p95 ${round(result.frame.p95)}, p99 ${round(result.frame.p99)}, max ${round(result.frame.max)}), ` +
							`late >20ms ${result.late.over20} >33ms ${result.late.over33} >50ms ${result.late.over50}, long tasks ${result.longTasks.count} (longest ${round(result.longTasks.longest, 0)} ms), ` +
							`cpu ${round(result.cpu)} = simulation ${round(result.simulation)} + client ${round(result.client)} + scene ${round(result.scene)} ms, gpu ${round(result.gpuTime)} ms, ` +
							`${round(result.ticksPerSecond)} ticks/s, ${SCENARIO ? `${round(result.deaths)} deaths/s, particles ${round(result.particles, 0)} (max ${result.particlesMax}) in ${round(result.systems, 0)} systems, ` : ''}heap ${round(result.heap.mean, 0)} MB (max ${round(result.heap.max, 0)})` +
							(result.worker
								? `, in the worker: tick ${round(result.worker.tick, 2)} ms (max ${round(result.worker.tickMax)}), send ${round(result.worker.send, 2)} ms, taken in by the page in ${round(result.worker.receive, 2)} ms`
								: '')
					)
					await page.close()
				}
			}
} finally {
	await browser.close()
	server.kill()
}
const pick = (object, path) => path.split('.').reduce((at, key) => at?.[key], object)
const COLUMNS = [
	['fps', 'fps', 1],
	['frame ms', 'frame.mean', 1],
	['p95', 'frame.p95', 1],
	['p99', 'frame.p99', 1],
	['max', 'frame.max', 1],
	['>33ms', 'late.over33', 0],
	['long tasks', 'longTasks.count', 0],
	['cpu ms', 'cpu', 1],
	['simulation', 'simulation', 1],
	['client', 'client', 1],
	['scene', 'scene', 1],
	['gpu ms', 'gpuTime', 2],
	['ticks/s', 'ticksPerSecond', 1],
	['deaths/s', 'deaths', 1],
	['particles', 'particles', 0],
	['particles max', 'particlesMax', 0],
	['particle systems', 'systems', 0],
	['shown behind ms', 'behind', 0],
	['heap MB', 'heap.mean', 0],
	['heap max', 'heap.max', 0],
	['array buffers MB', 'arrayBuffers', 0],
	['draw calls', 'drawCalls', 0],
	['triangles M', 'triangles', 1],
	['worker tick', 'worker.tick', 1],
	['tick max', 'worker.tickMax', 1],
	['send', 'worker.send', 2],
	['taken in', 'worker.receive', 2]
]
const summary = []
for (const n of sizes)
	for (const quality of QUALITIES)
		for (const mode of modes) {
			const runs = results.filter((result) => result.n === n && result.mode === mode && result.quality === quality)
			summary.push({ n, mode, quality, ...Object.fromEntries(COLUMNS.map(([name, path]) => [name, median(runs.map((run) => pick(run, path)))])) })
		}
console.log(`\nThe middle of ${ROUNDS} rounds, ${SECONDS} s each, ${SCENARIO || 'the fight'}, ${results[0]?.renderer} on ${results[0]?.gpu}:`)
console.log(['a side', 'thread', 'quality', ...COLUMNS.map(([name]) => name)].join(' | '))
for (const row of summary)
	console.log(
		[row.n, row.mode, row.quality, ...COLUMNS.map(([name, , digits]) => (row[name] === undefined ? '-' : Number(row[name]).toFixed(digits)))].join(
			' | '
		)
	)
const out = arg('json', '')
if (out)
	writeFileSync(out, JSON.stringify({ rounds: ROUNDS, seconds: SECONDS, qualities: QUALITIES, scenario: SCENARIO, summary, results }, null, '\t'))
