/**
 * The edges that scroll the view: a game's, at the window's edges whatever is over them (the HUD's bars) and at the
 * view's own; an editor's, bordered by its bars and panels, not where the pointer crosses into it, nor over a panel or
 * a menu floating on it
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** Where the view looks after the pointer stood somewhere a while */
async function focusAfterHover(page: Page, at: { x: number; y: number }, focus: () => Promise<{ x: number; z: number }>) {
	const before = await focus()
	await page.mouse.move(at.x, at.y)
	await passed(page, { frames: 4 })
	const after = await focus()
	return Math.hypot(after.x - before.x, after.z - before.z)
}

test('the editor’s view does not scroll at its edges, where the pointer crosses into it from its bars and panels', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await openEditor(page)
	const focus = () => page.evaluate(() => ({ ...window.__v12.editor.camera.focus }))
	const box = (await page.locator('canvas').first().boundingBox())!
	// just inside each edge of the view, on the view itself: where the pointer comes in from the bars around it
	for (const at of [
		{ x: box.x + 3, y: box.y + box.height / 2 },
		{ x: box.x + box.width / 2, y: box.y + 3 },
		{ x: box.x + box.width - 3, y: box.y + box.height / 2 },
		{ x: box.x + box.width / 2, y: box.y + box.height - 3 }
	]) {
		expect(await focusAfterHover(page, at, focus)).toBe(0)
	}
})

test('a game scrolls at the window’s edges, over its HUD too', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const focus = () => page.evaluate(() => ({ ...window.__v12.game.camera.focus }))
	const size = page.viewportSize()!
	// the left edge of the window, and the bottom one, where the HUD's bar is
	expect(await focusAfterHover(page, { x: 1, y: size.height / 2 }, focus)).toBeGreaterThan(1)
	expect(await focusAfterHover(page, { x: size.width / 2, y: size.height - 1 }, focus)).toBeGreaterThan(1)
	// and not in the middle
	expect(await focusAfterHover(page, { x: size.width / 2, y: size.height / 2 }, focus)).toBe(0)
})
