/**
 * Set up as a unit has the type's levels of detail (master plan, after SE2): a choice of how the type is drawn by its
 * distance, beside how it is drawn far off. Looked at as the user sees it, at twice the pixels
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test.use({ deviceScaleFactor: 2, viewport: { width: 1400, height: 1000 } })

test('Set up as a unit says how the type is drawn by its distance', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.openAssets('models/forest/pine_1.glb'))
	const panel = page.locator('[data-assets-panel]')
	await panel.getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup).toBeVisible()
	await setup.locator('[data-setup-fold="far"]').locator('button').first().click()
	const levels = setup.locator('[data-setup-levels]')
	await levels.scrollIntoViewIfNeeded()
	await expect(levels).toBeVisible()
	await expect(levels).toContainText('By its distance')
	await expect(levels).toContainText('As the game and the map say')
	await setup.screenshot({ path: 'test-results/setup-levels.png' })
})
