/**
 * Models split and brought in: a glTF with the files it names is imported as one GLB (the Model view's import, the
 * Assets window takes the same); the Split dialog, from the Model view, cuts a part picked in the tree out as a model
 * of its own, named, as a GLB or a glTF, and writes the pieces where imported models go
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** A pack of two boxes, as a file of trees would be: each a node of its own, with a material of its own */
async function pack(): Promise<{ gltf: Buffer; bin: Buffer; glb: Buffer }> {
	const document = new Document()
	const buffer = document.createBuffer()
	const scene = document.createScene('Scene')
	const root = document.createNode('Pack')
	scene.addChild(root)
	for (const [name, x] of [
		['Oak', 0],
		['Rock', 3]
	] as const) {
		const position = document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]))
			.setBuffer(buffer)
		const indices = document
			.createAccessor()
			.setType('SCALAR')
			.setArray(new Uint16Array([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6, 0, 4, 2, 4, 6, 2, 1, 5, 3, 5, 7, 3]))
			.setBuffer(buffer)
		const material = document.createMaterial(`${name}-paint`).setBaseColorFactor([x ? 0.3 : 0.8, 0.6, 0.3, 1])
		const primitive = document.createPrimitive().setAttribute('POSITION', position).setIndices(indices).setMaterial(material)
		root.addChild(document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)).setTranslation([x, 0, 0]))
	}
	const io = new NodeIO()
	const { json, resources } = await io.writeJSON(document, { basename: 'pack' })
	return { gltf: Buffer.from(JSON.stringify(json)), bin: Buffer.from(resources['pack.bin']), glb: Buffer.from(await io.writeBinary(document)) }
}

test('a glTF with its bin is imported as one GLB, and split into models of its parts: one each, several together, joined', async ({ page }) => {
	await openEditor(page)
	const files = await pack()
	await page.evaluate(() => window.__v12.editor.inspectModel({ model: { src: 'characters/knight.glb', scale: 1 }, title: 'Knight', as: 'unit' }))
	const view = page.locator('[data-model-view]')
	await expect(view).toBeVisible()
	// the glTF and its bin, picked together: one GLB, brought by the map (this game has no folder), looked into
	const chooser = page.waitForEvent('filechooser')
	await view.locator('[data-model-import]').click()
	await (
		await chooser
	).setFiles([
		{ name: 'pack.gltf', mimeType: 'model/gltf+json', buffer: files.gltf },
		{ name: 'pack.bin', mimeType: 'application/octet-stream', buffer: files.bin }
	])
	await expect(view).toHaveAttribute('data-model-view', 'pack.glb')
	expect(await page.evaluate(() => Object.keys(window.__v12.editor.pack))).toContain('models/pack.glb')
	expect(await page.evaluate(() => Object.keys(window.__v12.editor.pack))).not.toContain('models/pack.bin')

	// split: the oak picked in the tree, named as the node is, added as a GLB; the rock as a glTF; both written
	await view.locator('[data-model-split]').click()
	const dialog = page.locator('[data-model-split="pack.glb"]')
	await expect(dialog).toBeVisible()
	const parts = dialog.locator('[data-split-parts]')
	await expect(parts.getByRole('treeitem', { name: /Oak/ })).toBeVisible()
	await parts.getByRole('treeitem', { name: /Oak/ }).click()
	await expect(dialog.locator('[data-split-name]')).toHaveValue('oak')
	await dialog.locator('[data-split-add]').click()
	await expect(dialog.locator('[data-split-written="oak.glb"]')).toBeVisible()
	await parts.getByRole('treeitem', { name: /Rock/ }).click()
	await expect(dialog.locator('[data-split-name]')).toHaveValue('rock')
	await dialog.locator('[data-split-name]').fill('big rock')
	await dialog.locator('[data-split-piece] [data-part=trigger]').click()
	await page.getByRole('option', { name: '.gltf' }).click()
	await dialog.locator('[data-split-add]').click()
	await expect(dialog.locator('[data-split-written="big-rock.gltf"]')).toBeVisible()
	// both together, with Ctrl held: one model as they stand to each other, kept as two nodes; and again as one mesh
	await parts.getByRole('treeitem', { name: /Oak/ }).click()
	await parts.getByRole('treeitem', { name: /Rock/ }).click({ modifiers: ['ControlOrMeta'] })
	await expect(dialog.locator('[data-split-picked]')).toHaveAttribute('data-split-picked', '2')
	await expect(dialog.locator('[data-split-name]')).toHaveValue('oak')
	await dialog.locator('[data-split-name]').fill('grove')
	await dialog.locator('[data-split-piece] [data-part=trigger]').click()
	await page.getByRole('option', { name: '.glb' }).click()
	await dialog.locator('[data-split-add]').click()
	await expect(dialog.locator('[data-split-written="grove.glb"]')).toContainText('Oak +1')
	await dialog.locator('[data-split-merge]').click()
	await dialog.locator('[data-split-name]').fill('grove-one')
	await dialog.locator('[data-split-add]').click()
	await expect(dialog.locator('[data-split-written="grove-one.glb"]')).toContainText('one mesh')
	await dialog.locator('[data-split-save]').click()
	await expect(dialog).toHaveCount(0)
	const paths = await page.evaluate(() => Object.keys(window.__v12.editor.pack))
	expect(paths).toContain('models/oak.glb')
	expect(paths).toContain('models/big-rock.gltf')
	const grove = await page.evaluate(() => window.__v12.editor.modelAnatomy('grove.glb'))
	expect(grove.totals.triangles).toBe(16)
	expect(grove.totals.nodes).toBe(2)
	expect(grove.totals.meshes).toBe(2)
	const one = await page.evaluate(() => window.__v12.editor.modelAnatomy('grove-one.glb'))
	expect(one.totals.triangles).toBe(16)
	expect(one.totals.nodes).toBe(1)
	expect(one.totals.meshes).toBe(1)
	expect(one.totals.primitives).toBe(2)
	// each piece is its part alone: a third of the pack's triangles, one material; the GLB read as a model too
	for (const src of ['oak.glb', 'big-rock.gltf']) {
		const facts = await page.evaluate((src) => window.__v12.editor.modelAnatomy(src), src)
		expect(facts.totals.triangles).toBe(8)
		expect(facts.totals.materials).toBe(1)
		expect(facts.totals.nodes).toBe(1)
		// as the renderer reads it: a binary glTF only so far (`lite/scenery/gltf.ts`, `openGlb`), a .gltf not
		if (!src.endsWith('.glb')) continue
		const info = await page.evaluate((src) => window.__v12.editor.screen.modelInfo(src), src)
		expect(info.triangles).toBe(8)
	}
	const whole = await page.evaluate(() => window.__v12.editor.modelAnatomy('pack.glb'))
	expect(whole.totals.triangles).toBe(16)
})
