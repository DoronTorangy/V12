/**
 * Named looks in the editor (world plan X1): melee's winter, swamp and dusk, put on a map from the Look panel's
 * Preset as one step, and the panel saying which the map is nearest to
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a named look is put on the map from the Look panel, as one step', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('look'))
	const preset = page.locator('[data-look-preset]')
	await expect(preset).toBeVisible()
	await preset.getByRole('combobox').click()
	await page.getByRole('option', { name: 'Winter' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment?.weather?.kind)).toBe('snow')
	await expect(page.locator('[data-look-nearest="winter"]')).toBeVisible()
	// in code too, and one step back each
	expect(await page.evaluate(() => window.__v12.editor.applyEnvironment('swamp'))).toBe(true)
	expect(await page.evaluate(() => window.__v12.editor.map.environment?.weather)).toBeUndefined()
	expect(await page.evaluate(() => window.__v12.editor.applyEnvironment('nowhere'))).toBe(false)
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await page.evaluate(() => window.__v12.editor.map.environment?.weather?.kind)).toBe('snow')
	expect(errors).toEqual([])
})
