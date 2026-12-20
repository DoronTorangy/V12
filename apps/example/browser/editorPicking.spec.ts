/**
 * A click picks what it is on (EDF1): a tree put down as a doodad is selected by a click on its crown, well above the
 * circle it stands in on the ground, drawn as a copy and merged into its chunk alike; the ground beside it selects
 * nothing of it
 */
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

const TREE = 'trees/oak_5.glb'

test('a click on a tree’s crown selects it, copy or merged, and the ground beside it does not', async ({ page }) => {
	await openEditor(page)
	const id = await page.evaluate((model) => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad(model, { x: at.x, z: at.z })
		editor.drawing.refresh()
		editor.setTool({ kind: 'select' })
		editor.camera.setPose({ ...editor.camera.pose(), distance: 30 })
		return doodad.id
	}, TREE)
	// its model loaded
	await expect.poll(() => page.evaluate((model) => !!(window.__v12.editor as Anything).doodads.sizeOf(model), TREE), { timeout: 30_000 }).toBe(true)

	/**
	 * On the page: the top of the circle it stands in on the ground (its reach), a point of its crown (four fifths of
	 * its height), and how far from its middle the ground under that point is
	 */
	const placesOf = () =>
		page.evaluate(
			({ doodadId, model }) => {
				const editor: Anything = window.__v12.editor
				const doodad = editor.map.doodads.find((one: Anything) => one.id === doodadId)!
				// (its model's size: width, height, depth)
				const size = editor.doodads.sizeOf(model)!
				const reach = editor.doodads.reach(doodad)
				const ground = editor.doc.terrain.heightAt(doodad.x, doodad.z)
				const box = editor.canvas.getBoundingClientRect()
				let circleTop = Infinity
				for (let i = 0; i < 32; i++) {
					const turn = (i / 32) * Math.PI * 2
					const seen = editor.picking.project(doodad.x + Math.cos(turn) * reach, ground, doodad.z + Math.sin(turn) * reach)
					if (seen) circleTop = Math.min(circleTop, seen.y)
				}
				const crown = editor.picking.project(doodad.x, ground + size[1] * doodad.scale[1] * 0.8, doodad.z)!
				const under = editor.picking.groundAt(crown.x, crown.y)
				return {
					crown: { x: box.left + crown.x, y: box.top + crown.y },
					aboveCircle: circleTop - crown.y,
					groundAway: under ? Math.hypot(under.x - doodad.x, under.z - doodad.z) : Infinity,
					reach,
					beside: { x: box.left + crown.x + 300, y: box.top + crown.y }
				}
			},
			{ doodadId: id, model: TREE }
		)
	const selected = () => page.evaluate(() => [...window.__v12.editor.selection.ids('doodads')])

	// selected once, as the clicks below will: the panels that open for it (the Inspector) take their room of the view now
	// (and the view's canvas drawn at its new size, which follows a frame or two later)
	await page.evaluate((one) => window.__v12.editor.selection.replace({ doodads: [one] }), id)
	await passed(page, { of: 'editor', frames: 5 })
	await expect
		.poll(() => page.evaluate(() => (({ canvas }) => canvas.width === Math.round(canvas.clientWidth * devicePixelRatio))(window.__v12.editor)), {
			timeout: 60_000
		})
		.toBe(true)

	for (const drawn of ['copies', 'chunk']) {
		// a copy of its model's mesh while code says it is not merged, merged into its chunk once it may be
		await page.evaluate(
			({ one, copies }) =>
				((window.__v12.editor as Anything).doodads.batches = copies ? (doodad: Anything) => (doodad.id === one ? false : undefined) : undefined),
			{ one: id, copies: drawn === 'copies' }
		)
		await expect.poll(() => page.evaluate((one) => (window.__v12.editor as Anything).doodads.drawnAs(one), id), { timeout: 20_000 }).toBe(drawn)
		await page.evaluate(() => window.__v12.editor.selection.clear())
		// the select tool's handles gone with the selection (at the editor's next frame): a press where they stood is not theirs
		await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).toolOf.select.gizmo.handles.kind), { timeout: 30_000 }).toBe('none')
		// the camera come to rest at its distance first (it eases there, a frame at a time: slow in software)
		let places = await placesOf()
		await expect
			.poll(
				async () => {
					const before = places.crown
					places = await placesOf()
					return Math.hypot(places.crown.x - before.x, places.crown.y - before.y)
				},
				{ timeout: 60_000 }
			)
			.toBeLessThan(0.5)
		// the crown, at least 20 pixels above the circle it stands in: the ground behind it is past its reach, so a pick
		// by the ground under the pointer alone misses it
		expect(places.aboveCircle).toBeGreaterThanOrEqual(20)
		expect(places.groundAway).toBeGreaterThan(places.reach)
		await page.mouse.click(places.crown.x, places.crown.y)
		await expect.poll(selected).toEqual([id])
		// the ground well beside it: not it
		expect(
			await page.evaluate(({ x, y }) => {
				const { editor } = window.__v12
				const box = editor.canvas.getBoundingClientRect()
				return editor.picking.pickAt(x - box.left, y - box.top)
			}, places.beside)
		).not.toEqual({ doodad: id })
	}
})
