/**
 * Refs in the game (cinematic plan A5): a def that follows "the player's Stormcaller nearest the enemy's base" finds the hero
 * in the dev sandbox as the screen sees it, and the camera goes to it; a line under a param not handed is left out
 */
import { expect, reached, test } from './fixture'

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything }

test.use({ deviceScaleFactor: 2 })

test('a query ref follows the right hero of the sandbox, and a line under a missing param is left out', async ({ page }) => {
	// by the game's time (`reached`), and the wall's limit for the slowest page measured: 0.6 ticks a second where the game's first models are made (B27)
	test.setTimeout(420_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	const hero = await page.evaluate(() => {
		const me = window.__v12.game.session.playerId
		return [...window.__v12.game.state.entities.values()].find((entity: Anything) => entity.owner === me && entity.state.type === 'stormcaller')!
			.id as number
	})
	await page.evaluate(() => {
		window.playing = window.__v12.game.cinematics.play(
			{
				id: 'refs',
				refs: {
					hero: { query: { type: 'stormcaller', owner: 'me', nearest: { camera: 'nowhere' } } },
					mine: { query: { type: 'stormcaller', owner: 'me' } }
				},
				params: { hard: { kind: 'toggle' } },
				lanes: [
					{ id: 'camera', kind: 'camera', items: [{ at: 0, for: 20, follow: 'mine', distance: 14, lag: 0 }] },
					{
						id: 'dialog',
						kind: 'dialog',
						items: [
							{ at: 0.2, for: 1, speaker: 's', text: 'Here.' },
							{ at: 1.4, for: 1, speaker: 's', text: 'Only when hard.', when: { param: 'hard' } }
						]
					}
				],
				markers: []
			},
			{ letterbox: false }
		)
	})
	await reached(page, () => page.locator('[data-dialog]', { hasText: 'Here.' }).isVisible())
	expect(await page.evaluate(() => window.playing.cut.ref('mine')?.entity)).toBe(hero)
	await reached(page, () =>
		page.evaluate((id) => {
			const at = window.__v12.game.state.get(id)!.pos
			const pose = window.__v12.game.camera.pose()
			return Math.hypot(pose.x - at.x, pose.z - at.z) < 1
		}, hero)
	)
	await reached(page, () => page.evaluate(() => window.playing.clock.time > 2.6))
	expect(await page.evaluate(() => window.__v12.game.dialog.history().map((line: Anything) => line.text))).toEqual(['Here.'])
	await page.evaluate(() => window.playing.stop())
})
