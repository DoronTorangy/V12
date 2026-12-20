// Clean A/B (frames-plan.md F1): a fresh page per configuration (its settings written to localStorage before the
// page loads), warmed, then measured, so knobs compare on the same picture: presets, knobs, the viewport and the pixel
// ratio. Prints the frames, CPU and GPU (the main pass and the shadow maps), draws, the pick's, the ground pick's and
// the minimap's cost. Run from packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs ab --pause --viewport 3440x1440 --configs high,noShadows
//
// --warm 15, --seconds 10, --fog off|on, --pause (the simulation stopped at tick 60: the same picture in every
// configuration), --viewport 1720x1184, --configs (the names below), --scene, --map (see ../common.mjs), --port 3000
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { arg, openGame, warnIfBusy } from '../common.mjs'

const WARM = Number(arg('warm', 15))
const SECONDS = Number(arg('seconds', 10))
const PORT = arg('port', '3000')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
warnIfBusy()
const FOG = arg('fog', 'off')
// the simulation stopped at the same tick in every configuration: the same picture, so the GPU's numbers compare
const PAUSE = process.argv.includes('--pause')
const OUT = arg('out', 'frames-out')
mkdirSync(OUT, { recursive: true })

const CONFIGS = {
	'high dpr2': { dpr: 2, settings: {} },
	'high dpr1': { dpr: 1, settings: {} },
	'no antialias dpr2': { dpr: 2, settings: { antialias: false } },
	'scale 0.5 dpr2': { dpr: 2, settings: { renderScale: 0.5 } },
	'shadows off dpr2': { dpr: 2, settings: { shadows: 'off' } },
	'shadows low dpr2': { dpr: 2, settings: { shadows: 'low' } },
	'glow off dpr2': { dpr: 2, settings: { glow: 'off' } },
	'medium dpr2': { dpr: 2, settings: { quality: 'medium' } },
	'low dpr2': { dpr: 2, settings: { quality: 'low' } },
	'user high': { dpr: 1, settings: {} },
	'user shadows low': { dpr: 1, settings: { shadows: 'low' } },
	'user shadows off': { dpr: 1, settings: { shadows: 'off' } },
	'user scale 0.75': { dpr: 1, settings: { renderScale: 0.75 } },
	'user medium': { dpr: 1, settings: { quality: 'medium' } },
	'user shadows medium': { dpr: 1, settings: { shadows: 'medium' } },
	'user no antialias': { dpr: 1, settings: { antialias: false } },
	'user glow off': { dpr: 1, settings: { glow: 'off' } },
	'user lights off': { dpr: 1, settings: { lights: 'off' } },
	'user foliage off': { dpr: 1, settings: { foliage: 'off' } },
	'user high again': { dpr: 1, settings: {} }
}
const VIEW = arg('viewport', '1720x1184').split('x').map(Number)
const only = arg('configs', '')
const names = only ? only.split(',') : Object.keys(CONFIGS)
for (const name of names) if (!CONFIGS[name]) throw new Error(`No configuration "${name}": ${Object.keys(CONFIGS).join(', ')}`)

const browser = await chromium.launch({
	headless: true,
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-precise-memory-info',
		'--enable-unsafe-webgpu',
		'--enable-webgpu-developer-features',
		'--enable-features=Vulkan,WebGPU'
	]
})
const probe = () => {
	window.__frames = []
	let last = performance.now()
	const tick = (now) => {
		window.__frames.push(now - last)
		last = now
		requestAnimationFrame(tick)
	}
	requestAnimationFrame(tick)
}
const results = {}
for (const name of names) {
	const config = CONFIGS[name]
	const context = await browser.newContext({ viewport: { width: VIEW[0], height: VIEW[1] }, deviceScaleFactor: config.dpr })
	const page = await context.newPage()
	page.on('pageerror', (error) => console.error('page error:', error.message))
	await page.addInitScript(probe)
	await page.addInitScript((settings) => {
		if (Object.keys(settings).length)
			localStorage.setItem('v12:settings', JSON.stringify(settings.quality ? settings : { quality: 'custom', ...settings }))
	}, config.settings)
	await openGame(page, { port: PORT, scene: SCENE, map: MAP })
	if (FOG === 'off') await page.evaluate(() => window.game.debugTools.toggles.find((t) => t.id === 'fog').set(false))
	if (PAUSE) {
		await page.waitForFunction(() => window.game.state.tick >= 60)
		await page.evaluate(() => (window.game.session.speed = 0))
	}
	await page.mouse.move(860, 600)
	await page.waitForTimeout(WARM * 1000)
	await page.evaluate(() => {
		window.__frames.length = 0
		window.__samples = []
		window.__gpu = []
		const game = window.game
		game.debugTools.perf.enabled = true
		window.__sampler = setInterval(() => {
			const s = game.debugTools.perf.sample(game.state.entities.size)
			if (s) window.__samples.push(s)
			window.__gpu.push({
				main: game.engine.gpuTimeInFrameForMainPass?.counter.lastSecAverage * 1e-6,
				shadow: game.scene.lights
					.map((l) => l.getShadowGenerator()?.getShadowMap()?.renderTarget?.gpuTimeInFrame?.counter.lastSecAverage * 1e-6)
					.find((v) => v)
			})
		}, 1000)
	})
	await page.waitForTimeout(SECONDS * 1000)
	const result = await page.evaluate(() => {
		clearInterval(window.__sampler)
		const frames = window.__frames.slice().sort((a, b) => a - b)
		const at = (part) => frames[Math.min(Math.floor(frames.length * part), frames.length - 1)]
		const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1)
		const median = (list) => {
			const s = list.filter((v) => v !== undefined && !Number.isNaN(v)).sort((a, b) => a - b)
			return s.length ? s[Math.floor((s.length - 1) / 2)] : undefined
		}
		const samples = window.__samples.slice(1)
		const of = (key) => median(samples.map((s) => s[key] ?? 0))
		const game = window.game
		return {
			fps: 1000 / mean(frames),
			p50: at(0.5),
			p95: at(0.95),
			p99: at(0.99),
			max: frames[frames.length - 1],
			over20: frames.filter((f) => f > 20).length,
			n: frames.length,
			cpu: of('cpuTime'),
			sim: of('simulationTime'),
			client: of('clientTime'),
			scene: of('sceneTime'),
			render: of('renderTime'),
			select: of('selectionTime'),
			anim: of('animationsTime'),
			draws: of('drawCalls'),
			active: of('activeMeshes'),
			tris: of('activeTriangles') / 1e6,
			heap: of('heapUsed'),
			gpuMain: median(window.__gpu.slice(1).map((g) => g.main)),
			gpuShadow: median(window.__gpu.slice(1).map((g) => g.shadow)),
			size: [game.engine.getRenderWidth(), game.engine.getRenderHeight()],
			knobs: game.quality.get(),
			meshes: game.scene.meshes.length,
			pickMs: (() => {
				const t0 = performance.now()
				for (let i = 0; i < 30; i++) game.entityAt(860 + i, 600 + i)
				return (performance.now() - t0) / 30
			})(),
			groundMs: (() => {
				const t0 = performance.now()
				for (let i = 0; i < 30; i++) game.groundAt(860 + i, 600 + i)
				return (performance.now() - t0) / 30
			})(),
			minimapMs: (() => {
				const t0 = performance.now()
				for (let i = 0; i < 20; i++) {
					game.minimap.fogVersion = -1
					game.minimap.draw()
				}
				return (performance.now() - t0) / 20
			})()
		}
	})
	const r = (v, d = 1) => (v === undefined || Number.isNaN(v) ? '-' : Number(v).toFixed(d))
	console.log(
		`${name.padEnd(18)} ${result.size.join('x')} ${r(result.fps)} fps p50 ${r(result.p50)} p95 ${r(result.p95)} p99 ${r(result.p99)} max ${r(result.max, 0)} >20: ${result.over20}/${result.n} | cpu ${r(result.cpu)} (sim ${r(result.sim)} client ${r(result.client)} scene ${r(result.scene)}: render ${r(result.render)} select ${r(result.select)} anim ${r(result.anim)}) | gpu main ${r(result.gpuMain, 2)} shadow ${r(result.gpuShadow, 2)} | draws ${r(result.draws, 0)} active ${r(result.active, 0)} meshes ${result.meshes} tris ${r(result.tris, 2)}M heap ${r(result.heap, 0)} | pick ${r(result.pickMs, 2)} ms ground ${r(result.groundMs, 2)} ms minimap ${r(result.minimapMs, 2)} ms`
	)
	results[name] = result
	await page.screenshot({ path: `${OUT}/ab-${name.replace(/\W+/g, '_')}.png` })
	await context.close()
}
await browser.close()
writeFileSync(`${OUT}/ab-fog${FOG}.json`, JSON.stringify(results, null, 2))
warnIfBusy('ending')
