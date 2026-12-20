#!/usr/bin/env node
/**
 * A light smoke of the campaign in a browser (`book-one.md` D5, T46; `book-two.md` T47): each of the seventeen missions
 * opened from the campaign's menu, the missions before it marked won in the campaign's progress so that it is the one
 * the menu begins with; its intro skipped, 20 seconds played, a screenshot to `browser/__screenshots__/<mission>.png`,
 * and what the page said wrong. Then the camera pushed into the bounds' south-west corner (the arrow keys held: the
 * camera stops at the bounds), so the frame and the darkening past it show, to `__screenshots__/edges/<map>.png`. On the
 * way into the first mission, the look's screens (`book-two.md` §7b) to `__screenshots__/look/`: the start screen, the
 * campaign menu, the briefing, the loading screen, the HUD and the pause menu.
 *
 *     npm run dev -- --port 5191 &      # the page
 *     node browser/smoke.mjs http://localhost:5191/ [mission ...]
 *
 * Only where Playwright is installed (the repository's root has it for its own tests); not part of `npm test`
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
let chromium
try {
	;({ chromium } = await import('playwright'))
} catch {
	console.log('Playwright is not installed: nothing to do')
	process.exit(0)
}

const [base = 'http://localhost:5191/', ...asked] = process.argv.slice(2)
const campaign = JSON.parse(readFileSync(join(here, '../src/campaign.json'), 'utf8'))
const missions = campaign.missions.map((mission) => mission.id)
const out = join(here, '__screenshots__')
const edges = join(out, 'edges')
const look = join(out, 'look')
for (const folder of [out, edges, look]) mkdirSync(folder, { recursive: true })

const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] })
let failed = 0
let looked = false
for (const id of asked.length ? asked : missions) {
	const mission = campaign.missions.find((each) => each.id === id)
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
	const problems = []
	page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
	page.on('console', (message) => message.type() === 'error' && problems.push(message.text().slice(0, 200)))
	// the progress: every mission before this one won, this one where the campaign is at
	const before = missions.slice(0, missions.indexOf(id))
	await page.goto(base)
	await page.evaluate(
		({ campaign, at, before }) => {
			const done = Object.fromEntries(before.map((mission) => [mission, { seconds: 600, best: 600, finished: Date.now() }]))
			const progress = { format: 1, campaign, at, difficulty: 'warden', done, heroes: [], data: {} }
			for (const key of Object.keys(localStorage)) if (key.endsWith(`campaign:${campaign}`)) localStorage.removeItem(key)
			for (const prefix of ['v12', 'my-game', 'warden']) localStorage.setItem(`${prefix}:campaign:${campaign}`, JSON.stringify(progress))
		},
		{ campaign: campaign.id, at: id, before }
	)
	// the look's screens, once: the start screen over its living scene
	const looking = !looked
	looked = true
	if (looking) {
		await page.goto(base)
		await page.waitForTimeout(8000)
		await page.screenshot({ path: join(look, 'start.png') })
	}
	await page.goto(`${base}?warden`)
	await page.waitForTimeout(4000)
	try {
		// the menu's book that has it (`look/screens/CampaignMenu.tsx`), its row, Play, then Begin on the briefing
		const chapter = campaign.chapters.find((each) => each.missions.includes(id))
		if (chapter) await page.getByRole('tab', { name: chapter.name }).dispatchEvent('click', undefined, { timeout: 5000 })
		await page.waitForTimeout(300)
		await page.locator(`[data-mission="${id}"]`).dispatchEvent('click', undefined, { timeout: 5000 })
		if (looking) await page.screenshot({ path: join(look, 'campaign.png') })
		await page.getByText('Play', { exact: true }).first().dispatchEvent('click', undefined, { timeout: 5000 })
		await page.waitForTimeout(1500)
		if (looking) await page.screenshot({ path: join(look, 'briefing.png') })
		await page.getByText('Begin', { exact: true }).first().dispatchEvent('click', undefined, { timeout: 5000 })
		if (looking) {
			await page.waitForTimeout(400)
			await page.screenshot({ path: join(look, 'loading.png') })
		}
		// the intro skipped, then 20 seconds of the mission
		await page.waitForTimeout(6000)
		await page.keyboard.press('Escape')
		await page.waitForTimeout(20000)
	} catch (error) {
		problems.push(`could not open it from the menu: ${error.message.split('\n')[0]}`)
	}
	await page.screenshot({ path: join(out, `${id}.png`) })
	if (looking) {
		await page.screenshot({ path: join(look, 'hud.png') })
		await page.keyboard.press('F10')
		await page.waitForTimeout(1200)
		await page.screenshot({ path: join(look, 'pause.png') })
		await page
			.getByText('Resume', { exact: true })
			.first()
			.dispatchEvent('click', undefined, { timeout: 3000 })
			.catch(() => page.keyboard.press('F10'))
		await page.waitForTimeout(800)
	}
	// the bounds' south-west corner: the frame, and the land going on past it darkened; the fog lifted (the debug
	// panel's toggle, in development) so the ground there shows at all
	let step = 'the debug panel'
	try {
		await page.getByRole('button', { name: /The debug panel/ }).dispatchEvent('click', undefined, { timeout: 3000 })
		await page.waitForTimeout(500)
		step = 'its fog toggle'
		await page.getByLabel('Fog of war').first().dispatchEvent('click', undefined, { timeout: 3000 })
		await page.waitForTimeout(300)
		step = 'the panel closed'
		await page.evaluate(() => [...document.querySelectorAll('button')].find((each) => each.textContent?.trim() === '×')?.click())
	} catch (error) {
		problems.push(`note: the fog not lifted for the edge (${step}): ${error.message.split('\n')[0]}`)
	}
	await page.keyboard.down('ArrowLeft')
	await page.keyboard.down('ArrowDown')
	await page.waitForTimeout(7000)
	await page.keyboard.up('ArrowLeft')
	await page.keyboard.up('ArrowDown')
	await page.waitForTimeout(800)
	await page.screenshot({ path: join(edges, `${mission.map}.png`) })
	const ok = !problems.some((problem) => problem.startsWith('pageerror') || problem.startsWith('could not'))
	if (!ok) failed++
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}${problems.length ? `\n     ${problems.slice(0, 5).join('\n     ')}` : ''}`)
	await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
