/**
 * The editor's themes, from its settings: Dark, its own; Light; Classic, dark wood and gold; Orange; and one
 * added in code. The page's variables are the theme's at once, kept for the next time
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** A variable of the look, as the editor's page has it */
const variable = (page: Page, name: string, at = 'main[data-theme="editor"]') =>
	page.evaluate(([selector, token]) => getComputedStyle(document.querySelector(selector)!).getPropertyValue(`--vg-${token}`).trim(), [at, name])

test('the editor is in the theme its settings say, at once, and kept', async ({ page }) => {
	await openEditor(page)
	expect(await variable(page, 'panel')).toBe('#1d2027')

	await page.keyboard.press('Control+KeyK')
	await page.locator('[data-search-palette]').getByRole('combobox').fill('settings')
	await page.keyboard.press('Enter')
	const theme = page.locator('[data-editor-settings]').getByRole('combobox', { name: 'Theme' })
	await expect(theme).toBeVisible()

	// light: paper panels and ink
	await theme.click()
	await page.locator('[data-part=item]:visible', { hasText: 'Light' }).click()
	await expect.poll(() => variable(page, 'panel')).toBe('#f4f1ea')
	expect(await variable(page, 'foreground')).toBe('#24221d')

	// classic: dark wood, gold, square corners
	await theme.click()
	await page.locator('[data-part=item]:visible', { hasText: 'Classic' }).click()
	await expect.poll(() => variable(page, 'accent')).toBe('#ffcc00')
	expect(await variable(page, 'radius')).toBe('0px')
	expect(await page.evaluate(() => window.__v12.editor.prefs.theme)).toBe('classic')

	// orange: black, tweakcn's orange
	await theme.click()
	await page.locator('[data-part=item]:visible', { hasText: 'Orange' }).click()
	await expect.poll(() => variable(page, 'accent')).toBe('#f54900')
	await theme.click()
	await page.locator('[data-part=item]:visible', { hasText: 'Classic' }).click()

	// kept: the next editor opens in it
	await openEditor(page)
	await expect.poll(() => variable(page, 'accent')).toBe('#ffcc00')
})

test('a theme is added from code, picked, and taken away again: Dark', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		window.__v12.editor.addTheme({ id: 'mint', label: 'Mint', tokens: { accent: '#3fe0a0' } })
		window.__v12.editor.setPrefs({ theme: 'mint' })
	})
	await expect.poll(() => variable(page, 'accent')).toBe('#3fe0a0')
	// over Dark, what it does not say
	await expect(page.locator('main[data-theme="editor"]')).toHaveAttribute('data-editor-theme', 'dark')
	await page.evaluate(() => window.__v12.editor.removeTheme('mint'))
	await expect.poll(() => variable(page, 'accent')).toBe('#e2b968')
})

test("a dialog taller than the window scrolls between its title and its buttons: the editor's settings in a short window", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 480 })
	await openEditor(page)
	await page.keyboard.press('Control+KeyK')
	await page.locator('[data-search-palette]').getByRole('combobox').fill('settings')
	await page.keyboard.press('Enter')
	const settings = page.locator('[data-editor-settings]')
	await expect(settings).toBeVisible()
	// (by its name: the search palette's, closing as it goes, is a dialog too for its last frames)
	const dialog = page.getByRole('dialog', { name: "The editor's settings" })
	const body = dialog.locator('[data-dialog-body]')
	// within the window, its button in view
	expect((await dialog.boundingBox())!.height).toBeLessThanOrEqual(480)
	await expect(dialog.getByRole('button', { name: 'Done' })).toBeInViewport()
	// what does not fit, scrolled to
	expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
	await body.evaluate((element) => (element.scrollTop = element.scrollHeight))
	await expect(settings.locator('label').last()).toBeInViewport()
	await expect(dialog.getByRole('heading', { name: "The editor's settings" })).toBeInViewport()
})
