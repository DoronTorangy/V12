/**
 * Waits (cinematic plan D2) in the game, at 2x DPR: a def in the dev sandbox stands on a wait for Enter with the
 * player's hands off (other keys and the clock both standing), and goes on once Enter is pressed on the page
 */
import { expect, passed, reached, test } from './fixture'

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything }

test.use({ deviceScaleFactor: 2 })

test('a def waits for the player’s Enter, then goes on', async ({ page }) => {
	// by the game's time (`reached`), and the wall's limit for the slowest page measured: 0.6 ticks a second where the game's first models are made (B27)
	test.setTimeout(420_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		window.playing = window.__v12.game.cinematics.play(
			{
				id: 'waits',
				lanes: [
					{
						id: 'camera',
						kind: 'camera',
						items: [
							{ at: 0, value: { x: 30, z: 30, distance: 20, yaw: 0, pitch: 0.9 } },
							{ at: 2, value: { x: 40, z: 30, distance: 20, yaw: 0, pitch: 0.9 } }
						]
					},
					{ id: 'control', kind: 'control', items: [{ at: 0.5, wait: 'key', key: 'Enter' }] }
				],
				markers: []
			},
			{ letterbox: false }
		)
	})
	await reached(page, () => page.evaluate(() => window.playing.clock.held))
	const held = await page.evaluate(() => window.playing.clock.time)
	// within a frame of its moment (the clock stands from the frame that reaches it; a software frame is long here)
	expect(held).toBeGreaterThanOrEqual(0.5)
	expect(held).toBeLessThan(0.85)
	await page.locator('canvas').first().focus()
	await page.keyboard.press('KeyQ')
	await passed(page, { frames: 10 })
	expect(await page.evaluate(() => window.playing.clock.time)).toBeCloseTo(held, 3)
	await page.keyboard.press('Enter')
	await reached(page, () => page.evaluate(() => window.__v12.game.cinematics.current === null))
	expect(await page.evaluate(() => window.__v12.game.camera.pose().x)).toBeCloseTo(40, 0)
})

test('a wait on a unit of the game stands the clock until it has walked there, by the session’s snapshots', async ({ page }) => {
	test.setTimeout(420_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	const from = await page.evaluate(() => {
		const { game } = window.__v12
		const me = game.session.playerId
		const unit = [...game.session.world.entities.values()].find(
			(entity: Anything) => entity.owner === me && entity.def.id === 'stormcaller'
		) as Anything
		const to = { x: unit.pos.x + 6, z: unit.pos.z }
		window.playing = game.cinematics.play(
			{
				// the one id the melee game's director plays in (`directorPack`)
				id: 'intro',
				refs: { walker: { param: 'walker' } },
				lanes: [
					{ id: 'units', kind: 'units', items: [{ at: 0, unit: 'walker', order: 'move', to }] },
					{ id: 'control', kind: 'control', items: [{ at: 0.1, wait: 'until', until: { arrived: 'walker' }, timeout: 240 }] }
				],
				markers: []
			},
			{ letterbox: false, params: { walker: unit.id } }
		)
		;(window as Anything).walker = unit
		return unit.pos.x
	})
	await page.waitForFunction(() => window.playing.clock.held, undefined, { timeout: 30_000 })
	// on its way: the order has shown on the unit, and the clock stands
	await page.waitForFunction((x) => (window as Anything).walker.pos.x > x + 0.5, from, { timeout: 120_000 })
	expect(await page.evaluate(() => window.playing.clock.held)).toBeTruthy()
	await expect.poll(() => page.evaluate(() => window.__v12.game.cinematics.current), { timeout: 240_000 }).toBeNull()
	// over as it got there, not as the wait gave up
	expect(await page.evaluate(() => (window as Anything).walker.pos.x)).toBeGreaterThan(from + 4)
})
