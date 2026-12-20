/**
 * The Statistics panel (EQ7): what is on the map, counted as `editor.statistics` counts it, each player's units a
 * click that selects them, the shares of the ground a click that shows their overlay, and the triangles drawn against
 * each quality's budget
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('the Statistics panel counts the map, and a click on a count selects what it counts', async ({ page }) => {
	await openEditor(page)
	// a unit of the first player's and two of the second's, wherever the map has room
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const type = editor.registry.units.all().find((def) => def.kind === 'unit')!.id
		const [first, second] = editor.map.players
		for (const [owner, x] of [
			[first.id, 20],
			[second.id, 24],
			[second.id, 26]
		])
			editor.doc.objects.place(type, owner, { x, z: 20 })
		editor.changes.mark('map')
	})
	await rail(page, 'statistics').click()
	await expect.poll(() => stateOf(page, 'statistics')).toBe('open')
	const panel = page.locator('[data-statistics-panel]')
	const expected = await page.evaluate(() =>
		window.__v12.editor.statistics.map().players.map((player) => ({ id: player.player, units: player.units.count }))
	)
	const second = expected[1]
	expect(second.units).toBeGreaterThanOrEqual(2)
	const units = panel.locator(`[data-statistics-player="${second.id}"] [data-statistic="Units"]`)
	await expect(units.locator('[data-statistic-count]')).toHaveText(String(second.units))

	// a click selects them all, and nothing else
	await units.click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.selection.count())).toBe(second.units)
	expect(
		await page.evaluate(
			(owner) =>
				window.__v12.editor.selection
					.targets()
					.every((target) => 'object' in target && window.__v12.editor.map.objects.find((object) => object.id === target.object)?.owner === owner),
			second.id
		)
	).toBe(true)

	// the Inspector opens on a selection, as it does wherever the selection is made: the panel back
	if ((await stateOf(page, 'statistics')) !== 'open') await rail(page, 'statistics').click()
	// the shares of the ground: a click shows where one walks
	const walked = panel.locator('[data-statistic="Walked on"]')
	await expect(walked.locator('[data-statistic-count]')).toHaveText(/^\d+%$/)
	await walked.click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.overlays.has('walkable'))).toBe(true)
	await walked.click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.overlays.has('walkable'))).toBe(false)

	// the triangles drawn now, against each preset's budget
	await expect(panel.locator('[data-statistics-budget]')).toHaveCount(3)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.statistics.triangles().drawn)).toBeGreaterThan(0)
	await expect(panel.locator('[data-statistics-drawn]')).not.toHaveText('0')
})
