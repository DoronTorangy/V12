/**
 * The audio lane (cinematic plan D1) in the game: a def's music clip crossfades the sandbox's music to its own while
 * it plays, and the map's music is back once it is over (what is heard cannot be listened to here: the tracks are)
 */
import { expect, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything }

test.use({ deviceScaleFactor: 2 })

test('a music clip takes the music over while it plays, and the map’s comes back', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	await page.mouse.click(20, 400)
	const before = await page.evaluate(() => window.__v12.game.sounds.musicTracks)
	await page.evaluate(() => {
		window.playing = window.__v12.game.cinematics.play(
			{
				id: 'music',
				lanes: [
					{
						id: 'audio',
						kind: 'audio',
						items: [
							{ at: 0, music: 'cinematic-theme', crossfade: 2 },
							{ at: 0.5, for: 2, bus: 'ambience', level: 0.2 }
						]
					}
				],
				markers: [],
				length: 30
			},
			{ letterbox: false }
		)
	})
	await expect.poll(() => page.evaluate(() => window.__v12.game.sounds.musicTracks)).toEqual(['cinematic-theme'])
	await page.evaluate(() => window.playing.stop())
	await expect.poll(() => page.evaluate(() => window.__v12.game.sounds.musicTracks)).toEqual(before)
	expect(errors.filter((error) => !/cinematic-theme|404|Failed to load/.test(error))).toEqual([])
})
