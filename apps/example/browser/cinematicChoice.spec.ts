/**
 * Choices (cinematic plan C3) in the game, at 2x DPR: the giant's talk asks "Pay, or fight?" in the HUD's menu; the
 * key 3 picks the third answer and the rules hear it; a click on "Fight" branches the screen to the fight's marker and
 * the rules hear it too; a timed choice nobody answers takes its default and the cinematic ends there
 */
import type { Page } from '@playwright/test'
import { expect, reached, test } from './fixture'

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything; heard: string[] }

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

/** The giant's talk, a choice in it with `then` and `seconds` as given */
const giant = (choice: Record<string, unknown>) => ({
	id: 'campaign.giant',
	markers: [{ at: 4, name: 'fight' }],
	lanes: [
		{
			id: 'dialog',
			kind: 'dialog',
			items: [
				{ at: 0, for: 0.8, speaker: 'giant', text: 'Pay, or fight?' },
				{
					at: 1,
					choice: 'answer',
					question: 'The giant waits.',
					options: [
						{ id: 'fight', label: 'Fight' },
						{ id: 'pay', label: 'Pay him' },
						{ id: 'flee', label: 'Run' }
					],
					then: { fight: 'marker:fight', pay: 'end' },
					...choice
				},
				{ at: 2, for: 1, speaker: 'giant', text: 'Coward.' },
				{ at: 4, for: 2, speaker: 'giant', text: 'Then die.' }
			]
		}
	]
})

async function play(page: Page, choice: Record<string, unknown> = {}) {
	await page.evaluate((def) => {
		window.playing?.stop()
		window.playing = window.__v12.game.cinematics.play(def, { letterbox: false })
	}, giant(choice))
	await reached(page, () => page.locator('[data-choice]').isVisible())
}

test('a choice picked by a key, a click, or the time; the rules hear it and the screen branches', async ({ page }) => {
	// by the game's time (`reached`), and the wall's limit for the slowest page measured: 0.6 ticks a second where the game's first models are made (B27)
	test.setTimeout(480_000)
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		window.heard = []
		window.__v12.game.session.world.events.on({ id: 'cinematicChoice' }, (event: Anything) =>
			window.heard.push(`${event.choice}${event.timedOut ? ' (time)' : ''}`)
		)
	})

	// the key 3: "Run", and on to the coward's line
	await play(page)
	await expect(page.locator('[data-choice] [data-answer]')).toHaveCount(3)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/c3-choice.png` })
	await page.locator('canvas').first().focus()
	await page.keyboard.press('Digit3')
	await reached(page, async () => (await page.locator('[data-choice]').count()) === 0)
	await reached(page, () => page.locator('[data-dialog]', { hasText: 'Coward.' }).isVisible())
	await expect.poll(() => page.evaluate(() => window.heard)).toEqual(['flee'])

	// a click on "Fight": to the fight's marker
	await play(page)
	await page.locator('[data-answer="fight"]').click()
	await reached(page, () => page.locator('[data-dialog]', { hasText: 'Then die.' }).isVisible())
	expect(await page.evaluate(() => window.playing.clock.time)).toBeGreaterThanOrEqual(4)
	await expect.poll(() => page.evaluate(() => window.heard)).toEqual(['flee', 'fight'])

	// nobody answers: the default, and the cinematic ends there
	await play(page, { seconds: 1.5, default: 'pay' })
	await reached(page, () => page.locator('[data-choice-time]').isVisible())
	await reached(page, () => page.evaluate(() => window.__v12.game.cinematics.current === null))
	await expect.poll(() => page.evaluate(() => window.heard)).toEqual(['flee', 'fight', 'pay (time)'])
	expect(errors).toEqual([])
})
