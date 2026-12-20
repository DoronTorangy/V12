/**
 * A cinematic playing in the Cinematic panel's preview plays on when the panel closes, as one in the game runs on: to
 * its end, its dialog box over the view, and then nothing of it is left (no box, the picture and the camera the
 * editor's). Resizing the window meanwhile makes the browser report no resize loop
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any
declare const window: Window & { released?: Anything; loops?: number }

test('closed while it plays, the preview plays on to its end and leaves nothing', async ({ page }) => {
	test.setTimeout(180_000)
	await page.addInitScript(() =>
		window.addEventListener('error', (event) => {
			if (event.message.startsWith('ResizeObserver loop')) window.loops = (window.loops ?? 0) + 1
		})
	)
	await openEditor(page)
	await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.files.write('cinematics/close.json', {
			id: 'close',
			length: 3,
			lanes: [
				{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 3, letterbox: 2.39, in: 0, out: 0 }] },
				{ id: 'dialog', kind: 'dialog', items: [{ at: 0, for: 3, speaker: 'hero', text: 'Still here.' }] }
			],
			markers: []
		})
		await editor.panels.api('cinematic')!.open('close')
		await new Promise((done) => {
			const look = () => (document.querySelector('[data-lane-row]') ? done(null) : setTimeout(look, 100))
			look()
		})
		window.released = editor.panels.api('cinematic')!.preview
		editor.panels.api('cinematic')!.run('play', true)
	})
	await expect.poll(() => page.evaluate(() => window.released.time), { timeout: 30_000 }).toBeGreaterThan(0.2)
	for (const [width, height] of [
		[1200, 700],
		[1280, 720]
	]) {
		await page.setViewportSize({ width, height })
		await passed(page, { frames: 2 })
	}
	const before = await page.evaluate(() => window.released.time)
	await page.evaluate(() => window.__v12.editor.dock!.close('cinematic'))
	// on, with its line over the view
	await expect.poll(() => page.evaluate(() => window.released.time), { timeout: 30_000 }).toBeGreaterThan(before + 0.3)
	await expect(page.locator('[data-cinematic-preview-hud]')).toHaveCount(1)
	await expect(page.getByText('Still here.')).toBeVisible()
	// at its end: nothing of it left
	await expect.poll(() => page.evaluate(() => window.released.running()), { timeout: 60_000 }).toBe(false)
	await expect(page.locator('[data-cinematic-preview-hud]')).toHaveCount(0)
	expect(
		await page.evaluate(() => ({
			cinematic: window.__v12.editor.drawing.picture?.cinematic ?? null,
			held: window.__v12.editor.camera.held
		}))
	).toEqual({ cinematic: null, held: false })
	expect(await page.evaluate(() => window.loops ?? 0)).toBe(0)
})
