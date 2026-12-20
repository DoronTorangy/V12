/**
 * Number fields dragged as in Unity: pressed and moved up, the number goes up a step every few pixels (Shift ten times
 * as fast); a press that does not move is a click into it, to type
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a number field is dragged up and down to change it, and clicked to type in it', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await openEditor(page)
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad('forest/pine_1.glb', { x: Math.round(at.x), z: Math.round(at.z) })
		editor.selection.replace({ doodads: [doodad.id] })
		editor.dock!.open('inspector')
		return doodad.id
	})
	const x = () => page.evaluate((one) => window.__v12.editor.doc.markers.doodad(one)!.x, id)
	const start = await x()
	// the first of Where's three: x, a quarter of a cell a step
	const field = page.locator('[data-drags]').first()
	const box = (await field.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 30, { steps: 10 })
	await page.mouse.up()
	// 30 pixels up: ten steps of 0.25
	await expect.poll(x).toBeCloseTo(start + 2.5)
	// one step of the history, however many pixels: undone at once
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('A number dragged')
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(x).toBeCloseTo(start)
	await page.evaluate(() => window.__v12.editor.redo())
	await expect.poll(x).toBeCloseTo(start + 2.5)
	// let go of after: not typed in
	expect(await field.evaluate((element) => element === document.activeElement)).toBe(false)
	// down again, faster with Shift
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.keyboard.down('Shift')
	await page.mouse.down()
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 3, { steps: 4 })
	await page.mouse.up()
	await page.keyboard.up('Shift')
	await expect.poll(x).toBeCloseTo(start + 2.5 - 2.5)

	// a click into it: typed in
	await field.click()
	expect(await field.evaluate((element) => element === document.activeElement)).toBe(true)
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.type(String(start + 1))
	await page.keyboard.press('Enter')
	await expect.poll(x).toBeCloseTo(start + 1)
})
