/**
 * Versions of a map (EQ15): each save of a map file keeps a version of it in the browser, the Versions drawer lists
 * them, Diff says what changed since one in the words of `map diff --text`, and Restore takes one back as a change to
 * save, the file on disk not written until then; nothing goes wrong
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

test('each save keeps a version, Diff says what changed since one, Restore takes it back to save', async ({ page }) => {
	const { readFile, rm, writeFile } = await import('node:fs/promises')
	// the map saved here, put back as it was after
	const maps = ['helloworld.vgmap.json', 'helloworld.names.ts'].map((name) => new URL(`../src/games/melee/maps/${name}`, import.meta.url))
	const kept = await Promise.all(maps.map((map) => readFile(map, 'utf8')))
	const onDisk = () => readFile(maps[0]!, 'utf8').then((text) => (JSON.parse(text) as { objects: unknown[] }).objects.length)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await openEditor(page)
		// a map with a file: the editor's first map is a new one, which is not saved by Ctrl+S
		await page.evaluate(() => window.__v12.editor.mapFiles.openFile('helloworld'))
		await expect.poll(() => page.evaluate(() => window.__v12.editor.file)).toBe('helloworld')
		const count = await onDisk()
		const save = async () => expect(await page.evaluate(() => window.__v12.editor.save())).toBe(true)

		// saved as it is, then with a footman: two versions
		await save()
		expect(await onDisk()).toBe(count)
		const one = await page.evaluate(() => window.__v12.editor.map.players[0]!.id)
		await page.evaluate(
			(owner) => window.__v12.editor.edit((map: Anything) => map.objects.place('footman', owner, { x: 20, z: 20 }), 'A footman'),
			one
		)
		await save()
		await expect.poll(onDisk).toBe(count + 1)
		await expect.poll(() => page.evaluate(() => window.__v12.editor.versions.entries().length)).toBe(2)

		// the drawer, from the File menu
		await page.locator('[data-menu=file]').click()
		await page.getByRole('menuitem', { name: 'Versions of this map' }).click()
		const panel = page.locator('[data-versions-panel]')
		await expect(panel.locator('[data-version]')).toHaveCount(2)

		// the older's changes: the footman added since
		const older = panel.locator('[data-version]').nth(1)
		await older.getByRole('button', { name: 'Diff' }).click()
		await expect(older.locator('[data-version-diff]')).toContainText(/added object \d+ \(footman\) at \(20, 20\)/)
		// the newest's: none
		const newest = panel.locator('[data-version]').first()
		await newest.getByRole('button', { name: 'Diff' }).click()
		await expect(newest.locator('[data-version-diff]')).toHaveText('no change')

		// the older taken back: the footman gone from the map, a change to save, the file not written
		await older.getByRole('button', { name: 'Restore' }).click()
		await expect.poll(() => page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(count)
		expect(await page.evaluate(() => window.__v12.editor.file)).toBe('helloworld')
		expect(await page.evaluate(() => window.__v12.editor.mapFiles.dirty)).toBe(true)
		expect(await onDisk()).toBe(count + 1)
		// saved: a third version, the same as the first
		await save()
		await expect.poll(onDisk).toBe(count)
		await expect(panel.locator('[data-version]')).toHaveCount(3)
		expect(errors).toEqual([])
	} finally {
		await Promise.all(maps.map((map, index) => writeFile(map, kept[index]!)))
		await rm(new URL('../src/games/melee/maps/helloworld.files/', import.meta.url), { recursive: true, force: true })
	}
})
