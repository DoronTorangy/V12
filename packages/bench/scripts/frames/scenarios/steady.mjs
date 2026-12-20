// The game left running (frames-plan.md F1): does the frame get slower with time? A row every 10 s (fps, CPU, the
// scene's counts, the heap), the pointer over the view; at the end a forced GC, the heap after it, and the retained
// allocation sites (for leaks). Run from packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs steady --minutes 3 --fog off
//
// --dpr 2, --minutes 3, --fog off|on, --pointer yes|no, --zoom no|yes, --out frames-out, --scene, --map, --port 3000
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { arg, openGame, warnIfBusy } from '../common.mjs'

const DPR = Number(arg('dpr', 2))
const MINUTES = Number(arg('minutes', 3))
const PORT = arg('port', '3000')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
warnIfBusy()
const FOG = arg('fog', 'off')
const POINTER = arg('pointer', 'yes')
const ZOOM = arg('zoom', 'no')
const OUT = arg('out', 'frames-out')
mkdirSync(OUT, { recursive: true })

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
const counts = () => {
	const game = window.game
	const scene = game.scene
	const names = {}
	for (const mesh of scene.meshes) {
		const key =
			mesh.name.replace(/[-_ ]?\d+.*$/, '').slice(0, 24) +
			(mesh.hasThinInstances ? '[thin]' : '') +
			(mesh.getClassName() === 'InstancedMesh' ? '[inst]' : '')
		names[key] = (names[key] ?? 0) + 1
	}
	const top = Object.entries(names)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 12)
	return {
		meshes: scene.meshes.length,
		nodes: scene.transformNodes.length,
		materials: scene.materials.length,
		textures: scene.textures.length,
		skeletons: scene.skeletons.length,
		groups: scene.animationGroups.length,
		animatables: scene.animatables.length,
		particles: scene.particleSystems.length,
		lights: scene.lights.length,
		targets: scene.customRenderTargets.length,
		shadowList: scene.lights.map((l) => l.getShadowGenerator()?.getShadowMap()?.renderList?.length ?? 0),
		beforeRender: scene.onBeforeRenderObservable.observers.length,
		afterRender: scene.onAfterRenderObservable.observers.length,
		candidates: game.candidates?.groups?.size,
		detailThings: game.detail.stats?.things,
		top
	}
}

const context = await browser.newContext({ viewport: { width: 1720, height: 1184 }, deviceScaleFactor: DPR })
const page = await context.newPage()
page.on('pageerror', (error) => console.error('page error:', error.message))
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('console:', m.text().slice(0, 300)))
await page.addInitScript(probe)
const cdp = await context.newCDPSession(page)
await cdp.send('HeapProfiler.enable')
await openGame(page, { port: PORT, scene: SCENE, map: MAP })
if (FOG === 'off') await page.evaluate(() => window.game.debugTools.toggles.find((t) => t.id === 'fog').set(false))
await page.waitForTimeout(6000)
await page.evaluate(() => (window.game.debugTools.perf.enabled = true))
if (POINTER === 'yes') await page.mouse.move(860, 600)
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 32768 })
const rows = []
const start = Date.now()
let zoomDir = 1
while (Date.now() - start < MINUTES * 60_000) {
	await page.evaluate(() => (window.__frames.length = 0))
	if (ZOOM === 'yes') {
		// a slow zoom out and in over each 10 s, as a player would
		await page.evaluate((dir) => {
			const canvas = window.game.engine.getRenderingCanvas()
			let n = 0
			const id = setInterval(() => {
				canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: dir * 120, bubbles: true, cancelable: true }))
				if (++n >= 25) clearInterval(id)
			}, 300)
		}, zoomDir)
		zoomDir = -zoomDir
	}
	if (POINTER === 'yes') await page.mouse.move(860 + Math.random() * 200, 600 + Math.random() * 100, { steps: 5 })
	await page.waitForTimeout(10_000)
	if (!(await page.evaluate(() => !!window.game))) {
		console.log('the game is gone:', (await page.evaluate(() => document.body.innerText.slice(0, 300))).replace(/\n+/g, ' | '))
		break
	}
	const row = await page.evaluate((counts) => {
		const game = window.game
		const frames = window.__frames.slice().sort((a, b) => a - b)
		const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1)
		const s = game.debugTools.perf.sample(game.state.entities.size)
		return {
			fps: 1000 / mean(frames),
			p95: frames[Math.floor(frames.length * 0.95)],
			over20: frames.filter((f) => f > 20).length,
			n: frames.length,
			cpu: s.cpuTime,
			client: s.clientTime,
			scene: s.sceneTime,
			select: s.selectionTime,
			render: s.renderTime,
			anim: s.animationsTime,
			draws: s.drawCalls,
			active: s.activeMeshes,
			heap: s.heapUsed,
			gpuMain: game.engine.gpuTimeInFrameForMainPass?.counter.lastSecAverage * 1e-6,
			...eval(`(${counts})()`)
		}
	}, counts.toString())
	rows.push({ t: Math.round((Date.now() - start) / 1000), ...row })
	const r = (v, d = 1) => (v === undefined || Number.isNaN(v) ? '-' : Number(v).toFixed(d))
	console.log(
		`${String(row.t ?? rows.at(-1).t).padStart(4)}s ${r(row.fps)} fps p95 ${r(row.p95)} >20 ${row.over20}/${row.n} | cpu ${r(row.cpu)} client ${r(row.client)} scene ${r(row.scene)} (select ${r(row.select)} render ${r(row.render)} anim ${r(row.anim)}) gpu ${r(row.gpuMain)} | draws ${r(row.draws, 0)} active ${r(row.active, 0)} | meshes ${row.meshes} nodes ${row.nodes} mats ${row.materials} tex ${row.textures} skel ${row.skeletons} groups ${row.groups} animatables ${row.animatables} ps ${row.particles} targets ${row.targets} shadowList ${row.shadowList} before ${row.beforeRender} cand ${row.candidates} | heap ${r(row.heap, 0)}`
	)
}
console.log('top mesh names at start', JSON.stringify(rows[0].top))
console.log('top mesh names at end  ', JSON.stringify(rows.at(-1).top))
await cdp.send('HeapProfiler.collectGarbage')
await page.waitForTimeout(1000)
const after = await page.evaluate(() => performance.memory.usedJSHeapSize / 1048576)
console.log('heap after a forced GC', after.toFixed(0), 'MB')
const { profile } = await cdp.send('HeapProfiler.stopSampling')
// the retained allocations by site
const sites = new Map()
const walk = (node, stack) => {
	const frame = `${node.callFrame.functionName || '(anon)'} ${node.callFrame.url
		.replace(/^.*\/v12\//, '')
		.replace(/^.*node_modules\//, 'nm/')
		.replace(/\?.*$/, '')}:${node.callFrame.lineNumber + 1}`
	const next = [...stack, frame]
	if (node.selfSize) {
		const key = next.slice(-4).join(' < ')
		sites.set(key, (sites.get(key) ?? 0) + node.selfSize)
	}
	for (const child of node.children ?? []) walk(child, next)
}
walk(profile.head, [])
const total = [...sites.values()].reduce((a, b) => a + b, 0)
console.log(`retained sampled allocations: ${(total / 1048576).toFixed(0)} MB`)
for (const [site, size] of [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30))
	console.log(`${(size / 1048576).toFixed(1).padStart(7)} MB  ${site}`)
writeFileSync(`${OUT}/steady-dpr${DPR}-fog${FOG}-zoom${ZOOM}.json`, JSON.stringify({ rows, after }, null, 2))
writeFileSync(`${OUT}/steady-dpr${DPR}-fog${FOG}-zoom${ZOOM}.heapprofile`, JSON.stringify(profile))
await browser.close()
warnIfBusy('ending')
