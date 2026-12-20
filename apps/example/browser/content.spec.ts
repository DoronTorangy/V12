/**
 * The Content drawer (S29): pictures of what can be put down, made from the models and kept in the browser; found by
 * words, the favourites alone, what was used last first; dragged into the scene. And the tools' keys: a letter each,
 * [ and ] for the size of a brush
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { objects, openEditor, rail, sceneAt, stateOf } from './editorPage'

const tile = (page: Page, id: string) => page.locator(`[data-content-panel] [data-content-item="${id}"]`).first()
/** How many pictures the browser keeps */
const kept = (page: Page) =>
	page.evaluate(async () => {
		const found = (await indexedDB.databases()).find((database) => database.name?.includes('editor-pictures'))
		if (!found?.name) return 0
		const name = found.name
		return new Promise<number>((resolve) => {
			const open = indexedDB.open(name)
			open.onsuccess = () => {
				const count = open.result.transaction('pictures').objectStore('pictures').count()
				count.onsuccess = () => {
					resolve(count.result)
					open.result.close()
				}
			}
			open.onerror = () => resolve(0)
		})
	})

test('the drawer has pictures of the models, kept for the next time; found, made a favourite, used last first, dragged into the scene', async ({
	page
}) => {
	test.setTimeout(240_000)
	await openEditor(page)
	await rail(page, 'content').click()
	// the footman drawn from its model, and kept (a picture at a time, the first few of the drawer before it: slow in software)
	await expect(tile(page, 'type:footman').locator('img')).toHaveCount(1, { timeout: 120_000 })
	await expect.poll(() => kept(page)).toBeGreaterThan(0)

	// found as it is typed (its whole name: a part of it is near enough to the names of a few models too)
	await page.locator('[data-content-search]').fill('footman')
	await expect(page.locator('[data-content-panel] [data-content-item]')).toHaveCount(1)
	// a favourite, and the favourites alone
	await tile(page, 'type:footman').hover()
	await tile(page, 'type:footman').locator('[data-favourite]').click()
	await page.locator('[data-content-search]').fill('')
	await page.locator('[data-content-favourites]').click()
	await expect(page.locator('[data-content-panel] [data-content-item]')).toHaveCount(1)
	await page.locator('[data-content-favourites]').click()

	// dragged into the scene: put down where it is dropped, and first among what was used last
	const before = await objects(page)
	const at = await sceneAt(page)
	const from = (await tile(page, 'type:footman').boundingBox())!
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(at.x, at.y - 100, { steps: 8 })
	await page.mouse.move(at.x, at.y - 120, { steps: 4 })
	await page.mouse.up()
	await expect.poll(() => objects(page)).toBe(before + 1)
	if ((await stateOf(page, 'content')) === 'closed') await rail(page, 'content').click()
	await expect(page.locator('[data-content-recent] [data-content-item]').first()).toHaveAttribute('data-content-item', 'type:footman')

	// the next time: the picture is the one kept
	await openEditor(page)
	await rail(page, 'content').click()
	await expect(tile(page, 'type:footman').locator('img')).toHaveCount(1, { timeout: 10_000 })
})

test('each tool has a key on its icon: a family’s again for the next of it; [ and ] size a brush', async ({ page }) => {
	await openEditor(page)
	await expect(page.locator('[data-tool="family.height"]')).toHaveAttribute('data-tip-key', 'H')
	const at = await sceneAt(page)
	await page.mouse.move(at.x, at.y)
	await page.keyboard.press('KeyH')
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.tool.picked as { brush?: string }).brush)).toBe('raise')
	await page.keyboard.press('KeyH')
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.tool.picked as { brush?: string }).brush)).toBe('lower')
	const radius = await page.evaluate(() => window.__v12.editor.tool.brush.radius)
	await page.keyboard.press('BracketRight')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.brush.radius)).toBe(radius + 1)
	await page.keyboard.press('BracketLeft')
	await page.keyboard.press('BracketLeft')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.brush.radius)).toBe(radius - 1)
	await page.keyboard.press('KeyM')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('measure')
})

test('a right click on the drawer has what else there is to do: a favourite, a file’s path copied', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'])
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await rail(page, 'content').click()
	const menu = page.locator('[role=menu]:visible')
	const line = (name: string) => menu.getByRole('menuitem', { name })

	// a unit type: put down, made a favourite
	await page.locator('[data-content-search]').fill('footm')
	await tile(page, 'type:footman').click({ button: 'right' })
	await expect(line('Put it down')).toBeVisible()
	await line('Make it a favourite').click()
	await expect(tile(page, 'type:footman').locator('[data-favourite]')).toHaveAttribute('aria-pressed', 'true')

	// a model of the shared art: its path, copied
	await page.locator('[data-content-search]').fill('barracks_2')
	const file = tile(page, 'file:models/rts/barracks_2.glb')
	await file.click({ button: 'right' })
	await line('Copy its path').click()
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('models/rts/barracks_2.glb')

	expect(errors).toEqual([])
})
