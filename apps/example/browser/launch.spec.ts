/**
 * A game launched into a page (`launch.html`): it draws, and its HUD is where it was
 */
import { expect, test } from './fixture'
import { drawn } from './pixels'

test('the launch page draws the game, with its HUD', async ({ page }) => {
	// (its first frames in software WebGPU are its shaders made: half a minute and more on CI)
	test.setTimeout(240_000)
	await page.goto('/launch.html')
	await page.waitForFunction(() => (window as unknown as { launched?: { ready: Promise<unknown> } }).launched !== undefined)
	await page.evaluate(() => (window as unknown as { launched: { ready: Promise<unknown> } }).launched.ready.then(() => true))
	const canvas = page.locator('#game canvas').first()
	await expect(canvas).toBeVisible()
	// what the ground and the units are drawn with: not one colour, not black
	await expect.poll(async () => drawn(await canvas.screenshot()), { timeout: 120_000 }).toBe(true)
	// the HUD over the view, what is drawn left out (the view, what is drawn over it, the minimap): it moves
	await page
		.locator('#game canvas')
		.evaluateAll((elements) => elements.forEach((element) => void ((element as HTMLElement).style.visibility = 'hidden')))
	// and what changes as the game goes: the frames, the tick
	const moving = [page.getByText(/fps, \d+ entities/), page.getByText(/^Tick \d+/)]
	await expect(page.locator('#game')).toHaveScreenshot('launch-hud.png', { mask: moving })
})
