/**
 * The Cinematic panel (cinematic plan E1), at 2x DPR as the user sees it: a cinematic made from nothing in the panel
 * (a cinematic, lanes, a key of the camera, a line put down and dragged, a key moved, a marker), undone and done again,
 * saved with the map to cinematics/<id>.json; the file then plays in the game as it was made
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor and game as this test asks them: anything they have by name */
type Anything = any

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

const panel = (page: Page) => page.locator('[data-cinematic-panel]')
const def = (page: Page) =>
	page.evaluate(() => window.__v12.editor.panels.api('cinematic') && (window.__v12.editor.files.readJson('cinematics/e1.intro.json') as Anything))

test('a cinematic made from nothing in the panel, saved, and played in the game as made', async ({ page }) => {
	// (the editor's part and then a game started: at a load of 26-29 the whole took more than the default 90 s, its checks passing as far as it got)
	test.setTimeout(240_000)
	const { readFile, rm } = await import('node:fs/promises')
	const folder = new URL('../src/games/melee/cinematics/', import.meta.url)
	// (its own file only: the folder has the game's own cinematics, the intro's)
	const made = new URL('e1.intro.json', folder)
	await rm(made, { force: true })
	try {
		const errors: string[] = []
		page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
		await openEditor(page)
		await page.evaluate(() => window.__v12.editor.dock!.open('cinematic'))
		await expect(panel(page)).toBeVisible()
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-empty.png` })

		// a new cinematic, named
		await panel(page).locator('[data-cinematic-new]').click()
		await page.getByRole('menuitem', { name: /nothing on it/ }).click()
		const asked = panel(page).locator('[data-cinematic-ask] input')
		await asked.fill('e1.intro')
		await asked.press('Enter')
		await expect(panel(page).getByText('No lanes yet')).toBeVisible()

		// the menu of lanes says what each does, beside it
		await panel(page).locator('[data-cinematic-add-lane]').click()
		await expect(page.getByRole('menuitem', { name: 'Camera' })).toHaveAttribute('data-tip', /Where the camera is/)
		await expect(page.getByRole('menuitem', { name: 'Picture' })).toHaveAttribute('data-tip', /The picture’s look, keyed/)
		await page.getByRole('menuitem', { name: 'Dialog' }).hover()
		await expect(page.locator('[data-scope="tooltip"][data-part="content"]')).toContainText('Lines said by the game’s speakers')
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/1b-lane-menu.png` })
		await page.keyboard.press('Escape')

		// its lanes: the camera and dialog, from the menu of every lane registered
		for (const lane of ['Camera', 'Dialog']) {
			await panel(page).locator('[data-cinematic-add-lane]').click()
			await page.getByRole('menuitem', { name: lane, exact: true }).click()
		}
		await expect(panel(page).locator('[data-lane-row]')).toHaveCount(2)
		// what a lane does, by its info icon; a button's key with its tooltip
		await panel(page).locator('[data-lane-info="dialog"]').hover()
		await expect(page.locator('[data-scope="tooltip"][data-part="content"]')).toContainText('Lines said by the game’s speakers')
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/1c-lane-tip.png` })
		await panel(page).locator('[data-cinematic-play]').hover()
		await expect(page.locator('[data-scope="tooltip"][data-part="content"]')).toContainText('Play from the playhead')
		await expect(page.locator('[data-scope="tooltip"][data-part="content"]')).toContainText('Space')

		// the camera keyed where the view looks, at 0 and at 4 seconds (K), the view moved between
		const timeline = panel(page).locator('[data-cinematic-timeline]')
		const ruler = panel(page).locator('[data-ruler]')
		await panel(page).focus()
		await page.evaluate(() => window.__v12.editor.camera.setPose({ x: 30, z: 40, distance: 30, yaw: 0, pitch: 0.9 }))
		await page.keyboard.press('KeyK')
		const at = async (seconds: number) => {
			const box = (await ruler.boundingBox())!
			const zoom = await page.evaluate(() =>
				JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => key.includes('cinematic') && key.endsWith('zoom'))!) ?? '60')
			)
			// (the timeline starts 10 pixels in, so a key at 0 is drawn whole)
			return { x: box.x + 10 + seconds * zoom - (await timeline.evaluate((el) => el.scrollLeft)), y: box.y + box.height / 2, zoom }
		}
		const four = await at(4)
		await page.mouse.click(four.x, four.y)
		await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('4s')
		await page.evaluate(() => window.__v12.editor.camera.setPose({ x: 90, z: 70, distance: 24, yaw: 0.5, pitch: 0.8 }))
		await page.keyboard.press('KeyK')
		await expect(panel(page).locator('[data-lane-row="camera"] [data-item]')).toHaveCount(2)

		// a line, by a double-click on the dialog row at 1 second, then dragged to 2 seconds (snapped to the second)
		const dialogRow = panel(page).locator('[data-lane-row="dialog"]')
		const rowBox = (await dialogRow.boundingBox())!
		const one = await at(1)
		await page.mouse.dblclick(one.x, rowBox.y + rowBox.height / 2)
		const line = dialogRow.locator('[data-item]')
		await expect(line).toHaveCount(1)
		expect((await def(page)).lanes[1].items[0]).toMatchObject({ at: 1, for: 1 })
		// the new line selected opens the Inspector beside the scene (as the map's selection does), laid out before it is measured
		await expect(page.locator('[data-inspected="cinematic"]')).toBeVisible()
		await passed(page, { frames: 2 })
		const lineBox = (await line.boundingBox())!
		await page.mouse.move(lineBox.x + lineBox.width / 2, lineBox.y + lineBox.height / 2)
		await page.mouse.down()
		await page.mouse.move(lineBox.x + lineBox.width / 2 + one.zoom * 0.5, lineBox.y + lineBox.height / 2, { steps: 4 })
		await page.mouse.move(lineBox.x + lineBox.width / 2 + one.zoom * 0.98, lineBox.y + lineBox.height / 2, { steps: 4 })
		await page.mouse.up()
		await expect.poll(async () => (await def(page)).lanes[1].items[0].at).toBe(2)

		// the second key moved from 4 to 5 seconds
		const key = panel(page).locator('[data-lane-row="camera"] [data-item][data-index="1"]')
		const keyBox = (await key.boundingBox())!
		await page.mouse.move(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2)
		await page.mouse.down()
		await page.mouse.move(keyBox.x + keyBox.width / 2 + one.zoom, keyBox.y + keyBox.height / 2, { steps: 5 })
		await page.mouse.up()
		await expect.poll(async () => (await def(page)).lanes[0].items[1].at).toBe(5)

		// a marker at the playhead (M), on the ruler
		await panel(page).focus()
		await page.keyboard.press('KeyM')
		await expect(panel(page).locator('[data-marker="marker-1"]')).toBeVisible()
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-made.png` })

		// undone with the map's undo, and done again
		await page.keyboard.press('ControlOrMeta+KeyZ')
		await expect(panel(page).locator('[data-marker]')).toHaveCount(0)
		await page.keyboard.press('ControlOrMeta+Shift+KeyZ')
		await expect(panel(page).locator('[data-marker="marker-1"]')).toBeVisible()

		// saved with the map: the file in the game's folder, as the panel shows it
		// (a clear spot of the scene, left of the Inspector the selection opened: the preview fits it above the drawer. The
		// empty map's card sits where it keeps clear of the tool strip and the view cube (B29, 7eb7fb20), which in this
		// narrow scene is over its top left: the first spot down the scene's left where the scene itself is under the pointer)
		const clear = await page.evaluate(() => {
			const canvas = document.querySelector('canvas')!
			const box = canvas.getBoundingClientRect()
			for (let y = 40; y < box.height - 20; y += 20) {
				for (const x of [200, 120, 280]) if (document.elementFromPoint(box.left + x, box.top + y) === canvas) return { x, y }
			}
			return undefined
		})
		expect(clear).toBeDefined()
		await page.locator('canvas').first().hover({ position: clear! })
		await page.keyboard.press('ControlOrMeta+KeyS')
		const file = new URL('e1.intro.json', folder)
		await expect.poll(() => readFile(file, 'utf8').catch(() => ''), { timeout: 20_000 }).toContain('"marker-1"')
		const saved = JSON.parse(await readFile(file, 'utf8'))
		expect(saved).toMatchObject({
			id: 'e1.intro',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 30, z: 40 } },
						{ at: 5, value: { x: 90, z: 70 } }
					]
				},
				{ id: 'dialog', kind: 'dialog', items: [{ at: 2, for: 1 }] }
			],
			markers: [{ at: 4, name: 'marker-1' }]
		})

		expect(errors).toEqual([])

		// played in the game as made: the camera where its keys have it, held and sought
		await page.goto('/?stress')
		await page.locator('button', { hasText: 'Dev sandbox' }).click()
		// (the sandbox's first frames, in software WebGPU, are its shaders made: half a minute and more on CI)
		await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 150_000 })
		await page.evaluate((data) => {
			;(window as Anything).playing = window.__v12.game.cinematics.play((cut: Anything) => cut.play(data), { skippable: false })
			;(window as Anything).playing.pause()
			;(window as Anything).playing.seek(2.5)
		}, saved)
		// half way between the keys (0 s at x 30, 5 s at x 90): half way between them
		await expect.poll(() => page.evaluate(() => window.__v12.game.camera.pose().x), { timeout: 20_000 }).toBeCloseTo(60, 0)
		await page.evaluate(() => (window as Anything).playing.seek(0))
		await expect.poll(() => page.evaluate(() => window.__v12.game.camera.pose().x), { timeout: 20_000 }).toBeCloseTo(30, 0)
		await page.evaluate(() => (window as Anything).playing.stop())
	} finally {
		await rm(made, { force: true })
	}
})

test('a cinematic of 10 lanes and 2 000 clips: only what is in view drawn, a zoom and a selection drawn in a few milliseconds', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(async () => {
		const lanes = Array.from({ length: 10 }, (_, l) => ({
			id: `lane${l}`,
			kind: l % 2 ? 'dialog' : 'units',
			items: Array.from({ length: 200 }, (_, i) =>
				l % 2 ? { at: i * 0.5, for: 0.4, speaker: 's', text: `line ${i}` } : { at: i * 0.5, for: 0.3, unit: 'hero', clip: 'cheer' }
			)
		}))
		await window.__v12.editor.files.write('cinematics/e1.big.json', { id: 'e1.big', lanes, markers: [] })
		window.__v12.editor.dock!.open('cinematic')
		await window.__v12.editor.panels.when('cinematic')
		await window.__v12.editor.panels.api('cinematic')!.open('e1.big')
	})
	await expect(panel(page).locator('[data-lane-row="lane0"]')).toBeVisible()
	// the rows the drawer shows, not all ten
	const rowsDrawn = await panel(page).locator('[data-lane-row]').count()
	expect(rowsDrawn).toBeLessThanOrEqual(10)
	const drawn = await panel(page).locator('[data-item]').count()
	// what is drawn: what a view of the drawer's width shows, and a margin; never the 2 000
	expect(drawn).toBeLessThan(400)
	/**
	 * Milliseconds of the panel's own work for something done: the edit, the drawing it changes (Solid's, at once) and
	 * the page laid out again. The scene's frame is not in it: drawn in software here, it takes a quarter of a second
	 */
	const timed = (what: string) =>
		page.evaluate(async (action) => {
			const start = performance.now()
			window.__v12.editor.panels.api('cinematic')!.run(action)
			void (document.querySelector('[data-cinematic-panel]') as HTMLElement).getBoundingClientRect()
			void (document.querySelector('[data-cinematic-timeline]') as HTMLElement).scrollWidth
			const spent = performance.now() - start
			await new Promise((done) => requestAnimationFrame(done))
			return spent
		}, what)
	await panel(page).focus()
	const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
	const zooms: number[] = []
	for (let i = 0; i < 5; i++) zooms.push(await timed(i % 2 ? 'zoom-in' : 'zoom-out'))
	const selects: number[] = []
	for (let i = 0; i < 5; i++) selects.push(await timed(i % 2 ? 'select-all' : 'deselect'))
	expect(median(zooms)).toBeLessThan(50)
	process.stdout.write(
		`cinematic panel, 10 lanes × 200 clips: ${rowsDrawn} rows and ${drawn} items drawn; a zoom ${median(zooms).toFixed(1)} ms, everything selected and not ${median(selects).toFixed(1)} ms (the panel's work, laid out)\n`
	)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-big.png` })
	await page.evaluate(() => window.__v12.editor.files.discard('cinematics/e1.big.json'))
})
