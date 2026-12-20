/**
 * Symmetry for what is marked (RV100): a point clicked with the map mirrored left to right is put down twice, one step;
 * a region dragged out the same; and the select tool's "Move the mirrors too", shown while the map has a symmetry,
 * moves a footman's mirror with it
 */
import { expect, passed, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

test('points and regions are put down again across the symmetry, and a drag moves the mirrors when asked', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.open(editor.newMap(64), undefined)
		editor.doc.symmetry = 'x'
		editor.setTool({ kind: 'point' })
	})
	// the new map drawn before the click (in software a frame is long, and the click is the tool's on the next)
	await passed(page, { of: 'editor', frames: 3 })
	const at = await sceneAt(page)
	await page.mouse.click(at.x - 60, at.y)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.points.length)).toBe(2)
	const [first, second] = await page.evaluate(() => window.__v12.editor.map.points.map((point) => point.x))
	expect(first + second).toBeCloseTo(64, 0)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Put down 2 points')

	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'region', shape: 'rect' }))
	await page.mouse.move(at.x - 80, at.y - 20)
	await page.mouse.down()
	await page.mouse.move(at.x - 40, at.y + 10, { steps: 5 })
	await page.mouse.up()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.regions.length)).toBe(2)

	// a footman and its mirror; the select tool's option, then a drag of the footman
	const placed = await page.evaluate(() => {
		const editor = window.__v12.editor
		const [one, two] = editor.doc.batch.placeMirrored('footman', 1, { x: editor.camera.focus.x - 6, z: editor.camera.focus.z })
		editor.setTool({ kind: 'select' })
		return { one: { id: one.id, x: one.x, z: one.z }, two: { id: two.id, x: two.x, z: two.z } }
	})
	await page.getByText('Move the mirrors too').click()
	expect(await page.evaluate(() => window.__v12.editor.tool.moveMirrors)).toBe(true)
	const screen = (await page.evaluate(({ x, z }) => {
		const editor = window.__v12.editor
		const on = editor.picking.project(x, editor.doc.terrain.heightAt(x, z) + 0.5, z)
		const box = editor.canvas.getBoundingClientRect()
		return on && { x: box.left + on.x, y: box.top + on.y }
	}, placed.one))!
	await page.mouse.move(screen.x, screen.y)
	await page.mouse.down()
	await page.mouse.move(screen.x + 40, screen.y, { steps: 6 })
	await page.mouse.up()
	const now = await page.evaluate(({ one, two }) => [one, two].map((id) => window.__v12.editor.doc.objects.object(id)!.x), {
		one: placed.one.id,
		two: placed.two.id
	})
	expect(now[0]).toBeGreaterThan(placed.one.x + 1)
	// the mirror as far the other way
	expect(now[1] - placed.two.x).toBeCloseTo(-(now[0] - placed.one.x), 0)
	expect(errors).toEqual([])
})
