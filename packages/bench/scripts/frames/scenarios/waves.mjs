// The water's waves (E2E-PLAN WT1), on the real card: the Bay (a sea round an island) with a river carved into its
// south shore, played as the editor's Play plays it; frames of a sea shore and of the river a quarter of a second apart,
// for a gif of each, and one of each place with the waves off. Run from packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs waves --port 13900 --out ../../docs/screenshots/wt1
//
// --webgl (the GLSL path; WebGPU's WGSL where left out), --dpr 1, --viewport 1280x800, --frames 12, --every 250 (ms),
// --waves '{"strength":0.8}' (laid over the map's), --headed; --measure (no pictures: the frame, CPU and GPU ms at the
// shore with the waves off and on by turns, --rounds 3 of --seconds 6 each, headed for the real card's numbers)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'

const PORT = arg('port', '3000')
const OUT = resolve(arg('out', 'waves-out'))
const DPR = Number(arg('dpr', 1))
const FRAMES = Number(arg('frames', 12))
const EVERY = Number(arg('every', 250))
const WEBGL = flag('webgl')
const WAVES = arg('waves', '{}')
const MEASURE = flag('measure')
const ROUNDS = Number(arg('rounds', 3))
const SECONDS = Number(arg('seconds', 6))
const [WIDTH, HEIGHT] = String(arg('viewport', '1280x800')).split('x').map(Number)
warnIfBusy()
mkdirSync(OUT, { recursive: true })

// a river carved into the land south of the sea, running into it (`MapPath.profile` with water)
const change = `(map) => {
	map.paths.push({ id: 900001, name: 'wt1-river', width: 4, points: [{ x: 60, z: 168 }, { x: 74, z: 160 }, { x: 84, z: 156 }, { x: 94, z: 147 }], profile: { width: 4, depth: 1.2, water: true, banks: 2 } })
	map.environment = { ...map.environment, water: { ...map.environment?.water, waves: ${WAVES} } }
}`

const browser = await chromium.launch({
	headless: !flag('headed'),
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-unsafe-webgpu',
		'--enable-features=Vulkan,WebGPU',
		...(MEASURE ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])
	]
})
const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DPR })
const page = await context.newPage()
page.on('pageerror', (error) => console.error('page error:', error.message))
page.on('console', (message) => {
	if (message.type() === 'error' || /WATERWAVES|waterWave|shader|WGSL/i.test(message.text())) console.log('console:', message.text().slice(0, 400))
})
if (WEBGL) await context.addInitScript(() => localStorage.setItem('v12:renderer', 'webgl'))
await openGame(page, { port: PORT, map: 'bay', change })
await page.evaluate(() => {
	for (const id of ['fog', 'ai']) window.game.debugTools.toggles.find((toggle) => toggle.id === id)?.set(false)
})
await page.waitForTimeout(3000)
const state = await page.evaluate(() => {
	const view = window.game.world.terrainView
	return {
		drawn: view.wavesDrawn,
		field: !!view.shoreField,
		engine: window.game.scene.getEngine().name ?? window.game.scene.getEngine().constructor.name
	}
})
console.log('waves drawn:', state.drawn, 'field:', state.field, 'engine:', state.engine)

const places = [
	// the sea's west shore, looked at from the land: the waves come in towards the camera's side
	{ name: 'shore', x: 52, z: 100, distance: 26, yaw: Math.PI / 2, pitch: 0.75 },
	// the river where it runs into the sea
	{ name: 'river', x: 80, z: 158, distance: 22, yaw: 0, pitch: 0.85 }
]
const setWaves = (on) =>
	page.evaluate((on) => {
		const environment = window.game.world.environment.current
		const water = environment.water ?? {}
		window.game.world.terrainView.setWater({ ...water, waves: { ...water.waves, on } })
	}, on)
if (MEASURE) {
	// what the waves cost where they fill the view: the shore, the waves off and on by turns, `--rounds` times
	await page.evaluate((place) => window.game.camera.setPose(place), places[0])
	await page.evaluate(() => (window.game.debugTools.perf.enabled = true))
	const sample = (seconds) =>
		page.evaluate(async (seconds) => {
			const { perf } = window.game.debugTools
			const frames = []
			let last = performance.now()
			let going = true
			const tick = (now) => {
				frames.push(now - last)
				last = now
				if (going) requestAnimationFrame(tick)
			}
			requestAnimationFrame(tick)
			const rows = []
			for (let i = 0; i < seconds; i++) {
				await new Promise((done) => setTimeout(done, 1000))
				rows.push(perf.sample(window.game.state.entities.size))
			}
			going = false
			const mean = (values) => values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).reduce((a, b, _, all) => a + b / all.length, 0)
			return { frame: mean(frames), cpu: mean(rows.map((row) => row.cpuTime)), gpu: mean(rows.map((row) => row.gpuTime)) }
		}, seconds)
	const results = { off: [], on: [] }
	for (let round = 0; round < ROUNDS; round++) {
		for (const on of [false, true]) {
			await setWaves(on)
			await page.waitForTimeout(2000)
			results[on ? 'on' : 'off'].push(await sample(SECONDS))
		}
	}
	const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
	for (const key of ['off', 'on'])
		console.log(
			`waves ${key}: frame ${median(results[key].map((r) => r.frame)).toFixed(2)} ms, cpu ${median(results[key].map((r) => r.cpu)).toFixed(2)}, gpu ${median(results[key].map((r) => r.gpu)).toFixed(2)} (median of ${ROUNDS})`
		)
	await browser.close()
	warnIfBusy('ending')
	process.exit(0)
}
for (const place of places) {
	await page.evaluate((place) => window.game.camera.setPose(place), place)
	await setWaves(false)
	await page.waitForTimeout(1500)
	await page.screenshot({ path: `${OUT}/${place.name}-off.jpg`, type: 'jpeg', quality: 85 })
	await setWaves(true)
	await page.waitForTimeout(1500)
	for (let i = 0; i < FRAMES; i++) {
		await page.screenshot({ path: `${OUT}/${place.name}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 85 })
		await page.waitForTimeout(EVERY)
	}
	console.log(`${OUT}/${place.name}-*.jpg`)
}
await browser.close()
warnIfBusy('ending')
