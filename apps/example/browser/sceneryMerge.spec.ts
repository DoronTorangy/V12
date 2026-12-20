/**
 * Scenery merged by chunks, in the map editor: props of different models put down near each other are merged into
 * their chunk once still; one moved is drawn on its own at once and merged again where it now stands; one the Inspector
 * keeps apart stays a copy. A tree of
 * the map (an entity: the renderer draws them as copies, culled by itself, no chunks of meshes) is taken by a click
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('props are merged once still, taken out when changed, kept apart by the Inspector', async ({ page }) => {
	await openEditor(page)
	const ids: number[] = await page.evaluate(() => {
		const e = window.__v12?.editor
		const made: number[] = []
		e.edit((editor: Anything) => {
			for (const [model, x] of [
				['rts/barracks.glb', 20],
				['rts/barracks_2.glb', 26],
				['rts/archery_building.glb', 32]
			] as const)
				made.push(editor.markers.addDoodad(model, { x, z: 20 }).id)
		})
		return made
	})
	const drawn = () => page.evaluate((list) => list.map((id: number) => window.__v12.editor.drawing.doodads.drawnAs(id)), ids)
	await expect.poll(drawn, { timeout: 30_000 }).toEqual(['chunk', 'chunk', 'chunk'])

	// moved: on its own at once, merged again where it stands once still
	await page.evaluate(
		(id) =>
			window.__v12.editor.edit((editor: Anything) =>
				editor.batch.transformMarkers(editor.batch.markersOf({ doodads: new Set([id]) }), { x: 0, z: 0 }, { dx: 3, dz: 0 })
			),
		ids[0]
	)
	await expect.poll(async () => (await drawn())[0]).toBe('copies')
	await expect.poll(async () => (await drawn())[0], { timeout: 10_000 }).toBe('chunk')

	// kept apart in the Inspector
	await page.evaluate((id) => {
		window.__v12.editor.selection.replace({ doodads: [id] })
	}, ids[1])
	const keep = page.getByText('Merged with what is near')
	await keep.click()
	await expect.poll(() => page.evaluate((id) => window.__v12.editor.map.doodads.find((d: Anything) => d.id === id)!.batch, ids[1])).toBe(false)
	await expect.poll(async () => (await drawn())[1]).toBe('copies')
})

test('a tree of the map is taken by a click', async ({ page }) => {
	await openEditor(page)
	const ids: number[] = await page.evaluate(() => {
		const made: number[] = []
		window.__v12.editor.edit((editor: Anything) => {
			for (const [x, z] of [
				[10, 10],
				[14, 12],
				[100, 100]
			])
				made.push(editor.objects.place('tree', 0, { x, z }).id)
		})
		return made
	})

	// clicked: the tree is taken
	await page.evaluate((tree) => {
		const e = window.__v12?.editor
		e.selection.clear()
		const object = e.map.objects.find((o: Anything) => o.id === tree)
		e.camera.setPose({ ...e.camera.pose(), x: object!.x, z: object!.z, distance: 20 })
	}, ids[2])
	await passed(page, { frames: 10 })
	const at = await page.evaluate((tree) => {
		const e = window.__v12?.editor
		const object = e.map.objects.find((o: Anything) => o.id === tree)
		const point = e.picking.project(object!.x, e.doc.terrain.heightAt(object!.x, object!.z) + 1, object!.z)
		const box = e.canvas.getBoundingClientRect()
		return { x: box.left + point!.x, y: box.top + point!.y }
	}, ids[2])
	await page.mouse.click(at.x, at.y)
	await expect.poll(() => page.evaluate(() => [...window.__v12.editor.selection.ids('objects')])).toEqual([ids[2]])
})
