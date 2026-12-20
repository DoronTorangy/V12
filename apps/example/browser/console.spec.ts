/**
 * The Console (S24): in the editor's drawer, what the editor says and the errors nobody caught, with their stacks;
 * repeated lines folded, levels shown or hidden, a line about something on the map selecting it; its count on the bar
 */
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

test('the Console has what the editor said and what nobody caught, folds repeats, filters by level, and leads to the map', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		window.__v12.editor.say('The view is kept on 1')
		window.__v12.editor.say('')
		window.__v12.editor.say('The view is kept on 1')
		setTimeout(() => {
			throw new Error('nobody caught this')
		})
	})
	// its count on the bar, red for an error
	await expect(rail(page, 'console')).toContainText('1')

	await rail(page, 'console').click()
	const lines = page.locator('[data-console-panel] [data-log-line]')
	await expect(lines.filter({ hasText: 'The view is kept on 1' })).toHaveCount(1)
	await expect(lines.filter({ hasText: 'The view is kept on 1' }).locator('[data-log-count]')).toHaveText('2')
	const error = lines.filter({ hasText: 'nobody caught this' })
	await expect(error).toHaveCount(1)
	// picked: shown whole, with its stack
	await error.click()
	await expect(page.locator('[data-log-picked]')).toContainText('nobody caught this')
	await expect(page.locator('[data-log-picked] ol li').first()).toBeVisible()

	// the errors hidden
	await page.locator('[data-console-panel] [data-level=error]').click()
	await expect(error).toHaveCount(0)

	// a line about a point of the map selects it
	const id = await page.evaluate(() => {
		window.__v12.editor.edit((editor) => void editor.markers.addPoint({ x: 20, z: 20 }, 0, 'beacon'))
		const point = window.__v12.editor.map.points.at(-1)!.id
		window.__v12.editor.logs.sink({
			level: 'warn',
			category: 'game',
			message: 'the beacon is too near the edge',
			time: Date.now(),
			fields: { point }
		})
		return point
	})
	expect(id).toBeGreaterThan(0)
	await lines.filter({ hasText: 'the beacon is too near the edge' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.statusInfo.selected)).toBe(1)
})

test('the Console’s words are selected with a drag and copied, a line whole with its Copy', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'])
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.say('words to copy from the console'))
	await rail(page, 'console').click()
	const line = page.locator('[data-console-panel] [data-log-line]').filter({ hasText: 'words to copy from the console' })
	await expect(line).toHaveCount(1)
	// a drag over its words selects them, and does not pick the line
	const box = (await line.boundingBox())!
	await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 8 })
	await page.mouse.up()
	expect(await page.evaluate(() => getSelection()!.toString())).toContain('words to copy')
	await expect(page.locator('[data-log-picked]')).toHaveCount(0)
	// the browser copies them: not the editor what is selected on the map
	await page.keyboard.press('ControlOrMeta+KeyC')
	expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('words to copy')
	// picked, its words can be selected too, and its Copy takes it whole
	await page.evaluate(() => getSelection()!.removeAllRanges())
	await line.click()
	await expect(page.locator('[data-log-picked]')).toBeVisible()
	expect(await page.locator('[data-log-picked]').evaluate((element) => getComputedStyle(element).userSelect)).toBe('text')
	await page.locator('[data-log-picked]').getByRole('button', { name: 'Copy' }).click()
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/info \[editor\] words to copy from the console/)
})
