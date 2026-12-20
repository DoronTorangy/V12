// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Plays a mission of the campaign on both of the client's renderers and takes their pictures at the same moments:
// with `?lite` in the address (the library's own renderer, `packages/client/src/lite/client`) and without (Babylon).
// The mission is reached as a player reaches it: the campaign's menu, its chapter, the mission, Play, Begin. Then, at the
// owner's display (1512x982 at a pixel ratio of 2): a picture; a unit selected by a click (the HUD's sheet shows it);
// several by a box dragged; an order by a right click (they walk); a button of the command card; a click on the
// minimap (the view goes there); the game's menu opened and shut; the quality's preset changed (a picture before and
// after); the game saved and loaded. Says each step's pass or fail, every error of the page and of the card, and the
// modules the page fetched: with `?lite`, none of `@babylonjs/core`, `gui` or `loaders` may be among them.
// Then what the client's second pass put on the renderer, each on both: the minimap's ground in its colours (its
// picture, and the map shown once the fog is lifted by the debug tools' switch); an effect played by name with its
// particles alive, a ping's mark, the Moot's snow; the 📊 window opened and its numbers read; the debug panel's
// switches. A second mission (`--stage`, b1-saltground) with every one of the game's own renderers at once, each
// driven by the rules' own calls in the page (a Hearth lit, a beacon lit, a granary set alight, a patrol's cone, the
// alarm, the iron's silence, the Compact's line, the tide's previews), then a building placed through its ghost, the
// rings of forty selected and of a formation dragged, and the aim of an ability. A third (`--layers`, b1-compact)
// for the layers of cells: the reeds drawn, tracks laid behind who leaves them.
// The dev server up on 3100 (`npx vite --port 3100`):
//   node scripts/lite.mjs [--paths lite,babylon] [--mission b2-moot] [--out ../../temp/lite/client]
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { BROWSER, H, openMission, stageAll, W } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', '3100')
const MISSION = arg('mission', 'b2-moot')
const PATHS = arg('paths', 'lite').split(',')
const OUT = resolve(here, arg('out', '../../../temp/lite/client'))
const STEPS = arg('steps', 'all')
const PARTS = arg('parts', 'play,stage,layers').split(',')
const STAGE = arg('stage', 'b1-saltground')
const LAYERS = arg('layers', 'b1-compact')
/** What each path said of what both must show alike: compared once both have run */
const said = {}
mkdirSync(OUT, { recursive: true })

/** In the page: the player's own units that are drawn, each where it is on the screen */
const ownUnits = () => {
	const game = window.game
	const { terrain } = game.session
	return [...game.state.entities.values()]
		.filter((entity) => entity.owner === game.session.playerId && entity.isUnit && !entity.hidden)
		.map((entity) => ({
			id: entity.id,
			type: entity.def.id,
			x: entity.pos.x,
			z: entity.pos.z,
			screen: game.project(entity.pos.x, terrain.heightAt(entity.pos.x, entity.pos.z) + 0.6, entity.pos.z)
		}))
}

async function play(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const errors = []
	const modules = new Set()
	const results = []
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
	const page = await context.newPage()
	page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
	page.on('console', (message) => {
		const text = message.text()
		if (message.type() === 'error' || /validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) if (!message.location().url.endsWith('/favicon.ico')) errors.push(`${message.type()}: ${text.slice(0, 500)}`)
	})
	if (process.env.LITE_SAY) page.on('console', (message) => message.type() !== 'debug' && console.log(`    [${message.type()}] ${message.text().slice(0, 300)}`))
	page.on('request', (request) => modules.add(request.url()))
	const shot = (step) => page.screenshot({ path: `${OUT}/${step}-${name}.jpg`, type: 'jpeg', quality: 80 })
	const check = (step, pass, said = '') => {
		results.push({ step, pass, said })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${said ? `: ${said}` : ''}`)
	}
	const want = (step) => STEPS === 'all' || STEPS.split(',').includes(step)
	console.log(`\n== ${name} ==`)
	try {
		const began = Date.now()
		await openMission(page, lite, MISSION, PORT)
		check('the campaign menu into the mission', true, `${((Date.now() - began) / 1000).toFixed(0)} s to the first tick`)
		await page.waitForTimeout(5000)
		await shot('1-start')

		// a unit of the player's own on the screen, the nearest its middle and clear of the HUD: selected by a click
		const clear = (each) => each.screen && each.screen.x > 150 && each.screen.x < W - 150 && each.screen.y > 120 && each.screen.y < H - 330
		let own = (await page.evaluate(ownUnits)).filter(clear)
		if (!own.length) {
			const all = await page.evaluate(ownUnits)
			if (all.length) await page.evaluate(({ x, z }) => window.game.camera.lookAt({ x, z }), all[0])
			await page.waitForTimeout(800)
			own = (await page.evaluate(ownUnits)).filter(clear)
		}
		own.sort((a, b) => Math.hypot(a.screen.x - W / 2, a.screen.y - H / 2) - Math.hypot(b.screen.x - W / 2, b.screen.y - H / 2))
		const unit = own[0]
		if (!unit) throw new Error('None of the player’s units is on the screen')
		if (want('select') && unit) {
			await page.mouse.move(unit.screen.x, unit.screen.y)
			await page.mouse.click(unit.screen.x, unit.screen.y)
			await page.waitForTimeout(700)
			const selected = await page.evaluate(() => [...window.game.controller.selection])
			const sheet = await page.locator('[data-unit-sheet]').first().innerText().catch(() => '')
			check('a unit selected by a click', selected.length === 1 && selected[0] === unit.id, `${unit.type} #${unit.id}, selection [${selected}]`)
			check('the HUD shows the selection', sheet.trim().length > 0, JSON.stringify(sheet.replace(/\s+/g, ' ').slice(0, 80)))
			await shot('2-selected')
		}
		if (want('box')) {
			// a box dragged round every unit of the player's that is clear of the HUD
			const xs = own.map((each) => each.screen.x)
			const ys = own.map((each) => each.screen.y)
			const from = { x: Math.max(20, Math.min(...xs) - 40), y: Math.max(70, Math.min(...ys) - 50) }
			const to = { x: Math.min(W - 20, Math.max(...xs) + 40), y: Math.min(H - 300, Math.max(...ys) + 40) }
			await page.mouse.move(from.x, from.y)
			await page.mouse.down()
			await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
			await page.mouse.move(to.x, to.y, { steps: 4 })
			await page.waitForTimeout(250)
			await shot('3-box')
			await page.mouse.up()
			await page.waitForTimeout(500)
			const selected = await page.evaluate(() => [...window.game.controller.selection])
			check('several selected by a box dragged', selected.length > 1, `${selected.length} of ${own.length} in the box`)
		}
		if (want('order')) {
			const before = await page.evaluate(ownUnits)
			const selected = await page.evaluate(() => [...window.game.controller.selection])
			// the ground a little way off, where the view is clear
			const spot = { x: W / 2 + 260, y: H / 2 - 140 }
			await page.mouse.click(spot.x, spot.y, { button: 'right' })
			await page.waitForTimeout(300)
			await shot('4-ordered')
			await page.waitForTimeout(3500)
			const after = await page.evaluate(ownUnits)
			const moved = selected.filter((id) => {
				const [a, b] = [before.find((each) => each.id === id), after.find((each) => each.id === id)]
				return a && b && Math.hypot(a.x - b.x, a.z - b.z) > 0.5
			})
			check('a right click orders, and they walk', moved.length > 0, `${moved.length} of ${selected.length} moved`)
			await shot('5-walked')
		}
		if (want('card')) {
			// a button of the command card: the first that is not disabled, by a click; then its key where it has one
			const card = page.locator('[data-card-size] button:not([disabled])')
			const count = await card.count()
			await page.evaluate(() => {
				const game = window.game
				window.__sent = []
				const send = game.session.send.bind(game.session)
				game.session.send = (command) => (window.__sent.push(command.type), send(command))
			})
			// the first button (Move) waits for a target; Esc puts it away; the key of an ability aims it; the key of Stop is sent
			if (count) await card.first().click()
			await page.waitForTimeout(400)
			const targeting = await page.evaluate(() => window.game.controller.mode.kind)
			await page.keyboard.press('Escape')
			await page.waitForTimeout(300)
			await page.keyboard.press('KeyQ')
			await page.waitForTimeout(400)
			const aiming = await page.evaluate(() => window.game.controller.mode.kind)
			await shot('5b-ability')
			if (aiming !== 'normal') await page.keyboard.press('Escape')
			await page.waitForTimeout(300)
			await page.keyboard.press('KeyS')
			await page.waitForTimeout(500)
			const commands = await page.evaluate(() => window.__sent)
			check(
				'a button of the command card, the key of an ability, the key of Stop',
				count > 0 && targeting !== 'normal' && (aiming !== 'normal' || commands.includes('cast')) && commands.includes('stop'),
				`${count} buttons; Move clicked: mode ${targeting}; Q: mode ${aiming}; commands sent [${commands}]`
			)
			if (await page.evaluate(() => window.game.menu.open())) await page.keyboard.press('Escape')
		}
		if (want('minimap')) {
			const map = page.locator('canvas[data-minimap], [data-hud-part="minimap"] canvas, [data-minimap] canvas').first()
			const box = await map.boundingBox().catch(() => null)
			const before = await page.evaluate(() => ({ ...window.game.camera.focus }))
			if (box) {
				await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3)
				await page.waitForTimeout(900)
			}
			const after = await page.evaluate(() => ({ ...window.game.camera.focus }))
			const went = Math.hypot(after.x - before.x, after.z - before.z)
			check('a click on the minimap moves the view', !!box && went > 2, box ? `the view went ${went.toFixed(1)} cells` : 'no minimap found')
			await shot('6-minimap')
			await page.evaluate((focus) => window.game.camera.lookAt(focus), before)
			await page.waitForTimeout(600)
		}
		if (want('menu')) {
			// (F10 is the menu's own key; Esc first puts away whatever the hands hold, then opens it)
			await page.keyboard.press('F10')
			await page.waitForTimeout(700)
			const open = await page.evaluate(() => window.game.menu.open())
			await shot('7-menu')
			await page.keyboard.press('Escape')
			await page.waitForTimeout(700)
			const shut = await page.evaluate(() => !window.game.menu.open())
			check('the game menu opens and shuts', open && shut, `open ${open}, shut again ${shut}`)
		}
		if (want('quality')) {
			await page.evaluate(() => window.game.quality.set('high'))
			await page.waitForTimeout(1500)
			await shot('8-quality-high')
			const high = await page.evaluate(() => ({ ...window.game.quality.get(), preset: window.game.quality.preset() }))
			await page.evaluate(() => window.game.quality.set('low'))
			await page.waitForTimeout(1500)
			await shot('9-quality-low')
			const low = await page.evaluate(() => ({ ...window.game.quality.get(), preset: window.game.quality.preset() }))
			check('the quality preset changes', high.preset === 'high' && low.preset === 'low' && low.shadows === 'off', `high: shadows ${high.shadows}, ${high.antialias}; low: shadows ${low.shadows}, ${low.antialias}`)
			await page.evaluate(() => window.game.quality.set('high'))
			await page.waitForTimeout(800)
		}
		if (want('save')) {
			// (saved and loaded in one go: the page's handle on the game is another once it is loaded)
			const saved = await page.evaluate(async () => {
				const game = window.game
				if (!game.saves?.canSave()) return null
				const made = await game.saves.save('lite.mjs')
				if (!made) return null
				const tick = game.state.tick
				await new Promise((done) => setTimeout(done, 2000))
				const failed = await game.saves.load(made.id)
				return { id: made.id, tick, picture: !!made.picture, failed }
			})
			if (!saved) check('the game saved and loaded', false, 'the mission has no saves')
			else {
				const { failed } = saved
				await page.waitForTimeout(1500)
				await page.waitForFunction((tick) => window.game?.state?.tick >= tick && !window.game.disposed, saved.tick, { timeout: 120_000 }).catch(() => {})
				await page.waitForTimeout(2500)
				const now = await page.evaluate(() => ({ tick: window.game?.state?.tick ?? -1, disposed: window.game?.disposed }))
				check('the game saved and loaded', !failed && now.tick >= saved.tick && now.tick < saved.tick + 600 && !now.disposed, `saved at tick ${saved.tick} (a picture: ${saved.picture}), loaded and at ${now.tick}${failed ? `, said: ${failed}` : ''}`)
				await shot('10-loaded')
			}
		}
		if (want('effects')) {
			// an effect of the game's played by name where the hero stands, a ping, and what falls on the Moot
			const played = await page.evaluate(async () => {
				const game = window.game
				const hero = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.isUnit && !entity.hidden)
				game.camera.lookAt(hero.pos)
				const handle = game.fx.play('campfire', { at: { x: hero.pos.x + 2, z: hero.pos.z } })
				const smoke = game.fx.play('smoke', { at: { x: hero.pos.x - 2, z: hero.pos.z + 1 } })
				// (a ping as the game's events bring one: its mark over the spot, its ring on the minimap)
				game.minimapPing(hero.pos.x, hero.pos.z - 3)
				game.ping(hero.pos.x - 3, hero.pos.z - 3)
				await new Promise((done) => setTimeout(done, 1500))
				const weather = game.worldFx?.weather.falls
				return { particles: handle.particles + smoke.particles, alive: handle.alive, pings: game.mapPings.length, snow: weather ? weather.drawn : undefined }
			})
			check('effects played by name have their particles, and a ping its ring', played.particles > 0 && played.alive && played.pings > 0, `${played.particles} particles alive, ${played.pings} ping on the minimap`)
			if (lite) check('the Moot’s snow falls', played.snow > 0, `${played.snow} flakes drawn`)
			await shot('11-effects')
		}
		if (want('perf')) {
			// the 📊 window: opened by its button, its numbers read
			const button = await page.locator('button[data-tip^="Stats"]').first().elementHandle()
			await button.click()
			await page.waitForTimeout(2200)
			const stats = await page.locator('section[aria-label="Stats"]').first().innerText().catch(() => '')
			const sample = await page.evaluate(() => {
				const sample = window.game.debugTools.perf.sample(window.game.state.entities.size)
				return sample && { fps: Math.round(sample.fps), cpu: +sample.cpuTime.toFixed(2), draws: sample.drawCalls, triangles: sample.activeTriangles, gpu: sample.gpuTime && +sample.gpuTime.toFixed(2), phases: sample.phases.length }
			})
			check('the 📊 window opens and says what a frame took', /fps/i.test(stats) && !!sample && sample.draws > 0 && sample.phases > 5 && sample.cpu > 0, JSON.stringify(sample))
			await shot('12-perf')
			await button.click()
			await page.waitForTimeout(300)
		}
		if (want('debug')) {
			// the debug tools: their switches there, the fog lifted by its switch, and the minimap then the map's colours
			const minimap = () =>
				page.evaluate(() => {
					const map = window.game.hud.minimapView
					const read = (canvas) => {
						const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
						let lit = 0
						let sum = 0
						for (let i = 0; i < data.length; i += 4) {
							sum += data[i] + data[i + 1] + data[i + 2]
							if (data[i] + data[i + 1] + data[i + 2] > 60) lit++
						}
						return { lit: +(lit / (data.length / 4)).toFixed(3), mean: +(sum / (data.length / 4) / 3).toFixed(1) }
					}
					return { shown: read(map.canvas), ground: read(map.terrain) }
				})
			const before = await minimap()
			const tools = await page.evaluate(async () => {
				const { debugTools } = window.game
				const fog = debugTools.toggles.find((toggle) => toggle.id === 'fog')
				fog?.set(false)
				await new Promise((done) => setTimeout(done, 1500))
				return { allowed: debugTools.allowed, toggles: debugTools.toggles.map((toggle) => toggle.id), choices: debugTools.choices.map((choice) => choice.id), revealed: !!window.game.session.fog().revealed }
			})
			await page.waitForTimeout(600)
			const after = await minimap()
			said[name] = { ...said[name], ground: before.ground.mean, fogged: before.shown.lit, revealed: after.shown.lit }
			check('the minimap’s ground is in the map’s colours', before.ground.lit > 0.9 && before.ground.mean > 60, `its picture: ${before.ground.lit * 100}% of its pixels lit, mean ${before.ground.mean}; shown under the fog of war: ${before.shown.lit * 100}% lit`)
			check('the debug tools lift the fog, and the minimap shows the map', tools.allowed && tools.revealed && after.shown.lit > 0.8, `switches [${tools.toggles}], lists [${tools.choices}]; the minimap ${after.shown.lit * 100}% lit`)
			await shot('13-revealed')
			await page.evaluate(() => window.game.debugTools.toggles.find((toggle) => toggle.id === 'fog')?.set(true))
		}
		const notYet = await page.evaluate(() => window.game?.logs?.entries?.().filter((entry) => /not on the lite path/.test(entry.message)).map((entry) => entry.message) ?? [])
		if (notYet.length) console.log(`  not on the lite path yet (${notYet.length}):\n    ${notYet.join('\n    ')}`)
	} catch (error) {
		check('the run', false, String(error?.message ?? error).split('\n')[0])
		await shot('failed').catch(() => {})
	}
	const count = (part) => [...modules].filter((url) => url.includes(part)).length
	const babylon = { core: count('@babylonjs_core') + count('@babylonjs/core'), gui: count('@babylonjs_gui') + count('@babylonjs/gui'), loaders: count('@babylonjs_loaders') + count('@babylonjs/loaders'), lite: count('@babylonjs_lite') + count('@babylonjs/lite') }
	console.log(`  modules fetched: ${modules.size}; of @babylonjs/core ${babylon.core}, gui ${babylon.gui}, loaders ${babylon.loaders}, lite ${babylon.lite}`)
	if (lite) check('no module of Babylon’s core, gui or loaders', babylon.core + babylon.gui + babylon.loaders === 0)
	check('no error of the page or the card', errors.length === 0, `${errors.length}`)
	for (const error of [...new Set(errors)].slice(0, 12)) console.log(`    ${error}`)
	await context.close()
	return results
}

/** A mission opened on a path, with what the page says kept: its errors, the modules it fetched, each check's pass or fail */
async function opened(browser, lite, mission, title) {
	const name = lite ? 'lite' : 'babylon'
	const errors = []
	const modules = new Set()
	const results = []
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
	const page = await context.newPage()
	page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
	page.on('console', (message) => {
		const text = message.text()
		if (message.type() === 'error' || /validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) if (!message.location().url.endsWith('/favicon.ico') && !/404 \(Not Found\)/.test(text)) errors.push(`${message.type()}: ${text.slice(0, 500)}`)
	})
	page.on('request', (request) => modules.add(request.url()))
	const check = (step, pass, told = '') => {
		results.push({ step, pass, said: told })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${told ? `: ${told}` : ''}`)
	}
	console.log(`\n== ${name}: ${title} (${mission}) ==`)
	return {
		name,
		page,
		check,
		shot: (step) => page.screenshot({ path: `${OUT}/${step}-${name}.jpg`, type: 'jpeg', quality: 80 }),
		async run(steps) {
			try {
				await openMission(page, lite, mission, PORT)
				await page.waitForTimeout(3000)
				await steps()
			} catch (error) {
				check('the run', false, String(error?.message ?? error).split('\n')[0])
				await page.screenshot({ path: `${OUT}/failed-${title.replace(/\W+/g, '-')}-${name}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {})
			}
			const count = (part) => [...modules].filter((url) => url.includes(part)).length
			const babylon = count('@babylonjs_core') + count('@babylonjs/core') + count('@babylonjs_gui') + count('@babylonjs/gui') + count('@babylonjs_loaders') + count('@babylonjs/loaders')
			if (lite) check('no module of Babylon’s core, gui or loaders', babylon === 0, `${babylon}`)
			check('no error of the page or the card', errors.length === 0, `${errors.length}`)
			for (const error of [...new Set(errors)].slice(0, 12)) console.log(`    ${error}`)
			await context.close()
			return results
		}
	}
}

/** In the page: the first of the offsets from the middle of the view (pixels) with no entity under it and ground */
async function clearSpot(page, offsets) {
	const found = await page.evaluate(
		({ offsets, w, h }) => {
			const game = window.game
			for (const [dx, dy] of offsets) {
				const x = w / 2 + dx
				const y = h / 2 + dy
				if (game.groundAt(x, y) && !game.entityAt(x, y)) return { x, y }
			}
			return undefined
		},
		{ offsets, w: W, h: H }
	)
	return found ?? { x: W / 2 + offsets[0][0], y: H / 2 + offsets[0][1] }
}

/** The game's own renderers all at once, then the hands' marks: the rings of many, a formation dragged, a building's ghost, an ability's aim */
async function stage(browser, lite) {
	const { page, check, shot, run } = await opened(browser, lite, STAGE, 'the game’s own renderers and the hands’ marks')
	return run(async () => {
		const staged = await page.evaluate(stageAll)
		const threw = Object.entries(staged.made).filter(([, value]) => typeof value === 'string' && value.startsWith('threw'))
		const { have } = staged
		check(
			'the rules gave every own renderer something to draw',
			!threw.length && have['warden.hearth'] > 0 && have['warden.beaconLit'] > 0 && have['warden.burning'] > 0 && have['warden.cone'] > 0 && staged.bar,
			`${JSON.stringify(have)}; the alarm's bar ${staged.bar}${threw.length ? `; ${JSON.stringify(threw)}` : ''}`
		)
		// a Hearth's ring and flame, a beacon's fire, four flames and their smoke, a wedge, a disc and its rime, the line, two outlines
		if (lite) check('the eight draw through the kit, none left out', staged.kit.copies >= 13 && !staged.failed.length, `${staged.kit.copies} copies in ${staged.kit.sets} shapes; left out: [${staged.failed}]`)
		await shot('14-own-renderers')

		// the rings of forty selected (the ground draws sixteen circles), and of a formation dragged with the right button
		const ringed = await page.evaluate(async () => {
			const game = window.game
			const own = [...game.state.entities.values()].filter((entity) => entity.owner === game.session.playerId && entity.isUnit && !entity.hidden).slice(0, 40)
			game.controller.select(own.map((entity) => entity.id))
			await new Promise((done) => setTimeout(done, 600))
			return { selected: game.controller.selection.length, copies: game.input?.selectionRings?.copies }
		})
		// (pressed on bare ground: a right press on a thing is an order at it, with no formation)
		const from = await clearSpot(page, [[-200, 40], [-240, 120], [-160, -120], [200, 140], [-300, 0]])
		await page.mouse.move(from.x, from.y)
		await page.mouse.down({ button: 'right' })
		await page.mouse.move(from.x + 140, from.y - 30, { steps: 6 })
		await page.mouse.move(from.x + 320, from.y - 60, { steps: 6 })
		await page.waitForTimeout(500)
		const dragged = await page.evaluate(() => ({ formation: window.game.input?.formation?.shown }))
		await shot('15-rings')
		await page.mouse.up({ button: 'right' })
		await page.waitForTimeout(400)
		check('forty selected, each ringed', ringed.selected >= 30 && (!lite || ringed.copies === ringed.selected - 16), `${ringed.selected} selected${lite ? `, ${ringed.copies} rings past the ground's sixteen` : ''}`)
		if (lite) check('a formation dragged shows where each would stand', dragged.formation > 1, `${dragged.formation} rings`)

		// a building placed through its ghost: the first thing the selected can build, where the view is clear
		const placing = await page.evaluate(async () => {
			const game = window.game
			window.__sent = []
			const send = game.session.send.bind(game.session)
			// (an order's own kind: a building is an order to build)
			game.session.send = (command) => (window.__sent.push(command.type === 'order' ? (command.order?.type ?? 'order') : command.type), send(command))
			const builder = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.isUnit && entity.def.builds?.length)
			if (!builder) return { builder: false }
			game.controller.select([builder.id])
			await new Promise((done) => setTimeout(done, 400))
			// (the builder's card opens its list of buildings first)
			if (game.controller.card().some((each) => each.id === 'build-menu' && !each.disabled)) game.controller.press('build-menu')
			// (a building that stands alone, not a wall's piece laid in a line, where there is one)
			const wall = (id) => game.session.registry.units.has(id.slice(6)) && !!game.session.registry.unit(id.slice(6)).wall
			const buttons = game.controller.card().filter((each) => /^build:/.test(each.id) && !each.disabled)
			const button = buttons.find((each) => !wall(each.id)) ?? buttons[0]
			if (button) game.controller.press(button.id)
			return { builder: builder.def.id, button: button?.id, mode: game.controller.mode.kind }
		})
		const spot = await clearSpot(page, [[180, 60], [240, 160], [-260, 160], [300, -40], [120, 200]])
		await page.mouse.move(spot.x - 30, spot.y)
		await page.mouse.move(spot.x, spot.y, { steps: 4 })
		await page.waitForTimeout(600)
		const ghost = await page.evaluate(() => ({ shown: window.game.input?.ghost?.shown, mode: window.game.controller.mode.kind }))
		await shot('16-ghost')
		await page.mouse.click(spot.x, spot.y)
		await page.waitForTimeout(800)
		const placed = await page.evaluate(() => ({ sent: window.__sent, mode: window.game.controller.mode.kind }))
		check(
			'a building placed through its ghost',
			placing.mode === 'place' && (!lite || ghost.shown > 0) && placed.sent.some((type) => type === 'build' || type === 'buildLine'),
			`${placing.builder} pressed ${placing.button}: mode ${placing.mode}${lite ? `, the ghost ${ghost.shown} shapes` : ''}; sent [${placed.sent}]`
		)
		if (placed.mode !== 'normal') await page.keyboard.press('Escape')

		// the aim of an ability: a hero's first that is aimed on the ground, the pointer over the view
		const aimed = await page.evaluate(async () => {
			const game = window.game
			const hero = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.isUnit && entity.level !== undefined)
			if (!hero) return { hero: false }
			game.controller.select([hero.id])
			game.camera.lookAt(hero.pos)
			await new Promise((done) => setTimeout(done, 500))
			for (const button of game.controller.card()) {
				if (button.disabled || !/^ability/.test(button.id)) continue
				game.controller.press(button.id)
				if (game.controller.mode.kind === 'ability') return { hero: hero.def.id, button: button.id, mode: 'ability' }
			}
			return { hero: hero.def.id, mode: game.controller.mode.kind }
		})
		await page.mouse.move(W / 2 + 90, H / 2 - 60, { steps: 4 })
		await page.waitForTimeout(600)
		const aim = await page.evaluate(() => ({ shown: window.game.input?.indicator?.shown, indicator: !!window.game.controller.indicator() }))
		await shot('17-aim')
		check('an ability aimed shows what it covers', aimed.mode === 'ability' && aim.indicator && (!lite || aim.shown > 0), `${aimed.hero} ${aimed.button}: mode ${aimed.mode}${lite ? `, ${aim.shown} shapes of its aim` : ''}`)
		await page.keyboard.press('Escape')
	})
}

/** The layers of cells: the reeds standing where the map has them, tracks laid behind who leaves them */
async function layers(browser, lite) {
	const { page, check, shot, run } = await opened(browser, lite, LAYERS, 'the layers of cells')
	return run(async () => {
		const laid = await page.evaluate(async () => {
			const game = window.game
			const { terrain } = game.session
			game.debugTools.toggles.find((toggle) => toggle.id === 'fog')?.set(false)
			const reeds = terrain.cells.reeds
			let count = 0
			let sumX = 0
			let sumZ = 0
			let at
			for (let i = 0; reeds && i < reeds.length; i++)
				if (reeds[i]) {
					count++
					sumX += i % terrain.width
					sumZ += Math.floor(i / terrain.width)
				}
			// the reeds nearest their middle: a cell that has some
			if (count) {
				const [mx, mz] = [sumX / count, sumZ / count]
				let best = Infinity
				for (let i = 0; i < reeds.length; i++)
					if (reeds[i]) {
						const d = Math.hypot((i % terrain.width) - mx, Math.floor(i / terrain.width) - mz)
						if (d < best) {
							best = d
							at = { x: (i % terrain.width) + 0.5, z: Math.floor(i / terrain.width) + 0.5 }
						}
					}
				game.camera.setPose({ x: at.x, z: at.z, distance: 22, yaw: 0, pitch: 0.95 })
			}
			await new Promise((done) => setTimeout(done, 4000))
			return { cells: count, at, drawn: game.cellLayers.drawn, parts: game.cellLayers.of('reeds').length }
		})
		check('the reeds are drawn where the map has them', laid.cells > 0 && laid.parts > 0 && laid.drawn > 0, `${laid.cells} cells of reeds, ${laid.drawn} tufts drawn by ${laid.parts} part`)
		await shot('18-reeds')
		// tracks: the player's own given to leave them (the rules' component), walked a little way, the layer's cells read
		const tracked = await page.evaluate(async () => {
			const game = window.game
			const world = game.session.world
			const { terrain } = game.session
			const alarm = await import(/* @vite-ignore */ '/src/game/systems/alarm.ts')
			const own = [...world.entities.values?.() ?? []].filter((entity) => entity.owner === game.session.playerId && entity.alive && entity.def.kind === 'unit').slice(0, 6)
			for (const entity of own) entity.set(alarm.leavesTracks, true)
			const first = own[0]
			if (!first) return { own: 0 }
			game.controller.select(own.map((entity) => entity.id))
			game.controller.smart({ x: first.pos.x + 7, z: first.pos.z + 3 })
			game.camera.setPose({ x: first.pos.x + 3, z: first.pos.z + 1, distance: 18, yaw: 0, pitch: 0.95 })
			await new Promise((done) => setTimeout(done, 6000))
			let cells = 0
			for (const value of terrain.cells.tracks ?? []) if (value) cells++
			return { own: own.length, cells, parts: game.cellLayers.of('tracks').length }
		})
		check('tracks are laid behind who leaves them, and painted', tracked.cells > 0 && tracked.parts > 0, `${tracked.own} walking, ${tracked.cells} cells of tracks, ${tracked.parts} part painting them`)
		await shot('19-tracks')
	})
}

/**
 * A part run, and run again (twice at most) where the page went from under it: the dev server reloads a page when a
 * file it serves is saved, and a mission that never opened says nothing of either path. How many of its checks failed
 */
async function attempt(part) {
	for (let tries = 0; ; tries++) {
		const results = await part()
		const lost = results.find((each) => !each.pass && each.step === 'the run' && /context was destroyed|navigation|Timeout \d+ms exceeded/.test(each.said ?? ''))
		if (!lost || tries >= 2) return results.filter((each) => !each.pass).length
		console.log('  (the page went from under the run: again)')
	}
}

const browser = await chromium.launch(BROWSER)
let failed = 0
try {
	for (const path of PATHS) {
		const lite = path === 'lite'
		if (PARTS.includes('play')) failed += await attempt(() => play(browser, lite))
		if (PARTS.includes('stage')) failed += await attempt(() => stage(browser, lite))
		if (PARTS.includes('layers')) failed += await attempt(() => layers(browser, lite))
	}
	// what both paths must show alike: the minimap's ground, and how much of the map it shows under the fog and without
	if (said.lite && said.babylon) {
		const alike = Math.abs(said.lite.ground - said.babylon.ground) < 1 && Math.abs(said.lite.fogged - said.babylon.fogged) < 0.02 && Math.abs(said.lite.revealed - said.babylon.revealed) < 0.02
		console.log(`\n  ${alike ? 'pass' : 'FAIL'}  the minimap is the same on both: lite ${JSON.stringify(said.lite)}, babylon ${JSON.stringify(said.babylon)}`)
		if (!alike) failed++
	}
} finally {
	await browser.close()
}
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
