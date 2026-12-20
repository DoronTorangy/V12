/**
 * Grass in patches in the editor: a style of the bushes' layer changed on a large map of grass is laid at once, the
 * editor staying quick
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

test('a style changed on a 256 map of 60% grass lays at once: the editor stays quick', async ({ page }) => {
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// the meadow: 256 across, 60% of it the bushes' first style by a hash of the cell, the second over four chunks in the middle
	await page.evaluate(() => {
		const editor = window.__v12.editor
		const map = editor.newMap(256)
		const cells = new Uint8Array(256 * 256)
		for (let c = 0; c < cells.length; c++) if (Math.imul(c + 1, 2654435761) >>> 0 < 0.6 * 2 ** 32) cells[c] = 1
		for (let z = 112; z < 144; z++) for (let x = 112; x < 144; x++) if (cells[z * 256 + x]) cells[z * 256 + x] = 2
		map.cells = { bush: cells }
		map.definitions = { cellLayers: { bush: { values: { 2: { name: 'Tall' } } } } }
		editor.open(map, undefined, undefined)
	})
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.width)).toBe(256)
	const stats = () => page.evaluate(() => (window.__v12.editor.drawing.cellLayers.of('bush')[0] as Anything)?.stats)
	// laid, a few chunks a frame, the nearest the camera first (those far off as they come into reach)
	await expect.poll(async () => (await stats())?.chunks ?? 0, { timeout: 120_000 }).toBeGreaterThan(16)
	await page.waitForTimeout(3000)
	const laid = await stats()
	console.log(`the meadow: ${laid.chunks} chunks, ${laid.instances} tufts`)
	// what one change of a style's look takes, the map's look set and its four chunks laid at once; and one of the layer's
	const timed = (change: 'style' | 'layer', times: number) =>
		page.evaluate(
			({ change, times }) => {
				const editor = window.__v12.editor
				const took: number[] = []
				for (let i = 0; i < times; i++) {
					const start = performance.now()
					if (change === 'style') editor.styles.setStyleLook('bush', 2, { height: 2 + i * 0.1, tip: [0.9, 0.6 - i * 0.02, 0.2] }, 'map')
					else editor.edit((doc) => doc.look.setEnvironment({ bushes: { bush: { density: 2 + (i % 3) } } }), 'Density')
					took.push(performance.now() - start)
				}
				return took.sort((a, b) => a - b)
			},
			{ change, times }
		)
	const style = await timed('style', 9)
	const layer = await timed('layer', 3)
	const median = (list: number[]) => list[Math.floor(list.length / 2)]!
	console.log(`a style's look, 9 changes: median ${median(style).toFixed(1)} ms, worst ${style.at(-1)!.toFixed(1)} ms`)
	console.log(`the layer's density, 3 changes: median ${median(layer).toFixed(1)} ms`)
	test.info().annotations.push({ type: 'style ms', description: style.map((each) => each.toFixed(1)).join(', ') })
	test.info().annotations.push({ type: 'layer ms', description: layer.map((each) => each.toFixed(1)).join(', ') })
	// laid at once, a few chunks: well under a frame's worth of a slow machine (the numbers are in the run's notes)
	expect(median(style)).toBeLessThan(250)
	expect(errors).toEqual([])
})
