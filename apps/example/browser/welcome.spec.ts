/**
 * The first five minutes (S50): an empty map says where to begin; Help has a tour of the layout, offered once, and the
 * guide; a game gives a map to start from; every icon has a tooltip
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** What the page's editor has by name */
type Anything = any
declare const window: Window & { editor?: { map: { paths: { name: string }[]; objects: unknown[] } } }

test('an empty map says where to begin, and offers the tour once: taken, it is not offered again', async ({ page }) => {
	await openEditor(page)
	const hint = page.locator('[data-empty-map]')
	await expect(hint).toBeVisible()
	await hint.locator('[data-take-tour]').click()
	const tour = page.locator('[data-editor-tour]')
	await expect(tour).toContainText('The tools')
	// a step at a time, to the end
	for (let step = 0; step < 10; step++) {
		const next = tour.locator('[data-part=action-trigger]').last()
		const label = (await next.textContent())?.trim()
		await next.click()
		if (label === 'Done') break
	}
	await expect(tour).toBeHidden()
	await expect(hint.locator('[data-take-tour]')).toHaveCount(0)

	await openEditor(page)
	await expect(page.locator('[data-empty-map]')).toBeVisible()
	await expect(page.locator('[data-empty-map] [data-take-tour]')).toHaveCount(0)
	// and it is in Help, with the guide
	await page.locator('[data-menu=help]').click()
	await expect(page.getByRole('menuitem', { name: /^A tour of the editor/ })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: /^The guide/ })).toBeVisible()
	await page.keyboard.press('Escape')

	// something put down: the map is no longer empty
	await page.evaluate(() => {
		const editor = window.__v12?.editor as unknown as {
			edit(action: (map: { markers: { addPoint(at: { x: number; z: number }): unknown } }) => void): void
		}
		editor.edit((map) => void map.markers.addPoint({ x: 10, z: 10 }))
	})
	await expect(page.locator('[data-empty-map]')).toHaveCount(0)
})

test('the empty map’s card gives way to a cinematic that plays over it, and comes back when it is paused', async ({ page }) => {
	await openEditor(page)
	const hint = page.locator('[data-empty-map]')
	await expect(hint).toBeVisible()
	await page.evaluate(() => {
		const editor = window.__v12?.editor as unknown as { dock: { open(id: string): void }; panels: { api(id: string): { preview: Anything } } }
		editor.dock.open('cinematic')
		const { preview } = editor.panels.api('cinematic')
		const view = (x: number) => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })
		preview.show(
			{
				id: 'welcome.hint',
				markers: [],
				lanes: [
					{
						id: 'camera',
						kind: 'camera',
						items: [
							{ at: 0, value: view(0) },
							{ at: 8, value: view(40) }
						]
					}
				]
			},
			0
		)
		preview.play()
	})
	await expect(hint).toHaveCount(0)
	await page.evaluate(() =>
		(window.__v12?.editor as unknown as { panels: { api(id: string): { preview: Anything } } }).panels.api('cinematic').preview.pause()
	)
	await expect(hint).toBeVisible()
})

test('every icon of the editor has a tooltip', async ({ page }) => {
	await openEditor(page)
	const bare = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('[data-editor-shell] button, [data-tool-strip] button')]
			.filter((button) => button.querySelector('svg') && !button.textContent?.trim())
			.filter((button) => !button.dataset.tip && !button.closest('[data-tip]'))
			.map((button) => button.getAttribute('aria-label') ?? button.outerHTML.slice(0, 80))
	)
	expect(bare).toEqual([])
})
