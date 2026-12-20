/**
 * The Stats window (📊) of a game whose simulation runs in a worker (`launch.html?worker`, RV77): the systems are
 * measured where the world runs while the window is open, and listed as in a game of the page's own thread
 */
import { expect, test } from './fixture'

declare const window: Window & { launched?: { ready: Promise<unknown> } }

test('a game in a worker lists its systems in the Stats window', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/launch.html?worker')
	await page.waitForFunction(() => window.launched !== undefined)
	await page.evaluate(async () => void (await window.launched!.ready))
	await page.getByRole('button', { name: 'Stats', exact: true }).click()
	const stats = page.locator('section[aria-label="Stats"]')
	// the worker says its timing once a second: the systems come with it once measured a while
	await expect(stats).toContainText('movement', { timeout: 30_000 })
	await stats.screenshot({ path: test.info().outputPath('worker-stats.png') })
	expect(errors).toEqual([])
})
