/**
 * Objectives as data on the map (EQ3): one added in the Objectives panel, its words and more about it typed in, seen in
 * the panel's quest log as the HUD draws it, kept in the map's data; Play here gives it at the start, in the game's
 * quest log
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

test('an objective added in the Objectives panel is in its quest log, and in the game’s as the map is played here', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		// a town hall for the first player: a map that can be played
		editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 30, z: 30 }))
	})
	await rail(page, 'objectives').click()
	await expect.poll(() => stateOf(page, 'objectives')).toBe('open')
	const panel = page.locator('[data-objectives-panel]')
	await expect(panel).toBeVisible()
	// melee gives a map's objectives: no word of a game that does not
	await expect(panel.locator('[data-objectives-not-given]')).toHaveCount(0)

	await panel.locator('[data-add-objective]').click()
	const objective = panel.locator('[data-objective="0"]')
	await expect(objective).toBeVisible()
	const type = async (field: string, words: string) => {
		const box = objective.getByRole('textbox', { name: field, exact: true })
		await box.fill(words)
		await box.press('Tab')
	}
	await type('Id', 'melee.raze')
	await type('Words', 'Burn the camp')
	await type('More about it', 'Its tents, and the tower over them')
	await expect
		.poll(() => page.evaluate(() => window.__v12.editor.map.data.objectives))
		.toEqual([{ id: 'melee.raze', text: 'Burn the camp', detail: 'Its tents, and the tower over them', at: 'start' }])

	// the quest log as the HUD draws it, more about it at a click
	const preview = panel.locator('[data-objectives-preview]')
	await expect(preview).toContainText('Burn the camp')
	await preview.locator('[data-objective-open="melee.raze"]').click()
	await expect(preview.locator('[data-objective-detail]')).toHaveText('Its tents, and the tower over them')
	// a step of the history each, undone and done again
	await page.evaluate(() => window.__v12.editor.undo())
	await expect(preview.locator('[data-objective-open]')).toHaveCount(0)
	await page.evaluate(() => window.__v12.editor.redo())
	await expect(preview.locator('[data-objective-open="melee.raze"]')).toBeVisible()

	// played here: given at the start, in the game's quest log
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 120_000 }).toBe('running')
	await expect
		.poll(() =>
			page.evaluate(() => {
				const editor = window.__v12.editor
				return editor.world!.objectives.of(editor.played!.state.playerId).map((each) => `${each.id}:${each.status}`)
			})
		)
		.toEqual(['melee.raze:open'])
	const log = page.locator('[data-played-here] section[aria-label="Objectives"]')
	await expect(log).toContainText('Burn the camp', { timeout: 30_000 })

	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	expect(errors).toEqual([])
})
