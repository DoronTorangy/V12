/**
 * The Inspector as what it shows goes away: an object deleted, a placing undone, a move taken back while its
 * position is stepped from the keyboard. Its fields were asked once more of an empty selection, and threw
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('the Inspector lets go of what is deleted, undone or stepped, with no error', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	const place = () =>
		page.evaluate(() => {
			const { editor } = window.__v12
			editor.dock!.open('inspector')
			let id = 0
			editor.edit((map: Anything) => (id = map.objects.place('footman', editor.map.players[0].id, { x: 40, z: 40 }).id), 'A footman')
			editor.selection.replace({ objects: [id] })
			return id
		})
	const x = page.locator('[data-scope="number-input"][data-part="input"]').first()

	await place()
	await expect(x).toHaveValue('40')
	await page.evaluate(() => window.__v12.editor.selection.deleteSelection())
	await expect(x).toHaveCount(0)

	await place()
	await expect(x).toHaveValue('40')
	await page.evaluate(() => window.__v12.editor.undo())
	await expect(x).toHaveCount(0)

	// stepped from the keyboard: it moves, and the field shows where to
	const id = await place()
	await x.click()
	await page.keyboard.press('ArrowUp')
	await page.keyboard.press('ArrowUp')
	await expect(x).toHaveValue('41')
	expect(await page.evaluate((id) => window.__v12.editor.map.objects.find((o: Anything) => o.id === id)!.x, id)).toBe(41)
	// and with the field still in focus, a click on the map where nothing is lets go of it
	const canvas = (await page.locator('canvas').first().boundingBox())!
	await page.mouse.click(canvas.x + 60, canvas.y + canvas.height - 60)
	await expect(x).toHaveCount(0)
	// what the field does once it lost its focus comes a moment after
	await passed(page, { frames: 2 })
	expect(errors).toEqual([])
})
