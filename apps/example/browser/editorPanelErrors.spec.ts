/**
 * A broken panel never breaks the editor (editor-panels F3): a panel that throws as it is mounted, as its component
 * is made, in a frame hook, in a listener of the bus or in a handler of its own shows what went wrong with Reload,
 * the Console has it with the panel's id, and the editor goes on editing, drawing and undoing
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { tries: Record<string, number> }

test('a panel that throws anywhere shows it, with Reload, and the editor goes on', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const tries: Record<string, number> = { mount: 0, component: 0 }
		window.tries = tries
		const fail = (words: string) => {
			throw new Error(words)
		}
		editor.panels.add({ id: 'test.mount', name: 'Mount', side: 'right', mount: () => (tries.mount++, fail('the mount fell over')) })
		editor.panels.add({
			id: 'test.component',
			name: 'Component',
			side: 'right',
			component: () => (tries.component++, fail('the component fell over'))
		})
		editor.panels.add({
			id: 'test.later',
			name: 'Later',
			side: 'left',
			mount(element: HTMLElement, _editor: Anything, panel: Anything) {
				const button = Object.assign(document.createElement('button'), { textContent: 'Break' })
				button.dataset.testBreak = ''
				button.addEventListener('click', () => fail('the click fell over'))
				element.append(button, Object.assign(document.createElement('p'), { textContent: 'still here' }))
				panel.on('map.changed', () => fail('the listener fell over'))
				panel.frame(() => fail('the frame fell over'))
			}
		})
	})
	// the frames the renderer under the editor drew
	const frame = () => page.evaluate(() => (window.__v12.editor.drawing as Anything).lite.renderer.stats().frames as number)
	const said = (panel: string) =>
		page.evaluate(
			(id) => window.__v12.editor.logs.entries().filter((entry: Anything) => entry.level === 'error' && entry.fields?.panel === id).length,
			panel
		)

	// as it is mounted: the error in its place, with Reload, which tries it again
	await rail(page, 'test.mount').click()
	const mount = page.locator('[data-panel-root="test.mount"] [data-panel-error]')
	await expect(mount).toContainText('the mount fell over')
	await expect(mount).toContainText('in its mount')
	expect(await said('test.mount')).toBe(1)
	await mount.getByRole('button', { name: 'Reload' }).click()
	await expect.poll(() => page.evaluate(() => window.tries.mount)).toBe(2)
	await expect(mount).toBeVisible()

	// as its component is made
	await rail(page, 'test.component').click()
	await expect(page.locator('[data-panel-root="test.component"] [data-panel-error]')).toContainText('the component fell over')
	expect(await said('test.component')).toBe(1)

	// later: a frame hook, then a listener of the bus as the map changes, then its own click; what it drew stays under the error
	await rail(page, 'test.later').click()
	const later = page.locator('[data-panel-root="test.later"]')
	await expect(later.locator('[data-panel-error]')).toContainText('the frame fell over')
	await expect(later).toContainText('still here')
	const before = await frame()
	await page.evaluate(() =>
		window.__v12.editor.edit(
			(map: Anything) =>
				map.markers.addPath(
					[
						{ x: 10, z: 10 },
						{ x: 20, z: 20 }
					],
					'test.path',
					2
				),
			'A path'
		)
	)
	await expect(later.locator('[data-panel-error]')).toContainText('the listener fell over')
	// put away, then its own button broken
	await later.locator('[data-panel-error]').getByRole('button', { name: 'Put this away' }).click()
	await expect(later.locator('[data-panel-error]')).toHaveCount(0)
	await later.locator('[data-test-break]').click()
	await expect(later.locator('[data-panel-error]')).toContainText('the click fell over')
	await expect(later.locator('[data-panel-error]')).toContainText('handler of click')
	expect(await said('test.later')).toBe(3)

	// the editor drew on, has the path, and undoes it
	await expect.poll(frame).toBeGreaterThan(before + 10)
	expect(await page.evaluate(() => window.__v12.editor.map.paths.length)).toBe(1)
	await page.keyboard.press('Control+z')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.paths.length)).toBe(0)
	// nothing got away uncaught
	expect(errors).toEqual([])
})
