// The three scenes the migration to the renderer of our own on Babylon Lite was judged by,
// measured the same way before and after: the Oathbound (apps/examples, ?showcase-paladin), the Hill Moot (apps/my-game, b2-moot) and the
// Dev sandbox (apps/example). On the real card, headed, at the owner's display (1512x982 at a pixel ratio of 2), the
// high preset at render scale 1, a fresh browser a run.
//
// Each scene has its phases (a camera held, a pan, an army). Each phase is sampled in two modes: `vsync` (what the owner
// sees: the frame's interval, its 95th and 99th, the frames missed (over 12.5 ms, a frame and a half at 120 Hz) and those over 20 ms, the CPU's split) and `uncapped` (the
// card's milliseconds by pass: under vsync the Apple card clocks down and its milliseconds compare with nothing).
//
// Three dev servers up:
//   (cd apps/examples && npx vite --port 5173)  (cd apps/my-game && npx vite --port 3100)  (cd apps/example && npx vite --port 3000)
//   node scripts/frames/run.mjs migration --rounds 3 --update        measures and writes baseline-migration.json
//   node scripts/frames/run.mjs migration --rounds 3 --compare       measures and prints each number beside the kept one
//
// --scenes oathbound,moot,sandbox  --modes vsync,uncapped  --rounds 3  --seconds 8  --warm 6  --json file
// --label lite (what the measured numbers are kept as: `lite` when left out; `babylon`, the kept numbers of the client
//   on Babylon.js before it went, are history: --compare reads `--against babylon` when left out)
// The machine's load is kept with each run: a run on a busy machine is said so and is to be taken again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const KEPT = resolve(here, '../../../baseline-migration.json')
const SCENES = String(arg('scenes', 'oathbound,moot,sandbox')).split(',')
const MODES = String(arg('modes', 'vsync,uncapped')).split(',')
const ROUNDS = Number(arg('rounds', 3))
const SECONDS = Number(arg('seconds', 8))
const WARM = Number(arg('warm', 6))
// (`--lite`, of the runs on both renderers, is taken and changes nothing: the scenes are drawn by the renderer)
const LABEL = arg('label', 'lite')
const AGAINST = arg('against', 'babylon')
const PORTS = { oathbound: arg('examples-port', '5173'), moot: arg('mygame-port', '3100'), sandbox: arg('port', '3000') }
const MISSION = 'b2-moot'
const VIEW = { width: 1512, height: 982 }

const power = execSync('pmset -g batt').toString().split('\n')[0]
if (!power.includes('AC Power')) console.warn(`⚠ not on AC power (${power.trim()}): Chrome caps the frame rate on battery, these numbers are void`)
warnIfBusy()

/** How busy the card is before a run opens its browser, in percent (macOS' own figure): another app drawing (a phone
 * simulator, a video) takes the card's time and a frame that costs 5 ms reads 16 */
function cardBusy() {
	try {
		const found = execSync('ioreg -r -d 1 -w 0 -c IOAccelerator').toString().match(/"Device Utilization %"=(\d+)/)
		return found ? Number(found[1]) : undefined
	} catch {
		return undefined
	}
}

/** The Moot opened from the campaign's menu, its intro skipped (as `baseline.mjs` opens it) */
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

/** In the page: the scene made ready to measure (the high preset at full scale, the stats on, what moves by itself held) */
function prepare({ fogOff, hold }) {
	const game = window.game
	game.settings.set('quality', 'high')
	if (game.settings.def('renderScale')) game.settings.set('renderScale', 1)
	const { toggles, perf } = game.debugTools
	if (fogOff) for (const id of ['fog', 'ai']) toggles.find((toggle) => toggle.id === id)?.set(false)
	if (hold) game.session.can.pace.speed = 0
	perf.enabled = true
	perf.timePasses?.(true)
	// (the renderer's canvas: the scene's layer)
	return { width: game.layers.scene.width, height: game.layers.scene.height, renderer: 'webgpu (lite)' }
}

/** In the page: an army of the player's at the middle of its units, 100 and 100, one half walking back and forth */
function army(count) {
	const game = window.game
	const world = game.session.world
	const own = [...world.units.values()].filter((unit) => unit.isUnit && unit.alive && unit.owner === game.state.playerId)
	const focus = { x: own.reduce((sum, unit) => sum + unit.pos.x, 0) / own.length, z: own.reduce((sum, unit) => sum + unit.pos.z, 0) / own.length }
	const block = (type, cx, cz) => {
		const columns = Math.ceil(Math.sqrt(count))
		const made = []
		for (let i = 0; i < count; i++) {
			const unit = world.spawn(type, game.state.playerId, { x: cx + (i % columns) * 1.3, z: cz + Math.floor(i / columns) * 1.3 })
			if (unit) made.push(unit.id)
		}
		return made
	}
	const walkers = block('warden', focus.x - 14, focus.z - 6)
	const standing = block('spearman', focus.x + 2, focus.z - 6)
	let flip = false
	window.__walker = setInterval(() => {
		flip = !flip
		game.session.send({ type: 'order', entities: walkers, order: { type: 'move', point: { x: focus.x - 9 + (flip ? 6 : 0), z: focus.z } }, queue: false })
	}, 3000)
	game.camera.lookAt(focus, false)
	return { made: walkers.length + standing.length, focus }
}

/** In the page: `seconds` of frames at a distance of the camera (0: as it stands), panning in a circle if asked */
async function sampled({ seconds, distance, pan }) {
	const game = window.game
	const stop = (event) => event.stopImmediatePropagation()
	window.addEventListener('wheel', stop, true)
	if (distance > 0) game.camera.distance = game.camera.targetDistance = distance
	await new Promise((done) => setTimeout(done, 1500))
	const { perf } = game.debugTools
	const centre = { x: game.camera.target?.x ?? 0, z: game.camera.target?.z ?? 0 }
	const frames = []
	const began = performance.now()
	let last = began
	let going = true
	const tick = (now) => {
		frames.push(now - last)
		last = now
		// a circle of `pan` cells' radius once in 6 seconds: the view moves every frame, as a player's drag does
		if (pan) {
			const turn = ((now - began) / 6000) * Math.PI * 2
			game.camera.lookAt({ x: centre.x + Math.cos(turn) * pan - pan, z: centre.z + Math.sin(turn) * pan }, false)
		}
		if (going) requestAnimationFrame(tick)
	}
	requestAnimationFrame(tick)
	const rows = []
	const passes = {}
	let passRows = 0
	let gpuOfPasses = 0
	for (let i = 0; i < seconds; i++) {
		await new Promise((done) => setTimeout(done, 1000))
		rows.push(perf.sample(game.state.entities.size))
		const now = perf.passesNow?.()
		if (now?.passes) {
			passRows++
			gpuOfPasses += now.gpu ?? 0
			for (const pass of now.passes) passes[pass.name] = (passes[pass.name] ?? 0) + pass.ms
		}
	}
	going = false
	window.removeEventListener('wheel', stop, true)
	if (pan) game.camera.lookAt(centre, false)
	const mean = (of) => {
		const values = rows.map(of).filter((value) => typeof value === 'number' && !Number.isNaN(value))
		return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined
	}
	const intervals = frames.slice(2)
	const sorted = [...intervals].sort((a, b) => a - b)
	const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
	for (const name of Object.keys(passes)) passes[name] /= passRows
	return {
		frame: intervals.reduce((a, b) => a + b, 0) / (intervals.length || 1),
		p50: at(0.5),
		p95: at(0.95),
		p99: at(0.99),
		max: sorted.at(-1),
		missed: intervals.filter((interval) => interval > 12.5).length,
		over20: intervals.filter((interval) => interval > 20).length,
		frames: intervals.length,
		cpu: mean((row) => row.cpuTime),
		simulation: mean((row) => row.simulationTime),
		client: mean((row) => row.clientTime),
		scene: mean((row) => row.sceneTime),
		shadows: mean((row) => row.shadowsTime),
		selection: mean((row) => row.selectionTime),
		render: mean((row) => row.renderTime),
		gpu: passRows ? gpuOfPasses / passRows : mean((row) => row.gpuTime),
		draws: mean((row) => row.drawCalls),
		triangles: mean((row) => row.activeTriangles),
		particles: mean((row) => row.particles),
		entities: game.state.entities.size,
		distance: game.camera.distance,
		passes
	}
}

/** A scene's phases: `[name, { distance, pan, before }]`, `before` run in the page ahead of the phase */
const PHASES = {
	oathbound: [
		['fight', { distance: 34 }],
		['back', { distance: 60.8 }],
		['pan', { distance: 60.8, pan: 10 }]
	],
	moot: [
		['home', { distance: 0 }],
		['far', { distance: 48 }],
		['pan', { distance: 48, pan: 14 }],
		['army', { distance: 32, army: 100 }],
		['armyPan', { distance: 32, pan: 8 }]
	],
	sandbox: [
		['home', { distance: 32 }],
		['pan', { distance: 32, pan: 14 }]
	]
}

async function run(scene, mode) {
	const loadBefore = loadavg()[0]
	const card = cardBusy()
	if (card > 15) console.warn(`⚠ the card is ${card}% busy before ${scene} ${mode} opens: something else is drawing, this run's milliseconds are too high`)
	const browser = await chromium.launch({
		headless: false,
		args: [
			'--use-angle=metal',
			'--ignore-gpu-blocklist',
			'--enable-gpu',
			'--enable-unsafe-webgpu',
			'--enable-webgpu-developer-features',
			'--enable-features=Vulkan,WebGPU',
			...(mode === 'uncapped' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])
		]
	})
	try {
		const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 })
		// the dev server's socket answered here and never reaching it: a file saved while a run goes (another hand at work
		// in the repository) does not reload the page under it, which ended a run with "Execution context was destroyed"
		await context.routeWebSocket((url) => url.searchParams.has('token'), () => {})
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error(`[${scene}] page error:`, error.message))
		const opened = Date.now()
		if (scene === 'moot') await openMoot(page, PORTS.moot)
		else if (scene === 'oathbound') {
			await page.goto(`http://localhost:${PORTS.oathbound}/?showcase-paladin`)
			await page.waitForFunction(() => (window.game?.state?.tick ?? 0) > 20, undefined, { timeout: 180_000 })
		} else {
			await openGame(page, { port: PORTS.sandbox, scene: 'Dev sandbox' })
		}
		const load = (Date.now() - opened) / 1000
		// the Oathbound's fight is let run for a moment, then held: the same units and effects every run
		if (scene === 'oathbound') await page.waitForTimeout(4000)
		const canvas = await page.evaluate(prepare, { fogOff: scene !== 'oathbound', hold: scene === 'oathbound' })
		await page.mouse.move(VIEW.width / 2, VIEW.height / 2)
		await page.waitForTimeout(WARM * 1000)
		const phases = {}
		for (const [name, { army: count, ...phase }] of PHASES[scene]) {
			if (count) await page.evaluate(army, count)
			if (count) await page.waitForTimeout(4000)
			phases[name] = await page.evaluate(sampled, { seconds: SECONDS, pan: 0, ...phase })
		}
		return { scene, mode, load, canvas, phases, loadBefore, loadAfter: loadavg()[0], card }
	} finally {
		await browser.close()
	}
}

const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const runs = []
for (let round = 0; round < ROUNDS; round++)
	for (const scene of SCENES)
		for (const mode of MODES) {
			let result
			try {
				result = await run(scene, mode)
			} catch (error) {
				console.error(`${scene} ${mode} ${round + 1}/${ROUNDS} failed: ${error.message.split('\n')[0]}`)
				continue
			}
			runs.push(result)
			for (const [name, p] of Object.entries(result.phases)) {
				const top = Object.entries(p.passes)
					.sort((a, b) => b[1] - a[1])
					.slice(0, 4)
					.map(([pass, ms]) => `${pass} ${f(ms, 1)}`)
					.join(' | ')
				console.log(
					`${scene}.${name} ${mode} ${round + 1}/${ROUNDS}: fps ${f(1000 / p.frame, 1)} frame ${f(p.frame)} p95 ${f(p.p95)} p99 ${f(p.p99)} max ${f(p.max, 1)} missed ${p.missed} >20 ${p.over20} | cpu ${f(p.cpu)} (sim ${f(p.simulation)} client ${f(p.client)} scene ${f(p.scene)}) gpu ${f(p.gpu)} | draws ${f(p.draws, 0)} tris ${f(p.triangles / 1000, 0)}k ent ${p.entities} | ${top} | load ${f(result.loadAfter, 1)}`
				)
			}
		}

/** The median, lowest and highest of each number of a phase over the rounds */
const METRICS = ['frame', 'p95', 'p99', 'max', 'missed', 'over20', 'cpu', 'simulation', 'client', 'scene', 'shadows', 'selection', 'render', 'gpu', 'draws', 'triangles']
const cases = {}
for (const result of runs)
	for (const [name, phase] of Object.entries(result.phases)) {
		const entry = (cases[`${result.scene}.${name}.${result.mode}`] ??= { rows: [], loads: [], cards: [] })
		entry.cards.push(result.card ?? 0)
		entry.rows.push(phase)
		entry.loads.push(Math.max(result.loadBefore, result.loadAfter))
	}
const summary = {}
for (const [key, { rows, loads, cards }] of Object.entries(cases)) {
	const metrics = {}
	for (const metric of METRICS) {
		const values = rows.map((row) => row[metric]).filter((value) => typeof value === 'number' && !Number.isNaN(value))
		if (!values.length) continue
		values.sort((a, b) => a - b)
		metrics[metric] = { median: values[Math.floor(values.length / 2)], min: values[0], max: values.at(-1) }
	}
	const passes = {}
	for (const row of rows) for (const [pass, ms] of Object.entries(row.passes)) passes[pass] = (passes[pass] ?? 0) + ms / rows.length
	summary[key] = { runs: rows.length, load: { min: Math.min(...loads), max: Math.max(...loads) }, card: { min: Math.min(...cards), max: Math.max(...cards) }, metrics, passes }
}
const measured = { date: new Date().toISOString().slice(0, 10), renderer: 'lite', seconds: SECONDS, rounds: ROUNDS, viewport: `${VIEW.width}x${VIEW.height}@2`, canvas: runs[0]?.canvas, power: power.trim() }

console.log(`\nmedian [lowest, highest] of ${ROUNDS} rounds (${LABEL})`)
for (const [key, entry] of Object.entries(summary)) {
	const m = entry.metrics
	const of = (metric, digits = 2) => (m[metric] ? `${f(m[metric].median, digits)} [${f(m[metric].min, digits)}, ${f(m[metric].max, digits)}]` : '-')
	console.log(`${key}: frame ${of('frame')} p99 ${of('p99')} cpu ${of('cpu')} gpu ${of('gpu')} draws ${of('draws', 0)} load ${f(entry.load.min, 1)}-${f(entry.load.max, 1)} card ${entry.card.min}-${entry.card.max}%`)
}
if (arg('json', undefined)) writeFileSync(arg('json'), JSON.stringify({ measured, runs, summary }, null, 1))
const kept = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : {}
if (flag('compare')) {
	const before = kept[AGAINST]?.cases
	if (!before) console.error(`${KEPT} keeps nothing called "${AGAINST}"`)
	else {
		console.log(`\n${LABEL} against ${AGAINST} (medians; the kept run's lowest and highest in brackets)`)
		for (const [key, entry] of Object.entries(summary)) {
			const was = before[key]
			if (!was) continue
			const line = ['frame', 'p99', 'cpu', 'gpu']
				.filter((metric) => entry.metrics[metric] && was.metrics[metric])
				.map((metric) => {
					const now = entry.metrics[metric].median
					const then = was.metrics[metric]
					return `${metric} ${f(then.median)} → ${f(now)} (${now - then.median >= 0 ? '+' : ''}${f(now - then.median)}; was [${f(then.min)}, ${f(then.max)}])`
				})
				.join(', ')
			console.log(`${key}: ${line}`)
		}
	}
}
if (flag('update')) {
	kept[LABEL] = { measured, cases: summary }
	writeFileSync(KEPT, `${JSON.stringify(kept, null, '\t')}\n`)
	console.log(`${KEPT}: "${LABEL}" written (${Object.keys(summary).length} cases)`)
}
warnIfBusy('ending')
