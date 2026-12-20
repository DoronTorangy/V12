/**
 * The brush's Clear scenery and grass box (on melee with grass, the `grass-editor` scene): ticked on the bar over the
 * scene, a stroke of paint over a wood in the grass takes the trees and rocks under it away and cuts the grass there,
 * on the map and in the scene; one undo brings all of it back. Then what a pointer move of a stroke costs, the box on
 * and off, over a map of a few thousand trees and grass on most of it (said, not judged: the machine may be loaded).
 * Nothing is saved: no file of the project is written
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { sceneAt } from './editorPage'

type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

/** Opens the editor on melee with grass that burns, by its address alone (it is on no list) */
async function openGrassEditor(page: Page): Promise<void> {
	await page.goto('/?run=gr24&scene=grass-editor')
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 120_000 })
	await page.locator('[data-tool-strip]').waitFor({ timeout: 60_000 })
}

/** What stands on the map and in the scene, and the grass, of the wood (`plant`) */
const counts = (page: Page) =>
	page.evaluate(() => {
		const editor = window.__v12.editor as Anything
		const trees = editor.map.objects.filter((object: Anything) => object.type === editor.doc.info.scatterTypes()[0])
		const bush = editor.map.cells?.bush as Uint8Array
		const drawnBush = editor.doc.terrain.cells.bush as Uint8Array
		return {
			trees: trees.length,
			treesDrawn: trees.filter((tree: Anything) => editor.drawing.state.entities.has(tree.id)).length,
			rocks: editor.map.doodads.length,
			rocksDrawn: editor.drawing.doodads.all.length,
			grass: bush.reduce((sum: number, value: number) => sum + (value ? 1 : 0), 0),
			grassDrawn: drawnBush.reduce((sum: number, value: number) => sum + (value ? 1 : 0), 0),
			soldiers: editor.map.objects.filter((object: Anything) => object.type === 'footman').length
		}
	})

test('Clear scenery and grass: a stroke takes the trees and grass under it away, and one undo brings them back', async ({ page }) => {
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openGrassEditor(page)

	// a new map: a wood of trees and rocks every few cells over grass, a footman among them, the view on it
	await page.evaluate(() => {
		const { editor } = window.__v12 as Anything
		editor.open(editor.newMap(64), undefined)
		const tree = editor.doc.info.scatterTypes()[0]
		for (let z = 2; z < 62; z += 3)
			for (let x = 2; x < 62; x += 3) {
				editor.doc.objects.place(tree, 0, { x: x + 0.5, z: z + 0.5 })
				editor.doc.markers.addDoodad('forest/pine_1.glb', { x: x + 1.5, z: z + 1.5 })
			}
		editor.doc.objects.place('footman', 1, { x: 32, z: 33 })
		editor.styles.selectShape('bush', { kind: 'rect', x: 32, z: 32, width: 64, depth: 64 })
		editor.styles.paintSelection(1)
		editor.styles.clearSelection()
		editor.camera.lookAt({ x: 32, z: 32 })
		editor.setTool({ kind: 'brush', brush: 'paint' })
		editor.tool.brush.radius = 5
		editor.changes.mark('tool')
	})
	const start = await counts(page)
	expect(start.trees).toBeGreaterThan(300)
	expect(start.treesDrawn).toBe(start.trees)
	expect(start.grass).toBe(64 * 64)

	// the box, on the bar over the scene: unticked at first
	const box = page.locator('[data-tool-options] [data-brush-clears]')
	await expect(box).toBeVisible()
	await expect(box.locator('[data-state="checked"], [aria-checked="true"], :checked')).toHaveCount(0)
	const stroke = async () => {
		const at = await sceneAt(page)
		await page.mouse.move(at.x - 60, at.y)
		await page.mouse.down()
		await page.mouse.move(at.x + 60, at.y, { steps: 10 })
		await page.mouse.up()
	}
	// off: the paint goes around them
	await stroke()
	const off = await counts(page)
	expect(off).toEqual(start)
	await page.evaluate(() => window.__v12.editor.undo())

	await box.click()
	expect(await page.evaluate(() => window.__v12.editor.prefs.clearUnderBrush)).toBe(true)
	await stroke()
	// gone from the map and from the scene, the grass cut there and laid again
	await expect.poll(async () => (await counts(page)).treesDrawn).toBeLessThan(start.trees)
	const cleared = await counts(page)
	expect(cleared.trees).toBeLessThan(start.trees)
	expect(cleared.treesDrawn).toBe(cleared.trees)
	expect(cleared.rocks).toBeLessThan(start.rocks)
	expect(cleared.rocksDrawn).toBe(cleared.rocks)
	expect(cleared.grass).toBeLessThan(start.grass)
	expect(cleared.grassDrawn).toBe(cleared.grass)
	// a unit is no scenery
	expect(cleared.soldiers).toBe(1)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toBe('Paint the ground')

	// one undo: all of it back, on the map and in the scene
	await page.evaluate(() => window.__v12.editor.undo())
	await expect.poll(async () => (await counts(page)).treesDrawn).toBe(start.trees)
	expect(await counts(page)).toEqual(start)
	// and redone, gone again
	await page.evaluate(() => window.__v12.editor.redo())
	await expect.poll(async () => (await counts(page)).treesDrawn).toBe(cleared.trees)
	expect(await counts(page)).toEqual(cleared)

	// kept as the editor's setting: the page opened again has it ticked
	await page.reload()
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 120_000 })
	expect(await page.evaluate(() => window.__v12.editor.prefs.clearUnderBrush)).toBe(true)
	expect(errors).toEqual([])
})

test('what a pointer move of a stroke costs over a wood of thousands of trees in grass, the box on and off', async ({ page }) => {
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openGrassEditor(page)
	/** Off; on with the scenery alone (no layer of grass to cut); on, the trees and the grass */
	const measure = (mode: 'off' | 'scenery' | 'all') =>
		page.evaluate((mode) => {
			const { editor } = window.__v12 as Anything
			const size = 256
			const map = editor.newMap(size)
			const tree = editor.doc.info.scatterTypes()[0]
			// 4,096 trees, one every four cells, and grass on 60% of the cells
			let id = 1
			for (let z = 2; z < size; z += 4)
				for (let x = 2; x < size; x += 4) map.objects.push({ id: id++, type: tree, owner: 0, x: x + 0.5, z: z + 0.5, facing: 0, scale: 1 })
			const bush = new Uint8Array(size * size)
			for (let c = 0; c < bush.length; c++) bush[c] = (c * 2654435761) % 100 < 60 ? 1 : 0
			map.cells = { ...map.cells, bush }
			editor.open(map, undefined)
			editor.camera.lookAt({ x: 128, z: 128 })
			editor.frame()
			const trees = map.objects.length
			const brushes = editor.doc.brushes
			const clears = mode === 'off' ? {} : { clears: true, clearCells: mode === 'all' ? ['bush'] : [] }
			const options = { ...editor.tool.brush, radius: 4, tile: 2, ...clears }
			const tool: number[] = []
			const whole: number[] = []
			const quiet: number[] = []
			brushes.beginStroke('paint', { x: 40, z: 128 }, options)
			for (let x = 40; x <= 216; x += 1) {
				const version = editor.doc.objectsVersion
				const t = performance.now()
				brushes.continueStroke({ x, z: 128 }, 1 / 60)
				const took = editor.doc.objectsVersion !== version
				const drawn = performance.now()
				editor.drawing.refresh({ point: { x, z: 128 }, radius: 4 })
				tool.push(drawn - t)
				whole.push(performance.now() - t)
				if (!took) quiet.push(performance.now() - t)
			}
			brushes.endStroke()
			editor.frame()
			const at = (times: number[], q: number) => Math.round([...times].sort((a, b) => a - b)[Math.floor(q * (times.length - 1))] * 1000) / 1000
			return {
				mode,
				moves: whole.length,
				trees,
				treesLeft: editor.map.objects.length,
				median: at(whole, 0.5),
				p95: at(whole, 0.95),
				max: at(whole, 1),
				toolMedian: at(tool, 0.5),
				stepsTaking: whole.length - quiet.length,
				quietMedian: quiet.length ? at(quiet, 0.5) : 0
			}
		}, mode)
	const results = []
	// each twice, the second kept: the first warms what is made once
	for (const mode of ['off', 'scenery', 'all', 'off', 'scenery', 'all'] as const) results.push(await measure(mode))
	console.log('GR24 pointer move (tool + refresh), ms:', JSON.stringify(results.slice(3)))
	expect(results[3].treesLeft).toBe(results[3].trees)
	expect(results[4].treesLeft).toBeLessThan(results[4].trees)
	expect(results[5].treesLeft).toBeLessThan(results[5].trees)
	expect(errors).toEqual([])
})
