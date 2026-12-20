/**
 * Recovery drafts a map each (RV101): two tabs editing two maps keep a draft each, neither over the other's; an editor
 * opened after lists both in its banner, and one thrown away leaves the other
 */
import type { Page } from '@playwright/test'
import { expect, openForTests, test } from './fixture'
import { openEditor } from './editorPage'

/** A new map of that name in the tab, a footman on it, and its draft kept now (not in 20 s, as the editor does by itself) */
async function editAndKeep(page: Page, name: string): Promise<void> {
	await openEditor(page)
	await page.evaluate((named) => {
		const editor = window.__v12.editor
		const map = editor.newMap(32)
		map.name = named
		editor.open(map, undefined)
		editor.doc.objects.place('footman', 1, { x: 8, z: 8 })
		;(editor.mapFiles as unknown as { keepDraft(): void }).keepDraft()
	}, name)
	// (written to IndexedDB without being waited for)
	await page.waitForTimeout(500)
}

/** The drafts the browser keeps now (IndexedDB's `drafts`, in the app's database): what an editor opened next lists */
const draftsKept = (page: Page) =>
	page.evaluate(async () => {
		for (const { name } of await indexedDB.databases()) {
			if (!name) continue
			const database = await new Promise<IDBDatabase>((resolve, reject) => {
				const request = indexedDB.open(name)
				request.onsuccess = () => resolve(request.result)
				request.onerror = () => reject(request.error)
			})
			try {
				if (!database.objectStoreNames.contains('drafts')) continue
				const request = database.transaction('drafts', 'readonly').objectStore('drafts').count()
				return await new Promise<number>((resolve, reject) => {
					request.onsuccess = () => resolve(request.result)
					request.onerror = () => reject(request.error)
				})
			} finally {
				database.close()
			}
		}
		return 0
	})

test('two tabs on two maps keep a draft each, both listed after, thrown away one at a time', async ({ page, context }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	// (a page of the spec's own goes to its addresses for tests too: without `?test` it shows no editor to wait for). One
	// tab after the other: in headless Chromium on SwiftShader a second tab's WebGPU adapter does not come while another
	// tab holds a device, so the two do not edit at once here; each keeps its draft, neither over the other's
	const other = openForTests(await context.newPage())
	await editAndKeep(other, 'Alpha')
	await other.close()
	await editAndKeep(page, 'Beta')

	// that tab gone too, as after a crash: the editor opened again lists both
	await openEditor(page)
	const rows = page.locator('[data-drafts] [data-draft]')
	await expect(rows).toHaveCount(2)
	await expect(page.locator('[data-drafts]')).toContainText('There are drafts of 2 maps that were not saved')
	await expect(rows.filter({ hasText: 'Alpha' })).toHaveCount(1)
	await expect(rows.filter({ hasText: 'Beta' })).toHaveCount(1)

	await rows.filter({ hasText: 'Alpha' }).getByRole('button', { name: 'Throw it away' }).click()
	await expect(rows).toHaveCount(1)
	// forgotten in the browser before the page goes (the page left at once took the deletion with it, unwritten)
	await expect.poll(() => draftsKept(page)).toBe(1)
	await openEditor(page)
	await expect(page.locator('[data-drafts] [data-draft]')).toHaveCount(1)
	await expect(page.locator('[data-drafts]')).toContainText('Beta')

	// taken up: the map open is Beta's, and the banner gone
	await page.locator('[data-drafts]').getByRole('button', { name: 'Take it up' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.name)).toBe('Beta')
	await expect(page.locator('[data-drafts]')).toHaveCount(0)
	expect(errors).toEqual([])
})
