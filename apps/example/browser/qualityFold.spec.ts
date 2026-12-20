/**
 * The Look panel's Quality fold (master plan FH5): found by the search, a preset's resolution set as a step of the
 * history, laid over the game's quality at once and written to its quality.json (a change until the map is saved)
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a preset’s resolution and edges are set in the Quality fold, written to quality.json, and undone', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)

	// found by another word for it
	await page.keyboard.press('Control+KeyK')
	await page.locator('[data-search-palette]').getByRole('combobox').fill('fxaa')
	await page.locator('[data-search-palette] [data-part=item]', { hasText: 'Quality' }).first().click()
	const fold = page.locator('[data-fold="Quality"]')
	await expect(fold).toHaveAttribute('data-state', 'open')

	// melee reads its file: the high preset's resolution a step down, laid over the game's quality at once
	const scale = fold.locator('[data-setting="quality.high.renderScale"] [role=slider]')
	await scale.focus()
	await page.keyboard.press('ArrowLeft')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.view.world?.quality?.presets?.high?.renderScale)).toBe(0.95)
	// and in the file, as it will be saved
	const text = await page.evaluate(() => window.__v12.editor.files.read('quality.json'))
	expect(JSON.parse(text as string)).toEqual({ presets: { high: { renderScale: 0.95 } } })
	// the edges of the low preset: a pass in place of none
	await fold.locator('[data-setting="quality.low.antialias"]').getByRole('combobox').click()
	await page.getByRole('option', { name: 'MSAA' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.view.world?.quality?.presets?.low?.antialias)).toBe('msaa')
	// both undone
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(() => page.evaluate(() => window.__v12.editor.view.world?.quality?.presets?.low?.antialias)).toBeUndefined()
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(() => page.evaluate(() => window.__v12.editor.view.world?.quality?.presets?.high)).toBeUndefined()
	expect(JSON.parse((await page.evaluate(() => window.__v12.editor.files.read('quality.json'))) as string)).toEqual({})
	expect(errors).toEqual([])
})
