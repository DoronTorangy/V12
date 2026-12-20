/**
 * The Inspector of a cinematic and its paths in the scene (cinematic plan E3), at 2x DPR as the user sees it: a camera
 * key clicked in the timeline shows its fields in the Inspector; its path is drawn on the map and the key dragged
 * there moves it (the file changes), and Ctrl+Z puts it back; an ease is picked by its curve; nothing selected, a ref
 * of the kind "a question" (the player's footman) is made from fields, and written to the file
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { drawn } from './pixels'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

const SHOTS = process.env.SHOTS
const FILE = 'cinematics/e3.inspect.json'

test.use({ deviceScaleFactor: 2 })

const panel = (page: Page) => page.locator('[data-cinematic-panel]')
const inspector = (page: Page) => page.locator('[data-inspected="cinematic"]')
/** The cinematic as its file has it now */
const file = (page: Page) => page.evaluate(async (path) => JSON.parse((await window.__v12.editor.files.read(path)) ?? 'null'), FILE)
/** Where a point of the map is on the page */
const onPage = (page: Page, point: { x: number; z: number }) =>
	page.evaluate(({ x, z }) => {
		const { editor } = window.__v12
		const at = editor.picking.project(x, editor.doc.terrain.heightAt(x, z) + 0.35, z)
		const box = editor.canvas.getBoundingClientRect()
		return at && { x: box.left + at.x, y: box.top + at.y }
	}, point)

test('a key inspected, dragged on the map and undone; an ease by its curve; a ref of a question made from fields', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	await page.evaluate(async (path) => {
		const { editor } = window.__v12
		const [one] = editor.map.players
		let id = 0
		editor.edit((map: Anything) => (id = map.objects.place('footman', one.id, { x: 60, z: 46 }).id), 'A footman')
		editor.setName({ object: id }, 'hero')
		await editor.files.write(path, {
			id: 'e3.inspect',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 40, z: 40, distance: 40, yaw: 0, pitch: 1.2 } },
						{ at: 2, value: { x: 60, z: 40, distance: 40, yaw: 0, pitch: 1.2 }, path: 'bezier', handles: { in: { x: 0, z: 6 } } },
						{ at: 4, value: { x: 80, z: 40, distance: 40, yaw: 0, pitch: 1.2 }, path: 'smooth' }
					]
				}
			],
			markers: []
		})
		editor.dock!.open('inspector')
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('e3.inspect')
	}, FILE)
	await expect(panel(page).locator('[data-lane-row="camera"]')).toBeVisible()
	// the preview off, so the editor's view stays where this test puts it
	const preview = panel(page).locator('[aria-label*="preview" i]').first()
	if ((await preview.getAttribute('aria-pressed')) === 'true') await preview.click()
	const canvas = page.locator('canvas').first()
	await expect.poll(async () => drawn(await canvas.screenshot()), { timeout: 30_000 }).toBe(true)

	// the key clicked in the timeline: its fields in the Inspector
	await panel(page).locator('[data-item][data-lane="camera"][data-index="1"]').click()
	await expect(inspector(page).locator('[data-cinematic-heading]')).toHaveText(/Camera key at 2/)
	await expect(inspector(page).locator('[data-camera-value="shot"]')).toBeVisible()
	await expect(inspector(page).locator('[data-shot="x"] input, input[data-shot="x"]').first()).toHaveValue('60')

	// looking down at the path: the key's bead where the key is, dragged 10 along z
	await page.evaluate(() => window.__v12.editor.camera.setPose({ x: 60, z: 34, distance: 60, yaw: 0, pitch: 1.35 }))
	await passed(page, { frames: 2 })
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e3-path.png` })
	const from = (await onPage(page, { x: 60, z: 40 }))!
	const to = (await onPage(page, { x: 64, z: 50 }))!
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
	await page.mouse.move(to.x, to.y, { steps: 4 })
	await page.mouse.up()
	await expect.poll(async () => (await file(page)).lanes[0].items[1].value.z, { timeout: 10_000 }).toBeGreaterThan(48)
	const dragged = (await file(page)).lanes[0].items[1].value
	expect(dragged.x).toBeCloseTo(64, 0)
	expect(dragged.z).toBeCloseTo(50, 0)
	// one step of the history: undone, it is where it was
	await page.evaluate(() => window.__v12.editor.history.undo())
	await expect.poll(async () => (await file(page)).lanes[0].items[1].value).toMatchObject({ x: 60, z: 40 })
	// the handle of the bezier, dragged too
	const handle = (await onPage(page, { x: 60, z: 46 }))!
	const pulled = (await onPage(page, { x: 56, z: 52 }))!
	await page.mouse.move(handle.x, handle.y)
	await page.mouse.down()
	await page.mouse.move(pulled.x, pulled.y, { steps: 6 })
	await page.mouse.up()
	await expect.poll(async () => (await file(page)).lanes[0].items[1].handles.in.z, { timeout: 10_000 }).toBeGreaterThan(10)

	// an ease picked by its curve
	await panel(page).locator('[data-item][data-lane="camera"][data-index="1"]').click()
	await inspector(page).locator('[data-ease-field]').click()
	const picker = page.locator('[data-ease-picker]')
	await expect(picker).toBeVisible()
	expect(await picker.locator('[data-ease]').count()).toBeGreaterThan(20)
	const curve = await picker.locator('[data-ease="inOutCubic"] [data-ease-curve]').getAttribute('d')
	expect(curve).toMatch(/^M6\.0,34\.0 L/)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e3-eases.png` })
	await picker.locator('[data-ease="inOutCubic"]').click()
	await expect.poll(async () => (await file(page)).lanes[0].items[1].ease).toBe('inOutCubic')
	await expect(inspector(page).locator('[data-ease-field]')).toHaveAttribute('data-ease-field', 'inOutCubic')

	// nothing selected: the cinematic's refs; a ref of a question made from fields
	await page.evaluate(() => window.__v12.editor.panels.api('cinematic')!.run('deselect', true))
	await expect(inspector(page).locator('[data-cinematic-refs]')).toBeVisible()
	await inspector(page).locator('[data-add-ref]').click()
	const ref = inspector(page).locator('[data-ref="unit"]')
	await expect(ref).toBeVisible()
	await ref.getByRole('combobox', { name: 'What kind of ref' }).click()
	await page.getByRole('option', { name: 'A question' }).click()
	await ref.getByRole('combobox', { name: 'Of type' }).click()
	await ref.getByRole('combobox', { name: 'Of type' }).fill('footman')
	await page
		.getByRole('option', { name: /footman/i })
		.first()
		.click()
	await ref.getByRole('combobox', { name: 'Whose' }).click()
	await page.getByRole('option', { name: 'The player’s' }).click()
	await expect.poll(async () => (await file(page)).refs).toEqual({ unit: { query: { type: 'footman', owner: 'me' } } })
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e3-ref.png` })

	// something selected on the map: the Inspector shows it again
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.selection.replace({ objects: [editor.map.objects.find((object: Anything) => object.name === 'hero')!.id] })
	})
	await expect(inspector(page)).toHaveCount(0)
	await page.evaluate((path) => window.__v12.editor.files.remove(path), FILE)
	expect(errors.filter((error) => !/ECONNREFUSED|favicon/.test(error))).toEqual([])
})

test('a sequence made and filled in from the Inspector, and a wait on the world', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	await page.evaluate(async (path) => {
		const { editor } = window.__v12
		const [one] = editor.map.players
		let id = 0
		editor.edit((map: Anything) => (id = map.objects.place('footman', one.id, { x: 60, z: 46 }).id), 'A footman')
		editor.setName({ object: id }, 'hero')
		await editor.files.write(path, {
			id: 'e3.inspect',
			lanes: [
				{ id: 'units', kind: 'units', items: [{ at: 0, for: 2, unit: 'hero', order: 'move', to: { x: 70, z: 46 } }] },
				{ id: 'control', kind: 'control', items: [{ at: 3, wait: 'until' }] }
			],
			markers: []
		})
		editor.dock!.open('inspector')
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('e3.inspect')
	}, FILE)
	const clip = panel(page).locator('[data-item][data-lane="units"][data-index="0"]')
	await expect(clip).toBeVisible()
	await clip.click()

	// made a sequence: what it did is its first step, and the fields of what it did gone from the item
	await inspector(page).locator('[data-cinematic-add-step]').click()
	await expect(inspector(page).locator('[data-cinematic-step]')).toHaveCount(2)
	await expect.poll(async () => (await file(page)).lanes[0].items[0].steps[0].order).toBe('move')
	await expect(inspector(page).locator('[aria-label="Order"]')).toHaveCount(2)
	// the second filled in, and typing in it stays in it
	const second = inspector(page).locator('[data-cinematic-step="1"]')
	const order = second.locator('[aria-label="Order"]')
	await order.click()
	await page.keyboard.type('attack')
	await page.keyboard.press('Tab')
	await expect.poll(async () => (await file(page)).lanes[0].items[0].steps[1].order).toBe('attack')
	await expect(second).toContainText('attack')

	// the wait on a condition shows the world's words, and a unit picked is written in the condition
	const wait = panel(page).locator('[data-item][data-lane="control"][data-index="0"]')
	await wait.click()
	const arrived = inspector(page).getByRole('combobox', { name: 'Arrived' })
	await arrived.click()
	await page.getByRole('option', { name: 'hero' }).first().click()
	await expect.poll(async () => (await file(page)).lanes[1].items[0].until).toEqual({ arrived: 'hero' })
	await passed(page, { frames: 2 })
	if (SHOTS) await inspector(page).screenshot({ path: `${SHOTS}/cn2-wait.png` })
	expect(errors).toEqual([])
})
