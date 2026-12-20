/**
 * Melee's maps start explored, the fog over them all the same (`FogSettings.startExplored`): the whole ground dim, not
 * black, and the trees and mines on it known from the first moment, out of sight; the other side's base not. The debug
 * panel's "Map explored" switches it off and on mid-game
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

/** The game as this test asks it: anything it has by name */
type Anything = any

/** What player 1's screen knows at a glance: how much is explored, the deposits known out of sight, and the enemy's */
const known = (page: Page) =>
	page.evaluate(() => {
		const { session, state } = window.__v12?.game
		const fog = session.fog()
		const enemy = (owner: number) => [...state.players.values()].find((player: Anything) => player.id === owner)?.relation === 'enemy'
		let remembered = 0
		let enemies = 0
		for (const entity of state.entities.values()) {
			if (entity.def?.kind === 'resource' && entity.state.visible === false) remembered++
			if (enemy(entity.owner)) enemies++
		}
		return { explored: fog.explored.reduce((sum: number, cell: number) => sum + cell, 0) / fog.explored.length, remembered, enemies }
	})

test('a melee map starts explored: trees and mines known everywhere, the enemy not; the debug switch turns it off', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/')
	await page.locator('button', { hasText: 'Melee, a random map' }).click()
	const play = page.locator('[data-random-play]')
	await expect(play).toBeEnabled({ timeout: 30_000 })
	await play.click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })

	const start = await known(page)
	expect(start.explored).toBe(1)
	expect(start.remembered).toBeGreaterThan(50)
	expect(start.enemies).toBe(0)
	// the switch, as the debug panel has it
	expect(await page.evaluate(() => window.__v12.game.debugTools.toggles.find((toggle: Anything) => toggle.id === 'explored')!.get())).toBe(true)

	await page.evaluate(() => window.__v12.game.debugTools.toggles.find((toggle: Anything) => toggle.id === 'explored')!.set(false))
	await expect.poll(() => known(page).then((now) => now.remembered)).toBe(0)
	expect((await known(page)).explored).toBeLessThan(0.5)

	await page.evaluate(() => window.__v12.game.debugTools.toggles.find((toggle: Anything) => toggle.id === 'explored')!.set(true))
	await expect.poll(() => known(page).then((now) => now.remembered)).toBeGreaterThan(50)
	expect((await known(page)).explored).toBe(1)
	expect(errors).toEqual([])
})
