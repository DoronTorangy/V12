/**
 * Stances on the command card (master plan FI1): a fighting unit of the player's selected in the dev sandbox has a
 * button on the card that opens the stances as a menu, one button a stance there, the one it is in marked; pressing
 * another puts it in that stance, which the card then marks, and its key does the same
 */
import { expect, test } from './fixture'

test('the stance buttons on the card: shown for a fighter, pressed, and on their keys', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	// a fighting unit of the player's standing in the middle of the view
	const found = await page.evaluate(() => {
		const game = window.__v12.game
		const { world, playerId } = game.session
		for (const unit of world.units.values()) {
			if (unit.owner !== playerId || unit.def.kind !== 'unit' || unit.def.hero || !unit.def.attacks?.length || !unit.components['core.moving'])
				continue
			const at = game.project(unit.pos.x, world.terrain.heightAt(unit.pos.x, unit.pos.z) + 0.5, unit.pos.z)
			if (at && at.x > 200 && at.x < 1000 && at.y > 150 && at.y < 600) return { id: unit.id, at }
		}
		return undefined
	})
	expect(found, 'a fighter of the player in view').toBeDefined()
	await page.mouse.click(box.x + found!.at.x, box.y + found!.at.y)

	const card = page.locator('[aria-label="Commands"]').first()
	// one button on the root opens them as a menu of the card's
	await expect(card.getByRole('button', { name: 'K Stance', exact: true })).toBeVisible({ timeout: 15_000 })
	await card.getByRole('button', { name: 'K Stance', exact: true }).click()
	// the four, each on its key, the one it is in marked
	await expect(card.getByRole('button', { name: 'G • Aggressive', exact: true })).toBeVisible({ timeout: 15_000 })
	await expect(card.getByRole('button', { name: 'V Defensive', exact: true })).toBeVisible()
	await expect(card.getByRole('button', { name: 'X Hold fire', exact: true })).toBeVisible()
	await expect(card.getByRole('button', { name: 'Z No attack', exact: true })).toBeVisible()
	// pressed: the card marks it, within a tick or two
	await card.getByRole('button', { name: 'V Defensive', exact: true }).click()
	await expect(card.getByRole('button', { name: 'V • Defensive', exact: true })).toBeVisible({ timeout: 10_000 })
	await expect(card.getByRole('button', { name: 'G Aggressive', exact: true })).toBeVisible()
	// its key: X is hold fire
	await page.keyboard.press('x')
	await expect(card.getByRole('button', { name: 'X • Hold fire', exact: true })).toBeVisible({ timeout: 10_000 })
})
