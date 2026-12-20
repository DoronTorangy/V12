/**
 * The Hierarchy (master plan FC1): many selected with Ctrl and Shift, as the scene has it; a thing hidden by its row
 * is not drawn and not picked, a locked one is drawn and not picked; a group made of the selection and renamed in
 * place with F2; the selection isolated and shown again with Escape; the editor's own kept with the map
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('the Hierarchy: Ctrl and Shift select many, the eye and the lock, a group renamed with F2, isolate and Escape', async ({ page }) => {
	await openEditor(page)
	const ids: number[] = await page.evaluate(() => {
		const { editor } = window.__v12
		const made: number[] = []
		editor.edit((map: Anything) => {
			for (const x of [10, 12, 14]) made.push(map.objects.place('footman', 1, { x, z: 10 }).id)
		}, 'Three footmen')
		return made
	})
	await rail(page, 'hierarchy').click()
	const panel = page.locator('[data-panel-root="hierarchy"]')
	await panel.getByText('Units', { exact: false }).first().click()
	const row = (id: number) => panel.locator(`[data-outliner-item="object:${id}"]`)
	await expect(row(ids[0])).toBeVisible()
	const selected = () => page.evaluate(() => [...window.__v12.editor.selection.ids('objects')].sort((a: number, b: number) => a - b))

	// a click selects one, Ctrl adds, Shift takes the span
	await row(ids[0]).click()
	await expect.poll(selected).toEqual([ids[0]])
	await row(ids[1]).click({ modifiers: ['ControlOrMeta'] })
	await expect.poll(selected).toEqual([ids[0], ids[1]].sort((a, b) => a - b))
	await row(ids[2]).click({ modifiers: ['Shift'] })
	await expect.poll(selected).toEqual([...ids].sort((a, b) => a - b))
	// and the scene's selection shows in the tree
	await page.evaluate((id) => window.__v12.editor.selectTargets([{ object: id }]), ids[1])
	await expect(row(ids[1])).toHaveAttribute('aria-selected', 'true')
	await expect(row(ids[0])).not.toHaveAttribute('aria-selected', 'true')

	// hidden by its row: not drawn, not picked; locked: drawn, not picked
	await row(ids[2]).hover()
	await row(ids[2]).locator('[data-outliner-hide]').click()
	expect(
		await page.evaluate(
			(id) => [window.__v12.editor.editorState.isHidden({ object: id }), window.__v12.editor.selection.takes({ object: id })],
			ids[2]
		)
	).toEqual([true, false])
	// its eye says so
	await expect(row(ids[2]).locator('[data-outliner-hide]')).toHaveAttribute('aria-pressed', 'true')
	await expect.poll(() => page.evaluate((id) => window.__v12.editor.drawing.state.entities.has(id), ids[2])).toBe(false)
	await row(ids[0]).hover()
	await row(ids[0]).locator('[data-outliner-lock]').click()
	expect(
		await page.evaluate(
			(id) => [window.__v12.editor.editorState.isLocked({ object: id }), window.__v12.editor.selection.takes({ object: id })],
			ids[0]
		)
	).toEqual([true, false])
	expect(await page.evaluate((id) => window.__v12.editor.drawing.state.entities.has(id), ids[0])).toBe(true)

	// a group of the selection, renamed in place with F2
	await page.evaluate((ids) => window.__v12.editor.selectTargets(ids.map((id: number) => ({ object: id }))), [ids[0], ids[1]])
	await panel.locator('[data-outliner-group-button]').click()
	const group = panel.locator('[data-outliner-group="1"]')
	// (Groups and the new group open by themselves)
	await expect(group).toBeVisible()
	await expect(group).toContainText('Group 1')
	await group.locator('[data-part=branch-control]').click()
	await page.keyboard.press('F2')
	const field = panel.locator('[data-outliner-rename]')
	await expect(field).toBeVisible()
	await field.fill('Camp')
	await page.keyboard.press('Enter')
	await expect(group).toContainText('Camp')
	expect(await page.evaluate(() => window.__v12.editor.editorState.group(1)!.name)).toBe('Camp')
	// the group selects as one
	await page.evaluate(() => window.__v12.editor.selection.clear())
	await group.locator('[data-part=branch-control]').click()
	await expect.poll(selected).toEqual([ids[0], ids[1]].sort((a, b) => a - b))

	// isolated: everything but the selection is hidden, until Escape
	await page.evaluate((id) => window.__v12.editor.selectTargets([{ object: id }]), ids[1])
	await panel.locator('[data-outliner-isolate]').click()
	await expect(panel.locator('[data-outliner-isolating]')).toBeVisible()
	expect(await page.evaluate((id) => window.__v12.editor.editorState.isHidden({ object: id }), ids[0])).toBe(true)
	expect(await page.evaluate((id) => window.__v12.editor.editorState.isHidden({ object: id }), ids[1])).toBe(false)
	await page.locator('canvas').first().focus()
	await page.keyboard.press('Escape')
	await expect(panel.locator('[data-outliner-isolating]')).toHaveCount(0)
	expect(await page.evaluate((id) => window.__v12.editor.editorState.isHidden({ object: id }), ids[0])).toBe(false)

	// kept with the map, and given to no game
	const data = await page.evaluate(() => window.__v12.editor.map.editor as Anything)
	expect(data.hidden).toEqual([{ object: ids[2] }])
	expect(data.locked).toEqual([{ object: ids[0] }])
	expect(data.groups[0].name).toBe('Camp')
	// (what a game is given is the map without it: the engine's `withoutEditor`, tested with the state)
})
