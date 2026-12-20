/**
 * What the app keeping things between its scenes saves (LD3), on the built example, with it and without (`?nokeep`, which
 * the example hands to `startApp({ keepEngines })`): from the title's menu to its credits and back, the time to the game
 * behind the menu on again; then out to the list and into a game, the time to that game drawing frames on time.
 *
 *     npm run build -w example                 first: it measures what is built (`vite preview`)
 *     node scripts/benchKept.mjs --rounds 3 --port 4179
 */
import { arg, launchBrowser, report, serve } from './benchShared.mjs'

const PORT = Number(arg('port', 4179))
const ROUNDS = Number(arg('rounds', 3))
const server = await serve(PORT, ['preview'])
const browser = await launchBrowser()

/** Waits for thirty frames in a row on time, as `benchLoad` does */
const running = (page) =>
	page.evaluate(
		() =>
			new Promise((done) => {
				let run = 0
				let last = performance.now()
				const frame = (now) => {
					run = now - last < 40 ? run + 1 : 0
					last = now
					if (run >= 30) done()
					else requestAnimationFrame(frame)
				}
				requestAnimationFrame(frame)
			})
	)

async function round(address) {
	const context = await browser.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' })
	const page = await context.newPage()
	await page.goto(`http://localhost:${PORT}/${address}`)
	await page.locator('button', { hasText: /^Title/ }).first().click()
	await page.keyboard.press('Escape')
	await page.waitForSelector('[data-backdrop="on"]', { state: 'attached', timeout: 120_000 })
	await page.getByRole('button', { name: 'Credits', exact: true }).click()
	await page.waitForSelector('[data-credits-back]', { timeout: 30_000 })
	await page.waitForTimeout(1000)
	let clicked = Date.now()
	await page.locator('[data-credits-back]').click()
	await page.waitForSelector('[data-backdrop="on"]', { state: 'attached', timeout: 120_000 })
	const back = Date.now() - clicked
	await page.getByRole('button', { name: 'Scenes', exact: true }).click()
	await page.locator('button', { hasText: /^Dev sandbox/ }).first().waitFor({ timeout: 30_000 })
	clicked = Date.now()
	await page.locator('button', { hasText: /^Dev sandbox/ }).first().click()
	await page.waitForSelector('[data-scene-layer="shown"] main[data-vg] canvas', { timeout: 120_000 })
	await running(page)
	const game = Date.now() - clicked
	await context.close()
	return { back, game }
}

try {
	const columns = [
		['menu to credits and back: the game behind on, ms', 'back', 0],
		['out to the list, into a game: running, ms', 'game', 0]
	]
	for (const [name, address] of [
		['Kept', ''],
		['Not kept', '?nokeep']
	]) {
		const runs = []
		for (let at = 0; at < ROUNDS; at++) runs.push(await round(address))
		report(name, columns, runs, {})
	}
} finally {
	await browser.close()
	server.kill()
}
