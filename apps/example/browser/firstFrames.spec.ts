/**
 * A game's first frames ready before it shows (frames-plan F5, `GameClient.prepare`): as the loading screen goes, the
 * levels of detail are picked with the camera where it starts and their files are in (nothing far at full for want
 * of its level), and the pipelines asked for ahead are made
 */
import { expect, test } from './fixture'

/** The game as these tests ask it: anything it has by name */
type Anything = any
declare const window: Window & { first?: Anything }

test('the sandbox shows with its levels picked and loaded, and its materials compiled', async ({ page }) => {
	await page.goto('/?stress')
	// what is true the moment the game is handed over, before any frame of it is drawn
	await page.addInitScript(() => {
		let game: Anything
		Object.defineProperty(window, 'game', {
			configurable: true,
			get: () => game,
			set: (client) => {
				game = client
				if (!client || window.first) return
				const { stats } = client.detail
				// the pipelines asked for ahead all made by the card (`client.firstSeen`: none compiling)
				window.first = { loading: stats.files.loading, levels: stats.levels, ready: client.firstSeen.compiling === 0 }
			}
		})
	})
	await page.reload()
	await page.locator('button', { hasText: 'Dev sandbox' }).first().click()
	await page.waitForFunction(() => !!window.first, undefined, { timeout: 60_000 })
	const first = await page.evaluate(() => window.first)
	expect(first.loading).toBe(0)
	expect(first.ready).toBe(true)
	// what is far at a lighter level already (buildings, scenery): picked with the camera where it starts
	const lighter = Object.values(first.levels as Record<string, number[]>).reduce(
		(sum, counts) => sum + counts.slice(1).reduce((all, count) => all + (count ?? 0), 0),
		0
	)
	expect(lighter).toBeGreaterThan(0)
})
