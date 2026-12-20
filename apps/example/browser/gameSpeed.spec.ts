/**
 * Game speed as a player's setting (master plan OH2): on the pause menu's settings where the player holds the pace (a
 * game played in this page), kept while the menu holds the game and put to use as it goes on
 */
import { expect, test } from './fixture'

test('the game speed is set on the pause menu, held while it is open, and makes the game go faster', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	expect(await page.evaluate(() => [window.__v12.game.pace, window.__v12.game.session.speed])).toEqual([1, 1])

	// set where the player sets it: the pause menu's settings, in Game, while the menu holds the game
	await page.evaluate(() => window.__v12.game.menu.show())
	expect(await page.evaluate(() => window.__v12.game.session.speed)).toBe(0)
	await page.locator('button', { hasText: 'Settings' }).click()
	const row = page.locator('[data-setting="gameSpeed"]')
	await row.scrollIntoViewIfNeeded()
	await row.locator('[data-part=trigger]').click()
	await page.locator('[data-part=item]:visible', { hasText: '2×' }).click()
	// still held: the menu is open
	expect(await page.evaluate(() => [window.__v12.game.pace, window.__v12.game.session.speed])).toEqual([2, 0])
	await page.evaluate(() => window.__v12.game.menu.close())
	expect(await page.evaluate(() => window.__v12.game.session.speed)).toBe(2)

	// in code too, at once while nothing holds the game; out of range is brought in
	await page.evaluate(() => (window.__v12.game.pace = 9))
	expect(await page.evaluate(() => [window.__v12.game.pace, window.__v12.game.session.speed])).toEqual([4, 4])
	await page.evaluate(() => window.__v12.game.settings.set('gameSpeed', '1'))
	expect(await page.evaluate(() => window.__v12.game.session.speed)).toBe(1)
	expect(errors).toEqual([])
})
