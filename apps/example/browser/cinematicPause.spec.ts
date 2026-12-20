/**
 * A cinematic goes by its own clock (cinematic plan A2): the pause menu opened while one plays holds it, closing it
 * lets it go on; its handle pauses, seeks and stops it; the letterbox is in the picture while it plays and off after
 */
import { expect, passed, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything }

test('the pause menu holds a cinematic, and the handle pauses, seeks and stops it', async ({ page }) => {
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	// a long slow move of the camera, not skippable, so Esc is the menu's
	await page.evaluate(() => {
		window.playing = window.__v12.game.cinematics.play(
			async (cut: Anything) => {
				await cut.camera({ at: { x: 200, z: 200 }, distance: 40 }, 120)
			},
			{ skippable: false, hold: true }
		)
	})
	const time = () => page.evaluate(() => window.playing.clock.time as number)
	// the bars are the renderer's (B4): the frame's bars reach all the way in
	const bars = () => page.evaluate(() => window.__v12.game.screenPass.frameBars.amount as number)
	await expect.poll(bars, { timeout: 30_000 }).toBe(1)
	// the game runs slowly without a graphics card: wait for the clock to have moved, not for a time
	await expect.poll(time, { timeout: 30_000 }).toBeGreaterThan(0.2)

	// the menu holds it
	await page.evaluate(() => window.__v12.game.menu.show())
	await expect(page.locator('button', { hasText: 'Resume' })).toBeVisible()
	const held = await time()
	await passed(page, { frames: 5 })
	expect(await time()).toBe(held)
	await page.evaluate(() => window.__v12.game.menu.close())
	await expect.poll(time, { timeout: 30_000 }).toBeGreaterThan(held + 0.1)

	// the handle pauses it, seeks it, and stops it: the letterbox goes with it
	await page.evaluate(() => window.playing.pause())
	const paused = await time()
	await passed(page, { frames: 3 })
	expect(await time()).toBe(paused)
	expect(await page.evaluate(() => window.__v12.game.cinematics.current!.paused)).toBe(true)
	await page.evaluate(() => window.playing.seek(50))
	expect(await time()).toBe(50)
	await page.evaluate(() => window.playing.stop())
	expect(await page.evaluate(() => window.playing.done)).toBe('stopped')
	expect(await page.evaluate(() => window.__v12.game.cinematics.current)).toBeNull()
	await expect.poll(bars, { timeout: 30_000 }).toBe(0)
})
