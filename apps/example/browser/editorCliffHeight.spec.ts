/**
 * How high a level of cliff is, in the Map panel's own properties (RV68): typed there, a cliff of the map rises with it,
 * and an undo puts the ground back
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('the cliff height is set in the Map panel: a cliff rises with it, and an undo puts it back', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a new map with a cliff of one level in its middle
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const map = editor.newMap(64)
		for (let z = 28; z < 36; z++) for (let x = 28; x < 36; x++) map.levels[z * map.width + x] = 1
		editor.open(map, undefined)
		editor.dock!.open('map')
	})
	const top = () => page.evaluate(() => window.__v12.editor.doc.terrain.heightAt(32, 32))
	const before = await top()

	await page.locator('[data-fold="Map"] [data-part=trigger]').click()
	const field = page.getByRole('spinbutton', { name: 'Cliff height' })
	await expect(field).toHaveValue('3')
	await field.fill('6')
	await field.press('Enter')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.cliffHeight)).toBe(6)
	await expect.poll(top).toBeCloseTo(before + 3, 1)

	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.cliffHeight)).toBe(3)
	await expect.poll(top).toBeCloseTo(before, 1)
	await expect(field).toHaveValue('3')
	expect(errors).toEqual([])
})
