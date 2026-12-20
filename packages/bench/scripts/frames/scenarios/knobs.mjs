// Does changing a quality knob and putting it back leave the frame slower? (frames-plan.md F1) Each knob flipped off
// and on five times, the frame's cost and the scene's counts before and after: a leak shows as a difference. Run from
// packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs knobs
//
// --scene, --map (see ../common.mjs), --port 3000
import { chromium } from '@playwright/test'
import { arg, openGame, warnIfBusy } from '../common.mjs'
const PORT = arg('port', '3000')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
warnIfBusy()
const browser = await chromium.launch({
	headless: true,
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-precise-memory-info',
		'--enable-unsafe-webgpu',
		'--enable-features=Vulkan,WebGPU'
	]
})
const context = await browser.newContext({ viewport: { width: 1720, height: 1184 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.on('pageerror', (error) => console.error('page error:', error.message))
await openGame(page, { port: PORT, scene: SCENE, map: MAP })
await page.evaluate(() => window.game.debugTools.toggles.find((t) => t.id === 'fog').set(false))
await page.evaluate(() => (window.game.session.speed = 0))
await page.waitForTimeout(15000)
await page.evaluate(() => (window.game.debugTools.perf.enabled = true))
const measure = async (label) => {
	await page.waitForTimeout(4000)
	const r = await page.evaluate(() => {
		const game = window.game
		const s = game.debugTools.perf.sample(game.state.entities.size)
		const scene = game.scene
		let observers = 0
		for (const key of Object.keys(scene)) if (key.startsWith('on') && scene[key]?.observers) observers += scene[key].observers.length
		let materialObservers = 0
		for (const m of scene.materials) materialObservers += m.onDisposeObservable?.observers.length ?? 0
		const ipc = scene.imageProcessingConfiguration.onUpdateParameters.observers.length
		return {
			cpu: s.cpuTime,
			scene: s.sceneTime,
			select: s.selectionTime,
			render: s.renderTime,
			draws: s.drawCalls,
			meshes: scene.meshes.length,
			materials: scene.materials.length,
			textures: scene.textures.length,
			targets: scene.customRenderTargets.length,
			effectLayers: scene.effectLayers?.length,
			postProcesses: scene.postProcesses.length,
			pipelines: scene.postProcessRenderPipelineManager?.supportedPipelines?.length,
			sceneObservers: observers,
			ipcObservers: ipc,
			shadowCasters: scene.lights.map((l) => l.getShadowGenerator()?.getShadowMap()?.renderList?.length ?? 0),
			heap: s.heapUsed
		}
	})
	console.log(label.padEnd(26), JSON.stringify(r))
}
await measure('start')
for (const [knob, off, on] of [
	['shadows', 'off', 'high'],
	['glow', 'off', 'high'],
	['picture', 'off', 'on'],
	['occlusion', 'off', 'high'],
	['lights', 'off', 'high'],
	['renderScale', 0.5, 1],
	['foliage', 'off', 'high']
]) {
	for (let i = 0; i < 5; i++) {
		await page.evaluate(([knob, v]) => window.game.quality.set({ [knob]: v }), [knob, off])
		await page.waitForTimeout(700)
		await page.evaluate(([knob, v]) => window.game.quality.set({ [knob]: v }), [knob, on])
		await page.waitForTimeout(700)
	}
	await measure(`after ${knob} x5`)
}
await page.evaluate(() => window.game.quality.set('low'))
await page.waitForTimeout(1000)
await page.evaluate(() => window.game.quality.set('high'))
await measure('after low/high')
await browser.close()
warnIfBusy('ending')
