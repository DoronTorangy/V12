/**
 * The cheats of Play here (EQ1): the Cheats panel is there only while the map is played here; its switch lifts the fog
 * in the simulation, a key gives resources over the game, a type of the palette is spawned where the game's map is
 * clicked, and Win ends the game for the player's team
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

test('the Cheats panel of Play here lifts the fog, gives resources on its key, spawns, and wins', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		// a town hall for the first player: a map that can be played
		editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 30, z: 30 }))
	})
	// not while the map is edited
	await expect(rail(page, 'cheats')).toHaveCount(0)

	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 60_000 }).toBe('running')
	await rail(page, 'cheats').click()
	await expect.poll(() => stateOf(page, 'cheats')).toBe('open')
	const cheats = page.locator('[data-played-cheats]')
	await expect(cheats).toBeVisible()

	// the fog lifted, in the simulation itself
	const revealed = () =>
		page.evaluate(() => {
			const world = window.__v12.editor.world!
			return world.fog.isRevealed(world.player(window.__v12.editor.played!.state.playerId).team)
		})
	expect(await revealed()).toBe(false)
	await cheats.getByText('No fog', { exact: true }).click()
	await expect.poll(revealed).toBe(true)

	// a key over the game: Alt+Shift+G gives as much of every resource as the panel says
	const gold = () => page.evaluate(() => window.__v12.editor.world!.player(window.__v12.editor.played!.state.playerId).resources.gold ?? 0)
	const before = await gold()
	await page.keyboard.press('Alt+Shift+KeyG')
	await expect.poll(gold).toBe(before + 1000)

	// a type of the palette picked arms the game's spawn tool: the next click on the game's map puts one down
	const footmen = () => page.evaluate(() => window.__v12.editor.world!.find({ type: 'footman' }).length)
	const had = await footmen()
	await cheats.locator('[data-spawn-type="footman"]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.played!.debugTools.spawnTool?.unitType)).toBe('footman')
	const box = (await page.locator('[data-played-here] canvas').first().boundingBox())!
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
	await expect.poll(footmen).toBe(had + 1)

	// Win: the others are out, and the game is over for the player's team
	await cheats.getByRole('button', { name: 'Win', exact: true }).click()
	await expect
		.poll(() =>
			page.evaluate(() => {
				const world = window.__v12.editor.world!
				return world.winner === world.player(window.__v12.editor.played!.state.playerId).team
			})
		)
		.toBe(true)

	// stopped: the panel goes with the game
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	await expect(rail(page, 'cheats')).toHaveCount(0)
	expect(errors).toEqual([])
})
