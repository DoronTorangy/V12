/**
 * Races in the map editor (features-plan C3, shown with melee's two in C4): a player's race fixed in their setup,
 * the races the map offers the rest, and the Place panel with what the picked player's race may have
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a player’s race is fixed in their setup, the map offers the rest some, and the Place panel has what the race may have', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.open(window.__v12.editor.newMap(64), undefined))
	await page.evaluate(() => window.__v12.editor.dock!.open('map'))

	// the first player's setup: their race, fixed
	await page.locator('[data-tip="Who plays them, their colour, what they start with"]').first().click()
	await page.getByRole('combobox', { name: 'Race' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'Undead' }).first().click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.players[0].race)).toBe('undead')

	// the races offered the rest, among the map's own properties
	await page.locator('[data-fold="Map"] [data-part=trigger]').click()
	await page.locator('[data-offered-races] label', { hasText: 'Human' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.races)).toEqual(['human'])
	// and the box shows it
	await expect(page.locator('[data-offered-races] label', { hasText: 'Human' }).locator('[data-part=control]')).toHaveAttribute(
		'data-state',
		'checked'
	)
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.races)).toBeUndefined()

	// placing for that player: the Restless' and what is nobody's, not the humans'
	await page.evaluate(() => {
		window.__v12.editor.dock!.open('place')
		window.__v12.editor.tool.placing.owner = window.__v12.editor.map.players[0].id
		window.__v12.editor.changes.mark('tool')
	})
	const place = page.locator('[data-place-panel]')
	await expect(place.getByRole('button', { name: 'Ghoul', exact: true })).toBeVisible()
	await expect(place.getByRole('button', { name: 'Gravehold', exact: true })).toBeVisible()
	await expect(place.getByRole('button', { name: 'Footman', exact: true })).toHaveCount(0)
	await expect(place.getByRole('button', { name: 'Gold Mine', exact: true })).toBeVisible()
	// for a player whose race the lobby chooses: everything
	await page.evaluate(() => {
		window.__v12.editor.tool.placing.owner = window.__v12.editor.map.players[1].id
		window.__v12.editor.changes.mark('tool')
	})
	await expect(place.getByRole('button', { name: 'Footman', exact: true })).toBeVisible()
	await expect(place.getByRole('button', { name: 'Ghoul', exact: true })).toBeVisible()
	expect(errors).toEqual([])
})
