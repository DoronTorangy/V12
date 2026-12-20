/**
 * The map editor in a browser: it opens, places a unit where it is clicked, undoes it, and saves (the save is answered
 * here, so nothing is written into the project); and its layout is where it was
 */
import { expect, test } from './fixture'
import { objects, openEditor, rail, sceneAt, stateOf } from './editorPage'

test('the map editor opens, places a unit, undoes it and saves', async ({ page }) => {
	await openEditor(page)
	const before = await objects(page)

	// a footman from the drawer of what can be put down, which is over the scene until one goes back to it
	await rail(page, 'content').click()
	await page.locator('[data-over-panel=content]').getByRole('button', { name: 'Footman', exact: true }).click()
	const at = await sceneAt(page)
	await page.mouse.click(at.x, at.y)
	await expect.poll(() => objects(page)).toBe(before + 1)
	expect(await stateOf(page, 'content')).toBe('closed')
	// right-click to stop putting them down, then undo
	await page.mouse.click(at.x, at.y, { button: 'right' })
	await page.keyboard.press('Control+z')
	await expect.poll(() => objects(page)).toBe(before)

	// a name of its own: the project may have a map of the new map's name already, which the editor will not write over
	await page.evaluate(() => window.__v12.editor.doc.info.describe({ name: 'Editor test' }))
	// saved as the dev server's plugin would be asked to: answered here
	const saved: string[] = []
	await page.route('**/__editor/map?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		saved.push(route.request().postData() ?? '')
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ file: 'x.vgmap.json', names: 'x.names.ts', version: 'v1' })
		})
	})
	await page.keyboard.press('Control+s')
	await expect.poll(() => saved.length).toBe(1)
	expect(JSON.parse(saved[0]).objects ?? []).toHaveLength(before)
})

/** What is drawn (the scene, the minimap, previews) left out of a picture of the editor: it moves */
const hideDrawn = (page: import('@playwright/test').Page) =>
	page.locator('canvas').evaluateAll((elements) => elements.forEach((element) => void ((element as HTMLElement).style.visibility = 'hidden')))

test('the map editor’s layout is where it was: the scene first', async ({ page }) => {
	await openEditor(page)
	await hideDrawn(page)
	await expect(page).toHaveScreenshot('editor-layout.png')
})

test('the map editor’s layout with its panels open is where it was', async ({ page }) => {
	await openEditor(page)
	// one of the editor's own layouts: the hierarchy, the inspector, and the drawer pinned under the scene
	await page.locator('[data-menu=window]').click()
	await page.getByRole('menuitem', { name: 'Layouts' }).hover()
	await page.getByRole('menuitem', { name: /^Objects$/ }).click()
	await expect.poll(() => stateOf(page, 'content')).toBe('open')
	await hideDrawn(page)
	await expect(page).toHaveScreenshot('editor-layout-objects.png')
})
