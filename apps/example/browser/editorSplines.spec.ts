/**
 * Splines for roads and rivers (EQ19), as the user does it: a path laid out with the path tool, its bed carved and
 * painted from the path's options (width, depth, ground, water), a point of it dragged and the bed carved again where
 * it went, one step undone
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any

/** Where a place of the ground is on the page */
const screenOf = (page: Anything, at: { x: number; z: number }) =>
	page.evaluate(({ x, z }: { x: number; z: number }) => {
		const editor = window.__v12.editor
		const on = editor.picking.project(x, editor.doc.terrain.heightAt(x, z), z)
		const box = editor.canvas.getBoundingClientRect()
		return on && { x: box.left + on.x, y: box.top + on.y }
	}, at) as Promise<{ x: number; y: number }>

/** The terrain at a corner and in a cell, and the map's own land there */
const groundAt = (page: Anything, at: { x: number; z: number }) =>
	page.evaluate(({ x, z }: { x: number; z: number }) => {
		const editor = window.__v12.editor
		const { map, doc } = editor
		return {
			height: doc.terrain.heights[z * (map.width + 1) + x],
			land: map.ground[z * (map.width + 1) + x],
			water: doc.terrain.water[z * map.width + x],
			tile: doc.terrain.tiles[z * map.width + x]
		}
	}, at)

test('a road laid out with a profile is carved and painted as it is edited, a point dragged carves it again, undone', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a map with a rise along it, looked at from above
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const map = editor.newMap(64)
		const row = map.width + 1
		for (let z = 0; z <= map.depth; z++) for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = 1.5 + Math.sin(x / 5)
		editor.open(map, undefined)
		editor.camera.lookAt({ x: 32, z: 32 })
		editor.setTool({ kind: 'path' })
	})
	// the new map and the camera drawn before the clicks (in software a frame is long, and a click is the tool's on the next)
	await passed(page, { of: 'editor', frames: 3 })
	// three clicks lay a path out across the map
	for (const x of [24, 32, 40]) {
		const at = await screenOf(page, { x, z: 32 })
		await page.mouse.click(at.x, at.y)
	}
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.paths[0]?.points.length)).toBe(3)
	await page.evaluate(() => window.__v12.editor.dock!.open('markers'))
	const plain = await groundAt(page, { x: 32, z: 32 })
	// its bed, from the path's options: carved, deep enough for water, painted
	await page.getByText('Carves its bed').click()
	const bed = page.locator('[data-path-profile]')
	await expect(bed).toBeVisible()
	const depth = bed.getByRole('spinbutton', { name: 'Depth' })
	await depth.fill('1.5')
	await depth.press('Enter')
	await bed.getByText('Water in it').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.paths[0].profile)).toEqual({ banks: 2, depth: 1.5, water: true })
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const path = editor.map.paths[0]
		editor.edit((map: Anything) => map.markers.setPath(path.id, { profile: { ...path.profile, ground: editor.registry.tiles[1].id } }), 'Its ground')
	})
	const carved = await groundAt(page, { x: 32, z: 32 })
	expect(carved.height).toBeLessThan(plain.height - 1)
	// the map's own land as it was; the water in the bed; painted
	expect(carved.land).toBe(plain.land)
	expect(carved.water).toBe(2)
	expect(carved.tile).not.toBe(plain.tile)
	// the middle point dragged north: the bed goes with it, one step
	const steps = await page.evaluate(() => window.__v12.editor.doc.steps.undo.length)
	const from = await screenOf(page, { x: 32, z: 32 })
	const to = await screenOf(page, { x: 32, z: 40 })
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move(to.x, to.y, { steps: 8 })
	await page.mouse.up()
	const moved = await page.evaluate(() => window.__v12.editor.map.paths[0].points[1])
	expect(moved.z).toBeGreaterThan(37)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo.length)).toBe(steps + 1)
	expect(await page.evaluate(() => window.__v12.editor.doc.steps.undo[0])).toMatch(/Move a point/)
	const there = await groundAt(page, { x: 32, z: Math.round(moved.z) })
	expect(there.water).toBe(2)
	expect((await groundAt(page, { x: 32, z: 32 })).water).toBe(0)
	// undone: the point and its bed where they were
	await page.evaluate(() => window.__v12.editor.undo())
	expect(await page.evaluate(() => window.__v12.editor.map.paths[0].points[1].z)).toBe(32)
	const back = await groundAt(page, { x: 32, z: 32 })
	expect(back.water).toBe(2)
	expect(back.height).toBeCloseTo(carved.height, 5)
	expect(errors).toEqual([])
})
