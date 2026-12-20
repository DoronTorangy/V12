/**
 * A computer player set up in the editor (master plan OC4): played by the computer from the player's setup, its
 * difficulty, a flag, its build order and a wave set with the panel's own controls, written to the map, and Test this
 * computer plays the map with the Inspector on that seat
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any

/** Picks an option of an open list: Ark's lists pick what the pointer is over, so over it first */
const pick = async (page: import('@playwright/test').Page, name: string) => {
	// (by how it starts: a type's option says its kind after its name)
	const option = page.getByRole('option', { name: new RegExp(`^${name}`) }).first()
	await option.hover()
	await option.click()
}

const ai = (page: import('@playwright/test').Page) =>
	page.evaluate(() => window.__v12.editor.map.players.find((player: Anything) => player.id === 2)!.data?.ai as Anything)

test('a computer player is set up in the Map panel and tested', async ({ page }) => {
	test.setTimeout(300_000)
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.playRevealed = true
		editor.edit((map: Anything) => {
			map.objects.place('townhall', 1, { x: 20, z: 20 })
			map.objects.place('townhall', 2, { x: 60, z: 60 })
		})
	})
	await rail(page, 'map').click()
	await page.locator('[data-player-row="2"]').getByRole('button', { name: 'Set up' }).click()
	await page.getByRole('combobox', { name: 'Played by' }).click()
	await pick(page, 'The computer')
	const setup = page.locator('[data-computer-setup="2"]')
	await expect(setup).toBeVisible()

	// its difficulty, found by typing
	await setup.getByRole('combobox', { name: 'Difficulty' }).fill('har')
	await pick(page, 'hard')
	await expect.poll(() => ai(page)).toMatchObject({ difficulty: 'hard' })
	// a flag
	await setup.getByRole('button', { name: /^Flags/ }).click()
	await setup.getByRole('combobox', { name: 'Rebuilds' }).click()
	await pick(page, 'No')
	await expect.poll(() => ai(page)).toMatchObject({ settings: { flags: { rebuild: false } } })
	await expect(setup.getByRole('button', { name: /^Flags/ })).toContainText('1 set')
	// its build order: two things, the second dragged first
	for (const name of ['Farm', 'Barracks']) {
		await setup.getByRole('combobox', { name: 'Add to the build order' }).fill(name)
		await pick(page, name)
	}
	await expect.poll(async () => (await ai(page))?.settings?.plans?.order?.map((item: Anything) => item.type)).toEqual(['farm', 'barracks'])
	await setup.locator('[data-build-item="1"] [draggable="true"]').dragTo(setup.locator('[data-build-item="0"]'))
	await expect.poll(async () => (await ai(page))?.settings?.plans?.order?.map((item: Anything) => item.type)).toEqual(['barracks', 'farm'])
	// a wave of footmen
	await setup.locator('[data-computer-wave-add]').click()
	await setup.locator('[data-wave="0"]').getByRole('combobox', { name: 'Add to the wave' }).fill('Footman')
	await pick(page, 'Footman')
	await expect.poll(async () => (await ai(page))?.settings?.waves?.waves?.[0]).toMatchObject({ group: { footman: 1 }, after: 180 })
	// the undead's own build order, over the one for every race
	await setup.getByRole('combobox', { name: 'For the race' }).fill('Und')
	await pick(page, 'Undead')
	await setup.getByRole('combobox', { name: 'Add to the build order' }).fill('Graveyard')
	await pick(page, 'Graveyard')
	await expect.poll(async () => (await ai(page))?.races?.undead?.plans?.order?.map((item: Anything) => item.type)).toEqual(['graveyard'])
	await expect.poll(async () => (await ai(page))?.settings?.plans?.order?.map((item: Anything) => item.type)).toEqual(['barracks', 'farm'])

	// tried: played here, the Inspector on that seat
	await setup.locator('[data-computer-test]').click()
	await expect.poll(() => page.evaluate(() => !!window.__v12.editor.played), { timeout: 120_000 }).toBe(true)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.inspecting)).toEqual({ player: 2 })
	// (the game's AI overlay over the map went with Babylon's scene: the Inspector on the seat is what says its mind)
	await expect(page.locator('[data-played-inspector]')).toBeVisible()
})
