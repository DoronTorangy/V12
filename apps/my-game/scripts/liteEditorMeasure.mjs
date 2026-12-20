// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// What a frame of the map editor costs on each renderer, at vsync, on the game's first map as the editor opens it:
// with `?lite` in the address (the editor's stage on the library's own renderer) and without (Babylon). Two cases: at
// rest (the pointer still, nothing changing), and during a stroke of the raise brush (the pointer held down and moved
// in a circle for the whole of it). A CPU profile of some seconds (CDP), its samples sorted by the file of their
// function: what draws (the renderer and Lite, or Babylon), the editor's own, the client's views, the page's
// components, the browser's own. Frames are counted by `requestAnimationFrame`. Says how busy the machine and the
// card were before the browser opened: on a shared machine the numbers are sizes.
//   node scripts/liteEditorMeasure.mjs [--paths lite,babylon] [--seconds 6] [--rounds 2]
import { execSync } from 'node:child_process'
import { loadavg } from 'node:os'
import { chromium } from '@playwright/test'
import { BROWSER, H, W } from './liteOpen.mjs'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PATHS = arg('paths', 'lite').split(',')
const SECONDS = Number(arg('seconds', 6))
const ROUNDS = Number(arg('rounds', 2))
const PORT = arg('port', '3100')
const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const card = () => Number(execSync('ioreg -r -d 1 -w 0 -c IOAccelerator').toString().match(/"Device Utilization %"=(\d+)/)?.[1] ?? -1)
/** Whose a sample is, by its function's file */
const whose = (url) =>
	/\/packages\/render\/|babylonjs|\/\.vite\/deps\/(?!solid|chunk)/.test(url)
		? 'draws'
		: /\/packages\/editor\/src\/ui\/|solid|ark-ui|zag-js|\/packages\/client\/src\/ui\//.test(url)
			? 'page'
			: /\/packages\/editor\//.test(url)
				? 'editor'
				: /\/packages\/client\/|\/packages\/engine\//.test(url)
					? 'client'
					: url
						? 'other'
						: 'browser'
const MID = { x: 760, y: 520 }

console.log(`before a browser: load ${f(loadavg()[0], 1)}, the card ${card()}% busy`)
const browser = await chromium.launch(BROWSER)
try {
	for (let round = 0; round < ROUNDS; round++)
		for (const path of round % 2 ? [...PATHS].reverse() : PATHS) {
			const lite = path === 'lite'
			// (a run the dev server reloads the page under is void, and taken again: other hands change the sources it serves)
			for (let attempt = 0; attempt < 4; attempt++) {
			const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
			const page = await context.newPage()
			const errors = []
			page.on('pageerror', (error) => errors.push(error.message))
			const busy = card()
			try {
			await page.goto(`http://localhost:${PORT}/?editor`)
			await page.waitForFunction(() => window.editor?.dock !== undefined && window.editor.map.doodads.length > 0, undefined, { timeout: 120_000 })
			await page.waitForTimeout(8000)
			await page.evaluate(() => {
				// (never idle: the editor draws every frame, as it does while a hand is on it)
				window.editor.setPrefs({ whenIdle: 'full', maxFps: 0 })
				window.editor.camera.lookAt({ x: 96, z: 86 })
				window.__frames = []
				let last = performance.now()
				const count = (now) => {
					window.__frames.push(now - last)
					last = now
					requestAnimationFrame(count)
				}
				requestAnimationFrame(count)
			})
			const cdp = await context.newCDPSession(page)
			await cdp.send('Profiler.enable')
			await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
			for (const phase of ['rest', 'stroke']) {
				await page.mouse.move(MID.x, MID.y)
				if (phase === 'stroke') {
					await page.evaluate(() => {
						window.editor.setTool({ kind: 'brush', brush: 'raise' })
						Object.assign(window.editor.tool.brush, { radius: 5, strength: 1 })
					})
					await page.mouse.down()
				}
				await page.waitForTimeout(1500)
				await page.evaluate(() => (window.__frames.length = 0))
				await cdp.send('Profiler.start')
				const until = Date.now() + SECONDS * 1000
				for (let step = 0; Date.now() < until; step++) {
					// the pointer round a circle while the button is held: the stroke goes on over new ground
					if (phase === 'stroke') await page.mouse.move(MID.x + Math.cos(step / 8) * 90, MID.y + Math.sin(step / 8) * 60)
					await page.waitForTimeout(30)
				}
				const { profile } = await cdp.send('Profiler.stop')
				if (phase === 'stroke') await page.mouse.up()
				const data = await page.evaluate(() => {
					const editor = window.editor
					return { frames: window.__frames.slice(), fps: editor.statusInfo.fps, objects: editor.map.objects.length, doodads: editor.map.doodads.length }
				})
				const byId = new Map(profile.nodes.map((node) => [node.id, node]))
				let busyTime = 0
				let gc = 0
				const self = new Map()
				const parts = { draws: 0, editor: 0, client: 0, page: 0, other: 0, browser: 0 }
				for (let i = 0; i < profile.samples.length; i++) {
					const frame = byId.get(profile.samples[i]).callFrame
					const fn = frame.functionName || '(anonymous)'
					if (fn === '(idle)') continue
					busyTime += profile.timeDeltas[i]
					if (fn === '(garbage collector)') gc += profile.timeDeltas[i]
					parts[fn === '(program)' || fn === '(garbage collector)' ? 'browser' : whose(frame.url)] += profile.timeDeltas[i]
					const key = `${fn} ${frame.url.split('/').pop()?.split('?')[0] ?? ''}`
					self.set(key, (self.get(key) ?? 0) + profile.timeDeltas[i])
				}
				const frames = data.frames.slice(2).sort((a, b) => a - b)
				const rendered = frames.length || 1
				const mean = frames.reduce((a, b) => a + b, 0) / rendered
				const per = (micros) => f(micros / 1000 / rendered)
				console.log(
					`${path.padEnd(8)} ${phase.padEnd(6)} ${round + 1}/${ROUNDS}: fps ${f(1000 / mean, 1)} p99 ${f(frames[Math.floor(frames.length * 0.99)])} | cpu a frame ${per(busyTime)} (gc ${f(gc / 1000 / rendered, 3)}) | draws ${per(parts.draws)} editor ${per(parts.editor)} client ${per(parts.client)} page ${per(parts.page)} other ${per(parts.other)} browser ${per(parts.browser)} | the card ${busy}% before, load ${f(loadavg()[0], 1)}${errors.length ? ` | ERRORS ${errors.slice(0, 2).join('; ')}` : ''}`
				)
				const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
				console.log(`           ${top.map(([name, micros]) => `${name} ${per(micros)}`).join(' · ')}`)
			}
			// (the stroke is undone: nothing of it is kept)
			await page.evaluate(() => window.editor.undo())
			await context.close()
			break
			} catch (error) {
				console.log(`${path}: void, the page reloaded under it (${String(error.message).split('\n')[0].slice(0, 80)})`)
				await context.close()
			}
			}
		}
} finally {
	await browser.close()
}
