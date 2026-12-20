/**
 * The game's cinematics as files the editor knows (cinematic plan E4), at 2x DPR as the user sees it: a unit renamed on
 * the map is a problem of a cinematic that names it, until it is named so again; a click on the problem opens the
 * panel on the clip, selected, in the Inspector; ⌘K ("c gate") opens a cinematic at its marker; Content lists it; and a
 * change of its file on disk, outside the editor, is read again by the panel
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })

const panel = (page: Page) => page.locator('[data-cinematic-panel]')
/** The problems of this test's cinematic: the game's own cinematics may have problems of theirs (a video their file names that the repository does not carry) */
const problems = (page: Page) => page.locator('[data-problems-panel] [data-problem="cinematic"]', { hasText: 'e4.files' })
const palette = (page: Page) => page.locator('[data-search-palette]')

test('a renamed unit is a problem until fixed and opens the clip; ⌘K at a marker; Content; an outside edit read again', async ({ page }) => {
	const { readFile, rm, writeFile } = await import('node:fs/promises')
	const folder = new URL('../src/games/melee/cinematics/', import.meta.url)
	const file = new URL('e4.files.json', folder)
	await rm(file, { force: true })
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	try {
		await openEditor(page)
		await page.evaluate(async () => {
			const { editor } = window.__v12
			const [one] = editor.map.players
			let id = 0
			editor.edit((map: Anything) => (id = map.objects.place('footman', one.id, { x: 50, z: 50 }).id), 'A footman')
			editor.setName({ object: id }, 'hero')
			await editor.files.write(
				'cinematics/e4.files.json',
				{
					id: 'e4.files',
					lanes: [
						{ id: 'camera', kind: 'camera', items: [{ at: 0, value: { x: 40, z: 40, distance: 30, yaw: 0, pitch: 0.9 } }] },
						{ id: 'units', kind: 'units', items: [{ at: 1.5, unit: 'hero', clip: 'cheer' }] }
					],
					markers: [{ at: 3, name: 'gate' }]
				},
				{ now: true }
			)
			editor.dock!.open('problems')
		})
		// the cinematic read by the editor, nothing wrong with it
		await expect.poll(() => page.evaluate(() => window.__v12.editor.cinematics.ids().includes('e4.files')), { timeout: 15_000 }).toBe(true)
		await expect(problems(page)).toHaveCount(0)

		// the footman renamed: the cinematic's unit is a problem
		await page.evaluate(() => {
			const { editor } = window.__v12
			editor.setName({ object: editor.map.objects.find((object: Anything) => object.name === 'hero')!.id }, 'king')
		})
		await expect(problems(page)).toHaveCount(1)
		await expect(problems(page)).toContainText('e4.files: no unit is called "hero" on the map, Units at 1s 15f')
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/e4-problem.png` })
		// a click on it: the panel on the clip, selected, its fields in the Inspector
		await problems(page).locator('button').first().click()
		await expect(panel(page).locator('[data-item][data-lane="units"][data-index="0"][data-picked]')).toBeVisible({ timeout: 15_000 })
		await expect(page.locator('[data-inspected="cinematic"] [data-cinematic-heading]')).toHaveText(/Units clip at 1s 15f/)
		await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('1s 15f')
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/e4-opened.png` })
		// named so again: no longer a problem
		await page.evaluate(() => {
			const { editor } = window.__v12
			editor.setName({ object: editor.map.objects.find((object: Anything) => object.name === 'king')!.id }, 'hero')
		})
		await page.evaluate(() => window.__v12.editor.dock!.open('problems'))
		await expect(problems(page)).toHaveCount(0)

		// ⌘K: "c gate" finds the marker; picked, the cinematic is open at it
		await page.evaluate(() => window.__v12.editor.panels.api('cinematic')?.open(''))
		await page.keyboard.press('ControlOrMeta+KeyK')
		await expect(palette(page)).toBeVisible()
		await palette(page).getByRole('combobox').fill('c gate')
		const entry = palette(page).locator('[data-part=item]').first()
		await expect(entry).toContainText('gate')
		await expect(entry).toContainText('Marker of a cinematic')
		await page.keyboard.press('Enter')
		await expect(panel(page).locator('[data-marker="gate"][data-picked]')).toBeVisible({ timeout: 15_000 })
		await expect(panel(page).locator('[data-cinematic-time]')).toHaveText('3s')
		// a plain word that begins with the prefix's letter is not the cinematics' alone
		await page.keyboard.press('ControlOrMeta+KeyK')
		await palette(page).getByRole('combobox').fill('cliffs')
		await expect(palette(page).locator('[data-part=item]').first()).not.toContainText('Cinematic')
		await page.keyboard.press('Escape')

		// Content lists it, and opens it
		await page.evaluate(() => window.__v12.editor.dock!.open('content'))
		await expect(page.locator('[data-content-item="cinematic:e4.files"]')).toBeVisible()

		// its file changed on disk, outside the editor: the panel reads it again
		await page.evaluate(() => window.__v12.editor.dock!.open('cinematic'))
		await expect(panel(page).locator('[data-marker="gate"]')).toBeVisible()
		const text = JSON.parse(await readFile(file, 'utf8'))
		text.markers.push({ at: 4, name: 'outside' })
		await writeFile(file, `${JSON.stringify(text, null, '\t')}\n`)
		await expect(panel(page).locator('[data-marker="outside"]')).toBeVisible({ timeout: 20_000 })
		expect(errors.filter((error) => !/ECONNREFUSED|favicon/.test(error))).toEqual([])
	} finally {
		await rm(file, { force: true })
	}
})
