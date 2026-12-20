/**
 * An extension of the editor (editor-panels F1): added in code, its tool is on the strip with its key, its panel on
 * its rail, its menu on the bar and its layout in Window; taken away with one call, all of it goes
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { takeAway: () => void; seen: string[] }

test('an extension comes and goes as one, its tool, keys, panel, menu and layout with it', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const seen: string[] = []
		window.seen = seen
		window.takeAway = window.__v12.editor.extensions.add({
			id: 'test.waves',
			tools: [
				{
					id: 'test.spawn',
					name: 'Spawn',
					key: 'KeyJ',
					make: () => ({ cursor: 'target', pointerDown: () => void seen.push('down'), dispose: () => void seen.push('tool gone') })
				}
			],
			panels: [{ id: 'test.waves', name: 'Waves', side: 'right', mount: (element: HTMLElement) => void (element.textContent = 'the waves') }],
			menus: [
				{
					id: 'test',
					label: 'Waves',
					items: [{ id: 'test.open', label: 'Open the waves', run: (editor: Anything) => editor.panels.open('test.waves') }]
				}
			],
			layouts: [{ id: 'test.waves', name: 'Waves layout', docked: ['test.waves'] }],
			setup(editor: Anything) {
				seen.push('setup')
				return editor.bus.on('tool', () => seen.push('tool picked'))
			}
		})
	})

	// its tool on the strip, picked by its key
	const tool = page.locator('[data-tool-strip] [aria-label="Spawn"]')
	await expect(tool).toBeVisible()
	await page.locator('canvas').first().hover()
	await page.keyboard.press('KeyJ')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.picked)).toEqual({ kind: 'custom', id: 'test.spawn' })
	// its panel on its rail, its menu on the bar, its layout in the list
	await rail(page, 'test.waves').click()
	await expect(page.locator('[data-panel-root="test.waves"]')).toHaveText('the waves')
	await expect(page.locator('[data-menu-bar] [data-menu="test"]')).toHaveText('Waves')
	expect(await page.evaluate(() => window.__v12.editor.dock!.layouts.list().some((layout: Anything) => layout.id === 'test.waves'))).toBe(true)

	await page.evaluate(() => window.takeAway())
	await expect(tool).toHaveCount(0)
	await expect(rail(page, 'test.waves')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('select')
	expect(await page.evaluate(() => window.__v12.editor.keys.def('tool.custom.test.spawn'))).toBeUndefined()
	await expect(page.locator('[data-menu-bar] [data-menu="test"]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.dock!.layouts.list().some((layout: Anything) => layout.id === 'test.waves'))).toBe(false)
	// (the editor's own is all there is again)
	expect(await page.evaluate(() => window.__v12.editor.extensions.list().map((each: Anything) => each.id))).toEqual(['editor'])
	// set up, the tool picked, then the listener gone with it before the tool was taken apart
	const seen = await page.evaluate(() => window.seen)
	expect(seen.slice(0, 2)).toEqual(['setup', 'tool picked'])
	expect(seen.at(-1)).toBe('tool gone')
	expect(seen.filter((each) => each === 'tool picked')).toHaveLength(1)
	expect(errors).toEqual([])
})
