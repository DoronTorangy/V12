/**
 * The Cinematic panel's transport and live preview (cinematic plan E2), at 2x DPR as the user sees it: the playhead
 * dragged along the ruler moves the editor's camera, the letterbox in the picture itself and the dialog box over the
 * view, live and backwards too; played at 2× it goes twice as fast as at 1×, and stops at the end; a loop between in
 * (I) and out (O) plays over and over and Stop goes back to the in point; Play in game plays the cinematic as it is in
 * the panel on the game played here, where its units are the world's (a unit named on the map found by its name)
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import sharp from 'sharp'
import { drawn } from './pixels'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

const panel = (page: Page) => page.locator('[data-cinematic-panel]')
const preview = <T>(page: Page, read: (preview: Anything) => T) =>
	page.evaluate(
		(code) => new Function('preview', `return (${code})(preview)`)(window.__v12.editor.panels.api('cinematic')!.preview),
		read.toString()
	) as Promise<T>

/** The mean colour of a band of a picture: rows `y0..y1` and columns `x0..x1` as shares of it */
async function band(png: Buffer, x0: number, x1: number, y0: number, y1: number): Promise<number> {
	const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
	let sum = 0
	let n = 0
	for (let y = Math.floor(info.height * y0); y < Math.floor(info.height * y1); y += 2)
		for (let x = Math.floor(info.width * x0); x < Math.floor(info.width * x1); x += 2) {
			const i = (y * info.width + x) * info.channels
			sum += data[i] + data[i + 1] + data[i + 2]
			n++
		}
	return sum / Math.max(n, 1)
}

test('scrubbing previews the camera, the letterbox and the line live; 2× is twice as fast; a loop; Play in game', async ({ page }) => {
	// (Play here's game starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	// a footman named on the map, and a cinematic that talks of it
	await page.evaluate(async () => {
		const { editor } = window.__v12
		let id = 0
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			// somewhere for each side to start, so that it can be played here
			map.players.setStart(one.id, { x: 20, z: 20 })
			map.players.setStart(two.id, { x: 100, z: 100 })
			id = map.objects.place('footman', one.id, { x: 50, z: 50 }).id
		}, 'A footman')
		editor.setName({ object: id }, 'hero')
		await editor.files.write('cinematics/e2.preview.json', {
			id: 'e2.preview',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 30, z: 30, distance: 30, yaw: 0, pitch: 0.9 } },
						{ at: 4, value: { x: 90, z: 70, distance: 24, yaw: 0.5, pitch: 0.8 } }
					]
				},
				{ id: 'screen', kind: 'screen', items: [{ at: 1, for: 2, letterbox: 4, in: 0, out: 0 }] },
				{ id: 'dialog', kind: 'dialog', items: [{ at: 1.5, for: 1, speaker: 'hero', text: 'Hold the line.' }] },
				{ id: 'units', kind: 'units', items: [{ at: 0, for: 4, unit: 'hero', tint: [1, 0.2, 0.2] }] }
			],
			markers: [],
			play: { letterbox: false }
		})
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('e2.preview')
	})
	await expect(panel(page).locator('[data-lane-row="camera"]')).toBeVisible()
	const canvas = page.locator('canvas').first()
	await expect.poll(async () => drawn(await canvas.screenshot()), { timeout: 120_000 }).toBe(true)

	// the playhead dragged along the ruler, from 0 to 2 seconds: the camera half way, the bars, the line
	const ruler = panel(page).locator('[data-ruler]')
	const timeline = panel(page).locator('[data-cinematic-timeline]')
	const at = async (seconds: number) => {
		const box = (await ruler.boundingBox())!
		const zoom = await page.evaluate(() =>
			JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => key.includes('cinematic') && key.endsWith('zoom'))!) ?? '60')
		)
		return { x: box.x + 10 + seconds * zoom - (await timeline.evaluate((el) => el.scrollLeft)), y: box.y + box.height / 2 }
	}
	const zero = await at(0)
	const two = await at(2)
	await page.mouse.move(zero.x, zero.y)
	await page.mouse.down()
	await page.mouse.move(two.x, two.y, { steps: 8 })
	await page.mouse.up()
	await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('2s')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.camera.pose().x), { timeout: 60_000 }).toBeCloseTo(60, 0)
	await expect.poll(() => preview(page, (p) => p.screen.on)).toBe(true)
	// the scene fitted above the drawer while the preview shows: the bars' share is of what is left
	const size = (await canvas.boundingBox())!
	const drawer = (await panel(page).boundingBox())!
	expect(size.y + size.height).toBeLessThanOrEqual(drawer.y + 1)
	const share = (1 - size.width / size.height / 4) / 2
	expect(share).toBeGreaterThan(0.05)
	const box = page.locator('[data-cinematic-preview-hud] [data-dialog]')
	await expect(box).toContainText('Hold the line.')
	await expect.poll(async () => band(await canvas.screenshot(), 0.5, 0.95, 0.02, share * 0.8), { timeout: 90_000 }).toBeLessThan(10)
	expect(await band(await canvas.screenshot(), 0.5, 0.95, 0.4, 0.6)).toBeGreaterThan(10)
	expect(await band(await canvas.screenshot(), 0.3, 0.8, 1 - share * 0.8, 0.98)).toBeLessThan(10)
	// the box is inside the picture, above the bottom bar
	const boxAt = (await box.boundingBox())!
	expect(boxAt.y + boxAt.height).toBeLessThan(size.y + size.height * (1 - share * 0.9))
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2-scrubbed.png` })

	// back to half a second: no bars, no line, the camera near its first key
	await page.mouse.click((await at(0.5)).x, zero.y)
	await expect(box).toHaveCount(0)
	await expect.poll(() => preview(page, (p) => p.screen.state.bars.kind)).toBe('none')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.camera.pose().x)).toBeCloseTo(37.5, 0)
	await expect.poll(async () => band(await canvas.screenshot(), 0.5, 0.95, 0.02, share * 0.8), { timeout: 90_000 }).toBeGreaterThan(10)

	/** The preview's seconds against the editor's own over `frames` frames of it, while it plays */
	const pace = (frames: number) =>
		page.evaluate(
			(count) =>
				new Promise<number>((done) => {
					const { preview } = window.__v12.editor.panels.api('cinematic')!
					const from = preview.time
					let spent = 0
					let n = 0
					const off = window.__v12.editor.screen.onFrame((dt: number) => {
						spent += dt
						if (++n < count) return
						off()
						// (the frame's own step of the preview is after this hook)
						requestAnimationFrame(() => done((preview.time - from) / spent))
					})
				}),
			frames
		)
	await panel(page).focus()
	await page.keyboard.press('Home')
	await page.keyboard.press('Space')
	expect(await preview(page, (p) => p.running())).toBe(true)
	const once = await pace(10)
	await page.keyboard.press('Space')
	await page.keyboard.press('Home')
	await panel(page).locator('[data-cinematic-speed]').click()
	await page.getByRole('menuitem', { name: '2×' }).click()
	await panel(page).focus()
	await page.keyboard.press('Space')
	const twice = await pace(10)
	process.stdout.write(`the preview's pace against the editor's time: ${once.toFixed(2)} at 1×, ${twice.toFixed(2)} at 2×\n`)
	expect(twice / once).toBeGreaterThan(1.6)
	expect(twice / once).toBeLessThan(2.4)
	// at 4×, on to the end, where it stops
	await panel(page).focus()
	await page.keyboard.press('Shift+Period')
	await expect.poll(() => preview(page, (p) => p.rate)).toBe(4)
	await expect.poll(() => preview(page, (p) => p.running()), { timeout: 60_000 }).toBe(false)
	await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('4s')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.camera.pose().x)).toBeCloseTo(90, 0)

	// a loop from 1 to 2 seconds: I and O at the playhead, L, played over and over; Stop goes back to the in point
	await page.keyboard.press('Shift+Comma')
	await page.keyboard.press('Shift+Comma')
	await page.mouse.click((await at(1)).x, zero.y)
	await panel(page).focus()
	await page.keyboard.press('KeyI')
	await page.mouse.click((await at(2)).x, zero.y)
	await panel(page).focus()
	await page.keyboard.press('KeyO')
	await page.keyboard.press('KeyL')
	await expect(panel(page).locator('[data-loop="on"]')).toBeVisible()
	await page.keyboard.press('Space')
	await page.waitForFunction(() => window.__v12.editor.panels.api('cinematic')!.preview.time > 1.6, undefined, { timeout: 30_000 })
	await page.waitForFunction(() => window.__v12.editor.panels.api('cinematic')!.preview.time < 1.4, undefined, { timeout: 30_000 })
	expect(await preview(page, (p) => p.running())).toBe(true)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2-loop.png` })
	await panel(page).locator('[data-cinematic-stop]').click()
	expect(await preview(page, (p) => p.running())).toBe(false)
	await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('1s')

	// Play in game: Play here starts, and the cinematic plays there as it is in the panel, its unit the world's
	await panel(page).locator('[data-cinematic-play-in-game]').click()
	await page.waitForFunction(() => window.__v12.editor.played?.cinematics.current?.id === 'e2.preview', undefined, { timeout: 120_000 })
	const hero = await page.evaluate(() => window.__v12.editor.played!.cinematics.current!.cut.entity('hero'))
	expect(typeof hero).toBe('number')
	// the preview waits while the game plays
	expect(await preview(page, (p) => p.cut)).toBeUndefined()
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2-in-game.png` })
	await page.evaluate(() => window.__v12.editor.shell.stop!())
	await page.waitForFunction(() => !window.__v12.editor.played)
	expect(errors).toEqual([])
	await page.evaluate(() => window.__v12.editor.files.discard('cinematics/e2.preview.json'))
})
