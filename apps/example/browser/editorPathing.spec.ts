/**
 * The editor's pathing brush: the Terrain panel's Pathing buttons, a stroke over the scene keeps walking or building
 * off the cells under it (`GameMap.pathing`), shown over the ground while the brush is picked, and undone as one step
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('a wall is painted from the Terrain panel, keeps walking off, is shown while painted, and undone', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	// a wall: BLOCKS_WALK
	const wall = page.locator('[data-paint-pathing="2"]')
	await expect(wall).toBeVisible()
	await wall.click()
	expect(await page.evaluate(() => ({ tool: window.__v12.editor.tool.picked, pathing: window.__v12.editor.tool.brush.pathing }))).toEqual({
		tool: { kind: 'brush', brush: 'pathing' },
		pathing: 2
	})

	const at = await sceneAt(page)
	await page.mouse.move(at.x - 40, at.y)
	await page.mouse.down()
	await page.mouse.move(at.x + 40, at.y, { steps: 8 })
	await page.mouse.up()
	const walls = () =>
		page.evaluate(() => Array.from(window.__v12.editor.map.pathing ?? []).reduce((sum: number, value: number) => sum + (value === 2 ? 1 : 0), 0))
	const blocked = () =>
		page.evaluate(() => window.__v12.editor.doc.terrain.blocked.reduce((sum: number, value: number) => sum + (value === 2 ? 1 : 0), 0))
	expect(await walls()).toBeGreaterThan(10)
	expect(await blocked()).toBe(await walls())
	// shown over the ground while its brush is picked, and not with another tool
	expect(await page.evaluate(() => (window.__v12.editor.drawing as unknown as { laidOverlay: string }).laidOverlay)).toContain('pathing')
	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'select' }))
	expect(await page.evaluate(() => (window.__v12.editor.drawing as unknown as { laidOverlay: string }).laidOverlay)).toBe('')

	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo.at(-1))).toBe('Paint what is kept off the ground')
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await walls()).toBe(0)
	expect(await blocked()).toBe(0)
	expect(errors).toEqual([])
})
