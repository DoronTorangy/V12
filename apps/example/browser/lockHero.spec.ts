/**
 * Y keeps the view on the selected hero (and lets it go when pressed again): the hero walks off and the view goes
 * with it; with no hero selected, Y does nothing to the view
 */
import { expect, passed, test } from './fixture'

/** The game as this test asks it: anything it has by name */
type Anything = any

test('Y keeps the view on the selected hero, until pressed again', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await page.setViewportSize({ width: 1400, height: 900 })
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const focus = () => page.evaluate(() => ({ ...window.__v12.game.camera.focus }))
	// a hero of the player's, to walk: the first it has when it is the only one
	const heroId = await page.evaluate(() => {
		const { world, playerId } = window.__v12.game.session
		const near = [...world.entities.values()].find((entity: Anything) => entity.owner === playerId)
		return world.spawn('oathbreaker', playerId, { x: near!.pos.x + 4, z: near!.pos.z + 4 }).id as number
	})
	const heroAt = () =>
		page.evaluate((id) => {
			const hero = window.__v12.game.session.world.entities.get(id)
			return { x: hero!.pos.x, z: hero!.pos.z }
		}, heroId)
	const walk = (dx: number) =>
		page.evaluate(
			({ id, dx }) => {
				const hero = window.__v12.game.session.world.entities.get(id)
				window.__v12.game.session.send({
					type: 'order',
					entities: [id],
					order: { type: 'move', point: { x: hero!.pos.x + dx, z: hero!.pos.z } }
				})
			},
			{ id: heroId, dx }
		)
	const apart = async () => {
		const [hero, view] = [await heroAt(), await focus()]
		return Math.hypot(view.x - hero.x, view.z - hero.z)
	}
	await passed(page, { frames: 2 })

	// nothing selected: Y leaves the view alone
	const before = await focus()
	await page.keyboard.press('KeyY')
	await passed(page, { frames: 2 })
	expect(await page.evaluate(() => window.__v12.game.followedId)).toBeUndefined()
	expect(await focus()).toEqual(before)

	// the hero selected: Y locks the view on it, and the view goes where it walks
	await page.evaluate((id) => window.__v12.game.controller.select([id]), heroId)
	await page.keyboard.press('KeyY')
	const start = await heroAt()
	await walk(20)
	// the game runs slowly without a graphics card: wait for the hero to have walked, not for a time
	await expect.poll(async () => Math.abs((await heroAt()).x - start.x), { timeout: 40_000 }).toBeGreaterThan(8)
	expect(await apart()).toBeLessThan(1)

	// pressed again it lets go: the hero walks back and the view stays where it was
	await page.keyboard.press('KeyY')
	const left = await focus()
	const turned = await heroAt()
	await walk(-20)
	await expect.poll(async () => Math.abs((await heroAt()).x - turned.x), { timeout: 40_000 }).toBeGreaterThan(8)
	expect(await focus()).toEqual(left)
	expect(await apart()).toBeGreaterThan(8)
})
