/**
 * A replay of Play here (EQ11): a game played over the editor, its map edited while it played, is kept with the map
 * as it is stopped (`replays/<date>.json`), listed in Play › Replays, and opened there in the game's place with its
 * bar; stopped, the map is back
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

test('a game played here is kept as a replay of the map, listed in the Play menu and watched in the game’s place', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.playRevealed = true
		editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 }))
	})
	expect(await page.evaluate(() => window.__v12.editor.plays.replays())).toEqual([])

	// played, a footman placed on the map while it plays, and run on past the few seconds a replay is kept after
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 60_000 }).toBe('running')
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.edit((map) => void map.objects.place('footman', editor.map.players[0].id, { x: 34, z: 40 }))
	})
	await expect.poll(() => page.evaluate(() => window.__v12.editor.world!.find({ type: 'footman' }).length)).toBe(1)
	expect(await page.evaluate(() => window.__v12.editor.plays.playTo({ time: 15 }))).toBe(true)
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')

	// kept with the map, named by when it was played
	await expect.poll(() => page.evaluate(() => window.__v12.editor.plays.replays())).toHaveLength(1)
	const [name] = await page.evaluate(() => window.__v12.editor.plays.replays())
	expect(name).toMatch(/^\d{4}-\d\d-\d\d-\d{4}$/)
	expect(await page.evaluate((path) => path in window.__v12.editor.pack, `replays/${name}.json`)).toBe(true)

	// Play › Replays lists it; opened, it plays back in the game's place, with its bar, the footman in it
	await page.locator('[data-menu=play]').click()
	await page.getByRole('menuitem', { name: 'Replays' }).click()
	await page.getByRole('menuitem', { name }).click()
	await expect(page.locator('[data-played-here] [data-replay-bar]')).toBeVisible({ timeout: 60_000 })
	expect(await page.evaluate(() => window.__v12.editor.plays.watching)).toBe(name)
	await expect
		.poll(() => page.evaluate(() => [...(window.__v12.editor.played?.state.entities.values() ?? [])].some((entity) => entity.def.id === 'footman')), {
			timeout: 30_000
		})
		.toBe(true)

	// stopped: the map again, and nothing more kept of a replay watched
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	await expect(page.locator('[data-played-here]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.plays.replays())).toHaveLength(1)
	expect(await page.evaluate(() => window.__v12.editor.plays.watching)).toBeUndefined()
	expect(errors).toEqual([])
})
