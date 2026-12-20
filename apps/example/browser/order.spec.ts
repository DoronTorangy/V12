/**
 * The app's dev sandbox takes an order given with the mouse, as a player gives it: a unit clicked where it is drawn,
 * then the ground right-clicked, and the unit goes there
 */
import { expect, reached, test } from './fixture'

test('the dev sandbox takes an order given with the mouse', async ({ page }) => {
	// (the walk is waited for by the game's time: under load the page plays a tick or two a wall second)
	test.setTimeout(300_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	// a unit of the player's standing in the middle of the view, and ground a few steps from it
	const found = await page.evaluate(() => {
		const game = window.__v12.game
		const { world, playerId } = game.session
		const height = (x: number, z: number) => world.terrain.heightAt(x, z)
		for (const unit of world.units.values()) {
			if (unit.owner !== playerId || unit.def.kind !== 'unit' || unit.def.hero || !unit.components['core.moving']) continue
			const at = game.project(unit.pos.x, height(unit.pos.x, unit.pos.z) + 0.5, unit.pos.z)
			const to = { x: unit.pos.x + 6, z: unit.pos.z + 3 }
			const there = game.project(to.x, height(to.x, to.z), to.z)
			if (at && there && at.x > 200 && at.x < 1000 && at.y > 150 && at.y < 600 && there.x > 200 && there.x < 1000 && there.y > 150 && there.y < 600)
				return { id: unit.id, at, there, to }
		}
		return undefined
	})
	expect(found, 'a unit of the player in view').toBeDefined()
	const { id, at, there, to } = found!
	await page.mouse.click(box.x + at.x, box.y + at.y)
	await page.mouse.click(box.x + there.x, box.y + there.y, { button: 'right' })
	// it goes, and gets there, within 30 s of the game's time
	const left = () =>
		page.evaluate(
			({ id, to }) => {
				const unit = window.__v12.game.session.world.get(id)
				return unit ? Math.hypot(unit.pos.x - to.x, unit.pos.z - to.z) : Infinity
			},
			{ id, to }
		)
	await reached(page, async () => (await left()) < 2)
	expect(await left()).toBeLessThan(2)
})
