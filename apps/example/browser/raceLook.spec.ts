/**
 * A race's look (campaign plan RC5): melee played as the Restless puts on their theme (`GameView.races.undead`) and
 * says their words for what blocks supply; played as the Kingdom, the game's own. The HUD's corner as the undead see it,
 * to the pixel
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

type Anything = any

/** A melee of the editor's map played as a race: two starts, the first player's race set */
async function playAs(page: Page, race: string) {
	await openEditor(page)
	await page.evaluate((race) => {
		const { editor } = window.__v12
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			map.players.setStart(one.id, { x: 30, z: 30 })
			map.players.setStart(two.id, { x: 96, z: 96 })
			map.players.setPlayerSetup(one.id, { race })
		})
	}, race)
	await page.evaluate(() => window.__v12.editor.plays.play())
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 120_000 })
}

/** The theme the game's HUD is in, and the words it has for supply blocked, for the player seated */
const looked = (page: Page) =>
	page.evaluate(() => {
		const game = window.__v12.game as Anything
		const themed = document.querySelector<HTMLElement>('[data-theme]')
		return {
			race: game.state.players.get(game.session.playerId)?.race,
			theme: game.theme.current,
			dataTheme: themed?.dataset.theme,
			supply: game.controller.wordsOf({ key: 'supplyBlocked' })
		}
	})

test('melee as the Restless: their theme and their words; as the Kingdom, the game’s', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await playAs(page, 'undead')
	await expect
		.poll(() => looked(page))
		.toMatchObject({
			race: 'undead',
			theme: 'restless',
			dataTheme: 'restless',
			supply: 'Not enough food, build more bone spires'
		})
	// the corner of the HUD as the undead see it, to the pixel: the theme's borders and accent
	await expect(page.getByRole('button', { name: /^Menu/ }).locator('..')).toHaveScreenshot('race-look-undead.png', { maxDiffPixels: 0 })
	await page.screenshot({ path: 'test-results/race-look-undead.png' })

	await playAs(page, 'human')
	// the game's own theme (melee names none) and its words
	await expect.poll(() => looked(page)).toMatchObject({ race: 'human', supply: 'Not enough food, build more farms' })
	expect((await looked(page)).theme).not.toBe('restless')
	expect(errors).toEqual([])
})
