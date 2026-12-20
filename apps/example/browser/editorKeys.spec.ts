/**
 * The editor's keys are a table of actions (S33c): pressed, they do what the table says, in the order it is asked (what
 * is selected, a tool's own key, the handles, the keys that pick a tool); the one who uses the editor puts an action on
 * another key, from the list of every key, and it is kept; a game's tool has a key, a key of its own while it is picked
 * and something it can be set to, and the game an action whose key its menu's line says
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

const tool = (page: Page) => page.evaluate(() => ({ ...window.__v12.editor.tool.picked, mode: window.__v12.editor.tool.gizmo.mode }))

test('the keys do what the table says: what is selected, the handles, the tools, a brush', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const before = await page.evaluate(() => window.__v12.editor.map.objects.length)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const made: number[] = []
		editor.edit((map: Anything) => made.push(map.objects.place('footman', editor.map.players[0].id, { x: 40, z: 40 }).id), 'A footman')
		editor.selection.replace({ objects: made })
	})

	// what is selected: turned, deleted, brought back
	const facing = () => page.evaluate(() => window.__v12.editor.map.objects.at(-1)?.facing)
	await page.keyboard.press('BracketRight')
	expect(await facing()).toBeCloseTo(Math.PI / 12)
	await page.keyboard.press('Delete')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(before)
	await page.keyboard.press('Control+KeyZ')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(before + 1)

	// the handles, from the select tool and from another
	await page.keyboard.press('KeyE')
	expect(await tool(page)).toMatchObject({ kind: 'select', mode: 'turn' })
	// a family's key picks its first, and again its next; a brush's size has the keys that turn a selection
	await page.keyboard.press('KeyH')
	expect(await tool(page)).toMatchObject({ kind: 'brush', brush: 'raise' })
	await page.keyboard.press('KeyH')
	expect(await tool(page)).toMatchObject({ kind: 'brush', brush: 'lower' })
	const radius = await page.evaluate(() => window.__v12.editor.tool.brush.radius)
	await page.keyboard.press('BracketRight')
	expect(await page.evaluate(() => window.__v12.editor.tool.brush.radius)).toBe(radius + 1)
	await page.keyboard.press('KeyR')
	expect(await tool(page)).toMatchObject({ kind: 'select', mode: 'size' })
	await page.keyboard.press('KeyP')
	expect(await tool(page)).toMatchObject({ kind: 'point' })
	// Esc: back to selecting
	await page.keyboard.press('Escape')
	expect(await tool(page)).toMatchObject({ kind: 'select' })
	// what is shown over the map
	await page.keyboard.press('Shift+KeyG')
	expect(await page.evaluate(() => window.__v12.editor.overlays.has('grid'))).toBe(true)
	// a view kept on a number, and gone back to
	await page.keyboard.press('Control+Digit3')
	const kept = await page.evaluate(() => {
		const { editor } = window.__v12
		const pose = editor.camera.pose()
		editor.framing.focusOn({ x: 10, z: 10 })
		return pose
	})
	await page.keyboard.press('Digit3')
	expect(await page.evaluate(() => window.__v12.editor.camera.pose().x)).toBeCloseTo(kept.x, 1)
	expect(errors).toEqual([])
})

test('a key is put on another from the list of every key, kept, and put back', async ({ page }) => {
	await openEditor(page)
	// the list of every key, on the key ? is on
	await page.keyboard.press('Shift+Slash')
	const keys = page.locator('[data-editor-keys]')
	await expect(keys).toBeVisible()
	// every action under its heading, the tools' among them
	await expect(keys.locator('[data-group="Tools"] [data-action="tool.family.height"]')).toBeVisible()
	// what one uses everywhere comes first, and the keys of a panel alone (the cinematic's) after it
	const headings = await keys.locator('[data-group]').evaluateAll((groups) => groups.map((group) => group.getAttribute('data-group')))
	expect(headings[0]).toBe('The map')
	expect(headings.indexOf('The cinematic')).toBeGreaterThan(headings.indexOf('Tools'))
	// one found by name, and given another key: the next one pressed
	await keys.getByRole('searchbox').fill('look at what is selected')
	const row = keys.locator('[data-action=frame]')
	await row.getByRole('button', { name: /^Another key for/ }).click()
	await page.keyboard.press('KeyJ')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.keys.keys('frame'))).toEqual(['F', 'J'])
	await page.getByRole('button', { name: 'Done' }).click()
	await expect(keys).toHaveCount(0)

	// it does it: nothing is selected, so all of the map is looked at
	await page.evaluate(() => window.__v12.editor.framing.focusOn({ x: 5, z: 5 }))
	await page.keyboard.press('KeyJ')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.camera.focus.x)).toBeGreaterThan(30)
	// the menu's line says the key it is on now: the first of them
	await page.evaluate(() => window.__v12.editor.keys.bind('frame', ['KeyJ']))
	await page.locator('[data-menu=view]').click()
	await expect(page.getByRole('menuitem', { name: /^Look at what is selected/ }).locator('kbd')).toHaveText('J')
	await page.keyboard.press('Escape')

	// kept in the browser: there after the page is loaded again, until it is put back
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.keys.keys('frame'))).toEqual(['J'])
	await page.evaluate(() => window.__v12.editor.keys.reset())
	await openEditor(page)
	expect(await page.evaluate(() => window.__v12.editor.keys.keys('frame'))).toEqual(['F'])
})
