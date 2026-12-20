// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Plays the example on both of the client's renderers and takes their pictures at the same moments: with `?lite` in
// the address (the library's own renderer, `packages/client/src/lite/client`) and without (Babylon). At the owner's
// display (1512x982 at a pixel ratio of 2):
// - the Dev sandbox opened from the list of scenes: a picture at its base, and one in the hollow where it rains;
// - a game of melee against the computer (Melee, a random map, by the generator from one seed, at 11:00 on both): a worker
//   selected by a click, a farm placed from the command card (Build, Farm, a click on the ground), a peasant
//   trained at the town hall, an army of each side put down beside the base (the world's own `spawn`: a game of
//   melee takes minutes to raise one) and sent to fight by an attack order of the card, pictures as they fight
//   and once some lie dead, an ability cast from the card (the priest's Dispel Magic), a unit's live portrait.
// Says each step's pass or fail, every error of the page and of the card, and the modules the page fetched: with
// `?lite`, none of `@babylonjs/core`, `gui` or `loaders` may be among them.
// The dev server up on 3000 (`npx vite --port 3000`), or one that reloads nothing (`scripts/still.config.ts`, `--port 3010`):
//   node scripts/lite.mjs [--paths lite,babylon] [--port 3000] [--seed 4242] [--out ../../temp/lite/example] [--no-scenes | --only-scenes] [--no-crowds | --only-crowds]
// Then the scenes that were a notice on `?lite` (the editors, lanes, the shop, the intro, the title, the replays), each opened from the list.
// Then, on `?lite` alone, the crowds of the Dev sandbox (`--no-crowds` leaves them out, `--only-crowds` runs them alone): the
// Playwright specs on Babylon of baked units and their levels, folded in (bakedNear, unitDetail, crowdBlend).
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { babylonModules, BROWSER, H, openPage, openScene, realErrors, W } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', process.env.PORT ?? '3000')
const PATHS = arg('paths', 'lite').split(',')
/** The random map's seed: the same map on both paths */
const SEED = Number(arg('seed', 4242))
const OUT = resolve(here, arg('out', '../../../temp/lite/example'))
mkdirSync(OUT, { recursive: true })

/** In the page: the entities of a kind the player sees, each where it is on the screen */
const seen = ({ owner, types }) => {
	const game = window.game
	const { terrain } = game.session
	const me = game.session.playerId
	return [...game.state.entities.values()]
		.filter(
			(entity) => !entity.hidden && (owner === 'mine' ? entity.owner === me : owner === 'theirs' ? entity.owner !== me && entity.owner !== 0 : true)
		)
		.filter((entity) => !types || types.includes(entity.def.id))
		.map((entity) => ({
			id: entity.id,
			type: entity.def.id,
			x: entity.pos.x,
			z: entity.pos.z,
			mana: entity.state.mana,
			queue: entity.queue?.length ?? 0,
			construction: entity.construction,
			screen: game.project(entity.pos.x, terrain.heightAt(entity.pos.x, entity.pos.z) + 0.6, entity.pos.z)
		}))
}

async function play(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const { page, errors, modules } = await openPage(browser)
	const results = []
	const said = []
	page.on(
		'console',
		(message) =>
			/not on the lite path yet/.test(message.text()) &&
			said.push(
				message
					.text()
					.replace(/^.*?\[lite\]\s*/, '')
					.slice(0, 160)
			)
	)
	// (the game's pictures at the same hour on both paths, whatever their clocks ran meanwhile: the sun where it was)
	let hour
	const shot = async (step) => {
		if (hour !== undefined) await page.evaluate((hour) => window.game.session.world.clock.setHour(hour), hour)
		if (hour !== undefined) await page.waitForTimeout(300)
		await page.screenshot({ path: `${OUT}/${step}-${name}.jpg`, type: 'jpeg', quality: 72, scale: 'css' })
	}
	const check = (step, pass, note = '') => {
		results.push({ step, pass })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${note ? `: ${note}` : ''}`)
	}
	/** A button of the command card, by a part of its name */
	const card = (label) => page.locator(`button[data-tip-placement="top-end"][aria-label*="${label}"]`).first()
	const cardLabels = () =>
		page.locator('button[data-tip-placement="top-end"]').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))
	const clear = (each) => each.screen && each.screen.x > 160 && each.screen.x < W - 160 && each.screen.y > 130 && each.screen.y < H - 340
	const clickAt = async (at) => {
		await page.mouse.move(at.x, at.y)
		await page.mouse.click(at.x, at.y)
	}
	console.log(`\n== ${name} ==`)
	try {
		// ---- the Dev sandbox
		let began = Date.now()
		await openScene(page, lite, { scene: 'Dev sandbox', port: PORT })
		check('the list of scenes into the Dev sandbox', true, `${((Date.now() - began) / 1000).toFixed(0)} s to its ticks`)
		await page.waitForTimeout(7000)
		const sandbox = await page.evaluate(() => ({
			entities: window.game.state.entities.size,
			lights: window.game.session.environment?.lights?.length ?? 0,
			// the debug panel's buttons and toggles the sandbox gives
			panel: `${window.game.debugTools.toggles.length} toggles, ${window.game.debugTools.actions.length} actions`
		}))
		await shot('1-sandbox')
		check(
			'the sandbox is drawn',
			sandbox.entities > 1000,
			`${sandbox.entities} entities the player knows of, ${sandbox.lights} lights of the map, the panel ${sandbox.panel}`
		)
		// where it rains: the hollow, by its region
		const hollow = await page.evaluate(() => {
			const game = window.game
			const region = game.session.regions.find((each) => each.name === 'hollow')
			const cells = region?.shape
			const at =
				cells?.kind === 'circle'
					? { x: cells.x, z: cells.z }
					: cells?.kind === 'rect'
						? { x: cells.x + cells.width / 2, z: cells.z + cells.depth / 2 }
						: undefined
			if (at) game.camera.lookAt(at)
			return { at, weather: game.session.environment?.weather?.kind }
		})
		await page.waitForTimeout(4000)
		await shot('2-sandbox-rain')
		check('the camera over the hollow, where it rains', !!hollow.at, JSON.stringify(hollow))

		// ---- melee against the computer
		began = Date.now()
		await page.goto(`http://localhost:${PORT}/`)
		await page
			.getByRole('button', { name: /^Melee, a random map/ })
			.first()
			.click()
		// (the same map on both paths: the generator's seed set, and the same hour)
		await page.locator('label', { hasText: 'Seed' }).locator('input').fill(String(SEED))
		await page.keyboard.press('Tab')
		await page.waitForTimeout(1500)
		await page.getByRole('button', { name: 'Play', exact: true }).click()
		await page.waitForFunction(() => window.game && window.game.state.tick > 30, undefined, { timeout: 180_000 })
		check('Melee, a random map, into its game', true, `${((Date.now() - began) / 1000).toFixed(0)} s to its ticks`)
		hour = 11
		await page.evaluate((hour) => window.game.session.world.clock.setHour(hour), hour)
		await page.waitForTimeout(5000)
		await shot('3-melee-start')

		// a worker selected by a click
		const workers = (await page.evaluate(seen, { owner: 'mine', types: ['peasant', 'acolyte'] })).filter(clear)
		// (the one farthest from the others on the screen: they stand close by the hall)
		const others = [...workers, ...(await page.evaluate(seen, { owner: 'mine', types: ['townhall', 'gravehold'] })).filter((each) => each.screen)]
		const apart = (each) =>
			Math.min(
				...others.filter((other) => other !== each).map((other) => Math.hypot(other.screen.x - each.screen.x, other.screen.y - each.screen.y)),
				1e9
			)
		const worker = workers.sort((a, b) => apart(b) - apart(a))[0]
		if (!worker) throw new Error('No worker of the player’s is on the screen')
		await clickAt(worker.screen)
		await page.waitForTimeout(700)
		let selection = await page.evaluate(() => [...window.game.controller.selection])
		check(
			'a worker selected by a click',
			selection.length === 1 && workers.some((each) => each.id === selection[0]),
			`${worker.type} #${worker.id} clicked, selection [${selection}]`
		)
		await shot('4-worker')
		// (the steps after go on from a worker, whatever the click took)
		if (!workers.some((each) => each.id === selection[0])) {
			await page.evaluate((id) => window.game.controller.select([id]), worker.id)
			selection = [worker.id]
		}

		// a farm placed: Build, Farm, a click on the ground beside the base (the first place that takes it)
		const hall = (await page.evaluate(seen, { owner: 'mine', types: ['townhall', 'gravehold'] }))[0]
		let farm
		for (const [dx, dz] of [
			[7, 5],
			[-7, 5],
			[7, -6],
			[-8, -5],
			[0, 9],
			[10, 0]
		]) {
			const at = await page.evaluate(({ x, z }) => window.game.project(x, window.game.session.terrain.heightAt(x, z), z), {
				x: hall.x + dx,
				z: hall.z + dz
			})
			if (!at || !clear({ screen: at })) continue
			// (the worker's own card again, whatever the try before left open)
			await page.evaluate((id) => (window.game.controller.select([]), window.game.controller.select([id])), selection[0])
			await page.waitForTimeout(400)
			await card('Build').click()
			await page.waitForTimeout(400)
			const house = (await cardLabels()).find((label) => /Farm|Bone Spire/.test(label ?? ''))
			if (!house) throw new Error(`Build shows no farm: ${await cardLabels()}`)
			await card(house.replace(/^\S+\s/, '')).click()
			await page.waitForTimeout(400)
			await page.mouse.move(at.x, at.y, { steps: 3 })
			await page.waitForTimeout(500)
			if (!farm) await shot('5-placing')
			await page.mouse.click(at.x, at.y)
			await page.waitForTimeout(1500)
			farm = (await page.evaluate(seen, { owner: 'mine', types: ['farm', 'boneSpire'] }))[0]
			if (farm) break
			await page.keyboard.press('Escape')
		}
		// (the worker walks there and it starts to go up: a little of it shown)
		if (farm) await page.waitForFunction((id) => (window.game.state.get(id)?.construction ?? 1) > 0.15, farm.id, { timeout: 60_000 }).catch(() => {})
		await shot('6-building')
		check('a building placed from the command card', !!farm, farm ? `${farm.type} #${farm.id} at ${farm.x}, ${farm.z}` : 'no place took it')

		// a peasant trained at the town hall: its card's first button
		if (hall.screen && clear(hall)) await clickAt(hall.screen)
		await page.waitForTimeout(400)
		// (by its id where the click took another: a worker walking by its door)
		await page.evaluate((id) => {
			const { controller } = window.game
			if (controller.selection.length !== 1 || controller.selection[0] !== id) controller.select([id])
		}, hall.id)
		await page.waitForTimeout(600)
		const trainable = (await cardLabels()).find((label) => /Peasant|Acolyte/.test(label ?? ''))
		if (trainable) await card(trainable.replace(/^\S+\s/, '')).click()
		await page.waitForTimeout(800)
		const queued = (await page.evaluate(seen, { owner: 'mine', types: ['townhall', 'gravehold'] }))[0]?.queue ?? 0
		await shot('7-training')
		check('a unit trained from the command card', queued > 0, `${trainable}: ${queued} in the hall’s queue`)

		// an army of each side beside the base, by the world's own spawn: sent to fight by the card's Attack
		const armies = await page.evaluate(
			({ hall }) => {
				const game = window.game
				const world = game.session.world
				const me = game.session.playerId
				const foe = [...game.state.players.values()].find(
					(player) => player.id !== me && player.id !== 0 && player.team !== game.state.players.get(me).team
				)?.id
				const put = (type, owner, x, z) => world.spawn(type, owner, { x, z })?.id
				// (towards the middle of the map from the hall: the field is on the map whichever corner the base is in)
				const { width, depth } = game.session.terrain
				const length = Math.hypot(width / 2 - hall.x, depth / 2 - hall.z) || 1
				const [ax, az] = [(width / 2 - hall.x) / length, (depth / 2 - hall.z) / length]
				const at = (forward, side) => ({ x: hall.x + ax * forward - az * side, z: hall.z + az * forward + ax * side })
				const mine = []
				const theirs = []
				for (let i = 0; i < 16; i++) {
					const [column, row] = [i % 4, Math.floor(i / 4)]
					const own = at(9 + row * 1.2, (column - 1.5) * 1.3)
					const their = at(24 + row * 1.2, (column - 1.5) * 1.3)
					mine.push(put(i < 12 ? 'footman' : 'rifleman', me, own.x, own.z))
					theirs.push(put(i < 12 ? 'footman' : 'rifleman', foe, their.x, their.z))
				}
				const cleric = at(7, 3)
				const priest = put('priest', me, cleric.x, cleric.z)
				game.camera.lookAt(at(17, 0))
				return { mine: mine.filter(Boolean), theirs: theirs.filter(Boolean), priest, foe, at: at(25, 0), late: at(11, -4) }
			},
			{ hall }
		)
		await page.waitForTimeout(1500)
		await page.evaluate((ids) => window.game.controller.select(ids), armies.mine)
		await page.waitForTimeout(500)
		await shot('8-armies')
		await card('Attack').click()
		const target = await page.evaluate(({ x, z }) => window.game.project(x, window.game.session.terrain.heightAt(x, z), z), armies.at)
		await page.waitForTimeout(300)
		await clickAt(target)
		await page.waitForTimeout(4500)
		await shot('9-fight')
		const fighting = await page.evaluate(() => [...window.game.state.projectiles.values()].length)
		check(
			'two armies put down and sent to fight',
			armies.mine.length === 16 && armies.theirs.length === 16,
			`${armies.mine.length} against ${armies.theirs.length}; ${fighting} shots in the air`
		)
		// until a third of them lie dead
		await page
			.waitForFunction((ids) => ids.filter((id) => !window.game.state.get(id)).length >= 10, [...armies.mine, ...armies.theirs], { timeout: 90_000 })
			.catch(() => {})
		await page.waitForTimeout(600)
		await shot('10-dead')
		const dead = await page.evaluate(
			(ids) => ({ gone: ids.filter((id) => !window.game.state.get(id)).length, corpses: window.game.state.corpses?.size ?? 0 }),
			[...armies.mine, ...armies.theirs]
		)
		check('units attack and die', dead.gone > 0, `${dead.gone} of 32 dead, ${dead.corpses} corpses the game keeps`)

		// an ability with an effect: the priest's Dispel Magic, from the card, on the ground by the fight
		// (a priest new to the field: the one put down with the army has spent its mana healing)
		armies.priest = await page.evaluate((late) => {
			const priest = window.game.session.world.spawn('priest', window.game.session.playerId, late)
			// with all of its mana, as one that has stood a while has
			if (priest && typeof priest.mana === 'number') priest.mana = priest.stats?.mana ?? 200
			return priest?.id
		}, armies.late)
		await page.waitForFunction((id) => (window.game.state.get(id)?.state.mana ?? 0) >= 76, armies.priest, { timeout: 90_000 }).catch(() => {})
		await page.evaluate((id) => window.game.controller.select([id]), armies.priest)
		await page.waitForTimeout(500)
		const before = (await page.evaluate(seen, { owner: 'mine', types: ['priest'] })).find((each) => each.id === armies.priest)
		const labels = await cardLabels()
		const dispel = labels.find((label) => /Dispel/.test(label ?? ''))
		if (dispel && before) {
			await card('Dispel').click()
			await page.waitForTimeout(300)
			const at = await page.evaluate(({ x, z }) => window.game.project(x + 3, window.game.session.terrain.heightAt(x + 3, z), z), before)
			await clickAt(at)
			await page
				.waitForFunction(
					({ id, mana }) => (window.game.state.get(id)?.state.mana ?? mana) < mana - 1,
					{ id: before.id, mana: before.mana },
					{ timeout: 15_000 }
				)
				.catch(() => {})
			await page.waitForTimeout(250)
		}
		await shot('11-cast')
		const after = (await page.evaluate(seen, { owner: 'mine', types: ['priest'] })).find((each) => each.id === armies.priest)
		check(
			'an ability cast from the command card',
			!!before && !!after && after.mana < before.mana - 1,
			`${dispel}: mana ${before?.mana?.toFixed(0)} to ${after?.mana?.toFixed(0)}`
		)

		// the portrait of a selected unit: live, on its canvas in the HUD
		// (selected by its id: the armies are moving, and the click was the worker's step)
		const portrayed = (await page.evaluate(seen, { owner: 'mine', types: ['footman', 'rifleman', 'priest', 'peasant'] })).filter(clear)[0]
		if (portrayed) await page.evaluate((id) => window.game.controller.select([id]), portrayed.id)
		await page
			.waitForFunction(() => document.querySelector('canvas[data-portrait]')?.dataset.drawn !== undefined, undefined, { timeout: 20_000 })
			.catch(() => {})
		await page.waitForTimeout(1500)
		const portrait = await page.evaluate(() => {
			const canvas = document.querySelector('canvas[data-portrait]')
			return { there: !!canvas, drawn: canvas?.dataset.drawn !== undefined, live: window.game.portraits?.liveCount ?? 0 }
		})
		selection = await page.evaluate(() => [...window.game.controller.selection])
		await shot('12-portrait')
		const box = await page
			.locator('canvas[data-portrait]')
			.first()
			.boundingBox()
			.catch(() => null)
		if (box)
			await page.screenshot({
				path: `${OUT}/12-portrait-face-${name}.jpg`,
				type: 'jpeg',
				quality: 85,
				clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 }
			})
		check(
			'the live portrait of a selected unit',
			portrait.there && portrait.drawn && portrait.live > 0,
			`${portrayed?.type} #${selection[0]}: ${JSON.stringify(portrait)}`
		)
	} catch (error) {
		check('the run', false, String(error.message ?? error).slice(0, 400))
		await shot('failed').catch(() => {})
	}
	const babylon = babylonModules(modules)
	check(
		lite ? 'no module of Babylon’s core, GUI or loaders' : 'Babylon’s modules, as before',
		lite ? babylon.core + babylon.gui + babylon.loaders === 0 : babylon.core > 0,
		JSON.stringify(babylon)
	)
	const kept = realErrors(errors, lite)
	check(
		'no error of the page or of the card',
		kept.length === 0,
		kept.length ? `${kept.length}:\n      ${[...new Set(kept)].slice(0, 8).join('\n      ')}` : ''
	)
	if (said.length) console.log(`  said not to be on the lite path:\n      ${[...new Set(said)].join('\n      ')}`)
	await page.context().close()
	return results
}

/**
 * The scenes that were a notice on `?lite` (`scenes/lite`): each opened from the list by its name, and what it is
 * waited for (the editor's dock, a game's ticks, a cinematic's world or its menu), a picture of it, no notice in its
 * place. `--no-scenes` leaves them out
 */
const SCENES = [
	{ label: 'Map editor', id: 'editor', ready: () => window.editor?.dock !== undefined },
	{ label: 'Map editor, lanes', id: 'lanes-editor', ready: () => window.editor?.dock !== undefined },
	{ label: 'Map editor, grass that burns', id: 'grass-editor', ready: () => window.editor?.dock !== undefined },
	{ label: 'Lanes', id: 'lanes', ready: () => window.game?.state.tick > 30 },
	{ label: 'Shop', id: 'shop', ready: () => window.game?.state.tick > 30 && !!window.shopScene },
	{ label: 'Intro', id: 'intro', ready: () => window.game?.state.tick > 5 },
	{ label: 'Title', id: 'title', ready: () => !!document.querySelector('canvas') },
	{ label: 'Replays', id: 'replays', ready: () => !!document.body.textContent?.match(/replay|Replays|played/i) }
]

async function scenes(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const results = []
	const check = (step, pass, said = '') => {
		results.push({ step, pass })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${said ? `: ${said}` : ''}`)
	}
	console.log(`\n== the scenes that were notices, ${name} ==`)
	const { page, errors, modules } = await openPage(browser)
	// (a file the server has not: said by its address, apart from the page's errors)
	const missing = new Set()
	page.on('response', (response) => response.status() >= 400 && missing.add(`${response.status()} ${response.url()}`))
	for (const each of SCENES) {
		try {
			const began = Date.now()
			await page.goto(`http://localhost:${PORT}/`)
			const escaped = each.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
			await page
				.getByRole('button', { name: new RegExp(`^${escaped}(?!,)`) })
				.first()
				.click()
			const ready = await page.waitForFunction(each.ready, undefined, { timeout: 120_000 }).then(() => true, () => false)
			await page.waitForTimeout(4000)
			const notice = await page.evaluate(() => !!document.querySelector('[data-not-on-lite]'))
			await page.screenshot({ path: `${OUT}/scene-${each.id}-${name}.jpg`, type: 'jpeg', quality: 78 })
			check(`${each.label} opens`, ready && !notice, `${((Date.now() - began) / 1000).toFixed(0)} s${notice ? ', a notice in its place' : ''}`)
		} catch (error) {
			check(`${each.label} opens`, false, String(error.message ?? error).slice(0, 300))
		}
	}
	const babylon = babylonModules(modules)
	check(lite ? 'no module of Babylon’s core, GUI or loaders' : 'Babylon’s modules, as before', lite ? babylon.core + babylon.gui + babylon.loaders === 0 : babylon.core > 0, JSON.stringify(babylon))
	const real = realErrors(errors, lite).filter((each) => !/Failed to load resource/.test(each))
	check('no error of the page or of the card', real.length === 0, real.length ? `${real.length}:\n      ${[...new Set(real)].slice(0, 8).join('\n      ')}` : '')
	if (missing.size) console.log(`  files the server has not:\n      ${[...missing].join('\n      ')}`)
	await page.context().close()
	return results
}

/**
 * The units of a model drawn as copies of its baked clips, on `?lite` (the example's Playwright specs on Babylon, folded
 * in): read off the units' view (`game.world.units`: each unit's record, its body a `skeleton` of its own or a `crowd`
 * copy, and a copy's settings, the row it shows, the row it leaves and how much of it).
 * - `bakedNear.spec.ts`: a type's `near`, a skeleton of its own up close and a copy past it, back among the copies as the
 *   camera goes;
 * - `unitDetail.spec.ts`, in part: a unit far off at its model's lighter level, among the copies, and at full up close;
 * - `crowdBlend.spec.ts`: footmen drawn as copies sent walking from standing blend from the frame they stood in, drawn
 *   the whole time, and the blend over once they walk.
 * - `bakedDefault.spec.ts`: riflemen far off, whose look says nothing of `baked`, are copies (every type baked by
 *   default, FH4); the game's say at run time (`renderer.kit.looks.baked = false`) gives the next ones skeletons;
 * - `unitDetail.spec.ts`, the rest: the levels said at run time (`client.detail.look`, `relevel`, `levelOf`,
 *   `stats.levels`: the client's `WorldDetail` on lite), one playing a clip of the game's at its level, its clip going
 *   on, one selected at full.
 */
async function crowds(browser) {
	const results = []
	const check = (step, pass, said = '') => {
		results.push({ step, pass })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${said ? `: ${said}` : ''}`)
	}
	console.log('\n== the crowds, lite ==')
	const { page, errors, modules } = await openPage(browser)
	/** In the page: how each unit of a list is drawn (`skeleton`, `crowd`, or none yet), and a copy's blend */
	const bodies = (ids) =>
		page.evaluate((ids) => {
			const records = window.game.world.units.records
			return ids.map((id) => {
				const body = records.get(id)?.body
				return { id, kind: body?.kind, weight: body?.kind === 'crowd' ? body.settings[3] : 0 }
			})
		}, ids)
	/** Units of a type put down by the world's own spawn, `count` of them about a point off the camera's focus, once the client knows them */
	const spawn = async (type, count, dx, dz) => {
		const ids = await page.evaluate(
			({ type, count, dx, dz }) => {
				const game = window.game
				const at = game.camera.focus
				const ids = []
				for (let i = 0; i < count; i++) ids.push(game.session.world.spawn(type, game.session.playerId, { x: at.x + dx + (i % 4) * 1.5, z: at.z + dz + Math.floor(i / 4) * 1.5 })?.id)
				return ids.filter((id) => id !== undefined)
			},
			{ type, count, dx, dz }
		)
		// (known to the client once a snapshot has them)
		await page.waitForFunction((ids) => ids.every((id) => window.game.state.get(id)), ids, { timeout: 10_000 })
		return ids
	}
	const kinds = (list) => list.reduce((by, each) => ({ ...by, [each.kind ?? 'none']: (by[each.kind ?? 'none'] ?? 0) + 1 }), {})
	try {
		await openScene(page, true, { scene: 'Dev sandbox', port: PORT })
		await page.evaluate(() => window.game.debugTools.toggles.find((toggle) => toggle.id === 'ai')?.set(false))
		await page.waitForTimeout(3000)

		// ---- bakedDefault: riflemen 48 cells off, their look saying nothing of baked: copies; the game says no while it
		// runs (`renderer.kit.looks.baked`): the next ones have skeletons of their own
		const unsaid = await page.evaluate(() => window.game.view.lite?.visuals?.rifleman?.baked === undefined && window.game.view.units.looks.rifleman?.baked === undefined)
		const byDefault = await spawn('rifleman', 6, 48, 48)
		await page.waitForTimeout(2500)
		const defaulted = await bodies(byDefault)
		await page.evaluate(() => (window.game.renderer.kit.looks.baked = false))
		const notBaked = await spawn('rifleman', 6, 48, -48)
		await page.waitForTimeout(2500)
		const own = await bodies(notBaked)
		await page.evaluate(() => (window.game.renderer.kit.looks.baked = undefined))
		check(
			'riflemen far off are copies with their look saying nothing of baked, skeletons of their own once the game says no (bakedDefault.spec)',
			unsaid && defaulted.every((each) => each.kind === 'crowd') && own.every((each) => each.kind === 'skeleton'),
			`by default ${JSON.stringify(kinds(defaulted))}, the game saying no ${JSON.stringify(kinds(own))}`
		)
		await page.evaluate((ids) => {
			for (const id of ids) window.game.session.world.kill(window.game.session.world.get(id))
		}, [...byDefault, ...notBaked])

		// ---- bakedNear: a type's near (45 cells) as the camera comes to a rifleman and goes, given at run time
		// (`client.looks.set`: drawn on the renderer over its visual, every unit of it anew)
		const visualSaid = await page.evaluate(async () => {
			const { game } = window
			await game.looks.set('rifleman', { ...game.looks.get('rifleman'), baked: { near: 45 } })
			return game.view.lite?.visuals?.rifleman?.baked?.near === 45
		})
		const [one] = await spawn('rifleman', 1, 8, 8)
		/** The camera on the rifleman, or on the corner of the map farthest from it */
		const lookAt = (far) =>
			page.evaluate(
				({ one, far }) => {
					const { game } = window
					const at = game.state.get(one).pos
					const { width, depth } = game.session.terrain
					game.camera.lookAt(far ? { x: at.x > width / 2 ? 8 : width - 8, z: at.z > depth / 2 ? 8 : depth - 8 } : { x: at.x, z: at.z })
				},
				{ one, far }
			)
		const kindOf = async () => (await bodies([one]))[0].kind
		const waitFor = async (kind) => {
			for (let i = 0; i < 60 && (await kindOf()) !== kind; i++) await page.waitForTimeout(250)
			return kindOf()
		}
		await lookAt(true)
		const away = await waitFor('crowd')
		await lookAt(false)
		const close = await waitFor('skeleton')
		await lookAt(true)
		const again = await waitFor('crowd')
		check(
			'a type’s near: a copy far off, a skeleton of its own up close, a copy again as the camera goes (bakedNear.spec)',
			visualSaid && away === 'crowd' && close === 'skeleton' && again === 'crowd',
			`far ${away}, near ${close}, far again ${again}`
		)

		// ---- unitDetail, in part: the rifleman far off drawn at its model's lighter level (its own files: ranger.lod1,
		// .lod2) among its copies, and at full up close. (A unit on a skeleton of its own is drawn at full on lite: a gap)
		const level = () =>
			page.evaluate((one) => {
				const record = window.game.world.units.records.get(one)
				const body = record?.body
				return { at: record?.levels?.at ?? 0, file: record?.levels?.files[record.levels.at], level: body?.level ?? 0, kind: body?.kind }
			}, one)
		await page.waitForTimeout(1500)
		const lighter = await level()
		await lookAt(false)
		await page.waitForTimeout(1500)
		const full = await level()
		check(
			'a unit far off at its model’s lighter level among the copies, at full up close (unitDetail.spec, in part)',
			lighter.at > 0 && lighter.level > 0 && lighter.kind === 'crowd' && full.at === 0 && full.level === 0,
			`far ${JSON.stringify(lighter)}, near ${JSON.stringify(full)}`
		)

		// ---- unitDetail, the rest: the game's levels said at run time (lighter from a cell away), footmen at their
		// level; one playing a clip of the game's on a skeleton of its own at its level, its clip going on; one selected at full
		const footmenNear = await spawn('footman', 6, 4, 0)
		await page.evaluate(() => {
			window.game.detail.look = { levels: [{}, { ratio: 0.4, from: 1 }] }
			window.game.detail.relevel()
		})
		await page.waitForTimeout(2000)
		const [first, second] = footmenNear
		const played = await page.evaluate((id) => window.game.playClip(id, 'Melee_Block', { loop: true }), first)
		await page.evaluate((id) => window.game.controller.select([id]), second)
		await page.waitForTimeout(2000)
		const said = await page.evaluate(
			({ first, second }) => {
				const { game } = window
				const record = game.world.units.records.get(first)
				return {
					unitsAtLevel1: game.detail.stats.levels.unit[1] ?? 0,
					first: { level: game.detail.levelOf({ entity: first }), kind: record?.body?.kind, drawnAt: record?.body?.level, playing: record?.body?.animator?.playingClip ?? null },
					second: game.detail.levelOf({ entity: second })
				}
			},
			{ first, second }
		)
		await page.evaluate(() => {
			window.game.detail.look = {}
			window.game.detail.relevel()
			window.game.controller.select([])
		})
		check(
			'the levels said at run time reach the units (detail.look, relevel, levelOf, stats.levels); one on a skeleton of its own at its level, its clip going on; one selected at full (unitDetail.spec)',
			played && said.unitsAtLevel1 >= 4 && said.first.level === 1 && said.first.kind === 'skeleton' && said.second === 0,
			JSON.stringify(said)
		)

		// ---- crowdBlend: footmen standing as copies, sent walking
		await page.evaluate(() => {
			const { game } = window
			game.camera.lookAt({ x: game.session.terrain.width / 2, z: game.session.terrain.depth / 2 })
		})
		await page.waitForTimeout(1000)
		const footmen = await spawn('footman', 12, 4, 0)
		await page.waitForTimeout(3000)
		const standing = await bodies(footmen)
		await page.evaluate((ids) => {
			const { game } = window
			window.__blend = { most: 0, frames: 0, weighted: 0 }
			const watch = () => {
				for (const id of ids) {
					const body = game.world.units.records.get(id)?.body
					if (body?.kind === 'crowd' && body.settings[3] > 0) {
						window.__blend.weighted++
						window.__blend.most = Math.max(window.__blend.most, body.settings[3])
					}
				}
				if (++window.__blend.frames < 240) requestAnimationFrame(watch)
			}
			requestAnimationFrame(watch)
			const at = game.state.get(ids[0]).pos
			game.session.world.issue({ type: 'order', player: game.session.playerId, entities: ids, order: { type: 'move', point: { x: at.x + 30, z: at.z } } })
		}, footmen)
		await page.waitForFunction(() => window.__blend.frames >= 240, undefined, { timeout: 30_000 })
		const blend = await page.evaluate(() => window.__blend)
		const walking = await bodies(footmen)
		const stats = await page.evaluate(() => window.game.world.units.stats.bodies)
		check(
			'footmen drawn as copies blend from the frame they stood in as they set off, drawn all the while, the blend over once they walk (crowdBlend.spec)',
			standing.every((each) => each.kind === 'crowd') && blend.weighted > 0 && walking.every((each) => each.kind === 'crowd' && each.weight === 0) && stats.copies >= 12,
			`standing ${JSON.stringify(kinds(standing))}, ${blend.weighted} copies' frames blending (the most ${blend.most}), walking ${JSON.stringify(kinds(walking))}, ${stats.copies} copies drawn`
		)
	} catch (error) {
		check('the crowds', false, String(error.message ?? error).slice(0, 400))
	}
	const babylon = babylonModules(modules)
	check('no module of Babylon’s core, GUI or loaders', babylon.core + babylon.gui + babylon.loaders === 0, JSON.stringify(babylon))
	const real = errors.filter((each) => !/Failed to load resource/.test(each))
	check('no error of the page or of the card', real.length === 0, real.length ? `${real.length}:\n      ${[...new Set(real)].slice(0, 8).join('\n      ')}` : '')
	await page.context().close()
	return results
}

const browser = await chromium.launch(BROWSER)
let failed = 0
const only = process.argv.includes('--only-crowds')
for (const path of PATHS) {
	if (!only && !process.argv.includes('--only-scenes')) failed += (await play(browser, path === 'lite')).filter((result) => !result.pass).length
	if (!only && !process.argv.includes('--no-scenes')) failed += (await scenes(browser, path === 'lite')).filter((result) => !result.pass).length
	if (path === 'lite' && !process.argv.includes('--no-crowds') && !process.argv.includes('--only-scenes'))
		failed += (await crowds(browser)).filter((result) => !result.pass).length
}
await browser.close()
console.log(`\n${failed ? `${failed} steps failed` : 'every step passed'}; the pictures are in ${OUT}`)
process.exitCode = failed ? 1 : 0
