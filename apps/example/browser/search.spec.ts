/**
 * Search everything (S49): the field in the bar, and Ctrl+K from anywhere (typing in a field too); a setting found by
 * a word it is not called by and opened at its fold; what was used last first; and a kind searched alone by its first
 * character
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, stateOf } from './editorPage'

const palette = (page: Page) => page.locator('[data-search-palette]')
const field = (page: Page) => palette(page).getByRole('combobox')
const items = (page: Page) => palette(page).locator('[data-part=item]')

test('Ctrl+K opens the search with the focus in a field; a setting is found by another word for it, and opened at its fold', async ({ page }) => {
	await openEditor(page)
	await page.getByLabel('Map name').click()
	await page.keyboard.press('Control+KeyK')
	await expect(palette(page)).toBeVisible()
	await expect(field(page)).toBeFocused()

	await field(page).fill('fog')
	await items(page).filter({ hasText: 'Sky and mist' }).click()
	await expect(palette(page)).toHaveCount(0)
	await expect.poll(() => stateOf(page, 'look')).not.toBe('closed')
	await expect(page.locator('[data-fold="Sky and mist"]')).toHaveAttribute('data-state', 'open')

	// the next time, what was used last is there before anything is typed
	await page.locator('[data-search]').click()
	await expect(items(page).first()).toContainText('Sky and mist')
	// Escape closes it, as Ctrl+K again does
	await page.keyboard.press('Escape')
	await expect(palette(page)).toHaveCount(0)
})

test('a first character searches one kind alone: > what the editor does', async ({ page }) => {
	await openEditor(page)
	await page.locator('[data-search]').click()
	await field(page).fill('>grid')
	await expect(items(page).first()).toContainText('grid')
	const kinds = await items(page).locator('[data-entry-kind]').allTextContents()
	expect(kinds.length).toBeGreaterThan(0)
	expect(kinds.every((kind) => kind === 'Action' || kind.startsWith('Tool'))).toBe(true)
	await page.keyboard.press('Enter')
	await expect.poll(() => page.evaluate(() => (window.__v12?.editor as unknown as { overlays: Set<string> }).overlays.has('grid'))).toBe(true)
	// Ctrl+K again closes it
	await page.keyboard.press('Control+KeyK')
	await expect(palette(page)).toBeVisible()
	await page.keyboard.press('Control+KeyK')
	await expect(palette(page)).toHaveCount(0)
})

test('an action is found by the words it might be called: the scene alone, by “close all” and “viewport”', async ({ page }) => {
	await openEditor(page)
	const rails = page.locator('[data-rail-panel]')
	await expect(rails.first()).toBeVisible()
	for (const words of ['close all', 'viewport', 'hide panels']) {
		await page.keyboard.press('Control+KeyK')
		await field(page).fill(words)
		await expect(items(page).first()).toContainText('the scene alone')
		await page.keyboard.press('Escape')
	}
	// filling the screen is an action of its own
	await page.keyboard.press('Control+KeyK')
	await field(page).fill('full screen')
	await expect(items(page).first()).toContainText('Fill the screen')
	await page.keyboard.press('Escape')
	await page.keyboard.press('Control+KeyK')
	await field(page).fill('close all')
	await expect(items(page).first()).toContainText('the scene alone')
	await page.keyboard.press('Enter')
	await expect(rails).toHaveCount(0)
	// and back, the same way
	await page.keyboard.press('Control+KeyK')
	await field(page).fill('viewport')
	await expect(items(page).first()).toContainText('the scene alone')
	await page.keyboard.press('Enter')
	await expect(rails.first()).toBeVisible()
	// the arrows still go from line to line: Enter runs the one they went to
	await page.keyboard.press('Control+KeyK')
	await field(page).fill('open')
	await expect(items(page).nth(1)).toBeVisible()
	await expect(items(page).first()).toHaveAttribute('data-highlighted', '')
	await page.keyboard.press('ArrowDown')
	await expect(items(page).nth(1)).toHaveAttribute('data-highlighted', '')
	await expect(items(page).first()).not.toHaveAttribute('data-highlighted', '')
	await page.keyboard.press('Escape')
})
