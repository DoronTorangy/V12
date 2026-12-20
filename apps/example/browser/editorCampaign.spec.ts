/**
 * The campaign file (EQ8): the Campaign panel makes the game's campaign.json, a mission added there is given a name and
 * a map, saved with Ctrl+S into the game's folder as `defineCampaign({ file })` reads it, and its map opened from the
 * panel in a tab of its own, the map open before kept in its tab; nothing goes wrong
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('a mission added in the Campaign panel is saved into campaign.json, and its map opened from it in a tab', async ({ page }) => {
	const { readFile, rm } = await import('node:fs/promises')
	const { writeFile } = await import('node:fs/promises')
	const file = new URL('../src/games/melee/campaign.json', import.meta.url)
	// the mission's map, saved with the campaign: put back as it was after
	const maps = ['helloworld.vgmap.json', 'helloworld.names.ts'].map((name) => new URL(`../src/games/melee/maps/${name}`, import.meta.url))
	const kept = await Promise.all(maps.map((map) => readFile(map, 'utf8')))
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await openEditor(page)
		await rail(page, 'campaign').click()
		await expect.poll(() => stateOf(page, 'campaign')).toBe('open')
		const panel = page.locator('[data-campaign-panel]')

		// the game has none: made, then a mission added, on the map open
		await panel.locator('[data-campaign-create]').click()
		await panel.locator('[data-campaign-add-mission]').click()
		await expect(panel.locator('[data-campaign-mission="mission-1"]')).toBeVisible()
		const picked = panel.locator('[data-campaign-picked="mission-1"]')
		await picked.getByRole('textbox', { name: 'Name' }).fill('The crossing')
		await picked.getByRole('textbox', { name: 'Name' }).blur()
		await expect(panel.locator('[data-campaign-mission="mission-1"]')).toContainText('The crossing')
		await picked.locator('[data-campaign-words=briefing] textarea').fill('Cross the river before the ice breaks.')
		await picked.locator('[data-campaign-words=briefing] textarea').blur()
		await expect(picked.locator('[data-campaign-words=briefing] textarea')).toHaveValue('Cross the river before the ice breaks.')
		// the game's maps, found by typing
		await picked.getByRole('combobox', { name: 'Map' }).click()
		await page.locator('[role=option]:visible', { hasText: /^helloworld$/ }).click()
		const written = () =>
			page.evaluate(async () => {
				const text = await window.__v12.editor.files.read('campaign.json')
				return text ? (JSON.parse(text) as { missions: { name: string; map: string; briefing?: { text: string } }[] }).missions[0] : undefined
			})
		await expect
			.poll(written)
			.toEqual({ id: 'mission-1', name: 'The crossing', map: 'helloworld', briefing: { text: 'Cross the river before the ice breaks.' } })

		// its map opened from the panel, in a tab of its own; the map open before kept in its tab
		const before = await page.evaluate(() => window.__v12.editor.map.name)
		await panel.locator('[data-campaign-open-map]').click()
		await expect.poll(() => page.evaluate(() => window.__v12.editor.map.name)).toBe('helloworld')
		await expect(page.locator('[data-map-tab]')).toHaveCount(2)
		await expect(page.locator('[data-map-tab="0"]')).toContainText(before)
		await expect(page.locator('[data-map-tab="0"]')).not.toHaveClass(/text-accent/)
		await expect(page.locator('[data-map-tab="1"]')).toHaveClass(/text-accent/)

		// saved with the map (Ctrl+S): in the game's folder, as a campaign's file reads
		await page.locator('canvas').first().hover()
		await page.keyboard.press('Control+KeyS')
		await expect
			.poll(() =>
				readFile(file, 'utf8').then(
					(text) => (JSON.parse(text) as { name: string; missions: { map: string }[] }).missions[0]?.map,
					() => undefined
				)
			)
			.toBe('helloworld')
		// the panel still on the campaign
		await expect(panel.locator('[data-campaign-mission="mission-1"]')).toContainText('The crossing')
		expect(errors).toEqual([])
	} finally {
		await rm(file, { force: true })
		await Promise.all(maps.map((map, index) => writeFile(map, kept[index]!)))
		await rm(new URL('../src/games/melee/maps/helloworld.files/', import.meta.url), { recursive: true, force: true })
	}
})
