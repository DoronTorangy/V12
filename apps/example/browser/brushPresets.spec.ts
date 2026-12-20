/**
 * Everyday speed with a brush (EQ5): ; and ' make it weaker and stronger, as Alt+Shift and the wheel do; a brush kept
 * by name from the tool's bar (Save), kept in the settings, and picked again as it was set
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('the brush’s strength on keys and the wheel, and brushes kept by name in the bar', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.setTool({ kind: 'brush', brush: 'raise' })
		Object.assign(editor.tool.brush, { radius: 3, strength: 4, softness: 0.5, shape: 'square' })
		editor.changes.mark('tool')
	})
	const strength = () => page.evaluate(() => window.__v12.editor.tool.brush.strength)
	await page.locator('canvas').first().focus()
	await page.keyboard.press('Quote')
	await expect.poll(strength).toBe(4.5)
	await page.keyboard.press('Semicolon')
	await page.keyboard.press('Semicolon')
	await expect.poll(strength).toBe(3.5)
	// Alt+Shift and the wheel: a notch up, stronger; the size stays
	const at = await sceneAt(page)
	await page.mouse.move(at.x, at.y)
	await page.keyboard.down('Alt')
	await page.keyboard.down('Shift')
	await page.mouse.wheel(0, -100)
	await page.keyboard.up('Shift')
	await page.keyboard.up('Alt')
	await expect.poll(strength).toBe(4)
	expect(await page.evaluate(() => window.__v12.editor.tool.brush.radius)).toBe(3)

	// kept by name: Save in the bar, then picked again after the brush was set otherwise
	const bar = page.locator('[data-tool-options]')
	await bar.locator('[data-brush-preset-save]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.brushPresets().map((each: { name: string }) => each.name))).toEqual(['Brush 1'])
	expect(await page.evaluate(() => window.__v12.editor.brushPresets()[0])).toEqual({
		name: 'Brush 1',
		kind: 'raise',
		size: 3,
		strength: 4,
		softness: 0.5,
		shape: 'square'
	})
	// kept in the settings, in the browser
	expect(await page.evaluate(() => window.__v12.editor.prefs.brushes?.length)).toBe(1)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.setTool({ kind: 'brush', brush: 'smooth' })
		Object.assign(editor.tool.brush, { radius: 8, strength: 1, softness: 1, shape: 'round' })
		editor.changes.mark('tool')
	})
	await bar.getByRole('combobox', { name: 'Brushes kept' }).click()
	await page.getByRole('option', { name: /Brush 1/ }).click()
	await expect
		.poll(() =>
			page.evaluate(() => {
				const { tool } = window.__v12.editor
				return [tool.picked.kind === 'brush' && tool.picked.brush, tool.brush.radius, tool.brush.strength, tool.brush.softness, tool.brush.shape]
			})
		)
		.toEqual(['raise', 3, 4, 0.5, 'square'])
	// forgotten from the bar: the settings keep none
	await bar.locator('[data-brush-preset-forget]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.brushPresets().length)).toBe(0)
})
