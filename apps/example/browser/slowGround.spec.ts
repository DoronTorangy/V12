/**
 * Slow ground in the editor (master plan FI5): the overlay of what slows is on View and on its key, and comes and goes
 * with nothing wrong; the tiles say their speed where the rules give one
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('the slow-ground overlay is toggled from its key and in code, and the tiles know their speed', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.overlays.has('slow'))).toBe(false)
	await page.keyboard.press('Shift+KeyK')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.overlays.has('slow'))).toBe(true)
	// the ground drawn with it on: a frame or two, then off again as the View menu's line does it
	await passed(page, { frames: 3 })
	await page.evaluate(() => window.__v12.editor.toggleOverlay('slow', false))
	await expect.poll(() => page.evaluate(() => window.__v12.editor.overlays.has('slow'))).toBe(false)
	// melee's tiles say no speed of their own: the engine's tiles walk at one
	const speeds = await page.evaluate(() => window.__v12.editor.tiles.map((tile: Anything) => tile.speed))
	expect(speeds.every((speed: unknown) => speed === undefined)).toBe(true)
	expect(errors).toEqual([])
})
