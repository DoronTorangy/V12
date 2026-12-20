/**
 * Several maps open as pinned tabs (RV104): the open map pinned, another opened (File › New asks nothing: the pinned
 * one loses nothing), and a click on the first's tab opens it again as it was left, its step still to undo
 */
import { expect, test } from './fixture'
import { objects, openEditor } from './editorPage'

test('a map pinned as a tab comes back as it was left, its steps still to undo', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const map = editor.newMap(32)
		map.name = 'North'
		editor.open(map, undefined)
		editor.doc.objects.place('footman', 1, { x: 8, z: 8 })
	})
	await page.locator('[data-pin-map]').click()
	await expect(page.locator('[data-map-tab]')).toHaveCount(1)
	await expect(page.locator('[data-map-tab="0"]')).toContainText('North •')
	// another map in its place: no question, the pinned one is kept
	await page.evaluate(() => {
		const { editor } = window.__v12
		const map = editor.newMap(32)
		map.name = 'South'
		editor.open(map, undefined)
	})
	expect(await objects(page)).toBe(0)
	await expect(page.locator('[data-map-tab="0"]')).not.toHaveClass(/text-accent/)
	// back to it: its footman, and the step that put it there still to undo
	await page.locator('[data-map-tab="0"] button').first().click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.name)).toBe('North')
	expect(await objects(page)).toBe(1)
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await objects(page)).toBe(0)
	expect(errors).toEqual([])
})
