/**
 * What the rules tell the player, on the HUD (campaign plan CP5): an objective that says more, opened in the quest
 * panel; a timer counted down at the top of the map; a hint in its own colour
 */
import { expect, test } from './fixture'

type Anything = any

test('an objective opened for more, a timer counted down, and a hint, as the rules give them', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 120_000 })
	await page.evaluate(() => {
		const { game } = window.__v12
		const world = (game.session as Anything).world
		const me = game.session.playerId
		world.objectives.add(me, { id: 'test.hold', text: 'Hold the ford', detail: 'The raiders cross at dusk. Keep the bridge standing' })
		// (a timer the engine always has, set far enough off not to go off while the test looks)
		const timer = world.timers.after(90, { id: 'core.sequenceResume', run: () => {} }, { run: -1 })
		world.timers.show(me, timer, { label: 'The raiders come' })
		world.hint(me, 'Build towers by the bridge', { seconds: 30 })
	})
	await expect(page.locator('[data-timers]')).toContainText('The raiders come')
	await expect(page.locator('[data-timer]')).toContainText(/1:[23]\d/)
	await page.locator('[data-objective-open="test.hold"]').click()
	await expect(page.locator('[data-objective-detail]')).toContainText('The raiders cross at dusk')
	await expect(page.getByText('Build towers by the bridge')).toBeVisible()
	await page.screenshot({ path: 'test-results/hud-told.png' })
	expect(errors).toEqual([])
})
