// Measures a game as the user sees it (frames-plan.md F1): idle, fog off (a fresh page, warmed as idle is), zooming,
// panning, and the intro cinematic in slices. Each phase prints the frames' percentiles, the counts over 20/33/50 ms,
// the long tasks and the perf sample (CPU by part, GPU, draws, meshes, heap), and writes a CPU profile (read it with
// `node scripts/profile.mjs <file> --hitches`) and a screenshot to --out. Run from packages/bench with the example's dev server up (npm run dev):
//
//   node scripts/frames/run.mjs measure --dpr 2 --only idle,fog,zoom,pan
//   node scripts/frames/run.mjs measure --only intro --introSeconds 24 --slice 8
//   node scripts/frames/run.mjs measure --map large --only idle,zoom      (a map file, played as the editor's Play does)
//   node scripts/frames/run.mjs measure --scene 'Lanes' --only idle        (a scene of the list, by the start of its name)
//   node scripts/frames/run.mjs measure --only fight --seconds 30 --waves 4 --trees 0.35   (the fight: see `fight` below)
//   node scripts/frames/run.mjs measure --only fight --arrive --seconds 6   (the waves sent inside the measure: as they appear)
//   node scripts/frames/run.mjs measure --only fight --floats preset      (every kind of floating text on; `none` for none;
//                                                                       `world` for every kind drawn in the world)
//
// The `fight` phase is the user's report of 2026-10-14: the fog off, `--waves` enemy waves sent at the player's base
// (4), the player's army and heroes sent at them, the camera kept on the middle of the fight while it zooms in and out
// without stopping, and the heroes' abilities cast every other second (cooldowns and mana off, so that they fire).
// `--trees 0.35` first plants a forest the classic RTS way over that part of the map's free cells (in patches, off the
// bases and the roads between them), so the scene is as heavy as a real map's: `--trees 0` for the sandbox as it is.
//
// --uncapped draws frames as fast as the page can (no vsync: a frame's time is then what it costs, where a 60 Hz cap
// hides everything under 16.7 ms; headless Chromium is capped at 60 whatever the screen). --warm 4 (seconds before the first phase: 0 for the game's start), --dpr 2, --viewport 1720x1184, --seconds 8 a phase, --out frames-out, --port 3000, --headed. Measure alone on the
// machine: a warning is printed when it is busy
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'

const DPR = Number(arg('dpr', 2))
const SECONDS = Number(arg('seconds', 8))
const OUT = arg('out', 'frames-out')
const PORT = arg('port', '3000')
const ONLY = String(arg('only', 'idle,fog,zoom,pan,intro')).split(',')
const WAVES = Number(arg('waves', 4))
const TREES = Number(arg('trees', 0))
// the fight's waves sent once its measure has begun: the frames as they come into sight counted (CL6), not after
const ARRIVE = flag('arrive')
// the fight with every kind of the ready-made floating text on (`presetFloats`), or with none: the client's own set
const FLOATS = arg('floats', undefined)
const floatSets = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../client/src/client/game/floatSets.ts')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
const [WIDTH, HEIGHT] = String(arg('viewport', '1720x1184')).split('x').map(Number)
const HEADLESS = !flag('headed')
const UNCAPPED = flag('uncapped')
// seconds a page is left before its first phase: 0 measures the game's start (frames-plan F5)
const WARM = Number(arg('warm', 4))
mkdirSync(OUT, { recursive: true })
warnIfBusy()

const browser = await chromium.launch({
	headless: HEADLESS,
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-precise-memory-info',
		'--enable-unsafe-webgpu',
		'--enable-webgpu-developer-features',
		'--enable-features=Vulkan,WebGPU',
		...(UNCAPPED ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])
	]
})

const probe = () => {
	window.__frames = []
	window.__long = []
	let last = performance.now()
	const tick = (now) => {
		window.__frames.push(now - last)
		last = now
		requestAnimationFrame(tick)
	}
	requestAnimationFrame(tick)
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) window.__long.push(entry.duration)
	}).observe({ entryTypes: ['longtask'] })
}

async function measure(page, cdp, name, seconds, during) {
	await page.evaluate(() => {
		window.__frames.length = 0
		window.__long.length = 0
		window.__samples = []
		const game = window.game
		game.debugTools.perf.enabled = true
		window.__sampler = setInterval(() => {
			const s = game.debugTools.perf.sample(game.state.entities.size)
			if (s) window.__samples.push(s)
		}, 1000)
	})
	await cdp.send('Profiler.start')
	// the profiler's start holds the page for half a second: not a frame of the game's, so not counted
	await page.waitForTimeout(500)
	await page.evaluate(() => {
		window.__frames.length = 0
		window.__long.length = 0
	})
	const t0 = Date.now()
	await during?.()
	const left = seconds * 1000 - (Date.now() - t0)
	if (left > 0) await page.waitForTimeout(left)
	const { profile } = await cdp.send('Profiler.stop')
	writeFileSync(`${OUT}/${name}-dpr${DPR}.cpuprofile`, JSON.stringify(profile))
	const result = await page.evaluate(() => {
		clearInterval(window.__sampler)
		const frames = window.__frames.slice().sort((a, b) => a - b)
		const at = (part) => frames[Math.min(Math.floor(frames.length * part), frames.length - 1)]
		const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1)
		const of = (key) => mean(window.__samples.map((s) => s[key] ?? 0))
		const game = window.game
		return {
			frames: frames.length,
			fps: 1000 / mean(frames),
			frame: { mean: mean(frames), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: frames[frames.length - 1] },
			late: {
				over20: frames.filter((f) => f > 20).length,
				over33: frames.filter((f) => f > 33.4).length,
				over50: frames.filter((f) => f > 50).length
			},
			longTasks: { count: window.__long.length, longest: Math.max(0, ...window.__long) },
			cpu: of('cpuTime'),
			simulation: of('simulationTime'),
			client: of('clientTime'),
			scene: of('sceneTime'),
			render: of('renderTime'),
			shadows: of('shadowsTime'),
			animations: of('animationsTime'),
			selection: of('selectionTime'),
			gpuTime: of('gpuTime'),
			drawCalls: of('drawCalls'),
			activeMeshes: of('activeMeshes'),
			meshes: of('meshes'),
			triangles: of('activeTriangles') / 1e6,
			materials: of('materials'),
			textures: of('textures'),
			clips: of('clips'),
			animatables: of('animations'),
			heap: of('heapUsed'),
			entities: game.state.entities.size,
			renderer: window.__samples[0]?.renderer,
			// the card's passes, each the mean of the samples that had it
			gpuPasses: (() => {
				const by = new Map()
				for (const s of window.__samples) for (const pass of s.gpuPasses ?? []) by.set(pass.name, [...(by.get(pass.name) ?? []), pass.ms])
				return [...by.entries()].map(([name, list]) => ({ name, ms: mean(list) })).sort((a, b) => b.ms - a.ms)
			})(),
			gpu: window.__samples[0]?.gpu,
			scenery: window.__samples[0]?.scenery,
			detail: window.__samples[0]?.detail,
			fogRevealed: game.session.fog().revealed,
			pose: game.camera.pose()
		}
	})
	await page.screenshot({ path: `${OUT}/${name}-dpr${DPR}.png` })
	const r = (v, d = 1) => (v === undefined || Number.isNaN(v) ? '-' : Number(v).toFixed(d))
	console.log(
		`${name.padEnd(6)} [${result.renderer}] ${r(result.fps)} fps, frame ${r(result.frame.mean)} ms (p50 ${r(result.frame.p50)}, p95 ${r(result.frame.p95)}, p99 ${r(result.frame.p99)}, max ${r(result.frame.max)}), late >20 ${result.late.over20} >33 ${result.late.over33} >50 ${result.late.over50} of ${result.frames}, long tasks ${result.longTasks.count} (longest ${r(result.longTasks.longest, 0)})\n` +
			`       cpu ${r(result.cpu)} = sim ${r(result.simulation)} + client ${r(result.client)} + scene ${r(result.scene)} (render ${r(result.render)}, shadows ${r(result.shadows)}, anim ${r(result.animations)}, select ${r(result.selection)}), gpu ${r(result.gpuTime)}; draws ${r(result.drawCalls, 0)}, active ${r(result.activeMeshes, 0)}/${r(result.meshes, 0)} meshes, ${r(result.triangles, 2)}M tris, mats ${r(result.materials, 0)}, tex ${r(result.textures, 0)}, clips ${r(result.clips, 0)}, animatables ${r(result.animatables, 0)}, heap ${r(result.heap, 0)} MB, entities ${result.entities}, fog revealed ${result.fogRevealed}`
	)
	if (result.gpuPasses?.length) console.log('       gpu passes', result.gpuPasses.map((pass) => `${pass.name} ${r(pass.ms)}`).join(', '))
	if (result.scenery) console.log('       scenery', JSON.stringify(result.scenery))
	if (result.detail) console.log('       detail', JSON.stringify(result.detail))
	return result
}

const results = {}
try {
	const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DPR })
	/** A page of the game, warmed, with the frame probe and a profiler on it */
	const open = async () => {
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error('page error:', error.message))
		page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('console:', m.text().slice(0, 200)))
		await page.addInitScript(probe)
		const cdp = await context.newCDPSession(page)
		await cdp.send('Profiler.enable')
		await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
		await openGame(page, { port: PORT, scene: SCENE, map: MAP, ticks: WARM ? 30 : 0 })
		await page.waitForTimeout(WARM * 1000)
		return { page, cdp }
	}

	// the fog lifted on a page of its own, warmed as idle is: following idle, it would take up its warm-up
	if (ONLY.includes('fog')) {
		const { page, cdp } = await open()
		await page.evaluate(() => window.game.debugTools.toggles.find((t) => t.id === 'fog').set(false))
		await page.waitForTimeout(2500)
		results.fog = await measure(page, cdp, 'fog', SECONDS)
		await page.close()
	}
	if (ONLY.some((o) => o !== 'intro' && o !== 'fog')) {
		const { page, cdp } = await open()
		if (ONLY.includes('idle')) results.idle = await measure(page, cdp, 'idle', SECONDS)
		if (ONLY.includes('zoom')) {
			results.zoom = await measure(page, cdp, 'zoom', SECONDS, async () => {
				await page.evaluate((seconds) => {
					const canvas = window.game.engine.getRenderingCanvas()
					let out = true
					let n = 0
					const total = (seconds * 1000) / 120
					const id = setInterval(() => {
						// a notch of the wheel, 10 of them each way then back
						canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: out ? 120 : -120, bubbles: true, cancelable: true }))
						if (++n % 12 === 0) out = !out
						if (n >= total) clearInterval(id)
					}, 120)
				}, SECONDS)
			})
		}
		if (ONLY.includes('pan')) {
			results.pan = await measure(page, cdp, 'pan', SECONDS, async () => {
				await page.evaluate((seconds) => {
					const game = window.game
					const start = performance.now()
					let last = start
					let dir = 1
					const step = (now) => {
						const dt = (now - last) / 1000
						last = now
						const t = (now - start) / 1000
						if (Math.floor(t / 2) % 2 === 1) dir = -1
						else dir = 1
						// as the edge scrolls: the camera's speed, right and a little forward
						game.camera.pan(dir * 18 * dt, dir * 6 * dt)
						if (t < seconds) requestAnimationFrame(step)
					}
					requestAnimationFrame(step)
				}, SECONDS)
			})
		}
		await page.close()
	}
	if (ONLY.includes('fight')) {
		const { page, cdp } = await open()
		// the forest, planted where there is room: so many of the free cells, in patches of a noise of the place
		const planted = await page.evaluate((part) => {
			const game = window.game
			const world = game.session.world
			if (!world || part <= 0) return 0
			const neutral = [...world.players.values()].find((player) => player.neutral)?.id ?? 0
			const { width, depth } = world.terrain
			const keepOff = [...world.entities.values()].filter((entity) => entity.isBuilding).map((entity) => entity.pos)
			let count = 0
			const noise = (x, z) => (Math.sin(x * 0.31 + z * 0.17) + Math.sin(x * 0.07 - z * 0.23) + Math.sin((x + z) * 0.11)) / 3
			let seed = 7
			const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
			for (let z = 1; z < depth - 1; z++)
				for (let x = 1; x < width - 1; x++) {
					if (keepOff.some((at) => Math.hypot(at.x - x, at.z - z) < 14)) continue
					// in patches: the noise decides most of it, the dice the ragged edge
					const chance = Math.min(1, Math.max(0, part * 1.6 * (0.5 + noise(x, z))))
					if (next() > chance) continue
					if (!world.grid.canPlace(x, z, 1, 1)) continue
					world.spawn('tree', neutral, { x: x + 0.5, z: z + 0.5 })
					count++
				}
			return count
		}, TREES)
		if (TREES > 0) console.log(`       ${planted} trees planted`)
		await page.evaluate(() => {
			const { toggles } = window.game.debugTools
			toggles.find((t) => t.id === 'fog')?.set(false)
			toggles.find((t) => t.id === 'no-cooldowns')?.set(true)
			toggles.find((t) => t.id === 'no-mana-costs')?.set(true)
		})
		if (FLOATS === 'preset' || FLOATS === 'none' || FLOATS === 'world')
			await page.evaluate(
				async ({ path, floats }) => {
					const { presetFloats, PRESET_FLOATS } = await import(`/@fs${path}`)
					for (const kind of Object.keys(PRESET_FLOATS)) {
						const def = presetFloats([kind])[kind]
						window.game.floats.set(kind, floats === 'none' ? null : floats === 'world' ? { ...def, render: 'world' } : def)
					}
					window.__floatsUp = 0
					window.__floatsFrames = 0
					window.game.scene.onAfterRenderObservable.add(() => {
						window.__floatsUp += window.game.floats.shown.length
						window.__floatsFrames++
					})
				},
				{ path: floatSets, floats: FLOATS }
			)
		await page.waitForTimeout(TREES > 0 ? 4000 : 1500)
		// the waves: each from the enemy's side of the player's base, sent at it (inside the measure with `--arrive`)
		const sendWaves = () =>
			page.evaluate((waves) => {
				const game = window.game
				const me = game.session.playerId
				const players = [...game.state.players.values()]
				const enemy = players.find((player) => player.id !== me && !player.neutral && player.relation === 'enemy')
				const hall = (owner) => [...game.state.entities.values()].find((entity) => entity.owner === owner && entity.def.id === 'townhall')
				const base = hall(me)?.pos ?? game.camera.focus
				const theirs = hall(enemy?.id)?.pos ?? { x: base.x + 60, z: base.z + 60 }
				const gap = Math.hypot(theirs.x - base.x, theirs.z - base.z) || 1
				for (let i = 0; i < waves; i++) {
					const along = 28 + i * 5
					const from = { x: base.x + ((theirs.x - base.x) / gap) * along, z: base.z + ((theirs.z - base.z) / gap) * along }
					game.session.send({ type: 'sandbox.wave', owner: enemy.id, from, to: base })
				}
				window.__fight = { me, enemy: enemy?.id, base, deaths: 0, casts: 0 }
				game.session.world?.events.on('entityDied', () => window.__fight.deaths++)
			}, WAVES)
		if (!ARRIVE) {
			await sendWaves()
			await page.waitForTimeout(1500)
		}
		results.fight = await measure(page, cdp, 'fight', SECONDS, async () => {
			if (ARRIVE) await sendWaves()
			await page.evaluate((seconds) => {
				const game = window.game
				const { me } = window.__fight
				const canvas = game.engine.getRenderingCanvas()
				const start = performance.now()
				const all = () => [...game.state.entities.values()]
				const fighters = () => all().filter((entity) => entity.def.attacks?.length && entity.isUnit && !entity.hidden && entity.owner !== 0)
				const centroid = (list) => {
					if (!list.length) return undefined
					let x = 0
					let z = 0
					for (const entity of list) {
						x += entity.pos.x
						z += entity.pos.z
					}
					return { x: x / list.length, z: z / list.length }
				}
				let notch = 0
				let out = true
				const id = setInterval(() => {
					const t = (performance.now() - start) / 1000
					if (t > seconds) return clearInterval(id)
					const mine = fighters().filter((entity) => game.state.isMine(entity) && !entity.def.harvester)
					const foes = fighters().filter((entity) => game.state.isEnemy(entity))
					const there = centroid(foes) ?? centroid(mine)
					// the army at them, again every three seconds as the fight moves
					if (there && Math.round(t * 4) % 12 === 0)
						game.session.send({ type: 'order', entities: mine.map((entity) => entity.id), order: { type: 'attackMove', point: there }, queue: false })
					// the camera on the middle of the fight, and a notch of the wheel each time, in and out
					const middle = centroid([...mine, ...foes])
					if (middle) game.camera.lookAt(middle, false)
					canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: out ? 240 : -240, bubbles: true, cancelable: true }))
					if (++notch % 10 === 0) out = !out
					// the heroes' abilities, every other second: one each, at the enemy's middle, or at the nearest enemy
					if (Math.round(t * 4) % 8 === 0 && there) {
						for (const hero of mine.filter((entity) => entity.def.hero)) {
							const learned = (hero.own?.abilities ?? []).filter((ability) => ability.level > 0).map((ability) => ability.id)
							if (!learned.length) continue
							const ability = learned[Math.floor(Math.random() * learned.length)]
							const nearest = foes.sort(
								(a, b) => Math.hypot(a.pos.x - hero.pos.x, a.pos.z - hero.pos.z) - Math.hypot(b.pos.x - hero.pos.x, b.pos.z - hero.pos.z)
							)[0]
							game.session.send({ type: 'cast', entities: [hero.id], ability, point: there, target: nearest?.id })
							window.__fight.casts++
						}
					}
				}, 250)
			}, SECONDS)
		})
		const facts = await page.evaluate(() => {
			const game = window.game
			const { deaths, casts, me } = window.__fight
			const fighters = [...game.state.entities.values()].filter((entity) => entity.def.attacks?.length && entity.isUnit && entity.owner !== 0)
			return {
				deaths,
				casts,
				mine: fighters.filter((entity) => entity.owner === me).length,
				foes: fighters.filter((entity) => entity.owner !== me).length,
				floats: window.__floatsFrames ? Math.round(window.__floatsUp / window.__floatsFrames) : undefined
			}
		})
		console.log(
			`       fight: ${facts.deaths} died, ${facts.casts} abilities cast, ${facts.mine} of the player's fighters and ${facts.foes} enemies left${facts.floats === undefined ? '' : `, ${facts.floats} floats up on average (${FLOATS})`}`
		)
		results.fight.facts = facts
		await page.close()
	}
	if (ONLY.includes('intro')) {
		const page2 = await context.newPage()
		page2.on('pageerror', (error) => console.error('page error:', error.message))
		page2.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('console:', m.text().slice(0, 200)))
		await page2.addInitScript(probe)
		const cdp2 = await context.newCDPSession(page2)
		await cdp2.send('Profiler.enable')
		await cdp2.send('Profiler.setSamplingInterval', { interval: 200 })
		await page2.goto(`http://localhost:${PORT}/`)
		await page2.getByRole('button', { name: /^Intro/ }).click()
		await page2.waitForFunction(() => window.game?.cinematics.current?.id === 'intro', undefined, { timeout: 120_000 })
		const introSeconds = Number(arg('introSeconds', 40))
		// in slices, so the sections can be told apart
		const slice = Number(arg('slice', 8))
		for (let at = 0; at < introSeconds; at += slice) results[`intro${at}`] = await measure(page2, cdp2, `intro${at}`, slice)
		await page2.close()
	}
} finally {
	await browser.close()
}
writeFileSync(`${OUT}/results-dpr${DPR}.json`, JSON.stringify(results, null, 2))
warnIfBusy('ending')
