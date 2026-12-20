/**
 * What the walk through the editor's panels found wrong (EDF9, `docs/screenshots/edf9`), each kept fixed: the Effects panel
 * that fell over on the first effect picked, a panel opened as another slid out, figures that read as letters, what ran past
 * a panel's edge or under the view cube, tooltips over what they should not be. `SHOTS=<folder>` saves the pictures.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

const SHOTS = process.env.SHOTS
const shot = async (page: Page, name: string) => {
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const openPanel = (page: Page, id: string) => page.evaluate((panel) => window.__v12.editor.dock!.open(panel), id)
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

test('the Effects panel picks an effect whose parts read its knobs, and the one after', async ({ page }) => {
	const failed: string[] = []
	page.on('console', (message) => {
		if (message.type() === 'error' && message.text().includes('failed in its')) failed.push(message.text())
	})
	await openEditor(page)
	await openPanel(page, 'fx')
	const search = page.getByRole('combobox', { name: 'Find an effect' })
	for (const name of ['blood-burst', 'dust', 'blood-burst']) {
		await search.click()
		await page.getByRole('option', { name: new RegExp(`^${name}`) }).click()
		await expect(search).toHaveValue(name)
		await page.waitForTimeout(500)
	}
	await expect(page.locator('[data-panel-error]')).toHaveCount(0)
	expect(failed).toEqual([])
	await shot(page, 'after-effects-picked')
})

test('a panel opened as another of its side slides out comes at its full width', async ({ page }) => {
	await openEditor(page)
	const scene = async () => (await page.locator('canvas').first().boundingBox())!.x
	await rail(page, 'hierarchy').click()
	await expect.poll(scene).toBeGreaterThan(300)
	const full = await scene()
	// (at once: the first is still on its way out)
	await rail(page, 'hierarchy').click()
	await rail(page, 'terrain').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.dock!.stateOf('terrain'))).toBe('open')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.dock!.stateOf('hierarchy'))).toBe('closed')
	await expect.poll(scene).toBeGreaterThanOrEqual(full - 2)
	await shot(page, 'after-closed-and-opened')
})

test('figures read as figures, in a panel and in a dialog', async ({ page }) => {
	await openEditor(page)
	const figures = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => getComputedStyle(element).fontFeatureSettings)
	expect(await figures('[data-status]')).toContain('lnum')
	await page.keyboard.press('ControlOrMeta+o')
	await expect(page.getByRole('dialog')).toBeVisible()
	expect(await figures('[role=dialog]')).toContain('lnum')
})

test('the Map settings stay inside their panel, and the Look starts clear of its tabs', async ({ page }) => {
	await openEditor(page)
	await openPanel(page, 'map')
	const add = page.getByRole('button', { name: 'Add player' })
	await expect(add).toBeVisible()
	const panel = (await page.locator('[data-rail-panel="map"]').first().boundingBox())!
	expect((await add.boundingBox())!.x + (await add.boundingBox())!.width).toBeLessThan(panel.x - 8)
	await shot(page, 'after-map-settings')
	await openPanel(page, 'look')
	const preset = await box(page, '[data-look-preset]')
	const tabs = await page.locator('.dv-tabs-and-actions-container').last().boundingBox()
	expect(preset.y).toBeGreaterThanOrEqual(tabs!.y + tabs!.height + 4)
	await shot(page, 'after-look')
})

test('the bar of a tool wraps rather than cutting off, and stays off the view cube', async ({ page }) => {
	await openEditor(page)
	await openPanel(page, 'hierarchy')
	await openPanel(page, 'look')
	await page.locator('[data-tool-strip] button').nth(12).click()
	const bar = page.locator('[data-tool-options]')
	await expect(bar).toBeVisible()
	expect(await bar.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
	const options = (await bar.boundingBox())!
	const cube = await box(page, '[data-view-cube]')
	expect(options.x + options.width).toBeLessThanOrEqual(cube.x)
	await shot(page, 'after-tool-bar')
})

test('a tooltip stays off a dialog that just opened, and off a right click', async ({ page }) => {
	await openEditor(page)
	await page.keyboard.press('ControlOrMeta+o')
	await expect(page.getByRole('dialog').getByPlaceholder('Find a map')).toBeFocused()
	await page.waitForTimeout(900)
	await expect(page.getByRole('tooltip')).toHaveCount(0)
	await shot(page, 'after-open-dialog')
	await page.keyboard.press('Escape')
	await rail(page, 'place').click({ button: 'right' })
	await expect(page.getByRole('menuitem', { name: 'Float on its own' })).toBeVisible()
	await page.waitForTimeout(900)
	await expect(page.getByRole('tooltip')).toHaveCount(0)
	await shot(page, 'after-rail-menu')
})

test("the Inspector's search and pin are one row, and a bottom panel's buttons are in line", async ({ page }) => {
	await openEditor(page)
	await openPanel(page, 'inspector')
	const search = await box(page, '[data-search-fields]')
	const pin = await box(page, '[data-pin-inspector]')
	expect(Math.abs(search.y - pin.y)).toBeLessThan(2)
	await shot(page, 'after-inspector')
	await openPanel(page, 'history')
	const help = await box(page, '[data-panel-help="history"]')
	const close = (await page
		.getByRole('button', { name: /^Close/ })
		.last()
		.boundingBox())!
	expect(Math.abs(help.y + help.height / 2 - (close.y + close.height / 2))).toBeLessThan(2)
})

test('whether the map is saved stays in sight on a small window', async ({ page }) => {
	await page.setViewportSize({ width: 1100, height: 700 })
	await openEditor(page)
	await page.evaluate(() => {
		const editor = window.__v12.editor as unknown as { file?: string; changes: { mark(part: string): void } }
		editor.file = 'a-rather-long-name-of-a-map-to-see-it-give-way'
		editor.changes.mark('map')
	})
	const state = page.locator('[data-map-state]')
	await expect(state).toContainText('saved')
	const words = (await state.locator('span').last().boundingBox())!
	expect(words.x + words.width).toBeLessThanOrEqual(1100)
	await shot(page, 'after-status-bar')
})

test('the tour takes the card of an empty map away', async ({ page }) => {
	await openEditor(page)
	await page.locator('[data-take-tour]').click()
	await expect(page.locator('[data-editor-tour]')).toBeVisible()
	await expect(page.locator('[data-empty-map]')).toHaveCount(0)
})

test('the Effects panel with nothing picked answers nothing, and says its quality in capitals (EDF14)', async ({ page }) => {
	await openEditor(page)
	await openPanel(page, 'fx')
	const panel = page.locator('[data-fx-panel]')
	await expect(panel.locator('[data-fx-restart]')).toBeDisabled()
	await expect(panel.locator('[data-fx-pause]')).toBeDisabled()
	await expect(panel.locator('[data-fx-moving]')).toBeDisabled()
	await expect(panel.locator('[data-fx-scrub]')).toBeDisabled()
	await expect(panel.locator('[data-fx-timeline]')).toHaveAttribute('inert', '')
	// (the loop and the speed: a switch and a select, disabled whatever tag holds it)
	expect(await panel.locator('[data-disabled]').count()).toBeGreaterThanOrEqual(2)
	await expect(panel.locator('[data-part=value-text]', { hasText: 'High' })).toBeVisible()
	await shot(page, 'after-effects')
	// picked: all of it alive again
	await page.getByRole('combobox', { name: 'Find an effect' }).click()
	await page.getByRole('option', { name: /^dust/ }).click()
	await expect(panel.locator('[data-fx-restart]')).toBeEnabled()
	await expect(panel.locator('[data-fx-pause]')).toBeEnabled()
	await expect(panel.locator('[data-fx-timeline]')).not.toHaveAttribute('inert', '')
	await expect(panel.locator('[data-fx-scrub]')).toBeEnabled()
})

for (const [id, panelSelector, stickySelector, frameSelector] of [
	['unitHud', '[data-unit-hud-panel]', '[data-unit-hud-sticky]', '[data-unit-hud-frame]'],
	['floats', '[data-floats-panel]', '[data-floats-sticky]', '[data-floats-frame]']
] as const) {
	test(`the ${id} panel keeps its stage in sight as what is set is scrolled to, and its list can be pulled taller (EDF14)`, async ({ page }) => {
		await openEditor(page)
		await openPanel(page, id)
		const panel = page.locator(panelSelector)
		await expect(panel.locator(frameSelector)).toBeVisible()
		expect((await box(page, frameSelector)).height).toBeGreaterThan(150)
		await shot(page, `after-${id}`)
		const scrolled = await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight
			return element.scrollTop
		})
		expect(scrolled).toBeGreaterThan(100)
		await page.waitForTimeout(300)
		const held = await box(page, frameSelector)
		const top = await box(page, panelSelector)
		expect(held.y).toBeLessThan(top.y + 30)
		expect(held.y + held.height).toBeGreaterThan(top.y)
		await expect(page.locator(stickySelector)).toBeVisible()
		await shot(page, `after-${id}-scrolled`)
		// the list's foot is dragged for more rows than the six it starts with
		const list = panel.locator('[data-list]').first()
		expect(await list.evaluate((element) => getComputedStyle(element).resize)).toBe('vertical')
		expect((await list.boundingBox())!.height).toBeGreaterThanOrEqual(190)
	})
}

test("the Inspector's Scale and Facing are a name, a figure and a slider, in columns, whatever the figure says (EDF15)", async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const { x, z } = editor.camera.focus
		const made = editor.doc.objects.place('footman', editor.map.players[0].id, { x, z })!.id
		editor.doc.objects.transform([made], { scale: 1.5, facing: (345 * Math.PI) / 180 })
		editor.selection.replace({ objects: [made] })
	})
	const inspector = page.locator('[data-panel-root="inspector"]')
	await expect(inspector.locator('[data-reset-field="Scale"]')).toBeVisible()
	const parts = async (name: string) => {
		const line = inspector.locator('label', { has: page.getByText(name, { exact: true }) }).first()
		const text = await line.getByText(name, { exact: true }).boundingBox()
		const figure = await line.locator('span').nth(1).boundingBox()
		const slider = await line.locator('[data-scope="slider"]').first().boundingBox()
		return { text: text!, figure: figure!, slider: slider! }
	}
	const [facing, scaling] = [await parts('Facing'), await parts('Scale')]
	for (const line of [facing, scaling]) {
		// the figure has a column of its own, between the name and the slider
		expect(line.figure.x).toBeGreaterThanOrEqual(line.text.x + line.text.width)
		expect(line.slider.x).toBeGreaterThanOrEqual(line.figure.x + line.figure.width)
	}
	expect(Math.abs(facing.slider.x - scaling.slider.x)).toBeLessThan(1)
	expect(Math.abs(facing.figure.x - scaling.figure.x)).toBeLessThan(1)
	await shot(page, 'after-12-inspector-lines')
})

test('the view cube stays inside its box, turned any way, and the Persp button is clear of it (EDF15)', async ({ page }) => {
	await openEditor(page)
	for (const [yaw, pitch] of [
		[Math.PI / 4, 0.6],
		[0.6, 0.9],
		[-2.2, 0.35]
	]) {
		await page.evaluate(([yaw, pitch]) => Object.assign(window.__v12.editor.camera, { yaw, pitch }), [yaw, pitch])
		await page.waitForTimeout(200)
		const button = await box(page, '[data-view-ortho]')
		const rects = await page.locator('[data-view-face]').evaluateAll((faces) =>
			faces.map((face) => {
				const { y, height } = face.getBoundingClientRect()
				return { bottom: y + height }
			})
		)
		for (const rect of rects) expect(rect.bottom).toBeLessThanOrEqual(button.y + 0.5)
		await shot(page, `after-22-view-cube-${yaw.toFixed(1)}`)
	}
})
