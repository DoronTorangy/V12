// The simulation's ticks on the page's thread (frames-plan.md F1): a histogram, the longest, the frames they broke,
// and what the computer player's thinks cost. Run from packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs ticks --seconds 90 --fog off
//
// --seconds 90, --fog off|on, --scene, --map (see ../common.mjs), --port 3000
import { chromium } from '@playwright/test'
import { arg, openGame, warnIfBusy } from '../common.mjs'
const SECONDS = Number(arg('seconds', 90))
const PORT = arg('port', '3000')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
warnIfBusy()
const FOG = arg('fog', 'off')
const browser = await chromium.launch({
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU']
})
const context = await browser.newContext({ viewport: { width: 1720, height: 1184 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.on('console', (m) => m.type() === 'warning' && /\[ai\]/.test(m.text()) && console.log('console:', m.text().slice(0, 200)))
await openGame(page, { port: PORT, scene: SCENE, map: MAP, ticks: 0 })
if (FOG === 'off') await page.evaluate(() => window.game.debugTools.toggles.find((t) => t.id === 'fog').set(false))
await page.waitForTimeout(5000)
const result = await page.evaluate(async (seconds) => {
	const game = window.game
	const world = game.session.world
	const step = world.step.bind(world)
	const ticks = []
	world.step = () => {
		const t0 = performance.now()
		step()
		ticks.push(performance.now() - t0)
	}
	// the client's own work after the ticks of a frame (apply + sync), timed by the perf counters
	game.debugTools.perf.enabled = true
	const frames = []
	let last = performance.now()
	let on = true
	const tick = (now) => {
		frames.push(now - last)
		last = now
		if (on) requestAnimationFrame(tick)
	}
	requestAnimationFrame(tick)
	await new Promise((done) => setTimeout(done, seconds * 1000))
	on = false
	world.step = step
	const sorted = ticks.slice().sort((a, b) => a - b)
	const at = (p) => sorted[Math.min(Math.floor(sorted.length * p), sorted.length - 1)]
	const bins = { '<2': 0, '2-4': 0, '4-8': 0, '8-16': 0, '16-33': 0, '>33': 0 }
	for (const t of ticks) bins[t < 2 ? '<2' : t < 4 ? '2-4' : t < 8 ? '4-8' : t < 16 ? '8-16' : t < 33 ? '16-33' : '>33']++
	const computers = []
	try {
		for (const id of world.computers.list()) computers.push({ id, thinks: world.computers.get(id)?.timing() })
	} catch {}
	const fsorted = frames.slice().sort((a, b) => a - b)
	return {
		ticks: ticks.length,
		p50: at(0.5),
		p90: at(0.9),
		p99: at(0.99),
		max: sorted[sorted.length - 1],
		bins,
		frames: frames.length,
		framesOver20: frames.filter((f) => f > 20).length,
		framesOver33: frames.filter((f) => f > 33.4).length,
		frameP99: fsorted[Math.floor(fsorted.length * 0.99)],
		sim: game.debugTools.perf.simulation.lastSecAverage,
		computers
	}
}, SECONDS)
console.log(JSON.stringify(result, null, 1))
await browser.close()
warnIfBusy('ending')
