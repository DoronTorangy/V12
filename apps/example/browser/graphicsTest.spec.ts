/**
 * The right quality at first run (E2E-PLAN MF2): a first run measures the card by a two-second flight of the camera
 * behind the loading screen and starts at the preset its median frame suits (once); the settings' "Test graphics" flies
 * the camera over the map and says what it found, the quality and the camera as they were
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

test.setTimeout(420_000)
// the quality as the game picks it, the specs' low knobs not kept for it: what these look at is the first run's choice
test.use({ quality: null })

/** The sandbox, started and ticking */
async function start(page: Page) {
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
}

test('a page driven by automation is not probed: the guess of the device stands', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await start(page)
	const state = await page.evaluate(() => {
		const { quality, settings } = window.__v12.game
		return { probed: settings.get('qualityProbed'), preset: quality.preset(), first: quality.first }
	})
	expect(state.probed).toBe(false)
	expect(state.preset).toBe(state.first)
	expect(errors).toEqual([])
})

// the example's games do not ask for the probe: it is a game's to ask for since 83d4636b3 (`QualityLook.probe: true`), and
// none here does, so nothing is measured. Back once one of them asks
test.fixme('a first run measures the card behind the loading screen and keeps what it found, once', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	// as a player's browser is, not a driven one
	await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
	// the toast is up for a few seconds only, and a card in software takes longer than that to show the page: noted as it comes
	await page.addInitScript(() => {
		const seen: string[] = []
		;(window as unknown as { __seen: string[] }).__seen = seen
		new MutationObserver(() => {
			const text = document.documentElement.textContent ?? ''
			const found = /Graphics set to \w+ for this device/.exec(text)
			if (found && !seen.includes(found[0])) seen.push(found[0])
		}).observe(document, { childList: true, subtree: true, characterData: true })
	})
	await start(page)
	const state = await page.evaluate(() => {
		const { quality, settings, camera } = window.__v12.game
		return { probed: settings.get('qualityProbed'), preset: quality.preset(), held: camera.held }
	})
	expect(state.probed).toBe(true)
	expect(['low', 'medium', 'high']).toContain(state.preset)
	// the camera is the player's again
	expect(state.held).toBe(false)
	// said to the player, who can change it
	await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toHaveLength(1)

	// kept: the next start does not measure again (the settings are the browser context's own)
	const kept = await page.evaluate(() => window.__v12.game.quality.preset())
	await page.reload()
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	expect(await page.evaluate(() => window.__v12.game.quality.preset())).toBe(kept)
	expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([])
	expect(errors).toEqual([])
})

test('the settings’ Test graphics flies the camera, says what it found, and leaves the quality and the camera as they were', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await start(page)
	const before = await page.evaluate(() => {
		const { quality, camera } = window.__v12.game
		return { preset: quality.preset(), knobs: quality.get(), pose: camera.pose() }
	})
	await page.evaluate(() => window.__v12.game.menu.show())
	await page.locator('[data-entry="settings"]').click()
	const line = page.locator('[data-graphics-test]')
	await expect(line).toContainText('Flies the camera')
	await line.getByRole('button', { name: 'Test graphics' }).click()
	// the menu is put away while the camera flies
	await expect.poll(() => page.evaluate(() => window.__v12.game.quality.test())).toBe('running')
	// then the settings are back, with the verdict
	await expect(line).toContainText(/frames a second here/, { timeout: 60_000 })
	expect(await page.evaluate(() => window.__v12.game.menu.open())).toBe(true)
	const after = await page.evaluate(() => {
		const { quality, camera } = window.__v12.game
		const test = quality.test()
		return { preset: quality.preset(), knobs: quality.get(), pose: camera.pose(), held: camera.held, test }
	})
	expect(after.held).toBe(false)
	expect(after.preset).toBe(before.preset)
	expect(after.knobs).toEqual(before.knobs)
	expect(after.pose.x).toBeCloseTo(before.pose.x, 6)
	expect(after.pose.z).toBeCloseTo(before.pose.z, 6)
	expect(after.pose.yaw).toBeCloseTo(before.pose.yaw, 6)
	const test = after.test as { frames: number; fps: number; preset: string; verdict: string; keeps: boolean }
	expect(test.frames).toBeGreaterThan(0)
	expect(test.fps).toBeGreaterThan(0)
	expect(test.preset).toBe(before.preset)
	// a card that does not keep up is offered the lower preset, to use
	if (!test.keeps) await expect(line.getByRole('button', { name: /^Use / })).toBeVisible()
	expect(errors).toEqual([])
})
