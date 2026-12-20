/**
 * The editor's small ones (EQ17): a sum typed into a number field (the Offset of Map settings, which moves everything
 * over), Delete told on a toast with an Undo, the interface drawn bigger by a setting, the Hierarchy sorted, the
 * selection flipped in place, and the handles along a single object's own axes; nothing goes wrong
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

test('a sum in a number field, Undo on a toast, the interface’s size, Sort, Flip in place, local axes', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const ids: number[] = await page.evaluate(() => {
		const { editor } = window.__v12
		const made: number[] = []
		const owner = editor.map.players[0]!.id
		editor.edit((map: Anything) => {
			made.push(map.objects.place('footman', owner, { x: 30, z: 30 }, Math.PI / 2).id)
			made.push(map.objects.place('footman', owner, { x: 34, z: 32 }).id)
		}, 'Two footmen')
		return made
	})
	const at = (id: number) =>
		page.evaluate((one) => {
			const object = window.__v12.editor.map.objects.find((each: { id: number }) => each.id === one)
			return object ? [object.x, object.z] : undefined
		}, id)

	// a sum in Map settings' Offset: =2*3 cells east, then moved
	await page.evaluate(() => window.__v12.editor.dock!.open('map'))
	const offset = page.locator('[data-fold="Offset"]')
	await offset.locator('button').first().click()
	const east = offset.getByRole('spinbutton').first()
	await east.click()
	await east.press('ControlOrMeta+a')
	await page.keyboard.type('=')
	const sum = offset.locator('[data-number-sum]')
	await expect(sum).toBeFocused()
	await page.keyboard.type('2*3')
	await page.keyboard.press('Enter')
	await expect(east).toHaveValue('6')
	await offset.locator('[data-offset-map]').click()
	await expect.poll(() => at(ids[0]!)).toEqual([36, 30])
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Offset the map by 6, 0')
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(() => at(ids[0]!)).toEqual([30, 30])

	// Delete: told on a toast, whose Undo takes it back
	await page.evaluate((one) => window.__v12.editor.selectTargets([{ object: one }]), ids[1]!)
	await page.locator('canvas').first().hover()
	await page.keyboard.press('Delete')
	await expect.poll(() => at(ids[1]!)).toBeUndefined()
	const toast = page.locator('[data-part="root"][data-scope="toast"]', { hasText: 'Deleted 1' })
	await expect(toast).toBeVisible()
	await toast.getByRole('button', { name: 'Undo' }).click()
	await expect.poll(() => at(ids[1]!)).toEqual([34, 32])

	// the interface bigger: the bar of menus and the rails, not the scene
	const box = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect)
	const bar = await box('[data-menu-bar]')
	const railBox = await box('[data-rail="left"]')
	await page.evaluate(() => window.__v12.editor.setPrefs({ uiScale: 1.25 }))
	await expect.poll(async () => Math.round((await box('[data-menu-bar]')).height)).toBe(Math.round(bar.height * 1.25))
	expect(Math.round((await box('[data-rail="left"]')).width)).toBe(Math.round(railBox.width * 1.25))
	await page.evaluate(() => window.__v12.editor.setPrefs({ uiScale: 1 }))
	await expect.poll(async () => Math.round((await box('[data-menu-bar]')).height)).toBe(Math.round(bar.height))

	// the Hierarchy sorted by owner, kept in the settings
	await rail(page, 'hierarchy').click()
	const panel = page.locator('[data-panel-root="hierarchy"]')
	await panel.locator('[data-outliner-sort]').click()
	await page.getByRole('menuitem', { name: 'By owner' }).click()
	await expect(panel.locator('[data-outliner-sort]')).toHaveAttribute('data-outliner-sort', 'owner')
	expect(await page.evaluate(() => window.__v12.editor.prefs.hierarchySort)).toBe('owner')
	await page.evaluate(() => window.__v12.editor.setPrefs({ hierarchySort: 'map' }))

	// Flip in place: the two swap round their middle (x 32), the one facing east faces west
	await page.evaluate((both) => window.__v12.editor.selectTargets(both.map((one) => ({ object: one }))), ids)
	await page.evaluate(() => window.__v12.editor.keys.press('flip-selection'))
	await expect.poll(() => at(ids[0]!)).toEqual([34, 30])
	expect(await at(ids[1]!)).toEqual([30, 32])
	const facing = await page.evaluate((one) => window.__v12.editor.map.objects.find((each: { id: number }) => each.id === one)!.facing, ids[0]!)
	expect(Math.round((((facing % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100) / 100).toBe(Math.round(((3 * Math.PI) / 2) * 100) / 100)

	// the handles along one object: the move arrows turned as it faces with Along the object, along the map without
	// (the select tool's handles: the place they hold in the middle of the selection, turned as they are drawn)
	const handles = () => page.evaluate(() => (window.__v12.editor as Anything).toolOf.select.gizmo.proxy.rotation.y as number)
	await page.evaluate((one) => {
		const { editor } = window.__v12
		editor.setTool({ kind: 'select' })
		editor.tool.gizmo.mode = 'move'
		editor.selectTargets([{ object: one }])
	}, ids[0]!)
	await page.locator('[data-gizmo-local]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.gizmo.local)).toBe(true)
	await expect.poll(handles).toBeCloseTo(facing, 2)
	await page.locator('[data-gizmo-local]').click()
	await expect.poll(handles).toBeCloseTo(0, 5)
	expect(errors).toEqual([])
})
