/**
 * The test points of Play here (EQ2): the game played here saved as it stands into the map's files (Ctrl+Shift+S over
 * the game), written beside the map in the project (`<map>.files/tests/<name>.save.json`); played from again, at the
 * moment it was saved; and Play to a time, run there at full speed and paused. The map and its files are taken away
 * after
 */
import { readFile, rm } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

const MAPS = new URL('../src/games/melee/maps/', import.meta.url)
const STEM = 'test-points-spec'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)
const seconds = (page: Page) => page.evaluate(() => (window.__v12.editor.world ? window.__v12.editor.world.tick * window.__v12.editor.world.dt : -1))

test.afterEach(async () => {
	for (const file of [`${STEM}.vgmap.json`, `${STEM}.names.ts`, `${STEM}.files`]) await rm(new URL(file, MAPS), { recursive: true, force: true })
})

test('a test point saved from Play here is played from again, and Play to runs to a time', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const map = editor.newMap(64)
		map.name = 'Test points spec'
		editor.open(map, undefined)
		// a town hall for the first player: a map that can be played
		editor.edit((edited) => void edited.objects.place('townhall', editor.map.players[0].id, { x: 30, z: 30 }))
	})

	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 60_000 }).toBe('running')
	await expect.poll(() => seconds(page), { timeout: 30_000 }).toBeGreaterThan(1)
	// paused, so that the moment saved is the moment looked at
	await page.evaluate(() => window.__v12.editor.plays.pausePlay(true))
	const savedAt = await page.evaluate(() => window.__v12.editor.world!.tick)

	// the Cheats panel's Test points, folded until opened
	await rail(page, 'cheats').click()
	await expect.poll(() => stateOf(page, 'cheats')).toBe('open')
	await page.locator('[data-fold="Test points"] button').first().click()

	// Ctrl+Shift+S over the game: a test point, named by its moment, into the map's files and the project at once
	await page.keyboard.press('ControlOrMeta+Shift+KeyS')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.plays.testPoints())).toHaveLength(1)
	const [name] = await page.evaluate(() => window.__v12.editor.plays.testPoints())
	expect(name).toMatch(/^0m\d\ds$/)
	const file = new URL(`${STEM}.files/tests/${name}.save.json`, MAPS)
	await expect
		.poll(() =>
			readFile(file, 'utf8').then(
				(text) => (JSON.parse(text) as { tick: number }).tick,
				() => -1
			)
		)
		.toBe(savedAt)
	await expect(page.locator(`[data-test-point="${name}"]`)).toBeVisible()

	// Play to a time: run there at full speed, then paused at it
	const field = page.getByLabel('Seconds into the game')
	await field.fill('40')
	await field.press('Enter')
	await page.locator('[data-play-to]').click()
	await expect.poll(() => seconds(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(40)
	await expect.poll(() => state(page)).toBe('paused')
	expect(await seconds(page)).toBeLessThan(40.1)

	// played from the test point: another game, started again at the moment it was saved
	await page.evaluate(() => ((window as unknown as { before: unknown }).before = window.__v12.editor.played))
	await page.locator(`[data-play-from="${name}"]`).click()
	const again = () =>
		page.evaluate(() => {
			const { editor } = window.__v12
			return editor.played && editor.played !== (window as unknown as { before: unknown }).before ? (editor.world?.tick ?? -1) : -1
		})
	await expect.poll(again, { timeout: 60_000 }).toBeGreaterThanOrEqual(savedAt)
	expect(await seconds(page)).toBeLessThan(40)

	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	expect(errors).toEqual([])
})
