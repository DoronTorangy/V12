/**
 * Storage in this browser (File › Storage in this browser): what the page keeps, every database, store and record with
 * its size, and taking a record away after a second click; maps kept in the browser go to IndexedDB, not localStorage
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('the storage window lists what is kept and takes a record away; a map kept in the browser is in IndexedDB', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// something to find: a database of the test's own, with a record
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				const request = indexedDB.open('storage-test', 1)
				request.onupgradeneeded = () => request.result.createObjectStore('things', { keyPath: 'id' })
				request.onsuccess = () => {
					const transaction = request.result.transaction('things', 'readwrite')
					transaction.objectStore('things').put({ id: 'big', data: 'x'.repeat(50_000) })
					transaction.oncomplete = () => (request.result.close(), resolve())
				}
			})
	)
	// a map kept in the browser: its body in IndexedDB, nothing of it left in localStorage but the list
	const kept = await page.evaluate(async () => {
		const { editor } = window.__v12
		await (editor.mapFiles as unknown as { keep(): Promise<void> | void }).keep()
		return Object.keys(localStorage).filter((key) => /:map:/.test(key)).length
	})
	expect(kept).toBe(0)

	await page.keyboard.press('Control+KeyK')
	await page.locator('[data-search-palette]').getByRole('combobox').fill('storage')
	await page.locator('[data-search-palette] [data-part=item]', { hasText: 'Storage in this browser' }).first().click()
	const dialog = page.locator('[data-storage-dialog]')
	const database = dialog.locator('[data-storage-database="storage-test"]')
	await expect(database).toBeVisible({ timeout: 20_000 })
	await expect(database).toContainText('kB')
	await database.locator('[data-storage-store="things"]').click()
	const record = database.locator('[data-storage-record]', { hasText: 'big' })
	await expect(record).toBeVisible()
	// a click arms it, a second takes it away
	await record.locator('[data-storage-delete]').click()
	await expect(record.locator('[data-storage-delete]')).toHaveText('Sure?')
	await record.locator('[data-storage-delete]').click()
	await expect(record).toHaveCount(0)
	expect(
		await page.evaluate(
			() =>
				new Promise<number>((resolve) => {
					const request = indexedDB.open('storage-test')
					request.onsuccess = () => {
						const count = request.result.transaction('things').objectStore('things').count()
						count.onsuccess = () => (request.result.close(), resolve(count.result))
					}
				})
		)
	).toBe(0)
	expect(errors).toEqual([])
})
