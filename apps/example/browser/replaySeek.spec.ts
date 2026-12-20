/**
 * Seeking in a replay (RV76): the game is run to the moment a slice a look, the page drawn between them, with a bar of
 * how far it has come; going back is in the same game and session, from the last checkpoint before the moment, not a
 * scene opened again from the start
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

const running = (page: Page) => page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 90_000 })

/** The tick the screen of the replay shows */
const shownTick = (page: Page) => page.evaluate(() => window.__v12.game.state.tick)

test('a replay goes to its end and back to its start in place, the page drawn meanwhile', async ({ page }) => {
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).first().click()
	await running(page)
	// a game of a minute and more, so that a checkpoint is kept (every 1800 ticks), played faster than by the clock
	await page.evaluate(() => (window.__v12.game.pace = 4))
	await page.waitForFunction(() => window.__v12.game.session.world.tick > window.__v12.game.session.world.tickRate * 75, undefined, {
		timeout: 120_000
	})
	await page.evaluate(() => window.__v12.game.menu.show())
	await page.getByRole('button', { name: 'Scenes', exact: true }).last().click()
	await page.locator('button', { hasText: 'Replays' }).first().click()
	const watch = page.locator('button', { hasText: 'Watch' }).first()
	await expect(watch).toBeVisible({ timeout: 30_000 })
	await watch.click()
	await expect(page.locator('[data-replay-step]')).toBeVisible({ timeout: 90_000 })
	await page.waitForFunction(() => (window.__v12?.game?.state?.entities?.size ?? 0) > 0, undefined, { timeout: 60_000 })
	// held, and the client it is watched in marked: a scene opened again would be another
	await page.locator('[data-replay-bar] button', { hasText: '⏸' }).click()
	// (a statement: the client is no answer to send back)
	await page.evaluate(() => {
		;(window as unknown as { watched: unknown }).watched = window.__v12.game
	})
	// to its end, by the slider's End key: frames go on being drawn while it runs there
	const slider = page.locator('[data-replay-bar] [role="slider"]')
	await slider.focus()
	await page.keyboard.press('End')
	const frames = await page.evaluate(
		() =>
			new Promise<number>((done) => {
				let count = 0
				const frame = () => {
					count++
					if (count < 30) requestAnimationFrame(frame)
					else done(count)
				}
				requestAnimationFrame(frame)
			})
	)
	expect(frames).toBe(30)
	await page.waitForFunction(() => !document.querySelector('[data-replay-catching-up]'), undefined, { timeout: 120_000 })
	// the screen there once the host has gone quiet (B50): the meter goes once the world is within half a second of the
	// end, the screen follows the snapshots it is sent, and comes to the last half a second after it (it stood at 2039
	// for good with 2265 in hand, before)
	await expect.poll(() => shownTick(page), { timeout: 60_000 }).toBeGreaterThan(30 * 70)
	const end = await shownTick(page)
	// and back to its start, in the same game
	await slider.focus()
	await page.keyboard.press('Home')
	await page.waitForFunction((at) => window.__v12.game.state.tick < at - 30 * 60, end, { timeout: 60_000 })
	expect(await page.evaluate(() => (window as unknown as { watched: unknown }).watched === window.__v12.game)).toBe(true)
	expect(errors).toEqual([])
})
