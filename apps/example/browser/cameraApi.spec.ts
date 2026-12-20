/**
 * The camera API in the game (end-to-end plan CA2), in the dev sandbox: a `camera` command through the session pans the
 * view over its seconds and locks it, the client hears `boundsChanged`, a lock holds against code and lets go, a command
 * for another's seat changes nothing, and a follow keeps its offset
 */
import { expect, test } from './fixture'

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { heard: Anything[] }

test('a camera command pans and locks this player’s view, heard by the client; another seat’s is refused', async ({ page }) => {
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 120_000 })

	const focus = () => page.evaluate(() => ({ ...window.__v12.game.camera.focus }))
	await page.evaluate(() => {
		const { game } = window.__v12
		window.heard = []
		game.on('boundsChanged', (change: Anything) => window.heard.push(change))
		game.camera.lookAt({ x: 10, z: 10 })
	})

	// another seat's: nothing moves, nothing is held
	await page.evaluate(() => {
		const { game } = window.__v12
		const other = [...game.session.world.players.keys()].find((id: number) => id !== game.session.playerId)
		game.session.send({ type: 'camera', seat: other, pan: { x: 40, z: 40, seconds: 0 }, lock: { minX: 30, minZ: 30, maxX: 50, maxZ: 50 } })
	})
	const tick = await page.evaluate(() => window.__v12.game.state.tick as number)
	await page.waitForFunction((from) => window.__v12.game.state.tick > from + 3, tick)
	expect(await focus()).toEqual({ x: 10, z: 10 })
	expect(await page.evaluate(() => window.__v12.game.camera.locked)).toBeUndefined()

	// this player's: over its seconds, not at once, and the lock told
	await page.evaluate(() => window.__v12.game.session.send({ type: 'camera', pan: { x: 40, z: 40, seconds: 1.5 } }))
	await page.waitForFunction(() => window.__v12.game.camera.panning)
	await expect.poll(() => page.evaluate(() => window.__v12.game.camera.panning), { timeout: 30_000 }).toBe(false)
	expect(await focus()).toEqual({ x: 40, z: 40 })

	const area = { minX: 30, minZ: 30, maxX: 50, maxZ: 50 }
	await page.evaluate((lock) => window.__v12.game.session.send({ type: 'camera', lock }), area)
	await page.waitForFunction(() => window.heard.length > 0)
	expect(await page.evaluate(() => window.heard)).toEqual([{ bounds: area, locked: true }])
	await page.evaluate(() => window.__v12.game.camera.lookAt({ x: 5, z: 5 }))
	expect(await focus()).toEqual({ x: 30, z: 30 })

	await page.evaluate(() => window.__v12.game.session.send({ type: 'camera', lock: null }))
	await page.waitForFunction(() => window.heard.length > 1)
	expect(await page.evaluate(() => window.heard.at(-1).locked)).toBe(false)

	// a follow with an offset: the view is that far off what it follows, one of the player's that stands still
	const gap = await page.evaluate(async () => {
		const { game } = window.__v12
		const mine = [...game.state.entities.values()].find((entity: Anything) => entity.owner === game.session.playerId && !entity.isUnit)
		game.follow(mine!.id, { offset: { x: 4, z: -3 } })
		for (let frames = 0; frames < 3; frames++) await new Promise(requestAnimationFrame)
		const at = game.state.get(mine!.id)!.pos
		const gap = { x: game.camera.focus.x - at.x, z: game.camera.focus.z - at.z }
		game.follow(null)
		return gap
	})
	expect(gap.x).toBeCloseTo(4, 0)
	expect(gap.z).toBeCloseTo(-3, 0)
	expect(errors).toEqual([])
})
