/**
 * Replace with and Find references (master plan FB4): three footmen selected and made another type from the Inspector
 * (Change type…), one step to undo; the search of everything finds the uses of a type (`?`) and selects them
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('three footmen are made another type from the Inspector, undone as one; the search finds the uses of a type', async ({ page }) => {
	await openEditor(page)
	const types = (): Promise<string[]> => page.evaluate(() => window.__v12.editor.map.objects.map((object: { type: string }) => object.type).sort())
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => {
			for (const x of [10, 12, 14]) map.objects.place('footman', 1, { x, z: 10 })
		}, 'Three footmen')
		editor.selection.selectAllOf('footman')
		editor.dock!.open('inspector')
	})
	expect((await types()).filter((type) => type === 'footman')).toHaveLength(3)

	// Change type…: the dialog, another unit type of the game's picked, on the selection
	const other: { id: string; name: string } = await page.evaluate(() =>
		window.__v12.editor.registry.units.all().find((def: { kind: string; id: string }) => def.kind === 'unit' && def.id !== 'footman')!
	)
	await page.locator('[data-change-type]').click()
	const dialog = page.locator('[data-replace-dialog]')
	await expect(dialog).toBeVisible()
	await dialog.getByRole('combobox').click()
	await page.locator('[data-part=item]:visible', { hasText: `${other.name} (${other.id})` }).click()
	await expect(page.locator('[data-replace-selection]')).toHaveText('On the selection (3)')
	await page.locator('[data-replace-selection]').click()
	await expect(dialog).toHaveCount(0)
	await expect.poll(types).not.toContain('footman')
	expect((await types()).filter((type) => type === other.id)).toHaveLength(3)
	expect(await page.evaluate(() => window.__v12.editor.status)).toContain(`3 of Footman replaced with ${other.name}`)

	// one step to undo
	await page.evaluate(() => window.__v12.editor.undo())
	expect((await types()).filter((type) => type === 'footman')).toHaveLength(3)

	// the uses of a type, from the search of everything
	await page.evaluate(() => window.__v12.editor.selection.clear())
	await page.keyboard.press('ControlOrMeta+KeyK')
	const palette = page.locator('[data-search-palette]')
	await expect(palette).toBeVisible()
	await palette.getByRole('combobox').fill('?Footman')
	const entry = palette.locator('[data-part=item]').first()
	await expect(entry).toContainText('Uses of Footman')
	await page.keyboard.press('Enter')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.selection.ids('objects').size)).toBe(3)
	expect(await page.evaluate(() => window.__v12.editor.status)).toContain('Footman: 3 on the map')
})
