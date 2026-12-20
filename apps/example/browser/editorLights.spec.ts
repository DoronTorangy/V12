/**
 * Lights in the editor (lights-plan L4): the light tool (I) puts one down where the map is clicked, the Inspector sets
 * it every way, the history takes it back, the Hierarchy lists it, Delete takes it away; the Look panel's Lights says
 * how they all go; a torch of the game's scenery put out on its own, in the Inspector
 */
import { expect, passed, test } from './fixture'
import { openEditor, rail, sceneAt } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('a light is put down with its tool, set in the Inspector, taken back, listed and deleted', async ({ page }) => {
	await openEditor(page)
	const lights = () => page.evaluate(() => window.__v12.editor.doc.look.lights.map((light: Anything) => ({ ...light })))
	await page.locator('[data-tool-strip]').click({ position: { x: 1, y: 1 } })
	await page.keyboard.press('i')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('light')

	// a click puts one down, selected, set in the Inspector
	const at = await sceneAt(page)
	await page.mouse.click(at.x, at.y)
	await expect.poll(async () => (await lights()).length).toBe(1)
	const editor = page.locator('[data-light-editor]').first()
	await expect(editor).toBeVisible()
	// (the Inspector slides in as the light is selected: picked once it stands)
	await expect(async () => {
		await editor.getByRole('combobox', { name: 'Shape of the light' }).click()
		await page.locator('[data-part=item]:visible', { hasText: 'A cone (spot)' }).click({ timeout: 2000 })
	}).toPass({ timeout: 20_000 })
	await expect.poll(async () => (await lights())[0].kind).toBe('spot')
	// drawn as the map says, in the editor's scene
	expect(await page.evaluate(() => window.__v12.editor.drawing.environment.mapLights!.of(window.__v12.editor.doc.look.lights[0].id)!.def.kind)).toBe(
		'spot'
	)

	// taken back, step by step
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(async () => (await lights())[0].kind).toBeUndefined()

	// listed in the Hierarchy, under Lights
	await rail(page, 'hierarchy').click()
	await expect(page.getByRole('treeitem', { name: /^Lights/ }).first()).toBeVisible()

	// Delete takes the one selected away
	await page.evaluate(() => window.__v12.editor.selection.showTarget({ light: window.__v12.editor.doc.look.lights[0].id }))
	await page.locator('canvas').first().focus()
	await page.keyboard.press('Delete')
	await expect.poll(async () => (await lights()).length).toBe(0)
})

test("the Look panel says how every light goes, and a torch of the game's is put out on its own", async ({ page }) => {
	await openEditor(page)
	// all of them dimmer, as the map says
	await page.evaluate(() => window.__v12.editor.edit((editor: Anything) => editor.look.setEnvironment({ lamps: { brightness: 0.5 } })))
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.drawing.lights as Anything).look.brightness)).toBe(0.5)

	// a torch: its flame's light, put out for this one in the Inspector
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		const doodad = editor.doc.markers.addDoodad('dungeon/torch.glb', { x: at.x, z: at.z })
		editor.drawing.refresh()
		editor.selection.showTarget({ doodad: doodad.id })
		return doodad.id
	})
	const fields = page.locator('[data-light-fields]').first()
	await expect(fields).toBeVisible()
	await fields.getByText('On', { exact: true }).first().click()
	await expect.poll(() => page.evaluate((doodad) => window.__v12.editor.doc.markers.doodad(doodad)?.light?.on, id)).toBe(false)
	await expect.poll(() => page.evaluate(() => (window.__v12.editor.drawing.lights as Anything).named('flame')[0]?.def.on)).toBe(false)
})

test('a light is picked by a click on its mark and dragged with the select tool, near or far; its numbers step with the arrows, kept in focus', async ({
	page
}) => {
	await openEditor(page)
	// a unit just behind it: the mark is still what a click on it picks
	const id = await page.evaluate(() => {
		const { editor } = window.__v12
		const at = editor.camera.focus
		editor.edit((map: Anything) => void map.objects.place('footman', editor.map.players[0].id, { x: at.x, z: at.z + 0.6 }))
		const light = editor.doc.look.addLight({ x: at.x, z: at.z }, editor.tool.newLight)
		editor.drawing.refresh()
		editor.setTool({ kind: 'select' })
		return light.id
	})
	/** Where its mark is on the page */
	const markOf = () =>
		page.evaluate((light) => {
			const { editor } = window.__v12
			const shown = editor.doc.look.lights.find((each: Anything) => each.id === light)
			const at = editor.picking.project(shown!.x, editor.doc.terrain.heightAt(shown!.x, shown!.z), shown!.z)
			const box = editor.canvas.getBoundingClientRect()
			return { x: box.left + at!.x, y: box.top + at!.y, light: { x: shown!.x, z: shown!.z } }
		}, id)
	for (const distance of [30, 120]) {
		await page.evaluate((far) => window.__v12.editor.camera.setPose({ ...window.__v12.editor.camera.pose(), distance: far }), distance)
		await page.evaluate(() => window.__v12.editor.selection.clear())
		await passed(page, { of: 'editor', frames: 3 })
		const mark = await markOf()
		await page.mouse.click(mark.x, mark.y)
		await expect.poll(() => page.evaluate(() => [...window.__v12.editor.selection.ids('lights')])).toEqual([id])
	}
	// dragged: moved, as one step
	await page.evaluate(() => window.__v12.editor.camera.setPose({ ...window.__v12.editor.camera.pose(), distance: 40 }))
	// (the view where the camera now is: drawn at the editor's next frames, which is where the mark is projected from)
	await passed(page, { of: 'editor', frames: 3 })
	const from = await markOf()
	await page.mouse.move(from.x, from.y)
	// (the ground under the pointer is picked at the editor's frames: the press needs it)
	await passed(page, { of: 'editor', frames: 3 })
	await page.mouse.down()
	// a frame of the editor's at each step: the drag goes by what the pointer picks at each (a page drawn in software is slow)
	for (let step = 1; step <= 6; step++) {
		await page.mouse.move(from.x + step * 10, from.y)
		await passed(page, { of: 'editor', frames: 2 })
	}
	await page.mouse.up()
	await expect.poll(async () => Math.abs((await markOf()).light.x - from.light.x)).toBeGreaterThan(1)

	// its x stepped twice with the arrows, the field still in focus
	const x = page.locator('[data-light-editor] input[role=spinbutton]').first()
	await x.focus()
	const before = Number(await x.inputValue())
	await page.keyboard.press('ArrowUp')
	await page.keyboard.press('ArrowUp')
	await expect(x).toBeFocused()
	// (a step of half a cell each)
	await expect.poll(async () => Number(await x.inputValue())).toBe(before + 1)
})
