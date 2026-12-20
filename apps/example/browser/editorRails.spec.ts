/**
 * The panels' icons are put in the order one likes: dragged among those of their rail, or to another rail at a place
 * among its icons (the panel opens on that side from then on); the order is kept with the layout
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

const order = (page: import('@playwright/test').Page, side: string) =>
	page.evaluate(
		(side) =>
			[...document.querySelectorAll(`${side === 'bottom' ? '[data-bottom-bar]' : `[data-rail=${side}]`} [data-rail-panel]`)].map(
				(icon) => (icon as HTMLElement).dataset.railPanel
			),
		side
	)

test("a panel's icon dragged among the others of its rail, and below another rail's icon", async ({ page }) => {
	await openEditor(page)
	// on its own rail: Effects dragged onto the top half of the Inspector goes before it
	const right = await order(page, 'right')
	expect(right.indexOf('fx')).toBeGreaterThan(right.indexOf('inspector'))
	const inspector = rail(page, 'inspector')
	const box = (await inspector.boundingBox())!
	await rail(page, 'fx').dragTo(inspector, { targetPosition: { x: box.width / 2, y: 2 } })
	await expect.poll(async () => (await order(page, 'right')).slice(0, 2)).toEqual(['fx', 'inspector'])

	// onto the right half of Console, on the bar along the bottom: after it, and on the bottom from then on
	const console = rail(page, 'console')
	const at = (await console.boundingBox())!
	await rail(page, 'fx').dragTo(console, { targetPosition: { x: at.width - 3, y: at.height / 2 } })
	await expect
		.poll(async () => {
			const bottom = await order(page, 'bottom')
			return bottom[bottom.indexOf('console') + 1]
		})
		.toBe('fx')
	expect(await page.evaluate(() => window.__v12.editor.dock!.sideOf('fx'))).toBe('bottom')
	expect(await order(page, 'right')).not.toContain('fx')

	// kept with the layout: the next time the editor opens, as it was left
	await page.reload()
	await page
		.getByRole('button', { name: /^Map editor(?!,)/ })
		.first()
		.click()
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 60_000 })
	await expect
		.poll(async () => {
			const bottom = await order(page, 'bottom')
			return bottom[bottom.indexOf('console') + 1]
		})
		.toBe('fx')
})
