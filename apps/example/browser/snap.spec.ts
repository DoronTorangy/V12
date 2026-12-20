/**
 * Snapping (master plan FC3): what is put down lands on the grid the settings say while the handles snap, a finer
 * grid lands finer, and Ctrl held puts it down where the pointer is; Face toward turns the selection from the Inspector
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

const PINE = 'forest/pine_1.glb'

test('the grid setting changes where a doodad lands; Ctrl puts it down unsnapped; Face toward turns the selection', async ({ page }) => {
	await openEditor(page)
	const at = await sceneAt(page)
	const last = () => page.evaluate(() => window.__v12.editor.map.doodads.at(-1))
	await page.evaluate((model) => {
		const { editor } = window.__v12
		editor.tool.gizmo.snap = true
		editor.setPrefs({ grid: 1 })
		editor.setTool({ kind: 'doodad', model })
	}, PINE)
	// a cell: whole numbers
	await page.mouse.click(at.x + 13, at.y + 7)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.doodads.length)).toBe(1)
	let doodad = await last()
	expect([Number.isInteger(doodad!.x), Number.isInteger(doodad!.z)]).toEqual([true, true])
	// a quarter of a cell: quarters
	await page.evaluate(() => window.__v12.editor.setPrefs({ grid: 0.25 }))
	await page.mouse.click(at.x + 41, at.y + 29)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.doodads.length)).toBe(2)
	doodad = await last()
	expect([Number.isInteger(doodad!.x * 4), Number.isInteger(doodad!.z * 4)]).toEqual([true, true])
	// Ctrl held: where the pointer is, to a hundredth
	// (the mouse's click takes no modifiers: the key held round it)
	await page.keyboard.down('ControlOrMeta')
	await page.mouse.click(at.x + 67, at.y + 53)
	await page.keyboard.up('ControlOrMeta')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.doodads.length)).toBe(3)
	doodad = await last()
	expect(Number.isInteger(doodad!.x * 4) && Number.isInteger(doodad!.z * 4)).toBe(false)
	expect(await page.evaluate(() => window.__v12.editor.prefs.grid)).toBe(0.25)

	// Face toward: the three doodads selected, the Inspector's button, a click on the map
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.selectTargets(editor.map.doodads.map((doodad: { id: number }) => ({ doodad: doodad.id })))
		editor.dock!.open('inspector')
	})
	await page.locator('[data-arrange="face-toward"]').click()
	await page.mouse.click(at.x - 120, at.y - 80)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.status)).toContain('things face toward the point')
	const yaws: number[] = await page.evaluate(() => window.__v12.editor.map.doodads.map((doodad: { yaw: number }) => doodad.yaw))
	expect(new Set(yaws.map((yaw) => yaw.toFixed(2))).size).toBeGreaterThan(1)
	await page.evaluate(() => window.__v12.editor.setPrefs({ grid: 0.5 }))
})
