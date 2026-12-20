/**
 * The sound on the pause menu's settings (campaign plan SV4): a volume for everything and one for each bus of the mix,
 * voices, ambience and the interface too, each moving its bus as it is slid
 */
import { expect, test } from './fixture'

test('every bus of the mix has its slider on the settings, and sliding it sets the bus', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	await page.evaluate(() => window.__v12.game.menu.show())
	await page.locator('button', { hasText: 'Settings' }).click()
	for (const id of ['masterVolume', 'musicVolume', 'effectsVolume', 'voiceVolume', 'ambienceVolume', 'interfaceVolume'])
		await expect(page.locator(`[data-setting="${id}"]`)).toHaveCount(1)

	const level = (bus: string) => page.evaluate((bus) => window.__v12.game.sounds.level(bus as 'voice'), bus)
	for (const bus of ['voice', 'ambience', 'interface']) {
		const before = await level(bus)
		const row = page.locator(`[data-setting="${bus}Volume"]`)
		await row.scrollIntoViewIfNeeded()
		await row.locator('[data-part=thumb]').focus()
		await page.keyboard.press('Home')
		await expect.poll(() => level(bus)).toBe(0)
		expect(before).toBeGreaterThan(0)
	}
	expect(errors).toEqual([])
})
