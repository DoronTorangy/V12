/**
 * The dev sandbox on its own map (`games/melee/maps/dev.vgmap.json`, made by `scripts/maps/dev.ts`): it opens with no
 * error, both sides seated (the Restless on their own mine, not the player's), and a button for each district that takes
 * the view there. The old map made in code is `/?stress` and `/?plain`, which the other specs play on
 */
import { expect, test } from './fixture'

const DISTRICTS = ['hills', 'coast', 'base', 'meadow', 'hollow', 'middle', 'graves']

test('the sandbox opens on its own map, with a button for each district that takes the view there', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 20, undefined, { timeout: 120_000 })

	const seated = await page.evaluate(() => {
		const world = window.__v12.game.session.world
		const of = (type: string) => [...world.entities.values()].filter((entity) => entity.def.id === type)
		return { halls: of('townhall').length, graveholds: of('gravehold').length, cursed: of('cursedMine').map((mine) => mine.pos) }
	})
	expect(seated.halls).toBe(1)
	expect(seated.graveholds).toBe(1)
	// the Restless' cursed mine is on their own gold in the north-east, not on the player's
	expect(seated.cursed).toHaveLength(1)
	expect(seated.cursed[0].x).toBeGreaterThan(100)

	const actions = await page.evaluate(() => window.__v12.game.debugTools.actions.map((action) => action.id))
	expect(actions).toEqual(expect.arrayContaining(DISTRICTS.map((name) => `go-${name}`)))
	// the graves in the north-east, then the hills in the north-west
	for (const [name, east] of [
		['graves', true],
		['hills', false]
	] as const) {
		await page.evaluate((id) => window.__v12.game.debugTools.actions.find((action) => action.id === id)!.run(), `go-${name}`)
		await expect
			.poll(
				async () => {
					const { x, z } = await page.evaluate(() => window.__v12.game.camera.focus)
					return z > 100 && (east ? x > 100 : x < 70)
				},
				{ timeout: 5_000 }
			)
			.toBe(true)
	}
	expect(errors).toEqual([])
})
