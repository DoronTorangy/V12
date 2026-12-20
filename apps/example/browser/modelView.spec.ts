/**
 * The Inspector's Model view: a model picked in Content is drawn in the Inspector to look into, with what it is made
 * of read from its file and what it costs as the game draws it; selecting on the map shows the selection again
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('a doodad or a unit selected on the map opens its model in the Inspector', async ({ page }) => {
	await openEditor(page)
	// a doodad, alone selected: the button by its name looks into its model; closed, the doodad is shown again
	await page.evaluate(() => {
		const editor = window.__v12?.editor as unknown as Anything
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad('forest/pine_1.glb', { x: at.x, z: at.z })
		editor.selection.replace({ doodads: [doodad.id] })
	})
	await page.evaluate(() => (window.__v12?.editor as unknown as Anything).dock.open('inspector'))
	const view = page.locator('[data-model-view]')
	await page.locator('[data-inspect-model]').click()
	await expect(view).toBeVisible()
	await expect(view).toHaveAttribute('data-model-view', 'forest/pine_1.glb')
	await view.getByRole('button', { name: 'Close the model' }).click()
	await expect(page.locator('[data-inspect-model]')).toBeVisible()

	// a unit: its model's triangles, meshes, bones and levels under its name, always; Look into it, as the Assets window
	// has it, opens its type's model
	await page.evaluate(() => {
		const editor = window.__v12?.editor as unknown as Anything
		const at = editor.camera.focus
		const object = editor.doc.objects.place('footman', 1, { x: at.x + 3, z: at.z })
		editor.selection.replace({ objects: [object.id] })
	})
	await expect(page.locator('[data-unit-triangles]')).toHaveText(/^[\d,]+ triangles · \d+ meshes · \d+ bones · \d+ lighter levels?$/)
	await expect(page.locator('[data-inspect-model]')).toHaveText(/Look into it/)
	// the knight has the package's levels: nothing to make
	await expect(page.locator('[data-unit-make-levels]')).toHaveCount(0)
	await page.locator('[data-inspect-model]').click()
	await expect(view).toBeVisible()
	expect(await view.getAttribute('data-model-view')).toMatch(/\.glb$/)
	// a shared model's levels can be made here too: into the project's public/models
	await expect(view.locator('[data-model-make-levels]')).toBeVisible()
})

/** A shared model of the package with no levels made of it (the items have none), and where the editor would put them in this project */
const SKULL = 'items/skull_2.glb'
const skullLevel = (n: number) => new URL(`../public/models/items/skull_2.lod${n}.glb`, import.meta.url)

test('the levels of a shared model are made into the project’s public/models from a unit in the Inspector, and taken away', async ({ page }) => {
	test.setTimeout(120_000)
	await openEditor(page)
	const levelsOf = () => page.evaluate((src) => (window.__v12?.editor as unknown as Anything).assets.levelsOf(src)?.length ?? 0, SKULL)
	try {
		// a unit drawn with the skull (its look changed for this page alone): no lighter levels, and the way to make them
		await page.evaluate((src) => {
			const editor = window.__v12?.editor as unknown as Anything
			editor.view.units.looks.footman.model = { src, scale: 1 }
			const at = editor.camera.focus
			const object = editor.doc.objects.place('footman', 1, { x: at.x + 3, z: at.z })
			editor.selection.replace({ objects: [object.id] })
		}, SKULL)
		await expect(page.locator('[data-unit-triangles]')).toHaveText(/^1,664 triangles · \d+ meshes · no skeleton · no lighter levels$/)
		await page.locator('[data-unit-make-levels]').click()
		await expect.poll(levelsOf, { timeout: 60_000 }).toBeGreaterThan(0)
		await expect(page.locator('[data-unit-triangles]')).toHaveText(/\d lighter levels?$/)
		await expect(page.locator('[data-unit-make-levels]')).toHaveCount(0)
		expect(existsSync(skullLevel(1))).toBe(true)
		// in the Model view's Detail tab: the files made are listed, and taken away there
		await page.locator('[data-inspect-model]').click()
		const view = page.locator('[data-model-view]')
		await expect(view).toHaveAttribute('data-model-view', SKULL)
		await view.getByRole('tab', { name: 'Detail' }).click()
		await expect(view.locator('[data-model-detail]')).toContainText(/lighter files made of it: skull_2\.lod1\.glb, skull_2\.lod2\.glb/)
		await view.getByRole('button', { name: 'Remove them' }).click()
		await expect.poll(levelsOf).toBe(0)
		expect(existsSync(skullLevel(1))).toBe(false)
		await expect(view.locator('[data-model-detail]')).toContainText('No lighter files made of it')
	} finally {
		// nothing left in the project either way
		if (await levelsOf()) await page.evaluate((src) => (window.__v12?.editor as unknown as Anything).removeModelLevels(src), SKULL)
	}
})

test('a field focused low in a panel scrolls the panel, never the box it is docked in', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() =>
		(window.__v12?.editor as unknown as Anything).inspectModel({
			model: { src: 'characters/knight.glb', scale: 1 },
			title: 'Knight',
			as: 'unit'
		})
	)
	const view = page.locator('[data-model-view]')
	await expect(view.getByText('Triangles').first()).toBeVisible({ timeout: 30_000 })
	// a short panel: what is in it scrolls
	await page.setViewportSize({ width: 1280, height: 420 })
	// Ark's hidden inputs (of checkboxes, selects) focused: the browser brings them into view
	const shifted = await page.evaluate(async () => {
		const aside = document.querySelector('[data-model-view]')!
		for (const input of aside.querySelectorAll('select, input')) (input as HTMLElement).focus()
		await new Promise((done) => setTimeout(done, 100))
		const box = aside.parentElement!
		return { box: box.scrollTop, gap: Math.round(box.getBoundingClientRect().bottom - aside.getBoundingClientRect().bottom) }
	})
	expect(shifted).toEqual({ box: 0, gap: 0 })
})

test('the Model view is made bigger by its corner, kept; a wide panel has what it is made of beside it', async ({ page }) => {
	await page.setViewportSize({ width: 1400, height: 900 })
	await openEditor(page)
	await page.evaluate(() =>
		(window.__v12?.editor as unknown as Anything).inspectModel({
			model: { src: 'characters/knight.glb', scale: 1 },
			title: 'Knight',
			as: 'unit'
		})
	)
	const view = page.locator('[data-model-view]')
	await expect(view.getByText('Triangles').first()).toBeVisible({ timeout: 30_000 })
	await expect(view.locator('[data-model-layout]')).toHaveAttribute('data-model-layout', 'under')
	// its corner dragged down: taller, and kept with the editor's settings
	const frame = page.locator('[data-model-frame]')
	const before = (await frame.boundingBox())!
	await page.mouse.move(before.x + before.width - 4, before.y + before.height - 4)
	await page.mouse.down()
	await page.mouse.move(before.x + before.width - 4, before.y + before.height + 120, { steps: 6 })
	await page.mouse.up()
	await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(before.height + 100)
	await expect
		.poll(() => page.evaluate(() => (window.__v12?.editor as unknown as Anything).prefs.modelView?.height))
		.toBeGreaterThan(before.height + 100)

	// the panel made wide (its edge dragged into the scene): the tabs beside the view
	const panel = (await view.boundingBox())!
	for (const sash of await page.locator('.dv-sash').all()) {
		const box = await sash.boundingBox()
		if (!box || Math.abs(box.x - panel.x) > 12 || box.height < 200) continue
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		await page.mouse.down()
		await page.mouse.move(box.x - 500, box.y + box.height / 2, { steps: 8 })
		await page.mouse.up()
		break
	}
	await expect(view.locator('[data-model-layout]')).toHaveAttribute('data-model-layout', 'beside')
	const tabs = (await view.getByRole('tab', { name: 'Summary' }).boundingBox())!
	expect(tabs.x).toBeGreaterThan((await frame.boundingBox())!.x + (await frame.boundingBox())!.width)
})

test('a model is imported, and deleted, from the Model view', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() =>
		(window.__v12?.editor as unknown as Anything).inspectModel({
			model: { src: 'characters/knight.glb', scale: 1 },
			title: 'Knight',
			as: 'unit'
		})
	)
	const view = page.locator('[data-model-view]')
	await expect(view).toBeVisible()
	// a shared model is not deleted here
	await expect(view.locator('[data-model-delete]')).toHaveCount(0)
	// a GLB imported: this editor's game has no folder of its own, so the map brings it; it is looked into at once
	const chooser = page.waitForEvent('filechooser')
	await view.locator('[data-model-import]').click()
	await (
		await chooser
	).setFiles({
		name: 'Little Tile.glb',
		mimeType: 'model/gltf-binary',
		buffer: readFileSync(new URL('../../../packages/assets/groups/dungeon-kit/models/dungeon-kit/tile_brick_b_small.glb', import.meta.url))
	})
	await expect(view).toHaveAttribute('data-model-view', 'little-tile.glb')
	expect(await page.evaluate(() => Object.keys((window.__v12?.editor as unknown as Anything).pack))).toContain('models/little-tile.glb')
	// deleted: asked first, then out of the map's files, and the view closed
	await view.locator('[data-model-delete]').click()
	await page.getByRole('button', { name: 'Delete', exact: true }).click()
	await expect(view).toHaveCount(0)
	expect(await page.evaluate(() => Object.keys((window.__v12?.editor as unknown as Anything).pack))).not.toContain('models/little-tile.glb')
})
