/**
 * The selection's power tools (EQ4): a lasso drawn with Alt+Shift round what to select, Alt+I inverting it, the
 * Hierarchy's search by fields with everything found selected, and a selection kept on Ctrl+Alt and a key, selected
 * again with Alt and the key and listed in the Hierarchy
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** Where a place of the map is on the page */
const onPage = (page: Page, at: { x: number; z: number }) =>
	page.evaluate(({ x, z }) => {
		const editor = window.__v12.editor
		const on = editor.picking.project(x, editor.doc.terrain.heightAt(x, z) + 0.5, z)!
		const box = editor.canvas.getBoundingClientRect()
		return { x: box.left + on.x, y: box.top + on.y }
	}, at)

const selected = (page: Page) => page.evaluate(() => [...window.__v12.editor.selection.ids('objects')].sort((a: number, b: number) => a - b))

test('a lasso, invert, a search by fields and a selection kept on a key', async ({ page }) => {
	await openEditor(page)
	// three footmen in a row where the view looks, the third another player's
	const ids: number[] = await page.evaluate(() => {
		const { editor } = window.__v12
		const { x, z } = editor.camera.focus
		const made = [-4, 0, 4].map((dx, i) => editor.doc.objects.place('footman', i === 2 ? 2 : 1, { x: x + dx, z })!.id)
		editor.setTool({ kind: 'select' })
		return made
	})
	const at = await page.evaluate((ids) => ids.map((id: number) => window.__v12.editor.doc.objects.object(id)!), ids)

	// a lasso round the first two: Alt+Shift held, dragged round them
	const left = await onPage(page, { x: at[0].x - 1.5, z: at[0].z })
	const middle = await onPage(page, { x: at[1].x + 1.5, z: at[1].z })
	await page.keyboard.down('Alt')
	await page.keyboard.down('Shift')
	await page.mouse.move(left.x, left.y - 40)
	await page.mouse.down()
	await page.mouse.move(middle.x, middle.y - 40, { steps: 6 })
	await page.mouse.move(middle.x, middle.y + 40, { steps: 6 })
	await page.mouse.move(left.x, left.y + 40, { steps: 6 })
	await page.mouse.up()
	await page.keyboard.up('Shift')
	await page.keyboard.up('Alt')
	await expect.poll(() => selected(page)).toEqual([ids[0], ids[1]])
	// the view did not turn about for it
	expect(await page.evaluate(() => window.__v12.editor.camera.flying)).toBe(false)

	// kept on 1, let go of, selected again on Alt+1
	await page.locator('canvas').first().focus()
	await page.keyboard.press('Control+Alt+Digit1')
	await expect
		.poll(() => page.evaluate(() => window.__v12.editor.selection.keptSets().map((set: { name: string; key?: number }) => [set.name, set.key])))
		.toEqual([['Selection 1', 1]])
	await page.keyboard.press('Escape')
	await expect.poll(() => selected(page)).toEqual([])
	await page.keyboard.press('Alt+Digit1')
	await expect.poll(() => selected(page)).toEqual([ids[0], ids[1]])
	// inverted: the third alone of the footmen (and whatever else the map has)
	await page.keyboard.press('Alt+KeyI')
	await expect.poll(async () => (await selected(page)).filter((id) => ids.includes(id))).toEqual([ids[2]])

	// the Hierarchy: the selection kept is listed there, and selects again
	await rail(page, 'hierarchy').click()
	const panel = page.locator('[data-panel-root="hierarchy"]')
	await panel.locator('[data-outliner-set="Selection 1"]').getByText('Selection 1').click()
	await expect.poll(() => selected(page)).toEqual([ids[0], ids[1]])
	// its search by fields: player 2's footmen, everything found selected
	await panel.locator('[data-outliner-search]').fill('type:footman owner:2')
	await expect(panel.locator(`[data-outliner-item="object:${ids[2]}"]`)).toBeVisible()
	await expect(panel.locator(`[data-outliner-item="object:${ids[0]}"]`)).toHaveCount(0)
	await panel.locator('[data-outliner-select-found]').click()
	await expect.poll(() => selected(page)).toEqual([ids[2]])
	// the same in code
	expect(await page.evaluate(() => window.__v12.editor.selection.where('type:footman owner:1').length)).toBe(2)
	// kept with the map, and forgotten from the Hierarchy
	expect(await page.evaluate(() => (window.__v12.editor.map.editor as { selections?: unknown[] }).selections?.length)).toBe(1)
	await panel.locator('[data-outliner-set="Selection 1"] [data-outliner-forget-set]').click()
	await expect(panel.locator('[data-outliner-sets]')).toHaveCount(0)
})

test('the arrows move what is selected, a cell, Shift a quarter, Alt ten, one step a run; the view with nothing selected', async ({ page }) => {
	await openEditor(page)
	const id: number = await page.evaluate(() => {
		const { editor } = window.__v12
		const { x, z } = editor.camera.focus
		const made = editor.doc.objects.place('footman', 1, { x, z })!.id
		editor.selectTargets([{ object: made }])
		return made
	})
	const where = () => page.evaluate((id) => ({ ...window.__v12.editor.doc.objects.object(id)! }), id)
	const focus = () => page.evaluate(() => ({ ...window.__v12.editor.camera.focus }))
	const steps = () => page.evaluate(() => window.__v12.editor.doc.steps.undo.length)
	const start = await where()
	const view = await focus()
	const before = await steps()
	await page.locator('canvas').first().focus()
	// held: three moves, one step
	await page.keyboard.down('ArrowRight')
	await page.keyboard.down('ArrowRight')
	await page.keyboard.down('ArrowRight')
	await page.keyboard.up('ArrowRight')
	const run = await where()
	expect(Math.hypot(run.x - start.x, run.z - start.z)).toBeCloseTo(3, 5)
	expect(await steps()).toBe(before + 1)
	// the view stayed where it was
	expect(await focus()).toEqual(view)
	// Shift a quarter, Alt ten, each a step of its own
	await page.keyboard.press('Shift+ArrowUp')
	const quarter = await where()
	expect(Math.hypot(quarter.x - run.x, quarter.z - run.z)).toBeCloseTo(0.25, 5)
	await page.keyboard.press('Alt+ArrowLeft')
	const ten = await where()
	expect(Math.hypot(ten.x - quarter.x, ten.z - quarter.z)).toBeCloseTo(10, 5)
	expect(await steps()).toBe(before + 3)
	// one undo takes the run of three back whole
	await page.evaluate(() => (window.__v12.editor.undo(), window.__v12.editor.undo(), window.__v12.editor.undo()))
	expect(await where()).toMatchObject({ x: start.x, z: start.z })
	// nothing selected: the arrows scroll the view
	await page.evaluate(() => window.__v12.editor.selection.clear())
	await page.keyboard.down('ArrowRight')
	await expect.poll(async () => (await focus()).x !== view.x || (await focus()).z !== view.z).toBe(true)
	await page.keyboard.up('ArrowRight')
	expect(await where()).toMatchObject({ x: start.x, z: start.z })
})
