/**
 * The player's language (campaign plan LO1): melee has English and Hebrew (`GameView.languages`), and the settings'
 * Language turns the game over to Hebrew as it is chosen: the menu, a unit's name, what it is doing and a plural in
 * Hebrew, and the HUD right to left, its command card on the other side. Back to English, as it was
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

type Anything = any

/** A peasant of the player's, selected: its sheet says its name and what it is doing */
const selectPeasant = (page: Page) =>
	page.evaluate(() => {
		const game = window.__v12.game as Anything
		const mine = [...game.state.entities.values()].find((entity: Anything) => entity.def.id === 'peasant' && game.state.isMine(entity))
		game.controller.select([mine.id])
	})

/** What the HUD shows: which way it is written, the unit's sheet, and where the command card is across the screen */
const shown = (page: Page) =>
	page.evaluate(() => {
		const root = document.querySelector<HTMLElement>('main[data-vg]')!
		const card = document.querySelector('[data-card-size]')?.getBoundingClientRect()
		return {
			dir: root.dir || 'ltr',
			lang: root.lang,
			sheet: document.querySelector('[data-unit-sheet]')?.textContent ?? '',
			cardLeft: card ? card.left + card.width / 2 < window.innerWidth / 2 : undefined
		}
	})

/** Chooses a language on the settings of the pause menu, by what it is called in itself */
async function choose(page: Page, language: string) {
	await page.evaluate(() => window.__v12.game.menu.show())
	await page.locator('[data-entry="settings"]').click()
	const row = page.locator('[data-setting="language"]')
	await row.scrollIntoViewIfNeeded()
	await row.getByRole('combobox').click()
	await page.getByRole('option', { name: language }).click()
}

test('melee in Hebrew: chosen in the settings, its words, names and plurals, right to left; then English again', async ({ page }) => {
	// the wall's time, not the game's (B36): drawn in software under load, the sandbox takes 45-55 s to its 30th tick and a
	// frame takes 1-2 s with the menu open, so each of its dozen clicks (two frames to be "stable") 2-7 s: 90 s ran out at
	// whichever click came last, which read as the language's select never clickable. As the photo mode's spec has it
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })

	// English first: the browser's, which the game has
	await selectPeasant(page)
	await expect.poll(() => shown(page)).toMatchObject({ dir: 'ltr', cardLeft: false })
	await expect.poll(async () => (await shown(page)).sheet).toContain('Peasant')

	await choose(page, 'עברית')
	// the settings say themselves in it at once
	await expect(page.locator('[data-setting="language"]')).toContainText('שפה')
	await expect.poll(() => page.evaluate(() => window.__v12.game.words.language())).toBe('he')
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	await page.evaluate(() => window.__v12.game.menu.close())

	// a unit's name and what it is doing (the HUD's word for idle), the HUD right to left: the card on the left
	await expect.poll(async () => (await shown(page)).sheet).toContain('איכר')
	await expect.poll(async () => (await shown(page)).sheet).toContain('ממתין')
	await expect.poll(() => shown(page)).toMatchObject({ dir: 'rtl', lang: 'he', cardLeft: true })
	// a plural by Hebrew's rules, which has a form for two; a name in a message the engine sends
	const said = await page.evaluate(() => {
		const { controller } = window.__v12.game as Anything
		return {
			two: controller.wordsOf({ key: 'groups.members', params: { count: 2, unit: 'footman' } }),
			five: controller.wordsOf({ key: 'groups.members', params: { count: 5, unit: 'footman' } }),
			gold: controller.wordsOf({ key: 'notEnough', params: { resource: 'gold' } })
		}
	})
	expect(said).toEqual({ two: 'שני רגלי', five: '5 רגלי', gold: 'אין מספיק זהב' })
	await page.screenshot({ path: 'test-results/languages-hebrew.png' })

	// back to English: as it was, left to right
	await choose(page, 'English')
	await page.evaluate(() => window.__v12.game.menu.close())
	await expect.poll(() => shown(page)).toMatchObject({ dir: 'ltr', lang: 'en', cardLeft: false })
	await expect.poll(async () => (await shown(page)).sheet).toContain('Peasant')
	expect(errors).toEqual([])
})
