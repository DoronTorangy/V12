// The waterfalls (E2E-PLAN WT2), on the real card: the Bay with a piece of its land made over into a plateau, a river
// spilling over its cliff and another running down a ramp off it, into a lake below; played as the editor's Play plays
// it, and a spring put down by hand off the cliff's edge. Frames of each a quarter of a second apart, for a gif of each, and one of each with the falls off. Run from
// packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs waterfalls --port 14500 --out ../../docs/screenshots/wt2
//
// --webgl (the GLSL path; WebGPU's WGSL where left out), --dpr 1, --viewport 1280x800, --frames 12, --every 250 (ms),
// --falls '{"mist":1}' (laid over the map's), --places '[{"name":"cliff","x":68.5,"z":137,"distance":16,"pitch":0.6}]', --headed; --measure (no pictures: the frame, CPU and GPU ms at the cliff's
// fall with the falls off and on by turns, --rounds 3 of --seconds 6 each, headed for the real card's numbers)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'

const PORT = arg('port', '3000')
const OUT = resolve(arg('out', 'waterfalls-out'))
const DPR = Number(arg('dpr', 1))
const FRAMES = Number(arg('frames', 12))
const EVERY = Number(arg('every', 250))
const WEBGL = flag('webgl')
const FALLS = arg('falls', '{}')
const MEASURE = flag('measure')
const ROUNDS = Number(arg('rounds', 3))
const SECONDS = Number(arg('seconds', 6))
const [WIDTH, HEIGHT] = String(arg('viewport', '1280x800')).split('x').map(Number)
warnIfBusy()
mkdirSync(OUT, { recursive: true })

// x 56..112, z 110..166 of the Bay made over (south of its middle, no one's start in it): a plateau a level up north of
// z 136 with two rivers running south off it toward the camera, the west one over its cliff, the east one down a ramp,
// into a lake at the foot; nothing standing there
const change = `(map) => {
	const X0 = 56, X1 = 112, Z0 = 110, Z1 = 166, EDGE = 136
	const vx = map.width + 1
	for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) map.ground[z * vx + x] = 0.4 + 0.15 * Math.sin(x * 0.7) * Math.cos(z * 0.5)
	for (let z = Z0; z < Z1; z++)
		for (let x = X0; x < X1; x++) {
			const c = z * map.width + x
			map.levels[c] = z < EDGE ? 1 : 0
			map.ramps[c] = z >= EDGE - 3 && z < EDGE + 3 && x >= 88 && x < 101 ? 1 : 0
			const river = ((x >= 66 && x < 71) || (x >= 92 && x < 97)) && z >= Z0 + 2
			const lake = z >= EDGE + 3 && Math.hypot((x - 82) / 24, (z - 152) / 12) < 1
			map.water[c] = river || lake ? 2 : 0
		}
	const inside = (at) => at.x >= X0 - 2 && at.x <= X1 + 2 && at.z >= Z0 - 2 && at.z <= Z1 + 2
	map.objects = map.objects.filter((object) => !inside(object))
	map.camps = map.camps.filter((camp) => !inside(camp))
	if (map.doodads) map.doodads = map.doodads.filter((doodad) => !inside(doodad))
	const water = map.environment?.water ?? {}
	// and one put down by hand, off the cliff's edge where no river is: a spring
	const waterfalls = [{ id: 1, name: 'spring', x: 80.5, z: 136, facing: 0, width: 1.5 }]
	map.environment = { ...map.environment, waterfalls, water: { ...water, falls: { ...water.falls, ...${FALLS} } } }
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
	if (message.type() === 'error' || /waterfall|shader|WGSL|exceeds/i.test(message.text())) console.log('console:', message.text().slice(0, 400))
})
if (WEBGL) await context.addInitScript(() => localStorage.setItem('v12:renderer', 'webgl'))
await openGame(page, { port: PORT, map: 'bay', change })
await page.evaluate(() => {
	for (const id of ['fog', 'ai']) window.game.debugTools.toggles.find((toggle) => toggle.id === id)?.set(false)
})
await page.waitForTimeout(3000)
const state = await page.evaluate(() => ({
	falls: window.game.waterfalls.list.map((fall) => ({ ...fall, top: +fall.top.toFixed(2), bottom: +fall.bottom.toFixed(2) })),
	engine: window.game.scene.getEngine().name ?? window.game.scene.getEngine().constructor.name,
	effects: window.game.fx.list().length,
	meshes: ['waterfalls', 'waterfall foam'].map((name) => {
		const mesh = window.game.scene.getMeshByName(name)
		return mesh && { name, enabled: mesh.isEnabled(), vertices: mesh.getTotalVertices(), ready: mesh.material?.isReady(mesh) }
	})
}))
console.log(
	'engine:',
	state.engine,
	'falls:',
	JSON.stringify(state.falls),
	'meshes:',
	JSON.stringify(state.meshes),
	'effects playing:',
	state.effects
)

const places = arg('places')
	? JSON.parse(arg('places'))
	: [
			// the west river over the cliff, looked at from over the lake below it (the view turned round, to the north)
			{ name: 'cliff', x: 68.5, z: 136.5, distance: 15, yaw: Math.PI, pitch: 0.5 },
			// the spring put down by hand, beside it
			{ name: 'placed', x: 77, z: 136.5, distance: 15, yaw: Math.PI, pitch: 0.5 },
			// the east river down the ramp
			{ name: 'ramp', x: 94.5, z: 136.5, distance: 17, yaw: Math.PI, pitch: 0.55 }
		]
// (looking into how the falls are drawn: the water's meshes hidden, the falls alone over the ground)
if (flag('nowater'))
	await page.evaluate(() => {
		for (const mesh of window.game.scene.meshes) if (mesh.material?.name === 'water') mesh.setEnabled(false)
	})
const setFalls = (on) =>
	page.evaluate((on) => {
		const environment = window.game.world.environment.current
		const water = environment.water ?? {}
		window.game.world.terrainView.setWater({ ...water, falls: { ...water.falls, on } })
	}, on)
if (MEASURE) {
	// what the falls cost where they fill the view: the cliff's, off and on by turns, `--rounds` times
	await page.evaluate((place) => ((window.game.camera.held = true), window.game.camera.setPose(place)), places[0])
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
			return {
				frame: mean(frames),
				cpu: mean(rows.map((row) => row.cpuTime)),
				gpu: mean(rows.map((row) => row.gpuTime)),
				draws: mean(rows.map((row) => row.drawCalls))
			}
		}, seconds)
	const results = { off: [], on: [] }
	for (let round = 0; round < ROUNDS; round++) {
		for (const on of [false, true]) {
			await setFalls(on)
			await page.waitForTimeout(2000)
			results[on ? 'on' : 'off'].push(await sample(SECONDS))
		}
	}
	const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
	for (const key of ['off', 'on'])
		console.log(
			`falls ${key}: frame ${median(results[key].map((r) => r.frame)).toFixed(2)} ms, cpu ${median(results[key].map((r) => r.cpu)).toFixed(2)}, gpu ${median(results[key].map((r) => r.gpu)).toFixed(2)}, draws ${median(results[key].map((r) => r.draws)).toFixed(0)} (median of ${ROUNDS})`
		)
	await browser.close()
	warnIfBusy('ending')
	process.exit(0)
}
for (const place of places) {
	// held, as a cinematic holds it: the view does not swing back to the north
	await page.evaluate((place) => ((window.game.camera.held = true), window.game.camera.setPose(place)), place)
	await setFalls(false)
	await page.waitForTimeout(1500)
	await page.screenshot({ path: `${OUT}/${place.name}-off.jpg`, type: 'jpeg', quality: 85 })
	await setFalls(true)
	await page.waitForTimeout(1500)
	for (let i = 0; i < FRAMES; i++) {
		await page.screenshot({ path: `${OUT}/${place.name}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 85 })
		await page.waitForTimeout(EVERY)
	}
	console.log(`${OUT}/${place.name}-*.jpg`)
}
await browser.close()
warnIfBusy('ending')
