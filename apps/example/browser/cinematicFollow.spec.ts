/**
 * Following (cinematic plan B2) in the game, at 2x DPR: a hero of the dev sandbox ordered across the map, followed by
 * a cinematic with a lead and a hand on the camera; the camera stays on it all the way, ahead of it as it walks
 */
import { expect, reached, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { hero: number }

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

test('a walking hero followed with a lead and a hand on the camera', async ({ page }) => {
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		const { game } = window.__v12
		const me = game.session.playerId
		const hero = [...game.state.entities.values()].find((entity: Anything) => entity.owner === me && entity.state.type === 'stormcaller')
		window.hero = hero!.id
		const at = hero!.pos
		game.session.send({ type: 'order', entities: [hero!.id], order: { type: 'move', point: { x: at.x + 30, z: at.z + 20 } } })
		void game.cinematics.play(
			async (cut: Anything) => {
				cut.follow(hero!.id, { distance: 16, pitch: 0.7, lead: 0.6, lag: 0.3 })
				cut.handheld({ amount: 0.3 })
				await cut.wait(30)
			},
			{ letterbox: false }
		)
	})
	const gap = () =>
		page.evaluate(() => {
			const pose = window.__v12.game.camera.pose()
			const at = window.__v12.game.state.get(window.hero)!.pos
			return { gap: Math.hypot(pose.x - at.x, pose.z - at.z), moved: at.x }
		})
	const start = (await gap()).moved
	// once it has gone a good way, the camera is still on it
	// (by the game's time: a page drawn in software plays it slowly)
	await reached(page, () => page.evaluate((from) => window.__v12.game.state.get(window.hero)!.pos.x > from + 10, start))
	const { gap: off } = await gap()
	expect(off).toBeLessThan(5)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/b2-follow.png` })
	await page.evaluate(() => window.__v12.game.cinematics.current!.stop())
})
