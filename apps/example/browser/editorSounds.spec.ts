/**
 * Sound definitions as data (EQ9): the Sounds panel lists the sounds there are, one picked has its volume turned down by
 * its slider, written into the game's sounds.json and laid over the view at once, kept there by Ctrl+S; Play plays it
 * as it is set, Space too, and nothing goes wrong
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('a sound’s volume set in the Sounds panel is kept in sounds.json, and Play plays it as it is set', async ({ page }) => {
	const { readFile, rm } = await import('node:fs/promises')
	const file = new URL('../src/games/melee/sounds.json', import.meta.url)
	const before = await readFile(file, 'utf8').catch(() => undefined)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await openEditor(page)
		await rail(page, 'sounds').click()
		await expect.poll(() => stateOf(page, 'sounds')).toBe('open')
		const panel = page.locator('[data-sounds-panel]')
		// the shared sounds, by name, found by the panel's search
		await expect(panel.locator('[data-sound="intro-horn"]')).toBeVisible()
		await panel.getByPlaceholder('Find a sound').fill('horn')
		await expect(panel.locator('[data-sound]')).toHaveCount(1)
		await panel.locator('[data-sound="intro-horn"]').click()
		const def = panel.locator('[data-sound-def="intro-horn"]')
		await expect(def).toBeVisible()

		// quieter by its slider: into sounds.json, and over the view's sounds as a game played here hears them
		await def.locator('[role=slider]').first().focus()
		await page.keyboard.press('ArrowLeft')
		await page.keyboard.press('ArrowLeft')
		const written = () =>
			page.evaluate(async () => {
				const text = await window.__v12.editor.files.read('sounds.json')
				return text ? (JSON.parse(text) as Record<string, { volume?: number }>)['intro-horn']?.volume : undefined
			})
		await expect.poll(written).toBeLessThan(1)
		const volume = (await written())!
		expect(await page.evaluate(() => window.__v12.editor.sounds.def('intro-horn').volume)).toBe(volume)
		await expect(panel.locator('[data-sound="intro-horn"] [data-tip="Said in sounds.json"]')).toBeVisible()

		// played as it is set: from its button and by Space, nothing said against it, nothing thrown
		await def.locator('[data-sound-play-def]').click()
		await def.locator('[data-sound-play-def]').focus()
		await page.keyboard.press('Space')
		await expect(def.getByText('has no file to play')).toHaveCount(0)
		expect(await page.evaluate(() => window.__v12.editor.sounds.play('intro-horn'))).toBe(true)

		// a step of the history: undone, it is as it was
		await page.evaluate(() => window.__v12.editor.undo())
		await expect.poll(written).not.toBe(volume)
		await page.evaluate(() => window.__v12.editor.redo())
		await expect.poll(written).toBe(volume)

		// saved with the map: in the game's folder
		await page.locator('canvas').first().hover()
		await page.keyboard.press('Control+KeyS')
		await expect
			.poll(() =>
				readFile(file, 'utf8').then(
					(text) => (JSON.parse(text) as Record<string, { volume?: number }>)['intro-horn']?.volume,
					() => undefined
				)
			)
			.toBe(volume)
		expect(errors).toEqual([])
	} finally {
		if (before === undefined) await rm(file, { force: true })
		else await import('node:fs/promises').then(({ writeFile }) => writeFile(file, before))
	}
})
