/**
 * The Project panel (EDF4): the real project read through the dev server: the example's package.json, the scenes of its
 * app, its maps with their sizes and players; a map opened in a tab from it, and the way to the code asked of the dev server
 */
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

test('the Project panel says what the project is, and opens its maps and their code', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	// what would open the code editor on this machine: heard, not done
	const opened: string[] = []
	await page.route('**/__open-in-editor*', (route) => {
		opened.push(new URL(route.request().url()).searchParams.get('file')!)
		return route.fulfill({ status: 200, body: '' })
	})
	await openEditor(page)
	await rail(page, 'project').click()
	await expect.poll(() => stateOf(page, 'project')).toBe('open')
	const panel = page.locator('[data-project-panel]')

	await expect(panel.locator('[data-project-fact=name]')).toContainText('example')
	await expect(panel.locator('[data-project-fact=script-dev]')).toContainText('vite --port 3000')
	await expect(panel.locator('[data-project-fact=workspaces]')).toBeVisible()
	await expect(panel.locator('[data-project-fact=library-client]')).toBeVisible()
	await expect(panel.locator('[data-project-entry^="@v12-engine/client"]').first()).toBeVisible()
	const facts = await page.evaluate(() => window.__v12.editor.overview.facts())
	expect(facts?.node.running).toMatch(/^v\d+/)
	expect(facts?.layers).toContain('tests')

	// the app's scenes: the editor among them, not opened from itself
	await expect(panel.locator('[data-project-scene=editor]')).toContainText('editor')
	await expect(panel.locator('[data-project-scene=editor] [data-project-play-scene]')).toHaveCount(0)
	await expect(panel.locator('[data-project-scene=dev]')).toContainText('dev · game')
	await expect(panel.locator('[data-project-scene=menu]')).toContainText('menu · menu')
	await expect(panel.locator('[data-project-scene=intro]')).toContainText('intro · game')
	await expect(panel.locator('[data-project-scene=editor]')).toContainText('editor · editor')

	// a map of the game, its size and players from its file; opened in a tab; its picture made
	const map = panel.locator('[data-project-map=helloworld]')
	await expect(map.locator('[data-project-map-facts]')).toHaveText(/^\d+×\d+ · \d+ players?$/)
	await expect(map.locator('[data-map-picture=shown]')).toBeVisible({ timeout: 30_000 })
	await page.mouse.move(800, 400)
	await page.locator('body').hover({ position: { x: 800, y: 500 } })
	await page.waitForTimeout(400)
	await page.screenshot({ path: '../../docs/screenshots/edf4/project-panel.png' })
	await panel.locator('[data-project-fact=name]').scrollIntoViewIfNeeded()
	await page.waitForTimeout(100)
	await page.screenshot({ path: '../../docs/screenshots/edf4/project-panel-facts.png' })
	const tabsBefore = await page.evaluate(() => window.__v12.editor.map.name)
	await map.locator('[data-project-open-map]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.name)).toBe('helloworld')
	expect(tabsBefore).not.toBe('helloworld')

	// its file, in the code editor
	await map.locator('[data-project-code]').click()
	await expect.poll(() => opened).toContainEqual(expect.stringMatching(/src\/games\/melee\/maps\/helloworld\.vgmap\.json$/))
	await panel.locator('[data-project-fact=script-dev] [data-project-code]').click()
	await expect.poll(() => opened).toContainEqual(expect.stringMatching(/^package\.json:\d+$/))
	expect(errors).toEqual([])
})
