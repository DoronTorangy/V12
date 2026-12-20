/**
 * The Assets panel (master plan FB2): opened as a dock panel with a tree of where the files are, narrowed by the tree,
 * the kinds and the filters; a model dragged out of it into the scene is put down where it is dropped, and the panel
 * stays; the details of a file say where it is used, and a use selects the thing on the map; the keys walk the grid;
 * a file of the package cannot be deleted; and the model pictures are as wide as they are made
 */
import { expect, test } from './fixture'
import { openEditor, sceneAt } from './editorPage'

const PINE = 'models/forest/pine_1.glb'

test('the Assets panel: the tree, the filters, a model dragged into the scene, the uses, the keys, the themes', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.openAssets())
	const panel = page.locator('[data-assets-panel]')
	await expect(panel).toBeVisible()
	// a drawer at the bottom: over the scene, or in the layout
	expect(['open', 'over']).toContain(await page.evaluate(() => window.__v12.editor.dock!.stateOf('assets')))

	// the tree: everything, then the places that have files; the package's groups under its node
	const tree = panel.locator('[data-asset-tree]')
	await expect(tree.getByText('Everything')).toBeVisible()
	await expect(tree.getByText('@v12-engine/assets')).toBeVisible()
	const count = panel.locator('[data-asset-count]')
	const all = Number((await count.textContent())!.split(' of ')[1])
	expect(all).toBeGreaterThan(10)

	// the kinds narrow it, and the tree does
	await panel.locator('[data-asset-kind="sound"]').click()
	const sounds = Number((await count.textContent())!.split(' of ')[0])
	expect(sounds).toBeGreaterThan(0)
	expect(sounds).toBeLessThan(all)
	await panel.locator('[data-asset-kind="all"]').click()
	await tree.getByText('@v12-engine/assets').click()
	const packaged = Number((await count.textContent())!.split(' of ')[0])
	expect(packaged).toBeGreaterThan(0)
	expect(packaged).toBeLessThan(all)
	await tree.getByText('Everything').click()
	// Unused: the game has no folder of its own here and the map brings no files, so nothing is
	await panel.locator('[data-asset-unused]').click()
	await expect(count).toHaveText(`0 of ${all}`)
	await panel.locator('[data-asset-unused]').click()

	// the search finds the pine, and a click picks it: its details, with its facts and no use yet
	await panel.locator('[data-panel-filter="assets"]').fill('pine_1')
	const card = panel.locator(`[data-asset-path="${PINE}"]`).first()
	await card.click()
	await expect(panel.locator('[data-asset-picked]')).toHaveText(PINE)
	await expect(panel.locator('[data-asset-facts]')).toContainText('triangles')
	await expect(panel.locator('[data-asset-credit]')).toContainText(/\S/)
	// (nothing on the map; the example's dev map, a file of its code, has pines: said once the code is searched)
	await expect(panel.locator('[data-asset-uses]')).toContainText(/nothing on the map|In the code: src\/games\/melee\/maps\/dev\.vgmap\.json/)
	// not the editor's to rename or delete: a file of the package
	await expect(panel.locator('[data-asset-delete]')).toHaveCount(0)

	// dragged into the scene: put down there
	const before = await page.evaluate(() => window.__v12.editor.map.doodads.length)
	const at = await sceneAt(page)
	await card.hover()
	await page.mouse.down()
	for (let i = 1; i <= 10; i++) await page.mouse.move(at.x - 300 + i, at.y - 150 + i)
	await page.mouse.up()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.doodads.length)).toBe(before + 1)
	expect(await page.evaluate(() => window.__v12.editor.map.doodads.at(-1)!.model)).toBe('forest/pine_1.glb')

	// the drawer over the scene gives way to the scene as the drop lands: opened again, at the file, the details say
	// the use now, and a click on it selects the doodad on the map
	await page.evaluate((path) => window.__v12.editor.openAssets(path), PINE)
	await expect(panel.locator('[data-asset-picked]')).toHaveText(PINE)
	const use = panel.locator('[data-asset-use]').first()
	await expect(use).toContainText('doodad')
	await use.click()
	const doodad = await page.evaluate(() => window.__v12.editor.map.doodads.at(-1)!.id)
	await expect.poll(() => page.evaluate(() => [...window.__v12.editor.selection.ids('doodads')])).toEqual([doodad])

	// the keys: the arrows walk the grid, Shift picks a span
	await panel.locator('[data-panel-filter="assets"]').fill('')
	await panel.locator('[data-asset-kind="model"]').click()
	const grid = panel.locator('[data-asset-grid]')
	await grid.locator('[data-asset-id]').first().click()
	const first = await grid.locator('[data-asset-id]').first().getAttribute('data-asset-id')
	await grid.focus()
	await page.keyboard.press('ArrowRight')
	await page.keyboard.press('Shift+ArrowRight')
	const picked = await grid.locator('[aria-selected="true"]').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-asset-id')))
	expect(picked).toHaveLength(2)
	expect(picked).not.toContain(first)
	await expect(panel.locator('[data-asset-many]')).toContainText('2 files')
	// a picture of the panel in both themes, for the eye
	await page.screenshot({ path: 'test-results/assets-panel-dark.png' })
	await page.evaluate(() => window.__v12.editor.setPrefs({ theme: 'light' }))
	await page.screenshot({ path: 'test-results/assets-panel-light.png' })
	await page.evaluate(() => window.__v12.editor.setPrefs({ theme: 'dark' }))

	// Escape: nothing picked (the drawer over the scene may go too). On the grid: it failed in a few runs of the night of
	// 2026-10-16 with the picks kept, and passed in every run after, alone and under load
	await grid.focus()
	await page.keyboard.press('Escape')
	await expect(grid.locator('[aria-selected="true"]')).toHaveCount(0)
})

test('a model of the Assets panel is set up over it', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.openAssets('models/forest/pine_1.glb'))
	const panel = page.locator('[data-assets-panel]')
	await expect(panel.locator('[data-asset-picked]')).toHaveText(PINE)
	// set up as a unit: its dialog is the one on top, where it is clicked
	await panel.getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup).toBeVisible()
	const box = (await setup.boundingBox())!
	expect(
		await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-model-setup]'), [box.x + box.width - 40, box.y + 60])
	).toBe(true)
	// Escape: the setup goes, the panel stays
	await page.keyboard.press('Escape')
	await expect(setup).toHaveCount(0)
	await expect(panel.locator('[data-asset-picked]')).toHaveText(PINE)
})

test('a model’s picture is as wide as it is made, whatever the shape of the page', async ({ page }) => {
	// a page far wider than tall: the picture's camera once took its shape, and squeezed the model
	await page.setViewportSize({ width: 1400, height: 500 })
	await openEditor(page)
	const ratio = await page.evaluate(async () => {
		const url: string = await window.__v12.editor.screen.modelPreview('characters/knight.glb')
		const image = new Image()
		image.src = url
		await image.decode()
		const canvas = document.createElement('canvas')
		canvas.width = image.width
		canvas.height = image.height
		const context = canvas.getContext('2d')!
		context.drawImage(image, 0, 0)
		const { data } = context.getImageData(0, 0, image.width, image.height)
		// the box of what is not the background (the corner's colour)
		const at = (x: number, y: number) => (y * image.width + x) * 4
		const differs = (i: number) => Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 24
		let [left, right, top, bottom] = [image.width, 0, image.height, 0]
		for (let y = 0; y < image.height; y++)
			for (let x = 0; x < image.width; x++)
				if (differs(at(x, y))) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)]
		return (right - left) / (bottom - top)
	})
	// the knight is about two thirds as wide as tall, seen a little from the side; squeezed, under a half
	expect(ratio).toBeGreaterThan(0.6)
})

test('a model picked is turned on the details’ one stage, and a model dropped on the Inspector’s doodad becomes its model', async ({ page }) => {
	await openEditor(page)
	await page.evaluate((path) => window.__v12.editor.openAssets(path), PINE)
	const panel = page.locator('[data-assets-panel]')
	const stage = panel.locator('[data-asset-stage]')
	await expect(stage).toHaveAttribute('data-asset-stage', 'shown', { timeout: 30_000 })
	await expect(stage.locator('canvas')).toBeVisible()
	// another model: on the same stage, its engine the same
	await page.evaluate(() => ((window as unknown as { firstStage: unknown }).firstStage = window.__v12.assetStage))
	await page.evaluate(() => window.__v12.editor.openAssets('models/dungeon/torch.glb'))
	await expect(panel.locator('[data-asset-picked]')).toHaveText('models/dungeon/torch.glb')
	await expect(stage).toHaveAttribute('data-asset-stage', 'shown', { timeout: 30_000 })
	expect(await page.evaluate(() => (window as unknown as { firstStage: unknown }).firstStage === window.__v12.assetStage)).toBe(true)
	await expect(panel.locator('canvas')).toHaveCount(1)
	// a picture of the details, for the eye
	await page.screenshot({ path: 'test-results/assets-stage.png' })
	// a sound picked: the stage hidden, not drawn
	await panel.locator('[data-asset-kind="sound"]').click()
	await panel.locator('[data-asset-grid] [data-asset-id]').first().click()
	await expect(stage).toBeHidden()

	// a doodad selected, in the Inspector: a model of the panel dropped on its model is its model, turned and sized as it was
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad('forest/pine_1.glb', { x: at.x, z: at.z })
		editor.drawing.refresh()
		editor.selection.showTarget({ doodad: doodad.id })
		editor.dock?.open('inspector')
		return doodad.id
	})
	const field = page.locator('[data-doodad-model]')
	await expect(field).toBeVisible()
	await field.evaluate((element, path) => {
		// what a card of the Assets panel puts on its drag (`AssetsGrid`)
		const transfer = new DataTransfer()
		transfer.setData('application/x-editor-asset', path)
		transfer.setData('application/x-editor-asset-model', path)
		for (const type of ['dragover', 'drop']) element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }))
	}, 'models/dungeon/torch.glb')
	await expect.poll(() => page.evaluate((doodad) => window.__v12.editor.doc.markers.doodad(doodad)?.model, id)).toBe('dungeon/torch.glb')
	await expect(field).toContainText('dungeon/torch.glb')
})
