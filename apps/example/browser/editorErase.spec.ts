/**
 * The erase brush and doodads (RV98): "Doodads" in the tool options takes the scenery under a stroke and leaves the
 * things; "Things, no doodad" the other way round; "Everything" both, as one step
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('the erase brush takes doodads alone, things alone, or both', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a new map strewn with pines and footmen, every few cells
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.open(editor.newMap(64), undefined)
		for (let z = 2; z < 64; z += 4) {
			for (let x = 2; x < 64; x += 4) {
				editor.doc.markers.addDoodad('forest/pine_1.glb', { x, z })
				editor.doc.objects.place('footman', 1, { x: x + 2, z: z + 2 })
			}
		}
		editor.setTool({ kind: 'brush', brush: 'erase' })
		editor.tool.brush.radius = 10
		editor.changes.mark('tool')
	})
	const count = () => page.evaluate(() => ({ doodads: window.__v12.editor.map.doodads.length, objects: window.__v12.editor.map.objects.length }))
	const start = await count()
	const at = await sceneAt(page)
	const stroke = async () => {
		await page.mouse.move(at.x - 30, at.y)
		await page.mouse.down()
		await page.mouse.move(at.x + 30, at.y, { steps: 6 })
		await page.mouse.up()
	}

	await page.getByRole('combobox', { name: 'Takes' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'Doodads' }).first().click()
	await stroke()
	const doodadsGone = await count()
	expect(doodadsGone.doodads).toBeLessThan(start.doodads)
	expect(doodadsGone.objects).toBe(start.objects)

	await page.getByRole('combobox', { name: 'Takes' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'Things, no doodad' }).first().click()
	await page.evaluate(() => window.__v12.editor.undo())
	await stroke()
	const thingsGone = await count()
	expect(thingsGone.doodads).toBe(start.doodads)
	expect(thingsGone.objects).toBeLessThan(start.objects)

	await page.evaluate(() => window.__v12.editor.undo())
	await page.getByRole('combobox', { name: 'Takes' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'Everything' }).first().click()
	await stroke()
	const bothGone = await count()
	expect(bothGone.doodads).toBeLessThan(start.doodads)
	expect(bothGone.objects).toBeLessThan(start.objects)
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await count()).toEqual(start)
	expect(errors).toEqual([])
})
