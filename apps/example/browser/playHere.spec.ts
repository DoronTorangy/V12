/**
 * Play here with play, pause, step and stop (S30): the map played in the place of the scene, the editor's bar and
 * panels around it; pause holds it, step moves it a tick, stop brings back the map as it was. The Hierarchy and the
 * Inspector look at the running world while it plays, and are the map's again after
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

const tick = (page: Page) => page.evaluate(() => window.__v12.editor.played!.session.world.tick)
const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

test('the map is played in the scene’s place, paused, stepped a tick at a time and stopped, with the bar and the panels around it', async ({
	page
}) => {
	await openEditor(page)
	// a town hall for the first player: a map that can be played
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.playRevealed = true
		editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 }))
	})
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 60_000 }).toBe('running')
	// in the scene's place: the bar is still there, with pause and step
	await expect(page.locator('[data-editor-dock] [data-played-here]')).toHaveCount(1)
	await expect(page.locator('[data-pause-play]')).toBeVisible()

	// the Hierarchy and the Inspector are the running world's
	await rail(page, 'hierarchy').click()
	await expect(page.locator('[data-played-hierarchy]')).toContainText('Town Hall')
	await page.locator('[data-played-hierarchy]').getByText('#1').click()
	await expect.poll(() => stateOf(page, 'inspector')).not.toBe('closed')
	await expect(page.locator('[data-played-inspector]')).toContainText('2250')

	// paused, it goes no further; a step is one tick
	await page.locator('[data-pause-play]').click()
	await expect.poll(() => state(page)).toBe('paused')
	const held = await tick(page)
	await passed(page, { frames: 3 })
	expect(await tick(page)).toBe(held)
	await page.locator('[data-step-play]').click()
	await expect.poll(() => tick(page)).toBe(held + 1)
	// the keys: Ctrl+Alt+P a step, Ctrl+Shift+P on again
	await page.keyboard.press('Control+Alt+KeyP')
	await expect.poll(() => tick(page)).toBe(held + 2)
	await page.keyboard.press('Control+Shift+KeyP')
	await expect.poll(() => state(page)).toBe('running')
	await expect.poll(() => tick(page)).toBeGreaterThan(held + 2)

	// stop: the map as it was, and the panels are the map's again
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	await expect(page.locator('[data-played-here]')).toHaveCount(0)
	await expect(page.locator('[data-played-hierarchy]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(1)
})
