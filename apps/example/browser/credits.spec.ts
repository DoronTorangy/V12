/**
 * The credits (campaign plan SH1): from the example's menu, the sections scrolling up, and Esc back to the menu
 */
import { expect, test } from './fixture'

test('the credits scroll up from the menu, and Esc goes back to it', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/')
	await page
		.locator('button', { hasText: /^Title/ })
		.first()
		.click()
	// the title's lines said, the menu over its fly-over, its Credits
	const button = page.getByRole('button', { name: 'Credits', exact: true })
	await expect(button).toBeVisible({ timeout: 120_000 })
	await button.click()
	const credits = page.locator('[data-credits]')
	await expect(credits).toBeVisible()
	await expect(page.locator('[data-credits-section]')).toHaveCount(3)
	// on its own clock: a few seconds in, the roll has come up the screen
	await expect.poll(async () => Number(await credits.getAttribute('data-credits-at')), { timeout: 10_000 }).toBeGreaterThan(3)
	const top = await page.locator('[data-credits-roll]').evaluate((roll) => roll.getBoundingClientRect().top)
	expect(top).toBeLessThan(page.viewportSize()!.height)
	await page.screenshot({ path: 'test-results/credits.png' })
	await page.keyboard.press('Escape')
	await expect(page.locator('[data-credits]')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Credits', exact: true })).toBeVisible({ timeout: 30_000 })
	expect(errors).toEqual([])
})
