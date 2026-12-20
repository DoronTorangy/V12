/**
 * The AI tab of the debug panel's inspector (AI plan E1): the computer's player opened from the list of entities, its
 * report drawn: the goals as bars with their considerations, what it decided, its plans and purse (B3), the
 * milliseconds, the melee module's own section; a goal opened shows each consideration's raw and curved value; its
 * squads (C1): one sent on an errand, with its owner, its task and where it goes; its fights (C2), none this early;
 * its economy and defence (C4): its base with its workers against what it wants, no raid on; its scouting (C3); its team (C5)
 */
import type { Brain } from '@v12-engine/engine/ai'
import { expect, passed, test } from './fixture'

// as the user sees it: a sharp screen
test.use({ deviceScaleFactor: 2 })

test('draws what the computer is thinking: its goals, its decisions, its timing', async ({ page }) => {
	// (a game and a second of it played, drawn in software: CI's machine takes minutes)
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.setViewportSize({ width: 1400, height: 1000 })
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 60, undefined, { timeout: 120_000 })
	const rival = await page.evaluate(() => {
		const { world } = window.__v12.game.session
		const player = world.computers.list()[0]
		return world.players.get(player)!.name as string
	})
	// the debug panel, its list of entities, the computer's player by name
	await page.keyboard.press('Alt+Shift+KeyD')
	await page.locator('button', { hasText: /^Entities$/ }).click()
	await page.locator('section[aria-label="Entities"] button', { hasText: rival }).first().click()
	const inspector = page.locator('section[aria-label="Inspector"]')
	await expect(inspector).toContainText(rival)
	await inspector.getByRole('tab', { name: 'AI' }).click()
	const tab = inspector.locator('[data-ai-tab]')
	await expect(tab).toContainText('core.melee')
	await expect(tab).toContainText('think')
	// its goals, best first, the melee player's own among them
	const goals = tab.locator('[data-ai-goal]')
	await expect(goals.first()).toBeVisible()
	await expect(tab.locator('[data-ai-goal="attack"]')).toBeVisible()
	await expect(tab.locator('[data-ai-goal="defend"]')).toBeVisible()
	// opened, a goal says each of its questions
	await tab.locator('[data-ai-goal="attack"] [data-part="trigger"]').first().click()
	await expect(tab.locator('[data-ai-goal="attack"]')).toContainText('its time has come')
	await expect(tab.locator('[data-ai-goal="attack"]')).toContainText('the wave is ready')
	// and stays open as the report is read again (four times a second)
	await passed(page, { frames: 5 })
	await expect(tab.locator('[data-ai-goal="attack"] [data-part="content"]')).toBeVisible()
	// its plans: the purse and the melee player's standing wants
	await expect(tab.locator('[data-ai-purse]')).toContainText('free')
	await expect(tab.locator('[data-ai-want="melee.hall"]')).toContainText('met')
	await tab.locator('[data-ai-want="melee.barracks"] [data-part="trigger"]').first().click()
	await expect(tab.locator('[data-ai-want="melee.barracks"]')).toContainText('priority 80')
	await expect(tab.locator('[data-ai-production]')).toContainText('production:')
	// the melee module's own section
	await expect(tab).toContainText('melee.army')
	await expect(tab).toContainText('difficulty')
	// what it decided, once it has decided something: the scout, a building
	await expect(tab.locator('[data-ai-decisions] li').first()).toBeVisible({ timeout: 30_000 })
	// its fights: none this early, and its heroes once it has one
	await expect(tab.locator('[data-ai-micro]')).toContainText(/No fight on\.|foes/)
	// its economy (C4): each base with its workers on the money against what it wants and what its mine serves
	await tab.locator('[data-part="trigger"]', { hasText: /^▸?Economy/ }).click()
	await expect(tab.locator('[data-ai-economy]')).toContainText(/workers of \d+ wanted/)
	await expect(tab.locator('[data-ai-base]').first()).toContainText(/gold \d+\/\d+ \(serves \d+\)/)
	// its scouting (C3): their start, never seen yet or seen by now
	await tab.locator('[data-part="trigger"]', { hasText: /^▸?Scouting/ }).click()
	await expect(tab.locator('[data-ai-scouting]')).toContainText(/start|base/)
	// its team (C5): alone on its side in the sandbox, no call on the board
	await expect(tab.locator('[data-ai-team]')).toContainText('No call on the board.')
	// its defence: no raid this early
	await expect(tab.locator('[data-ai-defence]')).toContainText('No raid on.')
	// its squads: none out this early in the sandbox, so one is made through the brain's own handle, a worker sent off
	await expect(tab.locator('[data-ai-squads]').or(tab.getByText('No squad out.'))).toBeVisible()
	await page.evaluate(() => {
		const { world } = window.__v12.game.session
		const ai = world.computers.get(world.computers.list()[0])!.computer as Brain
		const worker = ai.view.mine.workers().first()!
		ai.squads.make('errand', [worker.id]).move({ x: worker.x + 6, z: worker.z })
		// and the game moved on a second, the inspection made again as a session does once a tick went by
		for (let i = 0; i < 30; i++) world.step()
		window.__v12.game.session.debug.refresh()
	})
	const errand = tab.locator('[data-ai-squad="errand"]')
	await expect(errand).toContainText('errand of squad:errand')
	await expect(errand).toContainText(/move (going|done: arrived)/)
	await expect(errand).toContainText('1 unit')
	await inspector.screenshot({ path: test.info().outputPath('ai-tab.png') })
	// and back to what the rules have of the player
	await inspector.getByRole('tab', { name: 'Player' }).click()
	await expect(inspector).toContainText('Resources')
	expect(errors).toEqual([])
})
