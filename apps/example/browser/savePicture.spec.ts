/**
 * A picture on each save (campaign plan SV2): taken of the frame as the game is saved from the HUD, kept with the save
 * as a small JPEG, and shown in the saves window beside its name
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

type Anything = any

test('a save made from the HUD keeps a picture of the game, shown in the saves window', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	// a melee on a map of the editor's, the way a player saves one
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			map.players.setStart(one.id, { x: 30, z: 30 })
			map.players.setStart(two.id, { x: 96, z: 96 })
		})
	})
	await page.evaluate(() => window.__v12.editor.plays.play())
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 20, undefined, { timeout: 120_000 })
	await page.locator('[data-tip="Save this game, or load one saved before"]').click()
	const dialog = page.getByRole('dialog', { name: 'Saves' })
	await dialog.getByRole('button', { name: 'Save', exact: true }).click()
	// the one saved by hand (the autosave made as it opened has one too, of its first frame)
	await expect(dialog.locator('[data-save] [data-save-picture]')).toHaveCount(2)
	const picture = dialog.locator('[data-save]').filter({ hasText: 'Melee' }).locator('[data-save-picture]')
	await expect(picture).toBeVisible()
	const shown = await picture.evaluate((image: HTMLImageElement) => ({ src: image.src, width: image.naturalWidth, height: image.naturalHeight }))
	expect(shown.src.startsWith('data:image/jpeg;base64,')).toBe(true)
	expect(shown.width).toBe(320)
	expect(shown.height).toBeGreaterThan(100)
	// what it adds to a save: a few tens of KB (the plan's measure)
	const bytes = Math.round((shown.src.length * 3) / 4)
	console.log(`a save's picture: ${shown.width} × ${shown.height}, ${(bytes / 1024).toFixed(1)} KB`)
	expect(bytes).toBeLessThan(80 * 1024)
	// and the autosave's is of the game, not of a frame drawn before it (black, a kilobyte)
	const autosave = await dialog.locator('[data-save]').filter({ hasText: 'Autosave' }).locator('[data-save-picture]').getAttribute('src')
	expect(autosave!.length).toBeGreaterThan(4000)
	await dialog.screenshot({ path: 'test-results/save-picture.png' })
	expect(errors).toEqual([])
})
