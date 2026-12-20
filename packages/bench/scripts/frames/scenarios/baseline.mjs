// The frame-time baseline on the user's machine (E2E-PLAN PF8): the Dev sandbox and the campaign's Moot (b2-moot), each at
// the game's zoom and zoomed all the way out, on the real card, headed, a fresh browser a run, the fog and the computer
// players off and the camera at one place. A run samples `--seconds` of frames (the page's own frame interval, PF7's
// phases through the stats, the hitches over 33 ms) and prints a row; `--runs` runs of a case give each number's median,
// its lowest and highest, and the load average over the runs. The same code ranged 8 to 12 ms between rounds on this Mac
// (the owner's IDE and antivirus keeping the load at 4 to 10), so a number alone is worth nothing: the baseline keeps the
// spread and the load, and `compareFrames` (scripts/baseline.mjs) judges a later run by them.
//
// Two dev servers up, the example's and my-game's (the Moot is a mission of the campaign):
//
//   (cd apps/example && npx vite --port 3000)   (cd apps/my-game && npx vite --port 3100)
//   node scripts/frames/run.mjs baseline --runs 7                       measures and prints
//   node scripts/frames/run.mjs baseline --runs 7 --update             and writes `frames` of baseline.json
//   node scripts/frames/run.mjs baseline --runs 5 --compare            and judges the runs against `frames` (exit 1 where slower)
//
// --cases sandbox,moot, --runs 7, --seconds 12, --warm 6, --port 3000 (example), --mygame-port 3100, --dpr 1,
// --viewport 1720x1184, --json file (every run's numbers written to it). A run with the machine busier than the
// baseline's load is said so: measure again when it is quiet, or compare with the spread in mind
import { readFileSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { arg, flag, openGame } from '../common.mjs'
import { BASELINE, compareFrames, framesOf } from '../../baseline.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const CASES = String(arg('cases', 'sandbox,moot')).split(',')
const RUNS = Number(arg('runs', 7))
const SECONDS = Number(arg('seconds', 12))
const WARM = Number(arg('warm', 6))
const DPR = Number(arg('dpr', 1))
const [WIDTH, HEIGHT] = String(arg('viewport', '1720x1184')).split('x').map(Number)
const PORTS = { sandbox: arg('port', '3000'), moot: arg('mygame-port', '3100') }
const MISSION = 'b2-moot'

/** The Moot opened from the campaign's menu, its intro skipped (as `shadowFar.mjs` opens a mission) */
async function openMoot(page, port) {
	const campaign = JSON.parse(readFileSync(resolve(here, '../../../../../apps/my-game/src/campaign.json'), 'utf8'))
	const ids = campaign.missions.map((mission) => mission.id)
	await page.goto(`http://localhost:${port}/`)
	await page.evaluate(
		({ campaign, at, before }) => {
			const done = Object.fromEntries(before.map((mission) => [mission, { seconds: 600, best: 600, finished: Date.now() }]))
			const progress = { format: 1, campaign, at, difficulty: 'warden', done, heroes: [], data: {} }
			for (const prefix of ['v12', 'my-game', 'warden']) localStorage.setItem(`${prefix}:campaign:${campaign}`, JSON.stringify(progress))
		},
		{ campaign: campaign.id, at: MISSION, before: ids.slice(0, ids.indexOf(MISSION)) }
	)
	await page.goto(`http://localhost:${port}/?warden`)
	await page.waitForTimeout(4000)
	const chapter = campaign.chapters.find((each) => each.missions.includes(MISSION))
	if (chapter) await page.getByRole('tab', { name: chapter.name }).dispatchEvent('click')
	await page.waitForTimeout(300)
	await page.locator(`[data-mission="${MISSION}"]`).dispatchEvent('click')
	await page.getByText('Play', { exact: true }).first().dispatchEvent('click')
	await page.waitForTimeout(1500)
	await page.getByText('Begin', { exact: true }).first().dispatchEvent('click')
	for (let tries = 0; tries < 40; tries++) {
		await page.waitForTimeout(2000)
		const shown = await page
			.getByRole('button', { name: /The debug panel/ })
			.isVisible()
			.catch(() => false)
		if (shown) break
		await page.keyboard.press('Escape')
	}
	await page.waitForFunction(() => window.game?.state?.tick > 0, undefined, { timeout: 120_000 })
}

/** What is read in the page over `seconds`: the frame interval, and each second the stats' sample */
async function sampled({ seconds, distance }) {
	const game = window.game
	// the camera held where the case says (a mission eases its own in, and a hand on the owner's mouse over the window
	// would zoom it): the wheel is stopped while sampling, and the distance read at the end tells a run that moved
	const stop = (event) => event.stopImmediatePropagation()
	window.addEventListener('wheel', stop, true)
	// (`distance` 0: the game's own, as it stands after the warm-up: the Moot's view is held at 5.5 by the mission)
	const pinned = distance > 0
	distance ||= game.camera.distance
	game.camera.distance = game.camera.targetDistance = distance
	await new Promise((done) => setTimeout(done, 500))
	const { perf } = game.debugTools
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
		rows.push(perf.sample(game.state.entities.size))
	}
	going = false
	window.removeEventListener('wheel', stop, true)
	const mean = (of) => {
		const values = rows.map(of).filter((value) => typeof value === 'number' && !Number.isNaN(value))
		return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined
	}
	const sorted = [...frames].sort((a, b) => a - b)
	const phases = {}
	for (const row of rows) for (const phase of row.phases ?? []) if (!phase.of) phases[phase.name] = (phases[phase.name] ?? 0) + phase.ms / rows.length
	return {
		engine: game.scene.getEngine().isWebGPU ? 'webgpu' : 'webgl',
		frame: frames.reduce((a, b) => a + b, 0) / (frames.length || 1),
		p95: sorted[Math.floor(sorted.length * 0.95)],
		hitches: frames.filter((interval) => interval > 33).length,
		frameCount: frames.length,
		cpu: mean((row) => row.cpuTime),
		gpu: mean((row) => row.gpuTime),
		draws: mean((row) => row.drawCalls),
		distance: game.camera.distance,
		moved: pinned && Math.abs(game.camera.distance - distance) > 0.01,
		phases
	}
}

/** One run of a case on a fresh browser: at the game's zoom, then all the way out */
async function run(name) {
	const loadBefore = loadavg()[0]
	const browser = await chromium.launch({
		headless: false,
		args: ['--use-angle=metal', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--disable-frame-rate-limit', '--disable-gpu-vsync']
	})
	try {
		const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DPR })
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error('page error:', error.message))
		if (name === 'moot') await openMoot(page, PORTS.moot)
		else await openGame(page, { port: PORTS.sandbox, scene: 'Dev sandbox' })
		await page.evaluate(
			(at) => {
				const { toggles, perf } = window.game.debugTools
				for (const id of ['fog', 'ai']) toggles.find((toggle) => toggle.id === id)?.set(false)
				if (at) window.game.camera.lookAt({ x: at[0], z: at[1] }, false)
				perf.enabled = true
			},
			name === 'moot' ? [112, 112] : undefined
		)
		await page.mouse.move(WIDTH / 2, HEIGHT / 2)
		await page.waitForTimeout(WARM * 1000)
		const usual = await page.evaluate(sampled, { seconds: SECONDS, distance: name === 'moot' ? 0 : 32 })
		await page.mouse.wheel(0, 4000)
		await page.waitForTimeout(WARM * 1000)
		const out = await page.evaluate(sampled, { seconds: SECONDS, distance: 48 })
		return { usual, out, load: Math.max(loadBefore, loadavg()[0]), loadBefore, loadAfter: loadavg()[0] }
	} finally {
		await browser.close()
	}
}

const f = (value, digits = 2) => (typeof value === 'number' ? value.toFixed(digits) : '-')
const runs = {}
for (const name of CASES) {
	runs[name] = []
	for (let index = 0; index < RUNS; index++) {
		let row = await run(name)
		// a run whose camera moved by itself is taken again, twice at most
		for (let again = 0; again < 2 && (row.usual.moved || row.out.moved); again++) {
			console.warn(`${name} ${index + 1}/${RUNS}: the camera moved in the run, taken again`)
			row = await run(name)
		}
		runs[name].push(row)
		for (const zoom of ['usual', 'out'])
			console.log(
				`${name} ${zoom} ${index + 1}/${RUNS}: ${row[zoom].engine} frame ${f(row[zoom].frame)} p95 ${f(row[zoom].p95)} >33ms ${row[zoom].hitches}/${row[zoom].frameCount} cpu ${f(row[zoom].cpu)} gpu ${f(row[zoom].gpu)} draws ${f(row[zoom].draws, 0)} camera ${f(row[zoom].distance, 1)} load ${f(row.loadBefore, 1)}->${f(row.loadAfter, 1)}`
			)
	}
}
const frames = framesOf(runs, { seconds: SECONDS, dpr: DPR, viewport: `${WIDTH}x${HEIGHT}` })
console.log('\nmedian [lowest, highest] of the runs')
for (const [key, entry] of Object.entries(frames.cases))
	console.log(
		`${key}: ` +
			Object.entries(entry.metrics)
				.map(([metric, m]) => `${metric} ${f(m.median)} [${f(m.min)}, ${f(m.max)}]`)
				.join(', ') +
			`, load ${f(entry.load.min, 1)}-${f(entry.load.max, 1)}`
	)
if (arg('json', undefined)) writeFileSync(arg('json'), JSON.stringify({ runs, frames }, null, 2))
if (flag('update')) {
	const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
	baseline.frames = { ...frames, measured: { ...frames.measured, date: new Date().toISOString().slice(0, 10) } }
	writeFileSync(BASELINE, `${JSON.stringify(baseline, null, '\t')}\n`)
	console.log(`${BASELINE}: frames written (${Object.keys(frames.cases).length} cases of ${RUNS} runs)`)
}
if (flag('compare')) {
	const { lines, failed } = compareFrames(JSON.parse(readFileSync(BASELINE, 'utf8')).frames, frames)
	console.log(`\nFRAMES BASELINE\n${lines.join('\n')}`)
	if (failed) process.exitCode = 1
}
