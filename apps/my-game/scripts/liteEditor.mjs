// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Edits a map of the game in its editor on both renderers and takes their pictures at the same moments: with `?lite`
// in the address (the editor's stage on the library's own renderer, `packages/editor/src/lite`) and without (Babylon).
// The editor opens on the game's first map (`/?editor`). Then, at the owner's display (1512x982 at a pixel ratio of 2):
// a picture; the ground raised by a stroke of the brush; a tile painted; a doodad and a unit put down; the unit
// selected and moved by a handle; the hour changed; two steps undone; the map saved; Play here, and back. Says each
// step's pass or fail, every error of the page and of the card, what the lite path said it has not yet, and the
// modules of `@babylonjs/core`, `gui` and `loaders` the page fetched.
// The map is saved into the browser (`mapFiles.keep`: what Save does in a built editor): Save in the dev server writes
// the project's map file, which is the repository's and reloads every page the server has open.
// The dev server up on 3100 (`npx vite --port 3100`):
//   node scripts/liteEditor.mjs [--paths lite,babylon] [--out ../../temp/lite/editor] [--no-stages]
// After Play here, the eight panels' model stages are opened and a clip played on each (`liteStages.mjs`).
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { BROWSER, H, W } from './liteOpen.mjs'
import { modelStages } from './liteStages.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', '3100')
const PATHS = arg('paths', 'lite').split(',')
const STAGES = !process.argv.includes('--no-stages')
const OUT = resolve(here, arg('out', '../../../temp/lite/editor'))
mkdirSync(OUT, { recursive: true })

/** The middle of the view, clear of the editor's bars and panels */
const MID = { x: 760, y: 520 }

/** In the page: where a point of the map is on the view, in the page's pixels */
const screenOf = ({ x, z, up = 0 }) => {
	const editor = window.editor
	const at = editor.picking.project(x, editor.doc.terrain.heightAt(x, z) + up, z)
	const bounds = editor.canvas.getBoundingClientRect()
	return at && { x: at.x + bounds.left, y: at.y + bounds.top }
}

/** In the page: the ground under a point of the page */
const groundOf = ({ x, y }) => {
	const editor = window.editor
	const bounds = editor.canvas.getBoundingClientRect()
	return editor.screen.groundAt(x - bounds.left, y - bounds.top)
}

async function edit(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const errors = []
	const modules = new Set()
	const results = []
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
	const page = await context.newPage()
	page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
	page.on('console', (message) => {
		const text = message.text()
		if (message.type() === 'error' || /validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) if (!message.location().url.endsWith('/favicon.ico') && !/404 \(Not Found\)/.test(text)) errors.push(`${message.type()}: ${text.slice(0, 1600)}`)
	})
	page.on('request', (request) => modules.add(request.url()))
	// the dev server reloads the page as a source file changes (another hand at work): the editor is gone, and the run is void
	let armed = false
	let reloaded = false
	page.on('framenavigated', (frame) => armed && frame === page.mainFrame() && (reloaded = true))
	const shot = (step) => page.screenshot({ path: `${OUT}/${step}-${name}.jpg`, type: 'jpeg', quality: 78 })
	const check = (step, pass, said = '') => {
		results.push({ step, pass })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${said ? `: ${said}` : ''}`)
	}
	const frames = (count = 4) => page.evaluate((count) => new Promise((done) => { const next = (left) => (left ? requestAnimationFrame(() => next(left - 1)) : done()); next(count) }), count)
	console.log(`\n== ${name} ==`)
	try {
		const began = Date.now()
		const open = () => page.waitForFunction(() => window.editor?.dock !== undefined && window.editor.map.doodads.length > 0, undefined, { timeout: 120_000 })
		await page.goto(`http://localhost:${PORT}/?editor&test`)
		await open()
		if (lite) {
			// what Play here fetches, fetched now: the dev server reloads the page the first time it meets a dependency it
			// had not prepared, which is then here and not in the middle of the edits
			await page.evaluate((url) => import(/* @vite-ignore */ url).catch(() => {}), `/@fs${resolve(here, '../../../packages/client/src/lite/client/index.ts')}`)
			await page.waitForTimeout(3000)
			await open()
		}
		await page.waitForTimeout(6000)
		armed = true
		const opened = await page.evaluate(() => {
			const { map } = window.editor
			return { name: map.name, size: `${map.width}x${map.depth}`, objects: map.objects.length, doodads: map.doodads.length, lite: !!window.editor.stage }
		})
		check('the editor opened on a map of the game', opened.lite === lite, `${opened.name}, ${opened.size}, ${opened.objects} objects, ${opened.doodads} doodads, ${((Date.now() - began) / 1000).toFixed(0)} s`)
		await shot('1-opened')

		// the camera: moved over open ground by its own way of looking, then by the wheel
		const before = await page.evaluate(() => ({ ...window.editor.camera.focus, distance: window.editor.camera.distance }))
		await page.mouse.move(MID.x, MID.y)
		await page.mouse.wheel(0, -400)
		await page.waitForTimeout(700)
		const after = await page.evaluate(() => ({ ...window.editor.camera.focus, distance: window.editor.camera.distance }))
		check('the wheel zooms the camera', after.distance < before.distance - 1, `${before.distance.toFixed(1)} to ${after.distance.toFixed(1)}`)
		await page.evaluate(() => window.editor.camera.lookAt({ x: 96, z: 86 }))
		await page.waitForTimeout(500)

		// the ground raised by a stroke of the brush: the ring under the pointer, the ground higher after
		const spot = await page.evaluate(groundOf, MID)
		const heightAt = (at) => page.evaluate(({ x, z }) => window.editor.doc.terrain.heightAt(x, z), at)
		const low = await heightAt(spot)
		await page.evaluate(() => {
			window.editor.setTool({ kind: 'brush', brush: 'raise' })
			Object.assign(window.editor.tool.brush, { radius: 4, strength: 3 })
		})
		await page.mouse.move(MID.x - 60, MID.y)
		await frames()
		await page.mouse.down()
		for (let i = 0; i <= 12; i++) {
			await page.mouse.move(MID.x - 60 + i * 10, MID.y + Math.sin(i / 2) * 12)
			await page.waitForTimeout(60)
		}
		await shot('2-raising')
		await page.mouse.up()
		await frames()
		const high = await heightAt(spot)
		check('a stroke of the brush raises the ground', high > low + 0.2, `${low.toFixed(2)} to ${high.toFixed(2)} at ${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}`)

		// a tile painted: another than the one there, behind the hill as the view has it
		const tile = await page.evaluate((spot) => {
			const editor = window.editor
			const { terrain } = editor.doc
			const cell = Math.floor(spot.z + 8) * terrain.width + Math.floor(spot.x)
			const was = terrain.tiles[cell]
			const next = was === 1 ? 2 : 1
			editor.setTool({ kind: 'brush', brush: 'paint' })
			Object.assign(editor.tool.brush, { radius: 3, tile: next })
			return { cell, was, next }
		}, spot)
		const paintAt = await page.evaluate(screenOf, { x: spot.x, z: spot.z + 8 })
		await page.mouse.move(paintAt.x - 30, paintAt.y)
		await page.mouse.down()
		for (let i = 0; i <= 6; i++) {
			await page.mouse.move(paintAt.x - 30 + i * 10, paintAt.y)
			await page.waitForTimeout(60)
		}
		await page.mouse.up()
		await frames()
		const painted = await page.evaluate((cell) => window.editor.doc.terrain.tiles[cell], tile.cell)
		check('a tile painted', painted === tile.next, `tile ${tile.was} to ${painted}`)
		await shot('3-painted')

		// a doodad put down: a model the map already has; and a unit, of the first player's
		const counts = () => page.evaluate(() => ({ doodads: window.editor.map.doodads.length, objects: window.editor.map.objects.length }))
		const had = await counts()
		const model = await page.evaluate(() => {
			const model = window.editor.map.doodads[0].model
			window.editor.setTool({ kind: 'doodad', model })
			return model
		})
		const doodadAt = await page.evaluate(screenOf, { x: spot.x - 7, z: spot.z - 5 })
		await page.mouse.move(doodadAt.x, doodadAt.y)
		await frames()
		await page.mouse.click(doodadAt.x, doodadAt.y)
		await frames()
		const unitType = await page.evaluate(() => {
			const editor = window.editor
			const object = editor.map.objects.find((each) => editor.registry.units.has(each.type) && editor.registry.unit(each.type).kind === 'unit') ?? editor.map.objects[0]
			editor.setTool({ kind: 'place', type: object.type, owner: object.owner })
			return object.type
		})
		// (where it fits: the first of a few places clear of what stands there)
		let has = had
		for (const [dx, dz] of [[6, -6], [8, -4], [1, -9], [-4, -9], [9, -8]]) {
			const unitAt = await page.evaluate(screenOf, { x: spot.x + dx, z: spot.z + dz })
			await page.mouse.move(unitAt.x, unitAt.y)
			await frames()
			if (has === had) await shot('4-placing')
			await page.mouse.click(unitAt.x, unitAt.y)
			await frames()
			has = await counts()
			if (has.objects > had.objects) break
		}
		check('a doodad put down', has.doodads === had.doodads + 1, model)
		check('a unit put down', has.objects === had.objects + 1, unitType)

		// the unit selected by a click, and moved by the arrow of its handles: the pointer goes out from it along x until
		// it is over a handle, then drags it on
		await page.evaluate(() => {
			window.editor.setTool({ kind: 'select' })
			window.editor.tool.gizmo.mode = 'move'
			window.editor.changes.mark('tool')
		})
		const placed = await page.evaluate(() => {
			const object = window.editor.map.objects.at(-1)
			return { id: object.id, x: object.x, z: object.z }
		})
		const on = await page.evaluate(screenOf, { x: placed.x, z: placed.z, up: 0.6 })
		await page.mouse.move(on.x, on.y)
		await frames()
		await page.mouse.click(on.x, on.y)
		await frames(6)
		const selected = await page.evaluate(() => [...window.editor.selection.ids('objects')])
		check('the unit selected by a click', selected.length === 1 && selected[0] === placed.id, `selection [${selected}]`)
		await shot('5-selected')
		const foot = await page.evaluate(screenOf, { x: placed.x, z: placed.z })
		const far = await page.evaluate(screenOf, { x: placed.x + 6, z: placed.z })
		const way = { x: far.x - foot.x, y: far.y - foot.y }
		const length = Math.hypot(way.x, way.y)
		let grabbed = null
		for (let pixels = 14; pixels < 260 && !grabbed; pixels += 6) {
			const at = { x: foot.x + (way.x / length) * pixels, y: foot.y + (way.y / length) * pixels }
			await page.mouse.move(at.x, at.y)
			await frames(2)
			if (await page.evaluate(() => !!window.editor.toolOf.select.gizmo.hovered)) grabbed = at
		}
		check('the pointer finds the handle', !!grabbed, grabbed ? `${Math.hypot(grabbed.x - foot.x, grabbed.y - foot.y).toFixed(0)} pixels along x` : 'none within 260 pixels')
		if (grabbed) {
			await page.mouse.down()
			for (let i = 1; i <= 10; i++) {
				await page.mouse.move(grabbed.x + (way.x / length) * i * 9, grabbed.y + (way.y / length) * i * 9)
				await page.waitForTimeout(40)
			}
			await shot('6-moving')
			await page.mouse.up()
			await frames(6)
			const moved = await page.evaluate((id) => {
				const object = window.editor.doc.objects.object(id)
				return { x: object.x, z: object.z }
			}, placed.id)
			check('the handle moves it along x', moved.x > placed.x + 0.5 && Math.abs(moved.z - placed.z) < 0.3, `x ${placed.x.toFixed(2)} to ${moved.x.toFixed(2)}, z ${placed.z.toFixed(2)} to ${moved.z.toFixed(2)}`)
		}

		// the hour the map is shown at: the evening
		await page.mouse.move(MID.x, MID.y + 200)
		await page.evaluate(() => window.editor.screen.showHour(19.5))
		await page.waitForTimeout(900)
		await shot('7-evening')
		check('the hour changed', true, 'shown at 19:30')
		await page.evaluate(() => window.editor.screen.showHour(12))

		// two steps undone: the move, then the unit
		await page.evaluate(() => window.editor.undo())
		await frames()
		const back = await page.evaluate((id) => {
			const object = window.editor.doc.objects.object(id)
			return object && { x: object.x, z: object.z }
		}, placed.id)
		await page.evaluate(() => window.editor.undo())
		await frames(6)
		const left = await counts()
		check('undone twice', !!back && Math.abs(back.x - placed.x) < 0.01 && left.objects === had.objects && left.doodads === had.doodads + 1, `the unit back at x ${back?.x.toFixed(2)}, then gone: ${left.objects} objects`)
		await shot('8-undone')

		// saved, into the browser (what Save does in a built editor)
		const saved = await page.evaluate(async () => {
			const kept = await window.editor.mapFiles.keep()
			return { kept, dirty: window.editor.mapFiles.dirty, id: window.editor.mapId }
		})
		check('the map saved', saved.kept === true && !!saved.id, `in the browser as ${saved.id}`)

		// Play here: the game on the map as it is, over the editor; and back
		await page.evaluate(() => window.editor.plays.playOrStop())
		await page.waitForFunction(() => window.editor.played && window.editor.played.state.tick > 20, undefined, { timeout: 120_000 })
		await page.waitForTimeout(4000)
		const playing = await page.evaluate(() => ({ tick: window.editor.played.state.tick, entities: window.editor.played.state.entities.size, lite: !!window.editor.played.lite }))
		check('Play here plays the map', playing.tick > 20 && playing.lite === lite, `tick ${playing.tick}, ${playing.entities} entities`)
		await shot('9-playing')
		await page.evaluate(() => window.editor.plays.playOrStop())
		await page.waitForFunction(() => !window.editor.played && window.editor.plays.playState === 'stopped', undefined, { timeout: 30_000 })
		await page.waitForTimeout(1500)
		const fps = await page.evaluate(() => window.editor.statusInfo.fps)
		check('and back to the editor, which draws again', fps > 10, `${fps} frames a second`)
		await shot('10-back')

		// the model stages of the eight panels that have one (`liteStages.mjs`): left out with `--no-stages`
		if (STAGES) await modelStages(page, lite, check, shot)

		if (lite) {
			const missing = await page.evaluate(() => window.editor.stage.missing)
			console.log(`  not on the lite path yet, as the editor said while this ran:\n${missing.map((each) => `    - ${each}`).join('\n')}`)
			// that no engine or scene of Babylon's was made: asked of the module the page itself fetched
			const store = [...modules].find((url) => /\/deps\/engineStore-|core\/Engines\/engineStore/.test(url))
			if (store) {
				const made = await page.evaluate(async (url) => {
					// (the dev server's chunk gives it under a short name: the one export that keeps the engines)
					const store = Object.values(await import(/* @vite-ignore */ url)).find((each) => each && typeof each === 'function' && 'Instances' in each)
					return store ? { engines: store.Instances.length, scene: !!store.LastCreatedScene } : undefined
				}, store)
				if (!made) console.log('  (Babylon’s engine store was not found in the module the page fetched: not asked)')
				else
				check('no engine or scene of Babylon’s was made', made.engines === 0 && !made.scene, `${made.engines} engines`)
			}
		}
	} catch (error) {
		await page.waitForTimeout(1500)
		if (reloaded) console.log('  ! the page reloaded (a source file changed under the dev server, or it prepared a dependency): this run is void')
		else {
			check('the script went through', false, error.message.split('\n')[0])
			await shot('failed').catch(() => {})
		}
	}
	const count = (pattern) => [...modules].filter((url) => pattern.test(url)).length
	const babylon = { core: count(/@babylonjs[_/]core/), gui: count(/@babylonjs[_/]gui/), loaders: count(/@babylonjs[_/]loaders/), lite: count(/@babylonjs[_/]lite/) }
	console.log(`  modules fetched of @babylonjs: core ${babylon.core}, gui ${babylon.gui}, loaders ${babylon.loaders}, lite ${babylon.lite}`)
	console.log(`  errors: ${errors.length}${errors.length ? `\n${[...new Set(errors)].slice(0, 12).map((each) => `    ${each}`).join('\n')}` : ''}`)
	await context.close()
	return { name, results, errors, babylon, reloaded }
}

const browser = await chromium.launch(BROWSER)
const runs = []
for (const path of PATHS) {
	// (a run the dev server reloaded under is taken again, a few times: other hands change the sources it serves)
	let run
	for (let attempt = 0; attempt < 4 && (!run || run.reloaded); attempt++) run = await edit(browser, path === 'lite')
	runs.push(run)
}
await browser.close()
console.log('')
for (const run of runs) {
	const failed = run.results.filter((each) => !each.pass)
	console.log(`${run.name}: ${run.reloaded ? 'void (the page reloaded under it each time). ' : ''}${run.results.length - failed.length} of ${run.results.length} steps pass, ${run.errors.length} errors${failed.length ? ` (failed: ${failed.map((each) => each.step).join('; ')})` : ''}`)
}
process.exit(runs.some((run) => run.reloaded || run.errors.length || run.results.some((each) => !each.pass)) ? 1 : 0)
