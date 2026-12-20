/**
 * Hot reload of an extension of the editor (editor-panels F2): a module that defines one, saved while the editor is
 * open, runs again and its new version is put in the place of the old, with nothing written for it. The panel stays
 * open where it was, its state and the shared values as they were, and it shows what was saved
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixture'
import { openEditor, stateOf } from './editorPage'

/** What the page holds, as these tests ask it: anything it has by name */
type Anything = any

declare const window: Window & { reloaded?: boolean }

/** Where the module is written, under the dev server's root, out of git (not the test results': the dev server does not watch those) */
const folder = fileURLToPath(new URL('./hot.tmp/', import.meta.url))
const file = `${folder}hotPanel.ts`

/** The module a game developer writes: an extension with a panel, which says what version it is and what it keeps */
const module = (version: string) => `import { defineEditorExtension } from '@v12-engine/editor'

export const hot = defineEditorExtension({
	id: 'test.hot',
	panels: [
		{
			id: 'test.hot',
			name: 'Hot',
			side: 'left',
			mount(element, editor, panel) {
				const picked = panel.state('picked', 0)
				const shared = editor.shared('test.hot.count', 0)
				element.dataset.hot = '${version}'
				element.textContent = '${version}: ' + picked.get() + ' ' + shared.get()
			}
		}
	]
})
`

test.afterAll(() => rm(folder, { recursive: true, force: true }))

test('an extension saved while the editor is open: its new version in place, the panel open, its state kept', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await mkdir(folder, { recursive: true })
	await writeFile(file, module('one'))
	await openEditor(page)
	await page.evaluate(async () => {
		const path = '/browser/hot.tmp/hotPanel.ts'
		const { hot } = await import(/* @vite-ignore */ path)
		const { editor } = window.__v12
		editor.extensions.add(hot)
		editor.panels.open('test.hot')
		// a page loaded again would not have this
		window.reloaded = false
	})
	const panel = page.locator('[data-panel-root="test.hot"] [data-hot]')
	await expect(panel).toHaveText('one: 0 0')
	// kept: a state of the panel's, a shared value
	await page.evaluate(() => {
		const handle = window.__v12.editor.panels.handle('test.hot')
		handle!.state('picked', 0).set(3)
		window.__v12.editor.shared('test.hot.count', 0).set(7)
	})
	const before = await page.evaluate(() => (window.__v12.editor.dock!.layout() as Anything).dock)

	await writeFile(file, module('two'))
	await expect(panel).toHaveText('two: 3 7')
	expect(await stateOf(page, 'test.hot')).toBe('open')
	expect(await page.evaluate(() => window.reloaded)).toBe(false)
	expect(await page.evaluate(() => window.__v12.editor.extensions.get('test.hot')!.panels![0]!.mount!.toString())).toMatch(/['"]two['"]/)
	// the layout as it was: the panel where it was, nothing else moved
	expect(await page.evaluate(() => (window.__v12.editor.dock!.layout() as Anything).dock)).toEqual(before)
	expect(errors).toEqual([])
})
