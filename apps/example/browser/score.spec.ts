/**
 * The score screen (`RuleSettings.score`, the HUD's part `score`) in the dev sandbox after a fight: the pause menu's Score
 * line shows the side's numbers as the game stands; at the end the Score button opens everyone's, a tab for each
 * category, a team's total, and the graph; the debug panel's Score window has every player's live
 */
import { expect, test } from './fixture'

/** The game as these tests ask it: anything it has by name */
type Anything = any

test.use({ deviceScaleFactor: 2 })

const SHOTS = process.env.SCORE_SHOTS

test('the score after a fight: from the menu, at the end, the graph, and the debug panel', async ({ page }) => {
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 60, undefined, { timeout: 120_000 })
	// the player's army sent at the enemy's base, and three minutes of it played at once
	await page.evaluate(() => {
		const { world } = window.__v12.game.session
		const army = [...world.entities.values()].filter((e: Anything) => e.owner === 1 && e.isUnit && e.combat && !e.harvester)
		world.issue({ type: 'order', player: 1, entities: army.map((e: Anything) => e.id), order: { type: 'attackMove', point: { x: 98, z: 98 } } })
		for (let i = 0; i < 30 * 180; i++) world.step()
	})
	await expect.poll(() => page.evaluate(() => window.__v12.game.score.state()?.values.damageDealt?.[1] ?? 0)).toBeGreaterThan(0)

	// the pause menu's Score: the side's own numbers while the game goes on
	await page.keyboard.press('Escape')
	await page.locator('[data-entry="score"]').click()
	const board = page.locator('[data-pause-menu="score"] [data-score]')
	await expect(board).toBeVisible()
	await expect(board.locator('[data-score-table="units"] [data-score-player]')).toHaveCount(1)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/score-menu.png` })
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	await expect(page.locator('[data-pause-menu]')).toHaveCount(0)

	// the game decided: everyone's numbers, from the end screen's Score
	await page.evaluate(() => {
		const { world } = window.__v12.game.session
		world.winner = 1
		world.events.emit({ id: 'gameOver' }, { winner: 1 })
	})
	await page.locator('[data-outcome-score]').click()
	const screen = page.getByRole('dialog', { name: 'Score' })
	await expect(screen).toBeVisible()
	await expect(screen.locator('[data-score-table="units"] [data-score-player]')).toHaveCount(2)
	const killed = await page.evaluate(() => window.__v12.game.score.get(1, 'unitsKilled'))
	await expect(screen.locator('[data-score-player="1"] td').nth(2)).toHaveText(String(killed))
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/score-units.png` })
	await screen.getByRole('tab', { name: 'Resources' }).click()
	await expect(screen.locator('[data-score-table="resources"]')).toBeVisible()
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/score-resources.png` })
	await screen.getByRole('tab', { name: 'Graph' }).click()
	await expect(screen.locator('[data-score-line]')).toHaveCount(2)
	const svg = screen.locator('[data-score-graph] svg')
	const box = (await svg.boundingBox())!
	await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2)
	await expect(screen.locator('[data-score-tip]')).toBeVisible()
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/score-graph.png` })
	await screen.getByRole('button', { name: 'Close' }).click()
	await expect(screen).toHaveCount(0)

	// the debug panel's window: every player's, live
	await page.keyboard.press('Alt+Shift+KeyD')
	// its own Score: the end screen's is a button of that name too, and the first one while the panel is not up yet
	const debug = page.locator('[aria-label="Debug panel"]')
	await expect(debug).toBeVisible()
	await debug.getByRole('button', { name: 'Score' }).first().click()
	await expect(page.locator('[data-debug-score]')).toBeVisible()
	await expect(page.locator('[data-debug-score] th')).toHaveCount(3)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/score-debug.png` })
	expect(errors).toEqual([])
})
