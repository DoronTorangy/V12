/**
 * An ability with charges on the HUD (campaign plan GP5): the Oathbreaker's Shieldwall given three uses in the dev sandbox
 * shows the number in the corner of its button on the card, one less once used
 */
import { expect, passed, test } from './fixture'

/** The game as this test asks it: anything it has by name */
type Anything = any

test('the number of uses left in the corner of the button of an ability with charges', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.setViewportSize({ width: 1400, height: 900 })
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const heroId = await page.evaluate(() => {
		const { world, playerId } = window.__v12.game.session as Anything
		const near = [...world.entities.values()].find((entity: Anything) => entity.owner === playerId)
		const hero = world.spawn('oathbreaker', playerId, { x: near.pos.x + 4, z: near.pos.z + 4 })
		// three uses, one back a minute: the definition the screen reads is the same one
		world.registry.ability('shieldwall').charges = { count: 3, refill: 60 }
		hero.abilities.find((known: Anything) => known.id === 'shieldwall').level = 1
		hero.mana = hero.maxMana
		return hero.id as number
	})
	// selected once the screen knows of it
	await page.waitForFunction((id) => window.__v12.game.state.entities.has(id), heroId, { timeout: 30_000 })
	await page.evaluate((id) => window.__v12.game.controller.select([id]), heroId)
	await passed(page, { frames: 3 })
	const card = page.locator('[aria-label="Commands"]').first()
	const corner = card
		.getByRole('button', { name: /Shieldwall/ })
		.first()
		.locator('[data-corner]')
	await expect(corner).toHaveText('3', { timeout: 15_000 })

	// used: one less
	await page.evaluate((id) => {
		window.__v12.game.session.send({ type: 'cast', entities: [id], ability: 'shieldwall' } as Anything)
	}, heroId)
	await expect(corner).toHaveText('2', { timeout: 20_000 })
	expect(errors).toEqual([])
})
