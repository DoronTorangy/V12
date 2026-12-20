/**
 * Painting by height and slope (MF6): the Terrain panel's Rules fold adds bands, Apply paints the map by them as one
 * step, and Keep live paints again after a stroke that shapes the ground
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('the Rules fold paints by height and slope, once and kept live', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	const fold = page.locator('[data-fold="Rules"]')
	await fold.locator('button').first().click()
	await expect(page.locator('[data-terrain-rules]')).toBeVisible()
	// a band for the steep (rock) and one for what is left (grass), by the fold's own buttons
	await page.locator('[data-terrain-add-band]').click()
	await page.locator('[data-terrain-add-band]').click()
	await expect(page.locator('[data-terrain-band]')).toHaveCount(2)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const rules = editor.doc.terrainRules
		rules.set({ ...rules.rules(), bands: [{ tile: 'rock', slopeFrom: 12 }, { tile: 'grass' }] })
		editor.changed()
	})
	// a hill under the brush, then Apply
	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'brush', brush: 'raise' }))
	const at = await sceneAt(page)
	await page.mouse.move(at.x, at.y)
	await page.mouse.down()
	await page.waitForTimeout(1200)
	await page.mouse.up()
	const painted = () =>
		page.evaluate(() => {
			const map = window.__v12.editor.map
			return { rock: map.tiles.filter((tile: number) => tile === map.tileset.indexOf('rock') + 1).length, total: map.tiles.length }
		})
	expect((await painted()).rock).toBe(0)
	await page.locator('[data-terrain-apply]').click()
	expect((await painted()).rock).toBeGreaterThan(0)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Paint by height and slope')
	await page.screenshot({ path: test.info().outputPath('terrain-rules.png') })

	// kept live: a second stroke is repainted after it
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.doc.terrainRules.set({ ...editor.doc.terrainRules.rules(), live: true })
		editor.changed()
		editor.setTool({ kind: 'brush', brush: 'raise' })
	})
	const before = (await painted()).rock
	await page.mouse.move(at.x + 80, at.y)
	await page.mouse.down()
	await page.waitForTimeout(1200)
	await page.mouse.up()
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Repaint by the rules')
	expect((await painted()).rock).toBeGreaterThan(before)
	expect(errors).toEqual([])
})
