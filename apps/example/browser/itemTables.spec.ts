/**
 * Item tables by level and class (campaign plan GP3): in the Map panel's Random groups and drops, a line of a table
 * drawing any item of a level, kept in the map
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

test('an item table’s line drawing any item of a level, chosen in the Map panel and kept in the map', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await rail(page, 'map').click()
	await page.getByRole('button', { name: /^Random groups and drops/ }).click()
	await page.getByRole('button', { name: 'Add an item table' }).click()
	await page.getByRole('button', { name: 'Add an item', exact: true }).click()
	await page.locator('[data-tip^="An item, or any item"]').first().click()
	await page.keyboard.type('level')
	const option = page.getByRole('option', { name: /^Any of level 1/ }).first()
	await option.hover()
	await option.click()
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor.map.itemTables ?? []).map((table: { items: unknown[] }) => table.items)))
		.toEqual([[{ level: 1, weight: 1 }]])
	expect(errors).toEqual([])
})
