/**
 * The ground's textures, in an array of them: handed to WebGL whole, which makes the smaller sizes itself. Each size
 * was handed too, and WebGL took each for the whole and refused it, a warning each time (features-plan A3)
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('the ground’s textures are handed over with no warning, as the editor opens and as a ground is added', async ({ page }) => {
	const warnings: string[] = []
	page.on('console', (message) => message.text().includes('texImage3D') && warnings.push(message.text()))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.edit((map: Anything) => map.look.addTile({ name: 'Marble', color: [0.9, 0.9, 0.9] })))
	// as far out as the view goes: the ground there is drawn from its smallest sizes
	await page.evaluate(() => window.__v12.editor.camera.setPose({ ...window.__v12.editor.camera.focus, distance: 110, yaw: 0, pitch: 0.5 }))
	await passed(page, { frames: 7 })
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-far.png' })
	expect(warnings).toEqual([])
})
