/**
 * The keys over the pictures of the Assets panel and the Content drawer (EDF3): the arrows walk the pictures and the
 * view stays where it is; a key the Assets panel took (Delete) is not the map's too; the keys the pictures have no use
 * for are the editor's as before (a tool's letter, undo)
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

const focusOfView = (page: Page) =>
	page.evaluate(() => {
		const { x, z } = window.__v12.editor.camera.focus
		return { x, z }
	})
/** An arrow held long enough that a view that hears it has moved */
const hold = async (page: Page, key: string) => {
	await page.keyboard.down(key)
	await page.waitForTimeout(250)
	await page.keyboard.up(key)
}
const focusedTile = (page: Page) => page.evaluate(() => document.activeElement?.closest('[data-content-item]')?.getAttribute('data-content-item'))

test('the arrows walk the Content drawer’s tiles and the view stays; a tool’s letter is still the editor’s', async ({ page }) => {
	await openEditor(page)
	await rail(page, 'content').click()
	const tiles = page.locator('[data-content-panel] [data-content-item]')
	await expect.poll(() => tiles.count()).toBeGreaterThan(8)
	await tiles.first().focus()
	const before = await focusOfView(page)
	const first = await focusedTile(page)

	await hold(page, 'ArrowRight')
	const second = await focusedTile(page)
	expect(second).not.toBe(first)
	const [a, b] = await Promise.all([tiles.nth(0).boundingBox(), tiles.nth(1).boundingBox()])
	expect(b!.x).toBeGreaterThan(a!.x)
	await hold(page, 'ArrowLeft')
	expect(await focusedTile(page)).toBe(first)

	// down: the same column of the next row
	const from = (await page.evaluate(() => (document.activeElement as HTMLElement).getBoundingClientRect().toJSON())) as DOMRect
	await hold(page, 'ArrowDown')
	const to = (await page.evaluate(() => (document.activeElement as HTMLElement).getBoundingClientRect().toJSON())) as DOMRect
	expect(to.y).toBeGreaterThan(from.y)
	expect(Math.abs(to.x - from.x)).toBeLessThan(from.width)
	await hold(page, 'ArrowUp')
	expect(await focusedTile(page)).toBe(first)

	expect(await focusOfView(page)).toEqual(before)

	// what the tiles have no use for goes on to the editor: the focus on a tile keeps the tools' keys
	await page.keyboard.press('KeyM')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('measure')
})

test('the arrows walk the Assets panel’s files and the view stays; Delete there leaves what is selected on the map', async ({ page }) => {
	await openEditor(page)
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad('forest/pine_1.glb', { x: at.x, z: at.z })
		editor.drawing.refresh()
		editor.selection.replace({ doodads: [doodad.id] })
		editor.openAssets()
		return doodad.id
	})
	const panel = page.locator('[data-assets-panel]')
	const grid = panel.locator('[data-asset-grid]')
	await panel.locator('[data-asset-kind="model"]').click()
	await expect.poll(() => grid.locator('[data-asset-id]').count()).toBeGreaterThan(2)
	await grid.locator('[data-asset-id]').first().click()
	await grid.focus()
	const before = await focusOfView(page)
	const pickedId = () => grid.locator('[aria-selected="true"]').first().getAttribute('data-asset-id')
	const first = await pickedId()

	await hold(page, 'ArrowRight')
	expect(await pickedId()).not.toBe(first)
	await hold(page, 'ArrowDown')
	await hold(page, 'ArrowUp')
	await hold(page, 'ArrowLeft')
	expect(await pickedId()).toBe(first)
	expect(await focusOfView(page)).toEqual(before)
	// nudged it would have moved: the doodad stands where it was put, and is there
	expect(await page.evaluate((id) => window.__v12.editor.map.doodads.some((doodad) => doodad.id === id), id)).toBe(true)

	// no files shown: the arrows are still not the view's
	await panel.locator('[data-panel-filter="assets"]').fill('no file has this name at all')
	await expect(grid.locator('[data-asset-id]')).toHaveCount(0)
	await grid.focus()
	await hold(page, 'ArrowRight')
	expect(await focusOfView(page)).toEqual(before)
	await panel.locator('[data-panel-filter="assets"]').fill('')
	await expect.poll(() => grid.locator('[data-asset-id]').count()).toBeGreaterThan(2)

	// Delete on a picked file asks about the file, and what is selected on the map stays on the map
	await grid.locator('[data-asset-id]').first().click()
	await grid.focus()
	await page.keyboard.press('Delete')
	await page.waitForTimeout(100)
	expect(await page.evaluate((id) => window.__v12.editor.map.doodads.some((doodad) => doodad.id === id), id)).toBe(true)
})
