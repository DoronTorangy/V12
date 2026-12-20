/**
 * Dialog rebuilt (cinematic plan C1), as the player sees it at 2x DPR: a giant's talk played as a dialog lane, typed
 * at 40 characters a second on the cut's clock (paused, a line seeked into stays typed that far), the hero's answer
 * on the right, the last line waiting: the cinematic's clock stands on it, Enter moves it on. A line of the rules
 * said while the cut's waits is queued behind it and shows once it is moved on
 */
import { expect, passed, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything }

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

test("the giant's talk types, holds the clock on the line that waits, Enter moves it on, and the rules' line comes after", async ({ page }) => {
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		const { game } = window.__v12
		game.view.cinematics = {
			...game.view.cinematics,
			speakers: { ...game.view.cinematics?.speakers, giant: { name: 'The Giant', color: '#e07040' }, hero: { name: 'Aldric', color: '#7fb0ff' } }
		}
		// the box at the picture's foot, where a line's side places it across (not the compact transmission over the
		// console's left, the default since the console was centred, which stands where it stands whatever the side)
		game.setDialogLook({ typewriter: 40, position: 'bottom' })
		const line = (at: number, speaker: string, text: string, more: Record<string, unknown> = {}) => ({ at, for: 2, speaker, text, ...more })
		window.playing = game.cinematics.play(
			{
				id: 'giant.talk',
				length: 6.5,
				markers: [],
				params: {},
				lanes: [
					{
						id: 'dialog',
						kind: 'dialog',
						items: [
							line(0, 'giant', 'Who crosses my ring?'),
							line(2.2, 'hero', 'One who will not pay.', { side: 'right' }),
							line(4.5, 'giant', 'Then fight, or pay me in gold.', { waits: true, emotion: 'angry' })
						]
					}
				]
			},
			{ skippable: true, hold: false }
		)
		// stood still a fifth of a second in: the first line typed that far, and no farther
		window.playing.pause()
		window.playing.seek(0.2)
	})
	const words = () => page.locator('[data-dialog-words] span').first()
	await expect(words()).toHaveText('Who cros')
	await expect(page.locator('[data-dialog-words]')).toHaveText('Who crosses my ring?')
	const box = page.locator('[data-dialog]')
	await expect(box).toContainText('The Giant')
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/c1-typing.png` })
	await passed(page, { frames: 3 })
	await expect(words()).toHaveText('Who cros')

	// on again: the hero answers on the right
	await page.evaluate(() => window.playing.resume())
	await expect(box).toHaveAttribute('data-side', 'right', { timeout: 30_000 })
	await expect(box).toContainText('Aldric')
	const view = page.viewportSize()!
	const answer = (await box.boundingBox())!
	expect(answer.x + answer.width / 2).toBeGreaterThan(view.width / 2)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/c1-right.png` })

	// the last line waits: once its time is up the clock stands on it
	await expect(box).toHaveAttribute('data-emotion', 'angry', { timeout: 30_000 })
	await expect.poll(() => page.evaluate(() => window.playing.clock.held as boolean), { timeout: 30_000 }).toBe(true)
	const stood = await page.evaluate(() => window.playing.clock.time as number)
	expect(stood).toBeGreaterThan(6)
	await expect(box).toContainText('Enter ▸')
	// the box sits in the picture, at its foot, with the HUD away
	const waiting = (await box.boundingBox())!
	expect(waiting.y + waiting.height).toBeGreaterThan(view.height * 0.6)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/c1-waits.png` })

	// a line of the rules said now waits behind the cut's
	await page.evaluate(() =>
		window.__v12.game.session.world.dialog.say('everyone', { speaker: 'giant', text: 'The giant waits for your gold.', seconds: 30 })
	)
	await expect
		.poll(() => page.evaluate(() => (window.__v12.game.dialog.queue() as { text: string }[]).map((line) => line.text)), { timeout: 30_000 })
		.toEqual(['The giant waits for your gold.'])
	await passed(page, { frames: 2 })
	expect(await page.evaluate(() => window.playing.clock.time as number)).toBe(stood)
	await expect(page.locator('[data-dialog-words]')).toHaveText('Then fight, or pay me in gold.')

	// Enter moves it on: the clock goes on, the cinematic ends, the rules' line shows
	await page.keyboard.press('Enter')
	await expect(page.locator('[data-dialog-words]')).toHaveText('The giant waits for your gold.', { timeout: 30_000 })
	await expect(box).toHaveAttribute('data-from', 'rules')
	await expect
		.poll(() => page.evaluate(() => window.__v12.game.cinematics.current === null || window.__v12.game.cinematics.current === undefined), {
			timeout: 30_000
		})
		.toBe(true)
	expect(await page.evaluate(() => window.__v12.game.dialog.history().map((line) => line.text))).toEqual([
		'Who crosses my ring?',
		'One who will not pay.',
		'Then fight, or pay me in gold.',
		'The giant waits for your gold.'
	])
})
