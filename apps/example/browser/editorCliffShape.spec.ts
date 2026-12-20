/**
 * The shape of the walls of cliffs in the Ground editor (LK16): from the Look panel's Cliffs, its depth by its slider,
 * rocks laid along the walls, each a step of the history kept with the map (`MapCliff.shape`), and drawn: the walls'
 * parts and the rocks' batches of copies in the ground's view (`terrainView`'s parts of cliffs). And looks of their own painted on some walls (LK17): one added
 * from the Cliffs, opened, given a style, painted with its brush where its colour shows, and drawn there
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor's drawing as these tests ask it: anything it has by name */
type Anything = any

test('the cliffs’ shape and rocks are set in the Ground editor, kept with the map and drawn', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('cliffUp', at, { ...editor.tool.brush, radius: 6 })
		editor.doc.brushes.endStroke()
		editor.changed()
		editor.dock!.open('look')
	})
	const look = page.locator('[data-look-panel]')
	const fold = look.locator('[data-fold="Cliffs"]')
	if ((await fold.getAttribute('data-state')) !== 'open') await fold.locator('[data-part=trigger]').first().click()
	await look.locator('[data-look-cliffs]').getByRole('button', { name: 'Adjust…' }).click()
	const shape = page.locator('[data-cliff-shape]')
	await expect(shape).toBeVisible()
	const cliff = () => page.evaluate(() => window.__v12.editor.map.environment?.cliff)
	// what the ground's view draws of the cliffs, by each part's kind: a wall's mesh (`cliff`), a batch of rocks (`rock`)
	const parts = () =>
		page.evaluate(() =>
			[...((window.__v12.editor.drawing as Anything).terrainView.cliffParts as Map<number, { flags: string }[]>).values()]
				.flat()
				.map((part) => part.flags)
		)
	// deeper by its slider: the map's own shape
	await shape.locator('[data-cliff-knob=depth] [data-part=thumb]').focus()
	for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
	await expect.poll(async () => (await cliff())?.shape).toMatchObject({ roughness: expect.closeTo(0.4, 2) })
	// rocks along the walls: copies of a few shapes, drawn
	await shape.locator('[data-cliff-knob=rocks]').click()
	await expect.poll(async () => (await cliff())?.shape).toMatchObject({ rocks: {} })
	await expect.poll(async () => (await parts()).includes('rock')).toBe(true)
	expect((await parts()).includes('cliff')).toBe(true)
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/cliff-shape.png' })
	// a step back: no rocks
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(async () => (await parts()).includes('rock')).toBe(false)
	expect(errors).toEqual([])
})

test('a look of the cliffs’ own is added, shaped and painted on some walls with its brush', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const at = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('cliffUp', at, { ...editor.tool.brush, radius: 6 })
		editor.doc.brushes.endStroke()
		editor.changed()
		editor.dock!.open('look')
		return at
	})
	const look = page.locator('[data-look-panel]')
	const fold = look.locator('[data-fold="Cliffs"]')
	if ((await fold.getAttribute('data-state')) !== 'open') await fold.locator('[data-part=trigger]').first().click()
	await look.locator('[data-add-cliff-look]').click()
	// its own dialog, and its brush picked
	const dialog = page.locator('[data-cliff-look="1"]')
	await expect(dialog).toBeVisible()
	expect(await page.evaluate(() => window.__v12.editor.tool.brush.cellLayer)).toBe('cliffLooks')
	await dialog.locator('[data-cliff-knob=style] button').first().click()
	await page.locator('[role=option][data-value=columns]:visible').click()
	const looks = () => page.evaluate(() => window.__v12.editor.map.environment?.cliff?.looks)
	await expect.poll(looks).toEqual([{ id: 1, name: 'Look 1', shape: { style: 'columns' } }])
	await page.getByRole('button', { name: 'Done' }).click()
	// painted with its brush on the east of the cliff: its walls there moved, the rest as they were
	const positions = () =>
		page.evaluate(() =>
			// each wall's mesh by its vertices and the sphere about them: the walls moved are another
			[...((window.__v12.editor.drawing as Anything).terrainView.cliffParts as Map<number, Anything[]>).values()]
				.flat()
				.filter((part) => part.flags === 'cliff')
				.map((part) => `${part.geometry.vertices}:${part.geometry.centre.map((n: number) => n.toFixed(3))}:${part.geometry.radius.toFixed(3)}`)
		)
	const before = await positions()
	await page.evaluate((at) => {
		const { editor } = window.__v12
		editor.doc.brushes.beginStroke('cells', { x: at.x + 6, z: at.z }, { ...editor.tool.brush, radius: 3 })
		editor.doc.brushes.endStroke()
		editor.changed()
	}, at)
	await expect.poll(async () => (await positions()).join() !== before.join()).toBe(true)
	expect(await page.evaluate(() => window.__v12.editor.history.names.undo as string[])).toContain('Paint a look of the cliffs')
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/cliff-look.png' })
	// its row: taken away, and its paint with it
	await look.locator('[data-cliff-look-row="1"] button').last().click()
	await expect.poll(looks).toBeUndefined()
	expect(errors).toEqual([])
})
