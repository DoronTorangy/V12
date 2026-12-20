/**
 * The effects lane in the Cinematic panel's preview: the playhead put inside an effect's clip plays it (a scrub, ▶
 * from there), a pause holds it in the air and ▶ goes on with it, and one that lasts (`for`) is still playing at the
 * end of its clip though the effect itself is shorter
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

/** The test's effects playing in the editor's view (not the editor's own), and how many of them are held */
const effects = (page: Page) =>
	page.evaluate(() => {
		const list = (window.__v12.editor.drawing.renderer.kit.fx.list() as Anything[]).filter((each) => each.def.params?.test)
		return { playing: list.filter((each) => each.alive).length, held: list.filter((each) => each.alive && each.held).length }
	})
const api = (page: Page, code: string) => page.evaluate((code) => new Function('panel', code)(window.__v12.editor.panels.api('cinematic')!), code)

test('an effect seeked into plays, a pause holds it, and it plays for all of its clip', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	// the effects of the editor's view, once made (the drawing's own, kept to itself: `WorldFx`)
	await page.waitForFunction(() => !!(window.__v12.editor.drawing as Anything).fx, undefined, { timeout: 60_000 })
	await page.evaluate(async () => {
		const { editor } = window.__v12
		// a burst of half a second, for a clip of three: an effect defined in code, as a mod's
		;(editor.drawing as Anything).fx.fx.define('test.puff', {
			params: { test: true },
			parts: [{ particles: { bursts: [{ at: 0, count: 30 }], lifetime: 0.4 } }]
		})
		await editor.files.write('cinematics/fx.preview.json', {
			id: 'fx.preview',
			length: 6,
			lanes: [{ id: 'fx', kind: 'fx', items: [{ at: 1, for: 3, fx: 'test.puff', where: { x: 40, z: 40 } }] }],
			markers: []
		})
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('fx.preview')
	})
	await expect(page.locator('[data-lane-row="fx"]')).toBeVisible()
	// the playhead put inside the clip, paused: it plays, held
	await api(page, 'panel.preview.seek(2)')
	await expect.poll(() => effects(page)).toEqual({ playing: 1, held: 1 })
	// played from there: let go; it goes on past its own half second, played again, to the clip's end
	await api(page, 'panel.preview.play()')
	await expect.poll(() => effects(page).then((now) => now.held)).toBe(0)
	await page.waitForTimeout(1200)
	expect((await effects(page)).playing).toBe(1)
	// paused: held again
	await api(page, 'panel.preview.pause()')
	await expect.poll(() => effects(page)).toEqual({ playing: 1, held: 1 })
	// after the clip: nothing
	await api(page, 'panel.preview.seek(5)')
	await expect.poll(() => effects(page).then((now) => now.playing)).toBe(0)
	expect(errors).toEqual([])
})
