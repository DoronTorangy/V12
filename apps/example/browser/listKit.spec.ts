/**
 * The list kit in the editor (master plan FC2): the Data panel's definitions are the kit's list (searched, walked
 * with the arrows, a letter typed goes to a name), the ? of a panel's header says what it is for, and a select of many
 * options is found by typing; a picture of the Data panel in both themes
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('the Data panel lists with the kit, a panel has its ?, a long select is found by typing', async ({ page }) => {
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-panel-root="data"]')
	await expect(panel.locator('[data-list="data"] [data-list-row]').first()).toBeVisible()
	const before = await panel.locator('[data-list="data"] [data-list-row]').count()
	await panel.locator('[data-data-find]').fill('foot')
	await expect.poll(() => panel.locator('[data-list="data"] [data-list-row]').count()).toBeLessThan(before)
	await panel.locator('[data-data-def="footman"]').click()
	await expect(panel.locator('[data-list-row="footman"]')).toHaveAttribute('aria-selected', 'true')
	await expect(panel.locator('[data-data-fields] h3')).toContainText('Footman')
	// the arrows walk it, Enter shows the one under them
	await panel.locator('[data-data-find]').fill('')
	await panel.locator('[data-list="data"] [role=listbox]').focus()
	await page.keyboard.press('Home')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Enter')
	const second = await panel.locator('[data-list="data"] [data-list-row]').nth(1).getAttribute('data-list-row')
	await expect(panel.locator(`[data-list-row="${second}"]`)).toHaveAttribute('aria-selected', 'true')

	// a picture of the panel in both themes
	await page.screenshot({ path: 'test-results/list-kit-dark.png' })
	await page.evaluate(() => window.__v12.editor.setPrefs({ theme: 'light' }))
	await page.screenshot({ path: 'test-results/list-kit-light.png' })
	await page.evaluate(() => window.__v12.editor.setPrefs({ theme: 'dark' }))

	// the ? of the header: what the panel is for
	await page.locator('[data-panel-help="data"]').click()
	await expect(page.locator('[data-panel-help-text]')).toContainText('definitions')
	await page.keyboard.press('Escape')

	// a select of many options is found by typing: the Replace dialog's types
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => map.objects.place('footman', 1, { x: 10, z: 10 }), 'A footman')
		editor.askReplace({ type: 'footman' })
	})
	const dialog = page.locator('[data-replace-dialog]')
	await expect(dialog).toBeVisible()
	const field = dialog.getByRole('combobox')
	await field.click()
	await page.keyboard.type('peas')
	// (the Data panel's rows are Ark's items too: the combobox's alone)
	await expect(page.locator('[data-scope=combobox][data-part=item]:visible').first()).toContainText('Peasant')
	await page.keyboard.press('Escape')
})
