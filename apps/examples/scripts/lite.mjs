// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Plays the examples on both of the client's renderers and takes their pictures at the same moments: with `?lite` in
// the address (the library's own renderer, `packages/client/src/lite/client`) and without (Babylon). At the owner's
// display (1512x982; pictures at a pixel ratio of 1, the two paths side by side in one picture):
// - the Oathbound (`?showcase-paladin`, one of the three scenes the migration is benchmarked by): its glade at dusk,
//   the party sent at Sir Aldric by the card's Charge!, the fight let play and pictured as it goes, the card's
//   readouts read (his health falling, the party's count), its abilities and words seen played;
// - then every example in turn, opened by its id (`/?<id>`), pictured once its game has run and its models are in;
//   one that teaches an API of Babylon's alone shows its notice on `?lite` (`src/shell/notOnLite.ts`), and that is
//   checked instead.
// Says each step's pass or fail, every error of the page and of the card, and the modules each path fetched: with
// `?lite`, none of `@babylonjs/core`, `gui` or `loaders` may be among them, and no WebGPU validation error.
// The dev server up, one that reloads nothing as other files change (`scripts/still.config.ts`):
//   npx vite --port 3021 --strictPort --config scripts/still.config.ts
//   node scripts/lite.mjs [--port 3021] [--paths lite,babylon] [--only showcase-paladin,fx-gallery | --category fx] [--no-fight | --only-fight]
//     [--fight 24] [--wait 3500] [--out ../../temp/lite/examples]
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const has = (name) => process.argv.includes(`--${name}`)
const PORT = arg('port', process.env.PORT ?? '3021')
const PATHS = arg('paths', 'lite').split(',')
const OUT = resolve(here, arg('out', '../../../temp/lite/examples'))
/** Seconds the Oathbound's fight is let play */
const FIGHT = Number(arg('fight', 24))
/** Milliseconds an example is let draw after its game runs, before its picture: its models in, its first moves made */
const WAIT = Number(arg('wait', 3500))
const [W, H] = [1512, 982]
mkdirSync(OUT, { recursive: true })

const BROWSER = {
	headless: false,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--enable-webgpu-developer-features']
}

/** The examples by id and category, from the list's own page (`src/examples/catalog.ts` as the page has it) */
async function catalog(browser) {
	const page = await browser.newPage()
	await page.goto(`http://localhost:${PORT}/`)
	await page.waitForSelector('.vx-tile', { timeout: 120_000 })
	const ids = await page.evaluate(() => [...document.querySelectorAll('.vx-tile')].map((tile) => tile.getAttribute('href').slice(1)))
	await page.close()
	return ids
}

/** A page of one path, kept across the examples: what it says and fetches, its errors and its card's, by example */
async function pathPage(browser, lite) {
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
	const page = await context.newPage()
	const state = { lite, page, context, modules: new Set(), errors: [], validation: [], notYet: new Set() }
	page.on('pageerror', (error) => state.errors.push(`page: ${error.message}${error.stack ? ` ${error.stack.split('\n').slice(1, 3).join(' ').trim()}` : ''}`))
	page.on('console', (message) => {
		const text = message.text()
		if (/not on the lite path yet|not drawn on the lite renderer yet/.test(text)) state.notYet.add(text.replace(/^.*?\[(lite|examples)\]\s*/, '').slice(0, 200))
		if (/validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) state.validation.push(text.slice(0, 400))
		else if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) state.errors.push(`${message.type()}: ${text.slice(0, 400)}`)
	})
	page.on('request', (request) => state.modules.add(request.url()))
	return state
}

/** How many modules of Babylon's a page fetched, by package */
function babylonModules(modules) {
	const count = (name) => [...modules].filter((url) => url.includes(`@babylonjs_${name}`) || url.includes(`@babylonjs/${name}`)).length
	return { core: count('core'), gui: count('gui'), loaders: count('loaders') }
}

/** Errors that are not the example's: a resource the browser could not fetch, the machine's audio */
const ownErrors = (errors) => errors.filter((each) => !/Failed to load resource|AudioContext|audio device|NotAllowedError/.test(each))

/**
 * Opens an example by its id on a path and waits for its game to run, or for its notice. From the list down the left
 * where the page shows it (as a player goes from one to the next: the modules already fetched), by its address
 * otherwise and every `RELOAD` examples (`fresh`)
 */
async function openExample(state, id, { ticks = 20, fresh = false } = {}) {
	const { page } = state
	const linked =
		!fresh &&
		(await page.evaluate((id) => {
			const link = document.querySelector(`a[href="?${id}"]`)
			window.__before = window.game
			if (!link) return false
			link.click()
			return true
		}, id))
	if (!linked) await page.goto(`http://localhost:${PORT}/?${id}`)
	const shown = await page
		.waitForFunction(
			({ id, ticks }) =>
				document.querySelector(`[data-not-on-lite="${id}"]`)
					? 'notice'
					: window.game && window.game !== window.__before && window.game.state?.tick > ticks
						? 'game'
						: false,
			{ id, ticks },
			{ timeout: 120_000, polling: 250 }
		)
		.then((handle) => handle.jsonValue())
	return shown
}

/** A fresh page every so many examples: what one leaves behind is not carried through all of them */
const RELOAD = 24

/** The two paths' pictures of a moment side by side, in one picture: lite on the left */
async function sideBySide(browser, name, pictures) {
	const page = await browser.newPage({ viewport: { width: W, height: Math.round(H / 2) + 24 } })
	const half = (path) =>
		pictures[path]
			? `<figure><img src="data:image/jpeg;base64,${pictures[path].toString('base64')}"><figcaption>${path === 'lite' ? '?lite' : 'Babylon'}</figcaption></figure>`
			: `<figure><div class="none">not taken</div><figcaption>${path}</figcaption></figure>`
	await page.setContent(`<style>body{margin:0;background:#111;display:flex;font:12px system-ui;color:#ddd}figure{margin:0;width:${W / 2}px}
		img,.none{width:${W / 2}px;height:${H / 2}px;display:block}figcaption{height:24px;line-height:24px;padding-left:6px}</style>${half('lite')}${half('babylon')}`)
	await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 62 })
	await page.close()
}

const results = []
const check = (step, pass, note = '') => {
	results.push({ step, pass, note })
	console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${note ? `: ${note}` : ''}`)
}
const picture = (state) => state.page.screenshot({ type: 'jpeg', quality: 80 })

/** Errors said on a path since `from`, the example's own */
const since = (state, from) => ({ errors: ownErrors(state.errors.slice(from.errors)), validation: state.validation.slice(from.validation) })
const mark = (state) => ({ errors: state.errors.length, validation: state.validation.length })

/** The Oathbound: the glade, the charge, the fight let play; what the card reads as it goes */
async function oathbound(browser, states) {
	console.log('\n== the Oathbound (showcase-paladin) ==')
	const moments = [0, 4, 10, FIGHT]
	const pictures = Object.fromEntries(moments.map((at) => [at, {}]))
	const read = (page) =>
		page.evaluate(() => {
			const game = window.game
			const alive = [...game.state.entities.values()].filter((each) => each.health > 0 && !each.def.footprint)
			const paladin = alive.find((each) => each.def.id === 'showcase.paladin' || each.def.id.endsWith('Paladin') || /paladin/i.test(each.def.id))
			const readouts = [...document.querySelectorAll('.vx-card .vx-readout, [data-readout]')].map((each) => each.textContent?.trim())
			return {
				tick: game.state.tick,
				party: alive.filter((each) => each.owner === game.session.playerId).length,
				paladin: paladin && { id: paladin.def.id, health: paladin.health, max: paladin.maxHealth, buffs: paladin.state.buffs ?? [] },
				readouts
			}
		})
	for (const state of states) {
		const path = state.lite ? 'lite' : 'babylon'
		const from = mark(state)
		try {
			const began = Date.now()
			const shown = await openExample(state, 'showcase-paladin', { ticks: 30, fresh: true })
			check(`${path}: the Oathbound opens`, shown === 'game', `${((Date.now() - began) / 1000).toFixed(0)} s to its ticks`)
			await state.page.waitForTimeout(6000)
			pictures[0][path] = await picture(state)
			const before = await read(state.page)
			const charge = state.page.getByRole('button', { name: 'Charge!' }).first()
			await charge.click({ timeout: 20_000 })
			const at = Date.now()
			const seen = [before]
			for (const moment of moments.slice(1)) {
				await state.page.waitForTimeout(Math.max(0, moment * 1000 - (Date.now() - at)))
				pictures[moment][path] = await picture(state)
				seen.push(await read(state.page))
			}
			const after = seen.at(-1)
			check(
				`${path}: the fight plays (Charge! sent the party, Sir Aldric is struck)`,
				!!before.paladin && !!after.paladin === !!after.paladin && (after.paladin ? after.paladin.health < before.paladin.health : true) && after.tick > before.tick,
				`ticks ${before.tick} to ${after.tick}; Sir Aldric ${before.paladin ? `${before.paladin.health}/${before.paladin.max}` : 'not found'} to ${
					after.paladin ? `${after.paladin.health} [${after.paladin.buffs.join(', ')}]` : 'fallen'
				}; the party ${before.party} to ${after.party}`
			)
			const { errors, validation } = since(state, from)
			check(`${path}: no page error`, errors.length === 0, errors.slice(0, 6).join(' | '))
			if (state.lite) check(`${path}: no WebGPU validation error`, validation.length === 0, validation.slice(0, 4).join(' | '))
		} catch (error) {
			check(`${path}: the Oathbound`, false, String(error.message ?? error).slice(0, 400))
		}
	}
	for (const moment of moments) await sideBySide(browser, `showcase-paladin-${String(moment).padStart(2, '0')}s`, pictures[moment])
}

/** Every example in turn on both paths */
async function everyExample(browser, states, ids) {
	const report = []
	for (const [index, id] of ids.entries()) {
		console.log(`\n== ${id} ==`)
		const pictures = {}
		const row = { id }
		for (const state of states) {
			const path = state.lite ? 'lite' : 'babylon'
			const from = mark(state)
			try {
				const shown = await openExample(state, id, { fresh: index % RELOAD === 0 })
				await state.page.waitForTimeout(shown === 'notice' ? 500 : WAIT)
				pictures[path] = await picture(state)
				const { errors, validation } = since(state, from)
				row[path] = { shown, errors: errors.length, validation: validation.length }
				check(`${path}: ${shown === 'notice' ? 'its notice' : 'it plays'}`, shown === 'game' || (shown === 'notice' && state.lite), '')
				check(`${path}: no page error`, errors.length === 0, errors.slice(0, 4).join(' | '))
				if (state.lite) check(`${path}: no WebGPU validation error`, validation.length === 0, validation.slice(0, 3).join(' | '))
			} catch (error) {
				row[path] = { shown: 'failed' }
				check(`${path}: opens`, false, String(error.message ?? error).slice(0, 300))
			}
		}
		await sideBySide(browser, id, pictures)
		report.push(row)
	}
	return report
}

const browser = await chromium.launch(BROWSER)
const states = []
for (const path of PATHS) states.push(await pathPage(browser, path === 'lite'))
let ids = await catalog(browser)
if (arg('only')) ids = arg('only').split(',')
if (arg('category')) ids = ids.filter((id) => arg('category').split(',').some((category) => id.startsWith(`${category}-`)))
if (!has('no-fight')) await oathbound(browser, states)
const report = has('only-fight') ? [] : await everyExample(browser, states, ids)
console.log('\n== the paths ==')
for (const state of states) {
	const path = state.lite ? 'lite' : 'babylon'
	const babylon = babylonModules(state.modules)
	const count = babylon.core + babylon.gui + babylon.loaders
	if (state.lite) check(`${path}: no module of Babylon's core, GUI or loaders`, count === 0, JSON.stringify(babylon))
	else console.log(`  ${path}: ${count} modules of Babylon's (${JSON.stringify(babylon)})`)
	if (state.notYet.size) console.log(`  ${path}: said not on the lite path yet:\n    ${[...state.notYet].join('\n    ')}`)
	await state.context.close()
}
await browser.close()
writeFileSync(`${OUT}/report.json`, JSON.stringify({ when: new Date().toISOString(), report, results: results.filter((each) => !each.pass) }, null, '\t'))
const failed = results.filter((each) => !each.pass).length
console.log(`\n${failed ? `${failed} steps failed` : 'every step passed'}; the pictures are in ${OUT}`)
process.exitCode = failed ? 1 : 0
