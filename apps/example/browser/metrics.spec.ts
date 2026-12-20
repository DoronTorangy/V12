/**
 * The editor's Metrics panel: how its frame is spent, what is drawn and what memory is used, as a game's stats window
 * says it, measured while the panel is open
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

test('the Metrics panel measures the editor’s frame while it is open', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.perf.enabled)).toBe(false)
	await rail(page, 'metrics').click()
	const panel = page.locator('[data-metrics-panel]')
	await expect(panel).toContainText('FPS')
	await expect(panel).toContainText('editor')
	await expect(panel).toContainText('Draw calls')
	// each phase of the editor's frame, and the parts of its world (PF7)
	await expect(panel.locator('[data-perf-phases]')).toContainText('Phases, per frame')
	await expect(panel.locator('[data-perf-phases]')).toContainText('world')
	await expect(panel.locator('[data-perf-phases]')).toContainText('fog')
	await expect(panel.locator('[data-perf-phases]')).toContainText('Hitches')
	// (the frame's one budget, PF6, is not measured by the lite editor's metrics yet: `LitePerf.budget` is given none.
	// The game's is, `phaseTimes.spec.ts`)
	await expect(panel).toContainText('Objects on the map')
	// nothing on the map moves, and nothing kept to copy does either: the models the library loads play no clip
	await expect(panel).toContainText('Clips playing0 (0 animations)')
	// a game's simulation is not the editor's
	await expect(panel).not.toContainText('simulation')
	// numbers, not nothing: it draws, and does some of its own work each frame
	await expect.poll(() => panel.locator('dd').first().textContent()).not.toBe('0')
	expect(await page.evaluate(() => window.__v12.editor.perf.enabled)).toBe(true)
	// pinned into the layout (it opens over the scene), and unpinned: it goes on measuring
	for (const pinned of [true, false]) {
		await page.evaluate((pin) => window.__v12.editor.dock!.pin('metrics', pin), pinned)
		await page.evaluate(() => window.__v12.editor.dock!.open('metrics'))
		// (the one it was a moment longer, going)
		await expect(panel).toHaveCount(1)
		await expect(panel).toContainText('FPS')
		expect(await page.evaluate(() => window.__v12.editor.perf.enabled)).toBe(true)
	}
	// closed, it measures no more
	await page.evaluate(() => window.__v12.editor.dock!.close('metrics'))
	await expect(panel).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.perf.enabled)).toBe(false)
	expect(errors).toEqual([])
})
