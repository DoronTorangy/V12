/**
 * The terrain tools of RV99 in the editor: the Flood brush, its height taken with I from the land under the pointer
 * and a click filling the basin below it; and a brush as big as a large map lets it be
 */
import { expect, passed, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('a basin is flooded up to the height taken under the pointer; a large map lets the brush grow past 16', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a map with a basin 3 deep round its middle, where the camera looks once it is opened (the camera's focus before
	// that is the last map's, the middle of one twice as wide)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const map = editor.newMap(64)
		const x = map.width / 2
		const z = map.depth / 2
		const row = map.width + 1
		for (let iz = 0; iz <= map.depth; iz++)
			for (let ix = 0; ix <= map.width; ix++) map.ground[iz * row + ix] = Math.hypot(ix - x, iz - z) < 8 ? -3 : 0
		editor.open(map, undefined)
		editor.setTool({ kind: 'brush', brush: 'flood' })
	})
	const at = await sceneAt(page)
	// the height of the level land beside the basin, with the key
	// (the view on the map opened, at the editor's next frames: what the pointer is over is read from it as it moves)
	await passed(page, { of: 'editor', frames: 3 })
	await page.mouse.move(at.x + 250, at.y)
	await page.mouse.move(at.x + 260, at.y)
	await page.keyboard.press('KeyI')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.brush.height)).toBeCloseTo(0, 0)
	await page.mouse.click(at.x, at.y)
	await expect.poll(() => page.evaluate(() => Array.from(window.__v12.editor.map.water).filter((cell) => cell > 0).length)).toBeGreaterThan(100)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Flood the land')

	// a map of 512: the brush's size goes to 32
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.open(editor.newMap(512), undefined)
		editor.setTool({ kind: 'brush', brush: 'raise' })
		editor.tool.brush.radius = 16
		editor.changes.mark('tool')
	})
	for (let i = 0; i < 20; i++) await page.keyboard.press('BracketRight')
	expect(await page.evaluate(() => window.__v12.editor.tool.brush.radius)).toBe(32)
	expect(errors).toEqual([])
})
