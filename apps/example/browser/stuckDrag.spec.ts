/**
 * A drag whose release was never heard (let go of over a menu that opened, in another window, while the browser had
 * the mouse) does not go on moving the view with every move after: the next move, with no button held, ends it. In
 * the editor (looking around with the right button) and in a game (dragging the map with the middle button)
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** A move over the canvas with no button held, as the browser sends once a release was missed */
const moveWithNoButton = (page: Page, x: number, y: number) =>
	page.evaluate(
		([x, y]) => {
			// the scene's own: the editor's, or the game's
			const canvas: HTMLCanvasElement = window.__v12?.editor?.canvas ?? window.__v12?.game?.canvas ?? document.querySelector('canvas')!
			canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, buttons: 0, pointerId: 1, bubbles: true }))
		},
		[x, y]
	)

test('a drag of the editor’s view whose release was missed ends on the next move', async ({ page }) => {
	await openEditor(page)
	// below the middle, away from the card an empty map shows there
	const middle = await sceneAt(page)
	const at = { x: middle.x - 200, y: middle.y + 180 }
	const pose = () => page.evaluate(() => window.__v12.editor.camera.pose())
	await page.mouse.move(at.x, at.y)
	await page.mouse.down({ button: 'right' })
	await page.mouse.move(at.x + 80, at.y + 10, { steps: 5 })
	expect(await page.evaluate(() => window.__v12.editor.camera.flying)).toBe(true)
	// the release lost: the next moves come with no button held
	await moveWithNoButton(page, at.x + 120, at.y)
	expect(await page.evaluate(() => window.__v12.editor.camera.flying)).toBe(false)
	const before = await pose()
	await moveWithNoButton(page, at.x + 300, at.y + 100)
	expect(await pose()).toEqual(before)
	await page.mouse.up({ button: 'right' })
})

test('a drag of a game’s map whose release was missed ends on the next move', async ({ page }) => {
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	const box = (await page.locator('canvas').first().boundingBox())!
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	const focus = () => page.evaluate(() => ({ ...window.__v12.game.camera.focus }))
	await page.mouse.move(x, y)
	await page.mouse.down({ button: 'middle' })
	await page.mouse.move(x + 60, y, { steps: 4 })
	expect(await page.evaluate(() => window.__v12.game.camera.dragging)).toBe(true)
	await moveWithNoButton(page, x + 80, y)
	expect(await page.evaluate(() => window.__v12.game.camera.dragging)).toBe(false)
	const before = await focus()
	await moveWithNoButton(page, x + 300, y + 100)
	expect(await focus()).toEqual(before)
	await page.mouse.up({ button: 'middle' })
})
