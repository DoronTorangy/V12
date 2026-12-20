/**
 * The editor's status bar (RV104): beside the cell under the pointer and what is on the map, how fast the scene is
 * drawn and what draws it
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('the status bar says the frames a second and the renderer', async ({ page }) => {
	await openEditor(page)
	const drawn = page.locator('[data-status-drawn]')
	await expect(drawn).toHaveText(/^\d+ fps · Web(GPU|GL \d)$/)
	// the frames a second are the scene's: more than none once it draws
	await expect.poll(async () => Number((await drawn.textContent())!.split(' ')[0]), { timeout: 10_000 }).toBeGreaterThan(0)
})
