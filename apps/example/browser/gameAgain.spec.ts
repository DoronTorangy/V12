/**
 * A game after a game (LD3): the sandbox left the way a player leaves it and opened again draws on as many canvases as
 * the first, goes on drawing, and is as the first was: nothing of the game before is left listening (a turn of the
 * wheel takes the view as far)
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { drawn } from './pixels'

/** How far a turn of the wheel takes the view: told twice over, a listener left by the game before would take it further */
async function wheelStep(page: Page): Promise<number> {
	const before = (await page.evaluate(`window.__v12.game.camera.distance`)) as number
	await page.mouse.move(640, 400)
	await page.mouse.wheel(0, -200)
	await page.waitForTimeout(2500)
	return before - ((await page.evaluate(`window.__v12.game.camera.distance`)) as number)
}

/** The game of the sandbox opened from the list, on and drawing */
async function openSandbox(page: Page): Promise<void> {
	await page
		.locator('button', { hasText: /^Dev sandbox/ })
		.first()
		.click()
	await page.waitForFunction(
		() => (window.__v12 as unknown as { game?: { session?: unknown } } | undefined)?.game?.session !== undefined,
		undefined,
		{ timeout: 90_000 }
	)
	await expect(page.locator('main[data-vg] canvas').first()).toBeVisible({ timeout: 60_000 })
}

test('a game after a game draws, and is as the first was', async ({ page }) => {
	test.setTimeout(300_000)
	await page.goto('/?stress')
	await openSandbox(page)
	await page.waitForTimeout(1500)
	// the canvases of the game's page (the renderer's, the lines' and the marks' over it): as many the second time
	const canvases = await page.locator('main[data-vg] canvas').count()
	const firstStep = await wheelStep(page)
	expect(firstStep).toBeGreaterThan(0)
	// left the way a player leaves, and the same game opened again
	await page.keyboard.press('Escape')
	await page.getByRole('button', { name: 'Scenes', exact: true }).last().click()
	await expect(page.locator('button', { hasText: /^Dev sandbox/ }).first()).toBeVisible({ timeout: 30_000 })
	await openSandbox(page)
	// it draws, on as many canvases as the first (none of the game before left), and goes on drawing
	await expect(page.locator('main[data-vg] canvas')).toHaveCount(canvases)
	const canvas = page.locator('main[data-vg] canvas').first()
	await expect.poll(async () => drawn(await canvas.screenshot()), { timeout: 60_000 }).toBe(true)
	await passed(page, { frames: 3 })
	await page.waitForTimeout(1500)
	// nothing of the game before is left on it: the wheel told once
	const secondStep = await wheelStep(page)
	expect(secondStep / firstStep).toBeCloseTo(1, 0)
})
