/**
 * The editor's shell (S22): the scene first, with rails of icons its panels open from; a drawer along the bottom, over
 * the scene until one goes back to it, or pinned under it; the tools in the scene; menus at the top; the layout kept
 * for the next time; and a game's own panel, tool, icon and menu line in their places
 */
import { expect, test } from './fixture'
import { openEditor, rail, sceneAt, stateOf } from './editorPage'

test('nothing is open at first, and a panel opens beside its rail and closes from its icon', async ({ page }) => {
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.dock!.panels())).toEqual(['scene'])
	const scene = page.locator('canvas').first()
	const whole = (await scene.boundingBox())!.width

	await rail(page, 'hierarchy').click()
	await expect.poll(() => stateOf(page, 'hierarchy')).toBe('open')
	// docked: its room is the scene's
	await expect.poll(async () => (await scene.boundingBox())!.width).toBeLessThan(whole - 200)
	await expect(page.locator('[data-rail=left] [data-rail-panel=hierarchy]')).toHaveAttribute('aria-pressed', 'true')

	// another of the same rail is a tab beside it; the first is behind, and its icon brings it back
	await rail(page, 'terrain').click()
	await expect.poll(() => stateOf(page, 'hierarchy')).toBe('behind')
	await rail(page, 'hierarchy').click()
	await expect.poll(() => stateOf(page, 'hierarchy')).toBe('open')

	await rail(page, 'hierarchy').click()
	await rail(page, 'terrain').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.dock!.panels())).toEqual(['scene'])
	await expect.poll(async () => (await scene.boundingBox())!.width).toBe(whole)
})

test('the drawer opens over the scene and goes when one goes back to it; pinned, it stays under the scene', async ({ page }) => {
	await openEditor(page)
	const scene = page.locator('canvas').first()
	const whole = (await scene.boundingBox())!.height

	await rail(page, 'history').click()
	await expect(page.locator('[data-over-panel=history]')).toBeVisible()
	// over the scene: the scene is as big as it was
	expect((await scene.boundingBox())!.height).toBe(whole)
	const at = await sceneAt(page)
	await page.mouse.click(at.x, at.y)
	await expect(page.locator('[data-over-panel=history]')).toHaveCount(0)

	await rail(page, 'history').click()
	await page.locator('[data-over-panel=history]').getByRole('button', { name: 'Pin' }).click()
	await expect.poll(() => stateOf(page, 'history')).toBe('open')
	await expect.poll(async () => (await scene.boundingBox())!.height).toBeLessThan(whole - 150)
	await page.mouse.click(at.x, at.y)
	expect(await stateOf(page, 'history')).toBe('open')
})

test('the tools are in the scene: a family opens to its members, and the picked tool’s options are the bar beside them', async ({ page }) => {
	await openEditor(page)
	await page.locator('[data-tool="family.height"]').click()
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.tool.picked as { brush?: string }).brush)).toBe('raise')
	await expect(page.locator('[data-tool-options]')).toContainText('Size')
	// a second click, on the family that is picked: its members
	await page.locator('[data-tool="family.height"]').click()
	await page.getByRole('menuitem', { name: 'Flatten' }).click()
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.tool.picked as { brush?: string }).brush)).toBe('flatten')
	await page.locator('[data-tool=select]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('select')
	await expect(page.locator('[data-tool-options]')).toContainText('Snap')
})

test('the menus do what the editor does: a line that is on or off, and a dialog', async ({ page }) => {
	await openEditor(page)
	await page.locator('[data-menu=view]').click()
	await page.getByRole('menuitem', { name: /^Grid/ }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.overlays.has('grid'))).toBe(true)
	await page.locator('[data-menu=file]').click()
	await page.getByRole('menuitem', { name: /^The editor's settings/ }).click()
	await expect(page.locator('[data-editor-settings]')).toBeVisible()
})

test('the layout is there the next time, and one that does not read is the editor’s own', async ({ page }) => {
	await openEditor(page)
	await rail(page, 'inspector').click()
	await rail(page, 'problems').click()
	await page.locator('[data-over-panel=problems]').getByRole('button', { name: 'Pin' }).click()
	await expect.poll(() => stateOf(page, 'problems')).toBe('open')

	await openEditor(page)
	expect(await stateOf(page, 'inspector')).toBe('open')
	expect(await stateOf(page, 'problems')).toBe('open')

	// what the dock kept, bare: no layout (no versions, D26), the editor starts from its own and says nothing of it
	await page.evaluate(() => {
		const key = Object.keys(localStorage).find((name) => name.includes('editor-layout:'))!
		localStorage.setItem(
			key,
			JSON.stringify({ grid: { root: {}, width: 1, height: 1, orientation: 'HORIZONTAL' }, panels: { tools: {}, scene: {} } })
		)
	})
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.dock!.panels())).toEqual(['scene'])
	await expect(page.locator('[data-status-line]')).toHaveCount(0)
})
