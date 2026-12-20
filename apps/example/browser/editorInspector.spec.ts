/**
 * The Inspector is the game's to add to (S33d): a section is added in code, into an element of its own, where it
 * says; a part of the editor's own is left out, and another stood in for
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

const section = (page: Page, id: string) => page.locator(`[data-inspector-section="${id}"]`)

test('a section is added in code where it says, a part of the editor’s is left out, and another stood in for', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const made: number[] = []
		editor.edit((map: Anything) => made.push(map.objects.place('footman', editor.map.players[0].id, { x: 40, z: 40 }).id), 'A footman')
		editor.selection.replace({ objects: made })
	})
	await expect(page.getByRole('button', { name: 'Duplicate' })).toBeVisible()
	await expect(page.getByText('Save as a prefab')).toBeVisible()

	await page.evaluate(() => {
		const { editor } = window.__v12
		// an element of its own, before what an object starts as: it reads what is selected again when the editor changes
		editor.inspector.add(
			{
				id: 'mine',
				mount: (element: HTMLElement, given: Anything) => {
					const show = () => (element.textContent = `Mine: ${given.client.selection.selected().objects.length} selected`)
					show()
					return given.client.changes.on(['selection', 'map'], show)
				}
			},
			{ before: 'starts' }
		)
		// a part of the editor's left out, and another with one of the game's in its place
		editor.inspector.remove('prefab')
		editor.inspector.add({ id: 'buttons', title: 'What to do with it', actions: ['duplicate', 'delete'] })
	})
	await expect(section(page, 'mine')).toHaveText('Mine: 1 selected')
	await expect(page.getByText('Save as a prefab')).toHaveCount(0)
	// the game's stands where the editor's buttons were: the actions' names, not the editor's own words
	await expect(section(page, 'buttons')).toContainText('What to do with it')
	await expect(page.getByRole('button', { name: 'Duplicate', exact: true })).toHaveCount(0)
	// before what an object starts as: over it on the page
	const order = await page.evaluate(() => {
		const mine = document.querySelector('[data-inspector-section="mine"]')!
		const buttons = document.querySelector('[data-inspector-section="buttons"]')!
		return mine.compareDocumentPosition(buttons) & Node.DOCUMENT_POSITION_FOLLOWING ? 'mine first' : 'buttons first'
	})
	expect(order).toBe('mine first')
	// its button does the action: a copy to the side, selected in its place
	const before = await page.evaluate(() => window.__v12.editor.map.objects.length)
	await section(page, 'buttons').getByRole('button', { name: 'A copy to the side' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(before + 1)
	// brought back, and the game's taken out
	await page.evaluate(() => {
		window.__v12.editor.inspector.restore('prefab')
		window.__v12.editor.inspector.remove('buttons')
		window.__v12.editor.inspector.remove('mine')
	})
	await expect(page.getByText('Save as a prefab')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Duplicate', exact: true })).toBeVisible()
	await expect(section(page, 'mine')).toHaveCount(0)
	expect(errors).toEqual([])
})

test('a placed footman given first orders in the Inspector: patrol along a path, then to a point; kept on the map (campaign plan MS2)', async ({
	page
}) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		let made = 0
		editor.edit((map: Anything) => {
			made = map.objects.place('footman', editor.map.players[0].id, { x: 40, z: 40 }).id
			;(editor.map as Anything).paths.push({
				id: 9001,
				name: 'wall',
				points: [
					{ x: 40, z: 40 },
					{ x: 60, z: 40 }
				],
				width: 2
			})
		}, 'A footman')
		editor.selection.replace({ objects: [made] })
		return made
	})
	const orders = page.locator('[data-map-orders]')
	await expect(orders).toBeVisible()
	await orders.locator('[data-map-order-add]').click()
	const first = orders.locator('[data-map-order="0"]')
	await expect(first.getByRole('combobox', { name: 'What it does' })).toContainText('Patrol')
	await expect(first.getByRole('combobox', { name: 'Where to' })).toHaveValue('Along wall')
	// a second: go, to a point
	await orders.locator('[data-map-order-add]').click()
	const second = orders.locator('[data-map-order="1"]')
	await second.getByRole('combobox', { name: 'What it does' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'Go' }).click()
	await expect(second.getByRole('combobox', { name: 'What it does' })).toContainText('Go')
	await second.getByRole('combobox', { name: 'Where to' }).click()
	await page.locator('[data-part=item]:visible', { hasText: 'To a point' }).click()
	const kept = () => page.evaluate((id) => (window.__v12.editor.map.objects as Anything[]).find((object) => object.id === id).orders, id)
	await expect.poll(kept).toEqual([{ kind: 'patrol', path: 'wall' }, expect.objectContaining({ kind: 'move', point: expect.any(Object) })])
	// one undo takes the last change back
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(async () => (await kept())[1]).toEqual({ kind: 'move', path: 'wall' })
	await page.locator('[data-map-orders]').screenshot({ path: 'test-results/map-orders.png' })
	expect(errors).toEqual([])
})

test('values copied from one thing and pasted onto others (EQ6), and fields taken back to their defaults by their dots', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const ids: number[] = await page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const { x, z } = editor.camera.focus
		const made = [0, 4, 8].map((dx) => editor.doc.objects.place('footman', editor.map.players[0].id, { x: x + dx, z })!.id)
		editor.doc.objects.transform([made[0]], { scale: 1.5, facing: Math.PI / 2 })
		editor.selection.replace({ objects: [made[0]] })
		return made
	})
	const object = (id: number) => page.evaluate((id) => ({ ...window.__v12.editor.doc.objects.object(id)! }), id)
	const inspector = page.locator('[data-panel-root="inspector"]')
	await expect(inspector.locator('[data-inspector-copy-values]')).toBeVisible()
	// copied from the first with the key, pasted onto the other two with the Inspector's button: one step
	await page.locator('canvas').first().focus()
	await page.keyboard.press('ControlOrMeta+Shift+KeyC')
	await page.evaluate((ids) => window.__v12.editor.selection.replace({ objects: [ids[1], ids[2]] }), ids)
	const steps = await page.evaluate(() => window.__v12.editor.doc.steps.undo.length)
	await inspector.locator('[data-inspector-paste-values]').click()
	await expect.poll(async () => (await object(ids[2])).scale).toBe(1.5)
	expect((await object(ids[1])).facing).toBeCloseTo(Math.PI / 2, 5)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo.length)).toBe(steps + 1)
	// and with the key, onto what has them already: nothing more
	await page.locator('canvas').first().focus()
	await page.keyboard.press('ControlOrMeta+Shift+KeyV')
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo.length)).toBe(steps + 1)

	// the dots: the scale and the facing back to an object's with nothing set
	await inspector.locator('[data-reset-field="Scale"]').click()
	await expect.poll(async () => [(await object(ids[1])).scale, (await object(ids[2])).scale]).toEqual([1, 1])
	await expect(inspector.locator('[data-reset-field="Scale"]')).toHaveCount(0)
	await inspector.locator('[data-reset-field="Facing"]').click()
	await expect.poll(async () => (await object(ids[1])).facing).toBe(0)

	// the map's: who made it, back to a new map's (nobody said)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.doc.info.setMapInfo({ author: 'Someone' })
		editor.selection.clear()
		editor.dock!.open('map')
	})
	const settings = page.locator('[data-panel-root="map"]')
	await settings.locator('[data-fold="Map"] > button').first().click()
	await settings.locator('[data-reset-field="Made by"]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.author)).toBeUndefined()
	await expect(settings.locator('[data-reset-field="Made by"]')).toHaveCount(0)
	expect(errors).toEqual([])
})
