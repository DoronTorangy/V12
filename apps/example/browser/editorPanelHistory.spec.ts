/**
 * A step of undo of the game's own (editor-panels E1): a panel's step is in the History drawer by its name, Ctrl+Z
 * takes it back and Ctrl+Y does it again, steps dragged with a merge key are one, a step made inside editor.edit joins
 * the map's change, and the Effects panel's fx.json is undone like a moved tree (that one not yet on the renderer)
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { own?: { value: number }; setOwn: (to: number, merge?: string) => void }

test('a panel’s own steps undo and redo with the map’s, merge, and join an edit', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const own = () => page.evaluate(() => window.own!.value)
	const names = () => page.evaluate(() => window.__v12.editor.history.names.undo as string[])
	await page.evaluate(() => {
		const { editor } = window.__v12
		window.own = { value: 0 }
		window.setOwn = (to: number, merge?: string) => {
			const was = window.own!.value
			editor.history.step({ name: `Wave size ${to}`, do: () => (window.own!.value = to), undo: () => (window.own!.value = was), merge })
		}
	})
	await page.evaluate(() => window.setOwn(3))
	expect(await own()).toBe(3)
	expect(await names()).toEqual(['Wave size 3'])
	// in the History drawer, by its name; Ctrl+Z takes it back, Ctrl+Y does it again
	await rail(page, 'history').click()
	await expect(page.locator('[data-history-panel]')).toContainText('Wave size 3')
	await page
		.locator('canvas')
		.first()
		.click({ position: { x: 300, y: 300 } })
	await page.keyboard.press('Control+KeyZ')
	await expect.poll(own).toBe(0)
	await page.keyboard.press('Control+KeyY')
	await expect.poll(own).toBe(3)

	// a drag: one step of the three
	await page.evaluate(() => {
		for (const to of [4, 5, 6]) window.setOwn(to, 'drag')
	})
	expect(await names()).toEqual(['Wave size 6', 'Wave size 3'])
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await own()).toBe(3)

	// inside an edit of the map: one step for both
	const before = await page.evaluate(() => window.__v12.editor.map.objects.length)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => {
			map.objects.place('footman', editor.map.players[0].id, { x: 40, z: 40 })
			window.setOwn(9)
		}, 'A wave and its spawn')
	})
	expect(await names()).toEqual(['A wave and its spawn', 'Wave size 3'])
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await own()).toBe(3)
	expect(await page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(before)

	expect(errors).toEqual([])
})
