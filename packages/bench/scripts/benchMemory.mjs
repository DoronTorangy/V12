/**
 * What a game costs in memory once it runs, in a real browser: the JS heap, the array buffers (what the pixels of
 * textures, the vertices and the WebAssembly memories are), and what of those is the model library's pixels and the
 * scene's texture copies. The menu is measured first, after a collection, and the game's scene after a few seconds.
 *
 *     node scripts/benchMemory.mjs                          the dev sandbox, three rounds, the medians
 *     node scripts/benchMemory.mjs --scene Lanes --rounds 1 --json out.json
 *
 * `--scene` is the text of the button that opens the scene on the menu.
 */
import { writeFileSync } from 'node:fs'
import { arg, launchBrowser, report, serve } from './benchShared.mjs'

const PORT = Number(arg('port', 3239))
const SCENE = arg('scene', 'Dev sandbox')
const ROUNDS = Number(arg('rounds', 3))
const server = await serve(PORT)
const browser = await launchBrowser()
const runs = []
try {
	for (let round = 0; round < ROUNDS; round++) {
		const context = await browser.newContext({ viewport: { width: 1400, height: 860 } })
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error('page error:', error.message))
		const cdp = await context.newCDPSession(page)
		await page.goto(`http://localhost:${PORT}/`)
		await page.waitForLoadState('networkidle')
		await cdp.send('HeapProfiler.enable')
		await cdp.send('HeapProfiler.collectGarbage')
		const menu = await cdp.send('Runtime.getHeapUsage')
		await page
			.locator('button', { hasText: SCENE.startsWith('^') ? new RegExp(SCENE) : SCENE })
			.first()
			.click()
		await page.waitForFunction(() => (window.game?.session?.world?.tick ?? 0) > 30, undefined, { timeout: 120_000 })
		await page.waitForTimeout(6000)
		await cdp.send('HeapProfiler.collectGarbage')
		const game = await cdp.send('Runtime.getHeapUsage')
		const scene = await page.evaluate(() => {
			const { scene } = window.game.renderer.kit
			const seen = new Set()
			const bytesOf = (data) => {
				if (!data) return 0
				const buffer = data.buffer ?? data
				if (seen.has(buffer)) return 0
				seen.add(buffer)
				return buffer.byteLength ?? 0
			}
			// what a texture keeps on the processor's side, to make it again if the card is lost
			let textureCopies = 0
			let gpuTextures = 0
			for (const texture of scene.textures) {
				const internal = texture._texture
				textureCopies += bytesOf(internal?._bufferView) + bytesOf(internal?._buffer) + bytesOf(texture._buffer)
				const size = texture.getSize?.()
				if (size) gpuTextures += size.width * size.height * 4 * (texture.noMipmap ? 1 : 1.33)
			}
			// the model library: found by what it holds, a map of what loaded and the painted textures
			let modelPixels = 0
			const counted = new Set()
			const animations = new Set()
			const visit = (object, depth, visited) => {
				if (!object || typeof object !== 'object' || visited.has(object) || depth > 3) return
				visited.add(object)
				if (object.loaded instanceof Map && object.painted) {
					for (const loaded of object.loaded.values()) {
						for (const group of loaded.container?.animationGroups ?? [])
							for (const { animation } of group.targetedAnimations) animations.add(animation)
						for (const pixels of loaded.pixels?.values?.() ?? []) {
							// (one copy for the same picture in several files)
							if (counted.has(pixels.buffer)) continue
							counted.add(pixels.buffer)
							modelPixels += pixels.byteLength
						}
					}
					return
				}
				for (const key of Object.keys(object)) {
					try {
						visit(object[key], depth + 1, visited)
					} catch {}
				}
			}
			visit(window.game.renderer, 0, new Set())
			// the textures painted in players' colours and tints, and the animations' keys still held (each a { frame, value })
			const painted = scene.textures.filter((texture) => texture.name.endsWith('-team')).length
			for (const group of scene.animationGroups) for (const { animation } of group.targetedAnimations) animations.add(animation)
			// (keys one clip shares with another's, `ModelLibrary.share.animations`, counted once)
			const arrays = new Set()
			for (const animation of animations) arrays.add(animation.getKeys())
			let keys = 0
			for (const list of arrays) keys += list.length
			return { textureCopies, gpuTextures, modelPixels, painted, keys, textures: scene.textures.length, entities: window.game.state.entities.size }
		})
		const mb = (bytes) => bytes / 1e6
		runs.push({
			menuHeap: mb(menu.usedSize),
			menuBuffers: mb(menu.backingStorageSize),
			heap: mb(game.usedSize),
			buffers: mb(game.backingStorageSize),
			modelPixels: mb(scene.modelPixels),
			textureCopies: mb(scene.textureCopies),
			gpuTextures: mb(scene.gpuTextures),
			textures: scene.textures,
			painted: scene.painted,
			keys: scene.keys / 1000
		})
		console.log(`round ${round}: heap ${mb(game.usedSize).toFixed(0)} MB, array buffers ${mb(game.backingStorageSize).toFixed(0)} MB`)
		await context.close()
	}
} finally {
	await browser.close()
	server.kill()
}
const result = report(
	`${SCENE}, memory of a running game (dev server)`,
	[
		['menu heap MB', 'menuHeap', 0],
		['menu array buffers MB', 'menuBuffers', 0],
		['game heap MB', 'heap', 0],
		['game array buffers MB', 'buffers', 0],
		["model library's pixels MB", 'modelPixels', 1],
		['textures kept on the CPU MB', 'textureCopies', 1],
		['textures on the card MB', 'gpuTextures', 0],
		['textures', 'textures', 0],
		['painted textures', 'painted', 0],
		["animations' keys (thousands)", 'keys', 1]
	],
	runs,
	{ scene: SCENE }
)
const out = arg('json', '')
if (out) writeFileSync(out, JSON.stringify(result, null, '\t'))
