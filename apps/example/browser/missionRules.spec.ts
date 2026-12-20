/**
 * Mission rules as data (MS1): a rule added in the Rules panel, "when a region has a unit in it, give an objective and
 * say a line", its action picked and its words typed in, kept in the map's data; Play here fires it as the game starts
 * with the hall standing in the region: the objective is in the quest log and the line on the screen
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

/** Picks an option of an open list: Ark's lists pick what the pointer is over, so over it first */
async function pick(page: Page, name: string) {
	const option = page.getByRole('option', { name, exact: true }).first()
	await option.hover()
	await option.click()
}

test('a rule added in the Rules panel gives an objective and says a line as the map is played here', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		// a town hall for the first player, in a region named for the rule to ask about; an objective a rule gives
		editor.edit((map) => {
			map.objects.place('townhall', editor.map.players[0].id, { x: 30, z: 30 })
			map.markers.addRegion({ kind: 'rect', x: 30, z: 30, width: 12, depth: 12 }, 'gate')
		})
		editor.objectives.add({ id: 'melee.gate', text: 'Hold the gate', at: 'rule' })
	})
	await rail(page, 'rules').click()
	await expect.poll(() => stateOf(page, 'rules')).toBe('open')
	const panel = page.locator('[data-rules-panel]')
	await expect(panel).toBeVisible()
	// melee runs a map's rules: no word of a game that does not
	await expect(panel.locator('[data-rules-not-run]')).toHaveCount(0)

	// a rule: about the map's region, once; its first action gives the objective by a rule
	await panel.locator('[data-add-rule]').click()
	const rule = panel.locator('[data-rule="0"]')
	await expect(rule).toBeVisible()
	await expect(rule.locator('[data-rule-words]')).toContainText('When a unit in gate')
	await rule.locator('[data-add-action]').click()
	await expect
		.poll(() => page.evaluate(() => window.__v12.editor.map.data.rules))
		.toEqual([{ id: 'rule.1', when: { region: { name: 'gate' } }, do: [{ objective: { id: 'melee.gate' } }], once: true }])
	// a second action, made a line said, its speaker and words typed in
	await rule.locator('[data-add-action]').click()
	const second = rule.locator('[data-rule-action="1"]')
	await second.getByRole('combobox', { name: 'Do' }).click()
	await pick(page, 'Say a line')
	const type = async (field: string, words: string) => {
		const box = second.getByRole('textbox', { name: field, exact: true })
		await box.fill(words)
		await box.press('Tab')
	}
	await type('Speaker', 'melee.commander')
	await type('Words', 'Hold the gate until the riders come')
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor.map.data.rules as { do: unknown[] }[])[0].do[1]))
		.toEqual({ say: { speaker: 'melee.commander', text: 'Hold the gate until the riders come' } })
	await expect(rule.locator('[data-rule-words]')).toContainText('give melee.gate, say Hold the gate until the riders come')
	// long enough on the screen for the game to be looked at
	await page.evaluate(() =>
		window.__v12.editor.rules.setAction(0, 1, { say: { speaker: 'melee.commander', text: 'Hold the gate until the riders come', seconds: 60 } })
	)
	// a step of the history each, undone and done again
	await page.evaluate(() => window.__v12.editor.undo())
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor.map.data.rules as { do: unknown[] }[])[0].do[1]))
		.toEqual({
			say: { speaker: 'melee.commander', text: 'Hold the gate until the riders come' }
		})
	await page.evaluate(() => window.__v12.editor.redo())

	// played here: the hall stands in the region, so the rule fires at the first check
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 120_000 }).toBe('running')
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const editor = window.__v12.editor
					return editor.world!.objectives.of(editor.played!.state.playerId).map((each) => `${each.id}:${each.status}`)
				}),
			{ timeout: 30_000 }
		)
		.toEqual(['melee.gate:open'])
	const played = page.locator('[data-played-here]')
	await expect(played.locator('section[aria-label="Objectives"]')).toContainText('Hold the gate', { timeout: 30_000 })
	await expect(played.locator('[data-dialog-words]')).toContainText('Hold the gate until the riders come', { timeout: 30_000 })

	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	expect(errors).toEqual([])
})
