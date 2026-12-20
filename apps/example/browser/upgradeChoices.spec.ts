/**
 * A building that may turn into one of several on the HUD (campaign plan GP6): a town hall of the dev sandbox told it
 * may become a keep or a castle shows a button for each on its card, and the one clicked is what it turns into
 */
import { expect, passed, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as this test asks it: anything it has by name */
type Anything = any

test('a button for each of what a building may turn into, and the one clicked is what it turns into', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.setViewportSize({ width: 1400, height: 900 })
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	const hallId = await page.evaluate(() => {
		const { world, playerId } = window.__v12.game.session as Anything
		const near = [...world.entities.values()].find((entity: Anything) => entity.owner === playerId)
		// a keep or a castle at once: the definition the screen reads is the same one
		world.registry.unit('townhall').upgradesTo = ['keep', 'castle']
		const hall = world.spawn('townhall', playerId, { x: near.pos.x + 12, z: near.pos.z + 12 })
		world.player(playerId).resources.gold = 5000
		world.player(playerId).resources.lumber = 5000
		return hall.id as number
	})
	// selected once the screen knows of it
	await page.waitForFunction((id) => window.__v12.game.state.entities.has(id), hallId, { timeout: 60_000 })
	await page.evaluate((id) => window.__v12.game.controller.select([id]), hallId)
	await passed(page, { frames: 3 })
	const card = page.locator('[aria-label="Commands"]').first()
	await expect(card.getByRole('button', { name: /Keep$/ }).first()).toBeVisible({ timeout: 60_000 })
	await card
		.getByRole('button', { name: /Castle$/ })
		.first()
		.click()
	await page.waitForFunction((id) => (window.__v12.game.state.entities.get(id) as Anything)?.upgrade?.to === 'castle', hallId, { timeout: 60_000 })
	expect(errors).toEqual([])
})
