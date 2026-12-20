/**
 * The Cinematic panel's preview opened in the same tick as a map's draft is thrown away and a seek (FK1), on a page
 * opened fresh each time: the screen's pass is on, with its bars, and draws. What FK1 saw as "no
 * screen" was the screen drawn as asked: a 2.39 letterbox in a preview fitted above the drawer, whose frame is wider
 * than 2.39, has no bars (bars go above and below only where the picture is wider than the frame), and a tint left
 * white changes nothing. So the bars are read with a ratio wider than any frame (4), and the tint in red
 */
import type { Page } from '@playwright/test'
import sharp from 'sharp'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

test.use({ deviceScaleFactor: 2 })

/** The mean of the red and of the green of a part of the canvas, as shares of it */
async function colours(page: Page, x0: number, x1: number, y0: number, y1: number): Promise<{ red: number; green: number; all: number }> {
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	const png = await page.screenshot({
		clip: { x: box.x + box.width * x0, y: box.y + box.height * y0, width: box.width * (x1 - x0), height: box.height * (y1 - y0) }
	})
	const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
	let red = 0
	let green = 0
	let blue = 0
	const n = data.length / info.channels
	for (let i = 0; i < data.length; i += info.channels) {
		red += data[i]
		green += data[i + 1]
		blue += data[i + 2]
	}
	return { red: red / n, green: green / n, all: (red + green + blue) / n }
}

/** The drafts the browser keeps now (IndexedDB's `drafts`, in the app's database) */
const draftsKept = (page: Page) =>
	page.evaluate(async () => {
		for (const { name } of await indexedDB.databases()) {
			if (!name) continue
			const database = await new Promise<IDBDatabase>((resolve, reject) => {
				const request = indexedDB.open(name)
				request.onsuccess = () => resolve(request.result)
				request.onerror = () => reject(request.error)
			})
			try {
				if (!database.objectStoreNames.contains('drafts')) continue
				const request = database.transaction('drafts', 'readonly').objectStore('drafts').count()
				return await new Promise<number>((resolve, reject) => {
					request.onsuccess = () => resolve(request.result)
					request.onerror = () => reject(request.error)
				})
			} finally {
				database.close()
			}
		}
		return 0
	})

test('the preview opened as a draft is thrown away, with a seek in the same tick, draws its screen: three fresh pages', async ({ page }) => {
	// (three fresh pages, each drawing its first frames in software WebGPU: their shaders made, many seconds each)
	test.setTimeout(480_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	for (let round = 0; round < 3; round++) {
		// a draft of the map, kept now; then the editor opened again, as after a crash, offering it
		await openEditor(page)
		await page.evaluate(() => {
			const { editor } = window.__v12
			editor.doc.objects.place('footman', 1, { x: 8, z: 8 })
			;(editor.mapFiles as unknown as { keepDraft(): void }).keepDraft()
		})
		// (written to IndexedDB without being waited for: kept before the page goes)
		await expect.poll(() => draftsKept(page), { timeout: 10_000 }).toBeGreaterThan(0)
		await openEditor(page)
		await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).drafts.length), { timeout: 20_000 }).toBeGreaterThan(0)
		await page.evaluate(async () => {
			const editor = window.__v12.editor as Anything
			editor.dock.open('cinematic')
			await editor.panels.when('cinematic')
			await editor.files.write('cinematics/fk1.preview.json', {
				id: 'fk1.preview',
				lanes: [
					{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 4, letterbox: 4, tint: 0.6, tintColor: '#ff0000', vignette: 0.3, in: 0, out: 0 }] }
				],
				markers: [],
				play: { letterbox: false }
			})
			// in one tick: the draft thrown away, the cinematic opened, a seek
			const [draft] = editor.drafts
			editor.mapFiles.takeDraft(draft, false)
			const api = editor.panels.api('cinematic')
			const opened = api.open('fk1.preview')
			api.preview.seek(1)
			await opened
			api.preview.seek(1)
		})
		const state = () =>
			page.evaluate(() => {
				const editor = window.__v12.editor as Anything
				const { screen } = editor.panels.api('cinematic').preview
				// drawn by the renderer's stages: the frame the pass wrote them this frame
				return { on: screen.on, bars: (screen.drawn?.bars?.kind ?? 'none') !== 'none' }
			})
		await expect.poll(state, { timeout: 40_000 }).toEqual({ on: true, bars: true })
		// the bars above (the picture is narrower than any frame at 4), and the picture between them in red
		await expect.poll(async () => (await colours(page, 0.6, 0.9, 0.02, 0.06)).all, { timeout: 90_000 }).toBeLessThan(10)
		await expect
			.poll(
				async () => {
					const { red, green } = await colours(page, 0.72, 0.8, 0.3, 0.32)
					return red > green * 1.5
				},
				{ timeout: 90_000 }
			)
			.toBe(true)
	}
	expect(errors).toEqual([])
})
