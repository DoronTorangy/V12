/**
 * Map templates (EQ12): File › Save as a template… keeps the map without what stands or is painted on it as
 * `templates/<name>.vgmap.json` in the game's folder; File › New lists it beside the sizes, and a new map made of it has
 * the players, the size and the markers, nothing on it, and no file yet
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a map saved as a template from the File menu, and a new map made of it from File › New', async ({ page }) => {
	const { readFile, rm, rmdir } = await import('node:fs/promises')
	const folder = new URL('../src/games/melee/templates/', import.meta.url)
	const file = new URL('spec-template.vgmap.json', folder)
	try {
		await openEditor(page)
		const before = await page.evaluate(() => {
			// a unit on the map, put down past the history
			const editor = window.__v12.editor
			editor.doc.objects.place(editor.registry.units.all().find((def) => def.kind === 'unit')!.id, editor.map.players[0].id, { x: 20, z: 20 })
			const { map } = editor
			return { players: map.players.length, width: map.width, regions: map.regions.length, objects: map.objects.length }
		})
		expect(before.objects).toBeGreaterThan(0)

		await page.locator('[data-menu=file]').click()
		await page.getByRole('menuitem', { name: /^Save as a template/ }).click()
		await page.locator('[data-template-name]').fill('spec-template')
		await page.locator('[data-template-save]').click()
		// in the game's folder, as a map with nothing on it
		await expect
			.poll(() =>
				readFile(file, 'utf8').then(
					() => true,
					() => false
				)
			)
			.toBe(true)
		const kept = JSON.parse(await readFile(file, 'utf8')) as { name: string; players: unknown[]; objects?: unknown[]; doodads?: unknown[] }
		expect(kept.name).toBe('spec-template')
		expect(kept.players).toHaveLength(before.players)
		expect(kept.objects ?? []).toEqual([])
		expect(kept.doodads ?? []).toEqual([])
		await expect.poll(() => page.evaluate(() => window.__v12.editor.templates.names())).toContain('spec-template')

		// File › New: beside the sizes, a new map made of it
		await page.locator('[data-menu=file]').click()
		await page.locator('[data-menu-entry=new]').hover()
		await page.getByRole('menuitem', { name: 'From the template spec-template' }).click()
		// the map has a change: asked first
		await page.getByRole('button', { name: 'Leave them' }).click()
		await expect.poll(() => page.evaluate(() => window.__v12.editor.map.name)).toBe('spec-template')
		const after = await page.evaluate(() => {
			const { map } = window.__v12.editor
			return { players: map.players.length, width: map.width, regions: map.regions.length, objects: map.objects.length }
		})
		expect(after).toEqual({ ...before, objects: 0 })
	} finally {
		await rm(file, { force: true })
		await rmdir(folder).catch(() => undefined)
	}
})
