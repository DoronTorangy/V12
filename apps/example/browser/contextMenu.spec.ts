/**
 * The editor's right-click menu by what is clicked (master plan OC1): an object's own lines (look at it, hide, every
 * one of its type, where its type is named), a game's line for objects added through `editor.contextMenus`, and the
 * ground's (paste, the view)
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any

test('an object’s menu has its kind’s lines and a game’s; the ground has its own', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.contextMenus.for('object', () => [{ label: 'Make it a hero', run: () => ((window as Anything).heroed = true) }])
		editor.edit((map: Anything) => map.objects.place('footman', 1, { x: 64, z: 64 }))
		const id = editor.map.objects.at(-1)!.id
		editor.selection.replace({ objects: [id] })
		editor.framing.frameSelection()
	})
	await passed(page, { frames: 5 })
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' })
	const menu = page.getByRole('menu')
	await expect(menu).toBeVisible()
	for (const name of ['Look at it', 'Duplicate', 'Delete', 'Hide', 'Lock', 'Select every Footman', 'Find where Footman is named', 'Make it a hero'])
		await expect(menu.getByRole('menuitem', { name })).toBeVisible()
	// (Ark's menu picks what the pointer moved over: over it, then the click)
	await menu.getByRole('menuitem', { name: 'Make it a hero' }).hover()
	await menu.getByRole('menuitem', { name: 'Make it a hero' }).click()
	await expect.poll(() => page.evaluate(() => (window as Anything).heroed)).toBe(true)

	// the ground, away from it
	await page.mouse.click(box.x + 30, box.y + box.height - 30, { button: 'right' })
	await expect(page.getByRole('menuitem', { name: 'Paste here' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: 'Reset the view' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: 'Hide' })).toHaveCount(0)
})
