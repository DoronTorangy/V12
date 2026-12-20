/**
 * Lists put in another order by dragging (master plan OC2): the map's regions (its chips), players to another seat by
 * their grip, and the Place panel's groups by their title; each kept where the thing is, and a map's one step to undo
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any

test('regions, players and the palette’s groups dragged to another place', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => {
			for (const name of ['North', 'East', 'South']) map.markers.addRegion({ kind: 'rect', x: 10, z: 10, width: 4, depth: 4 }, name)
		})
		editor.setTool({ kind: 'region', shape: 'rect' })
	})
	// (the regions are in the region tool's More)
	await page.getByRole('button', { name: 'More', exact: true }).click()
	const regions = () => page.evaluate(() => window.__v12.editor.map.regions.map((region: Anything) => region.name).join())
	await page.locator('[data-marker-chip="South"]').dragTo(page.locator('[data-marker-chip="North"]'))
	await expect.poll(regions).toBe('South,North,East')
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(regions).toBe('North,East,South')
	await page.keyboard.press('Escape')

	// a player to another seat, by the grip: their objects with them
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => {
			map.players.updatePlayer(1, { name: 'Red' })
			map.players.updatePlayer(2, { name: 'Blue' })
			map.objects.place('footman', 1, { x: 20, z: 20 })
		})
	})
	await rail(page, 'map').click()
	await page.locator('[data-player-grip="1"]').dragTo(page.locator('[data-player-row="2"]'))
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.players.find((player: Anything) => player.id === 2)!.name)).toBe('Red')
	expect(await page.evaluate(() => window.__v12.editor.map.objects.at(-1)!.owner)).toBe(2)

	// a group of the palette by its title, kept with the prefs
	await rail(page, 'place').click()
	const groups = page.locator('[data-palette-group]')
	const first = await groups.first().getAttribute('data-palette-group')
	const second = await groups.nth(1).getAttribute('data-palette-group')
	await groups.nth(1).locator('button').first().dragTo(groups.first().locator('button').first())
	await expect(groups.first()).toHaveAttribute('data-palette-group', second!)
	await expect(groups.nth(1)).toHaveAttribute('data-palette-group', first!)
	expect(await page.evaluate(() => window.__v12.editor.prefs.paletteOrder?.[window.__v12.editor.registry.game]?.slice(0, 2))).toEqual([second, first])
	await page.evaluate(() => window.__v12.editor.setPrefs({ paletteOrder: undefined }))
})

test('a ground’s layers dragged by the grip to another place', async ({ page }) => {
	await openEditor(page)
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const tile = editor.edit((map: Anything) => map.look.addTile({ name: 'Marble', color: [0.9, 0.9, 0.9] }))
		const id = (tile as { id?: string } | undefined)?.id ?? editor.doc.look.ownTiles.at(-1)!.id
		editor.addGroundLayer(id, { pattern: { kind: 'plain', color: [1, 0, 0], seed: 1 }, amount: 0.3 })
		editor.addGroundLayer(id, { pattern: { kind: 'plain', color: [0, 0, 1], seed: 2 }, amount: 0.7 })
		return id
	})
	await page.locator('[data-rail-panel="terrain"]').click()
	await page.locator(`[data-own-ground="${id}"]`).click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Adjust…' }).hover()
	await page.getByRole('menuitem', { name: 'Adjust…' }).click()
	const amounts = () =>
		page.evaluate(
			(tile) =>
				window.__v12.editor.doc.look.ownTiles
					.find((each: Anything) => each.id === tile)!
					.layers!.map((layer: Anything) => layer.amount)
					.join(),
			id
		)
	await expect.poll(amounts).toBe('0.3,0.7')
	await page.locator('[data-layer-grip="1"]').dragTo(page.locator('[data-ground-layer="0"]'))
	await expect.poll(amounts).toBe('0.7,0.3')
})
