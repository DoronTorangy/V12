/**
 * The game's layers of cells in the editor (features-plan G1): the Terrain panel's Layers, a stroke over the scene
 * paints the layer picked, shown over the ground while its brush is picked, and undone as one step
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('a layer of cells is painted from the Terrain panel, shown while painted, and undone', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	const bushes = page.locator('[data-paint-cells="bush:1"]')
	await expect(bushes).toBeVisible()
	await bushes.click()
	expect(
		await page.evaluate(() => ({
			tool: window.__v12.editor.tool.picked,
			layer: window.__v12.editor.tool.brush.cellLayer,
			value: window.__v12.editor.tool.brush.cellValue
		}))
	).toEqual({
		tool: { kind: 'brush', brush: 'cells' },
		layer: 'bush',
		value: 1
	})

	const at = await sceneAt(page)
	await page.mouse.move(at.x - 40, at.y)
	await page.mouse.down()
	await page.mouse.move(at.x + 40, at.y, { steps: 8 })
	await page.mouse.up()
	const painted = () =>
		page.evaluate(() => Array.from(window.__v12.editor.map.cells?.bush ?? []).reduce((sum: number, value: number) => sum + (value ? 1 : 0), 0))
	expect(await painted()).toBeGreaterThan(10)
	// shown over the ground while its brush is picked
	expect(await page.evaluate(() => (window.__v12.editor.drawing as unknown as { laidOverlay: string }).laidOverlay)).toContain('bush')
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo.at(-1))).toBe('Paint a layer of cells')

	// another tool: no longer shown
	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'select' }))
	expect(await page.evaluate(() => (window.__v12.editor.drawing as unknown as { laidOverlay: string }).laidOverlay)).toBe('')

	await page.evaluate(() => window.__v12.editor.undo())
	expect(await painted()).toBe(0)
	expect(errors).toEqual([])
})
