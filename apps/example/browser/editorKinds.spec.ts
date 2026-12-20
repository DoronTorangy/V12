/**
 * Kinds of thing of a game's own in the editor (S33e): a kind added in code as the editor goes, with a tool on the strip
 * and a key, what a new one starts as, and taken away again
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('a kind is added in code as the editor goes, with what a new one starts as, and taken away', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.kinds.add({
			id: 'my.beacons',
			name: 'Beacon',
			key: 'KeyJ',
			color: [1, 1, 0.2],
			// what a new one starts as: a name of its own, each time
			create: () => ({ name: editor.doc.names.freeName('beacon-1') })
		})
	})
	await expect(page.locator('[data-tool="thing.my.beacons"]')).toHaveAttribute('data-tip-key', 'J')
	await page.keyboard.press('KeyJ')
	const box = (await page.locator('canvas').first().boundingBox())!
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.click(box.x + box.width / 2 + 120, box.y + box.height / 2)
	const beacons = await page.evaluate(() => window.__v12.editor.doc.things.of('my.beacons'))
	expect(beacons.map((beacon: Anything) => beacon.name)).toEqual(['beacon-1', 'beacon-2'])
	// named among everything on the map, and found by the search
	expect(await page.evaluate(() => window.__v12.editor.doc.names.all().get('beacon-2'))).toEqual({ thing: beacons[1].id, kind: 'my.beacons' })
	// taken away: its tool and its key go, its things stay in the map
	await page.evaluate(() => window.__v12.editor.kinds.remove('my.beacons'))
	await expect(page.locator('[data-tool="thing.my.beacons"]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.keys.def('tool.thing.my.beacons'))).toBeUndefined()
	expect(await page.evaluate(() => (window.__v12.editor.map.data['my.beacons'] as unknown[]).length)).toBe(2)
	expect(errors).toEqual([])
})
