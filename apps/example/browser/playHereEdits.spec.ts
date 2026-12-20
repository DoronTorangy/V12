/**
 * Map edits pushed into the game played here (EQ10): the map shown while it plays (Ctrl+Shift+E), a footman placed on
 * it is put down in the running world and listed in the live Hierarchy, the land raised with the brush is raised in
 * the game too, without stopping it; a footman dropped from the palette on the game itself goes on the map and into the
 * game; stopped, the map is as it was edited
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail, sceneAt } from './editorPage'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)
const footmen = (page: Page) => page.evaluate(() => window.__v12.editor.world?.find({ type: 'footman' }).length ?? 0)

test('a footman placed and the land raised while the map plays go into the game, without stopping it', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.playRevealed = true
		editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 }))
	})
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 60_000 }).toBe('running')
	const startedAt = await page.evaluate(() => window.__v12.editor.world!.tick)
	expect(await footmen(page)).toBe(0)

	// the map shown while it plays: the game goes on out of sight
	await page.keyboard.press('Control+Shift+KeyE')
	await expect(page.locator('[data-played-here][data-map-shown]')).toHaveCount(1)
	expect(await state(page)).toBe('running')

	// a footman placed on the map with the Place tool: in the game at once
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.setTool({ kind: 'place', type: 'footman', owner: editor.map.players[0].id })
	})
	const at = await sceneAt(page)
	await page.mouse.click(at.x, at.y)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.objects.filter((object) => object.type === 'footman').length)).toBe(1)
	await expect.poll(() => footmen(page)).toBe(1)

	// the land raised with the brush, beside it: the game's ground is raised as the map's is
	const highest = (of: 'world' | 'map') =>
		page.evaluate((of) => {
			const editor = window.__v12.editor
			const heights = of === 'world' ? editor.world!.terrain.heights : editor.doc.terrain.heights
			return heights.reduce((most, height) => Math.max(most, height), -Infinity)
		}, of)
	const before = await highest('world')
	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'brush', brush: 'raise' }))
	await page.mouse.move(at.x + 120, at.y)
	await page.mouse.down()
	await page.mouse.move(at.x + 124, at.y + 2, { steps: 8 })
	await page.waitForTimeout(400)
	await page.mouse.up()
	await expect.poll(() => highest('world')).toBeGreaterThan(before + 0.1)
	expect(await highest('world')).toBeCloseTo(await highest('map'), 3)

	// back to the game, which never stopped: the live Hierarchy lists the footman
	await page.keyboard.press('Control+Shift+KeyE')
	await expect(page.locator('[data-played-here][data-map-shown]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.world!.tick)).toBeGreaterThan(startedAt)
	await rail(page, 'hierarchy').click()
	await expect(page.locator('[data-played-hierarchy]')).toContainText('Footman')

	// a footman of the Place palette dropped on the game itself: on the map where it fell on the game's ground, and in the game
	await page.evaluate(() => window.__v12.editor.setTool({ kind: 'select' }))
	const game = page.locator('[data-played-here] canvas').first()
	const box = (await game.boundingBox())!
	await game.evaluate(
		(element, { tool, x, y }) => {
			const transfer = new DataTransfer()
			transfer.setData('application/x-editor-tool', JSON.stringify(tool))
			for (const type of ['dragover', 'drop'])
				element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: x, clientY: y }))
		},
		{
			tool: { kind: 'place', type: 'footman', owner: await page.evaluate(() => window.__v12.editor.map.players[0].id) },
			x: box.x + box.width / 2,
			y: box.y + box.height / 2
		}
	)
	await expect.poll(() => footmen(page)).toBe(2)

	// stopped: the map as it was edited, the footman and the hill on it
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	expect(await page.evaluate(() => window.__v12.editor.map.objects.map((object) => object.type).sort())).toEqual(['footman', 'footman', 'townhall'])
	expect(errors).toEqual([])
})
