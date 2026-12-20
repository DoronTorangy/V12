/**
 * Capture points in the editor (master plan FI2): the kind the client gives (`captureKind`) is on the editor's strip with
 * its key, puts a thing of the `capture` kind down with a click, drawn as a ring as far as it reaches, with its fields
 * in the Inspector; the map keeps it, and the rules read it (Play here)
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('a capture point is placed from the strip, has its fields, and is kept with the map', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// on the strip, on its key
	const tool = page.locator('[data-tool="thing.capture"]')
	await expect(tool).toBeVisible()
	await expect(tool).toHaveAttribute('data-tip-key', 'U')
	await page.keyboard.press('KeyU')
	const box = (await page.locator('canvas').first().boundingBox())!
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
	const points = await page.evaluate(() => window.__v12.editor.doc.things.of('capture'))
	expect(points).toHaveLength(1)
	// the map keeps it under its kind, where the rules read it with the fields' defaults
	expect(await page.evaluate(() => (window.__v12.editor.map.data.capture as unknown[]).length)).toBe(1)
	// its fields in the Inspector: the reach, the seconds, what it does contested, whose it is
	const section = page.locator('[data-things="capture"]')
	await expect(section).toBeVisible()
	for (const field of ['Reach', 'Seconds to take', 'While contested', 'Whose at the start']) await expect(section.getByText(field)).toBeVisible()
	// its reach is what the ring is drawn as: a field of the kind, changed in code as the Inspector would
	await page.evaluate(() => {
		const point = window.__v12.editor.doc.things.of('capture')[0]
		window.__v12.editor.edit((map: Anything) => map.things.setThing('capture', point.id, { data: { ...point.data, radius: 9 } }), 'Reach')
	})
	expect(await page.evaluate(() => window.__v12.editor.doc.things.of('capture')[0]!.data!.radius)).toBe(9)
	expect(errors).toEqual([])
})
