/**
 * The game's words in each of its languages (campaign plan LO2): the Languages panel lists melee's keys and names with
 * their source and a column for Hebrew; a word typed there is written into `languages/he.json`, saved, and said by a
 * game played here in Hebrew, at once as it changes. The table goes out as CSV and comes back in, its words in place.
 * The file is put back as it was
 */
import { expect, test } from './fixture'
import { openEditor, stateOf } from './editorPage'

type Anything = any

test('a Hebrew word typed in the Languages panel is kept in he.json and said in a game played here; the table out to CSV and back', async ({
	page
}) => {
	// (Play here's game starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(300_000)
	const { readFile, writeFile } = await import('node:fs/promises')
	const file = new URL('../src/games/melee/languages/he.json', import.meta.url)
	const before = await readFile(file, 'utf8')
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await openEditor(page)
		await page.evaluate(() => window.__v12.editor.dock!.open('languages'))
		await expect.poll(() => stateOf(page, 'languages')).not.toBe('closed')
		const panel = page.locator('[data-languages-panel]')
		await expect(panel.locator('[data-words-count="he"]')).toContainText('translated')
		await panel.getByPlaceholder('Find a key or words').fill('unit.peasant')
		const peasant = panel.locator('[data-word-row="unit.peasant"][data-word-table="names"]')
		await expect(peasant.locator('[data-word-source]')).toHaveText('Peasant')
		const field = peasant.locator('[data-word-cell="he"] input')
		await expect(field).toHaveValue('איכר')
		await expect(field).toHaveAttribute('dir', 'rtl')

		// typed: into he.json, with the hash of the source it is a translation of
		await field.fill('איכר חרוץ')
		await field.press('Tab')
		const written = () =>
			page.evaluate(async () => {
				const text = await window.__v12.editor.files.read('languages/he.json')
				return text ? (JSON.parse(text) as Anything) : undefined
			})
		await expect.poll(async () => (await written())?.names?.['unit.peasant']).toBe('איכר חרוץ')
		expect((await written()).sources.names['unit.peasant']).toMatch(/^[0-9a-f]{8}$/)
		// a step of the history
		await page.evaluate(() => window.__v12.editor.undo())
		await expect.poll(async () => (await written())?.names?.['unit.peasant']).toBe('איכר')
		await page.evaluate(() => window.__v12.editor.redo())
		await expect.poll(async () => (await written())?.names?.['unit.peasant']).toBe('איכר חרוץ')

		// saved into the game's folder
		await page.evaluate(() => window.__v12.editor.files.save())
		await expect.poll(async () => (JSON.parse(await readFile(file, 'utf8')) as Anything).names['unit.peasant']).toBe('איכר חרוץ')

		// a game played here, in Hebrew, says it; and a word changed while it plays, at once
		await page.evaluate(() => {
			const editor = window.__v12.editor
			editor.playRevealed = true
			editor.edit((map) => void map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 }))
		})
		await page.locator('[data-play-here]').click()
		await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 150_000 }).toBe('running')
		await page.evaluate(() => window.__v12.editor.played!.words.use('he'))
		const played = () =>
			page.evaluate(() => {
				const words = window.__v12.editor.played!.words
				return { language: words.language(), dir: words.dir(), peasant: words.name('unit', 'peasant'), hall: words.name('unit', 'townhall') }
			})
		await expect.poll(played).toEqual({ language: 'he', dir: 'rtl', peasant: 'איכר חרוץ', hall: 'בית העירייה' })
		await page.evaluate(() => window.__v12.editor.languages.set('he', 'unit.townhall', 'היכל העיר', 'names'))
		await expect.poll(async () => (await played()).hall).toBe('היכל העיר')
		await page.keyboard.press('Control+KeyP')
		await expect.poll(() => page.evaluate(() => window.__v12.editor.playState)).toBe('stopped')

		// out as CSV, from the panel's button: a column for Hebrew, quoted where the words need it
		await page.evaluate(() => window.__v12.editor.dock!.open('languages'))
		const downloading = page.waitForEvent('download')
		await panel.locator('[data-words-export]').click()
		const download = await downloading
		const csv = await readFile((await download.path())!, 'utf8')
		expect(csv.startsWith('﻿key,table,source,he\n')).toBe(true)
		expect(csv).toContain('unit.peasant,names,Peasant,איכר חרוץ\n')

		// back in, changed as a translator would: one step, the words in place
		const changed = csv
			.replace('unit.peasant,names,Peasant,איכר חרוץ', 'unit.peasant,names,Peasant,"איכר, ""חרוץ"" מאוד"')
			.replace(/\nqueueFull,messages,[^\n]*\n/, '\nqueueFull,messages,The queue is full,"התור\nמלא"\n')
		const choosing = page.waitForEvent('filechooser')
		await panel.locator('[data-words-import]').click()
		await (await choosing).setFiles({ name: 'melee.words.csv', mimeType: 'text/csv', buffer: Buffer.from(changed, 'utf8') })
		await expect.poll(async () => (await written())?.names?.['unit.peasant']).toBe('איכר, "חרוץ" מאוד')
		expect((await written()).messages.queueFull).toBe('התור\nמלא')
		await expect(field).toHaveValue('איכר, "חרוץ" מאוד')
		// and out again as it came in
		const again = await page.evaluate(() => window.__v12.editor.languages.exportCsv())
		expect(again).toContain('unit.peasant,names,Peasant,"איכר, ""חרוץ"" מאוד"\n')
		expect(errors).toEqual([])
	} finally {
		await writeFile(file, before)
	}
})
