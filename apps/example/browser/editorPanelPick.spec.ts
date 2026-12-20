/**
 * A panel asks for a click in the scene (editor-panels D2): the next click goes to it with the ground, the cell and
 * what stands there, not to the tool; the pointer is told of meanwhile; Escape stops asking; every click with `many`;
 * and the asking goes with the panel as it closes
 */
import { expect, test } from './fixture'
import { openEditor, rail, sceneAt } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & {
	seen?: { picks: Anything[]; hovers: number; cancelled: number; stop?: () => void }
}

test('a panel gets the next click in the scene, with what is under it, and Escape stops asking', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const before = await page.evaluate(() => window.__v12.editor.map.objects.length)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const seen: NonNullable<typeof window.seen> = { picks: [], hovers: 0, cancelled: 0 }
		window.seen = seen
		editor.panels.add({
			id: 'test.spawn',
			name: 'Spawn',
			side: 'right',
			mount(element: HTMLElement, _editor: Anything, panel: Anything) {
				const ask = (many: boolean) =>
					(seen.stop = panel.pick({
						pick: (at: Anything) => seen.picks.push(at),
						hover: () => seen.hovers++,
						cancelled: () => seen.cancelled++,
						hint: 'Click where the wave spawns',
						many
					}))
				const button = Object.assign(document.createElement('button'), { textContent: 'Pick a spot', onclick: () => ask(false) })
				button.dataset.testPick = ''
				const every = Object.assign(document.createElement('button'), { textContent: 'Pick spots', onclick: () => ask(true) })
				every.dataset.testPickMany = ''
				element.append(button, every)
			}
		})
		// the place tool is picked: a click would put a footman down, unless a panel asks for it
		editor.setTool({ kind: 'place', type: 'footman', owner: editor.map.players[0].id })
	})
	await rail(page, 'test.spawn').click()
	await page.locator('[data-test-pick]').click()
	// the status line says what is asked, and the pointer shows it
	await expect(page.locator('[data-status-line]')).toContainText('Click where the wave spawns')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.canvas.dataset.cursor)).toBe('target')

	const at = await sceneAt(page)
	await page.mouse.move(at.x, at.y)
	await page.mouse.move(at.x + 10, at.y + 10)
	await expect.poll(() => page.evaluate(() => window.seen!.hovers)).toBeGreaterThan(0)
	await page.mouse.click(at.x, at.y)
	await expect.poll(() => page.evaluate(() => window.seen!.picks.length)).toBe(1)
	const pick = await page.evaluate(() => {
		const [pick] = window.seen!.picks
		return { ground: pick.ground, cell: pick.cell, picked: pick.picked, shift: pick.shift }
	})
	expect(pick.ground).not.toBeNull()
	expect(pick.cell).toEqual({ x: Math.floor(pick.ground.x), z: Math.floor(pick.ground.z) })
	expect(pick.picked).toBeNull()
	expect(pick.shift).toBe(false)
	// the click was the panel's, not the tool's: nothing was put down; and the asking is done
	expect(await page.evaluate(() => window.__v12.editor.map.objects.length)).toBe(before)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.status)).not.toContain('Click where the wave spawns')
	// (the place tool's pointer is a target too: what is asked is what is gone)
	expect(await page.evaluate(() => window.__v12.editor.pickRequests.active)).toBeUndefined()

	// asked again: Escape stops it, told so; the tool keeps its own Escape for after
	await page.locator('[data-test-pick]').click()
	await page.keyboard.press('Escape')
	await expect.poll(() => page.evaluate(() => window.seen!.cancelled)).toBe(1)
	expect(await page.evaluate(() => window.__v12.editor.tool.picked.kind)).toBe('place')

	// every click, until stopped; what stands there is picked too
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.edit((map: Anything) => map.objects.place('footman', editor.map.players[0].id, { x: 64, z: 64 }).id, 'A footman')
		editor.camera.lookAt({ x: 64, z: 64 })
	})
	await page.locator('[data-test-pick-many]').click()
	const middle = await sceneAt(page)
	const box = (await page.locator('canvas').first().boundingBox())!
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.click(middle.x + 80, middle.y)
	await expect.poll(() => page.evaluate(() => window.seen!.picks.length)).toBe(3)
	expect(await page.evaluate(() => window.seen!.picks.slice(1).some((pick: Anything) => pick.picked && 'object' in pick.picked))).toBe(true)
	await expect(page.locator('[data-status-line]')).toContainText('Click where the wave spawns')
	// the panel closed: no longer asked
	await page.evaluate(() => window.__v12.editor.panels.close('test.spawn'))
	await expect.poll(() => page.evaluate(() => window.seen!.cancelled)).toBe(2)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.status)).not.toContain('Click where the wave spawns')
	expect(errors).toEqual([])
})
