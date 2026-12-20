/**
 * A melee on a map of one's own, saved from the HUD and loaded again: the computer plays on (it was gone after a
 * load, as only a new game seated it), from the seat the game was played from
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The editor and the game as these tests ask them: anything they have by name */
type Anything = any

test('a melee on a map of one’s own is saved and loaded, and the computer plays on', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// two players with a start each, and gold by each
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			map.players.setStart(one.id, { x: 30, z: 30 })
			map.players.setStart(two.id, { x: 96, z: 96 })
			map.objects.place('goldmine', 0, { x: 40, z: 30 })
			map.objects.place('goldmine', 0, { x: 106, z: 96 })
		})
	})
	await page.evaluate(() => window.__v12.editor.plays.play())
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 20, undefined, { timeout: 240_000 })
	const seat = await page.evaluate(() => window.__v12.game.session.playerId)
	const computer = await page.evaluate(() =>
		window.__v12.game.session.world.systems.filter((each: Anything) => each.name.startsWith('ai-')).map((each: Anything) => each.name)
	)
	expect(computer).toHaveLength(1)

	// saved from the HUD
	await page.locator('[data-tip="Save this game, or load one saved before"]').click()
	await page.getByRole('dialog', { name: 'Saves' }).getByRole('button', { name: 'Save', exact: true }).click()
	const saved = page.locator('[data-saves] [data-save]').first()
	await expect(saved).toBeVisible()
	// loaded: the scene opens again from it. The world played until now is marked, for the wait to be for another one:
	// the one before goes on drawing for a moment, until the scene is taken down
	await page.evaluate(() => ((window.__v12.game.session.world as Anything).playedBefore = true))
	await saved.getByRole('button', { name: 'Load' }).click()
	await page.waitForFunction(
		() => window.__v12?.game && window.__v12.game.session.world.tick > 0 && !(window.__v12.game.session.world as Anything).playedBefore,
		undefined,
		{
			timeout: 150_000
		}
	)
	expect(await page.evaluate(() => window.__v12.game.session.playerId)).toBe(seat)
	expect(
		await page.evaluate(() =>
			window.__v12.game.session.world.systems.filter((each: Anything) => each.name.startsWith('ai-')).map((each: Anything) => each.name)
		)
	).toEqual(computer)
	expect(errors).toEqual([])
})

test('a melee saves by itself as it starts, F5 makes the quick save and F6 opens it (campaign plan SV1)', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			map.players.setStart(one.id, { x: 30, z: 30 })
			map.players.setStart(two.id, { x: 96, z: 96 })
		})
	})
	await page.evaluate(() => window.__v12.editor.plays.play())
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 20, undefined, { timeout: 240_000 })
	const names = () =>
		page.evaluate(async () => {
			const saves = (window.__v12.game as Anything).saves
			await saves.refresh()
			return saves.list().map((saved: { name: string }) => saved.name) as string[]
		})
	await expect.poll(names).toContain('Autosave 1')

	await page
		.locator('canvas')
		.first()
		.click({ position: { x: 640, y: 300 } })
	await page.keyboard.press('F5')
	await expect.poll(names).toContain('Quick save')
	await page.keyboard.press('F5')
	await expect.poll(async () => (await names()).filter((name) => name === 'Quick save').length).toBe(1)

	// the HUD's list: the quick save first, the autosave after it
	await page.locator('[data-tip="Save this game, or load one saved before"]').click()
	await expect(page.locator('[data-saves] [data-save]').first()).toContainText('Quick save')
	await expect(page.locator('[data-saves] [data-save]').nth(1)).toContainText('Autosave 1')
	await page.locator('[data-tip="Save this game, or load one saved before"]').click()
	await expect(page.locator('[data-saves]')).toBeHidden()

	// opened again: another world
	await page.evaluate(() => ((window.__v12.game.session.world as Anything).playedBefore = true))
	await page
		.locator('canvas')
		.first()
		.click({ position: { x: 640, y: 300 } })
	await page.keyboard.press('F6')
	await page.waitForFunction(
		() => window.__v12?.game && window.__v12.game.session.world.tick > 0 && !(window.__v12.game.session.world as Anything).playedBefore,
		undefined,
		{ timeout: 150_000 }
	)
	expect(errors).toEqual([])
})
