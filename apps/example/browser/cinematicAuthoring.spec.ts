/**
 * The Cinematic panel's tools for the one who writes a cinematic (CN40-CN43), on the page: a template put in from the
 * Insert menu, the script's lines typed into and added to with the keyboard, the lines downloaded as subtitles, and a
 * camera move recorded as the view is flown while the cinematic plays
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

const panel = (page: Page) => page.locator('[data-cinematic-panel]')
/** The cinematic as the panel shows it */
const shown = (page: Page) =>
	page.evaluate(() => window.__v12.editor.files.readJson('cinematics/au.talk.json') as Promise<{ lanes: { kind: string; items: Anything[] }[] }>)
const lane = async (page: Page, kind: string) => (await shown(page)).lanes.find((each) => each.kind === kind)

test('a template put in, its lines written in the script, exported as subtitles, and the camera recorded as it plays', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	await page.evaluate(async () => {
		const { editor } = window.__v12
		// (a change of the game's files, never saved: the folder on disk is left as it is)
		await editor.files.write('cinematics/au.talk.json', { id: 'au.talk', length: 14, lanes: [], markers: [] })
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('au.talk')
	})

	// Insert › Dialog exchange: the lanes it needs made, its lines and keys at the playhead
	await panel(page).locator('[data-cinematic-insert]').click()
	await page.getByRole('menuitem', { name: 'Dialog exchange' }).click()
	await expect(page.locator('[data-lane-row="dialog"]')).toBeVisible()
	expect((await lane(page, 'dialog'))!.items).toHaveLength(4)
	expect((await lane(page, 'camera'))!.items).toHaveLength(4)

	// the script: a row a line; typed into, Enter adds one after and takes the keyboard there
	await panel(page).locator('[data-cinematic-script-toggle]').click()
	const rows = panel(page).locator('[data-cinematic-script] [data-script-field="text"]')
	await expect(rows).toHaveCount(4)
	await rows.nth(1).fill('We ride at dawn.')
	await expect.poll(async () => (await lane(page, 'dialog'))!.items[1].text).toBe('We ride at dawn.')
	await rows.nth(1).press('Enter')
	await expect(rows).toHaveCount(5)
	await page.keyboard.type('And not before.')
	await expect.poll(async () => (await lane(page, 'dialog'))!.items.map((item: Anything) => item.text)).toContain('And not before.')
	// one step of the history for the typing: undone, the words before
	await page.keyboard.press('Escape')
	await panel(page).locator('[data-cinematic-script-toggle]').click()
	await expect(panel(page).locator('[data-cinematic-script]')).toHaveCount(0)

	// copied as code: the words just typed are in the script on the clipboard
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
	await panel(page).locator('[data-cinematic-copy-code]').click()
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('And not before.')
	expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
		/^'au\.talk': async \(cut\) => \{\n\tawait cut\.play\(\{\n\t\tid: 'au\.talk',/
	)

	// subtitles downloaded
	await panel(page).locator('[data-cinematic-subtitles]').click()
	const downloading = page.waitForEvent('download')
	await page.getByRole('menuitem', { name: 'Export subtitles (.vtt)' }).click()
	const download = await downloading
	expect(download.suggestedFilename()).toBe('au.talk.vtt')
	const { readFile } = await import('node:fs/promises')
	const vtt = await readFile((await download.path())!, 'utf8')
	expect(vtt.startsWith('WEBVTT')).toBe(true)
	expect(vtt).toContain('We ride at dawn.')

	// the camera recorded from the start: flown along x as it plays, a take of a few keys in the place of those there
	await page.evaluate(() => {
		const { editor } = window.__v12
		// (the playhead put there shows the cinematic's camera: flown from elsewhere after)
		editor.panels.api('cinematic')!.run('start', true)
		editor.camera.setPose({ x: 20, z: 20, distance: 30, yaw: 0.4, pitch: 0.9 })
	})
	await panel(page).locator('[data-cinematic-record]').click()
	await expect(panel(page).locator('[data-cinematic-record]')).toHaveAttribute('aria-pressed', 'true')
	expect(await page.evaluate(() => (window.__v12.editor.camera as Anything).held)).toBe(false)
	for (let i = 1; i <= 8; i++) {
		await page.evaluate((x) => window.__v12.editor.camera.setPose({ x, z: 20, distance: 30, yaw: 0.4, pitch: 0.9 }), 20 + i * 2)
		await page.waitForTimeout(150)
	}
	await panel(page).locator('[data-cinematic-record]').click()
	await expect(panel(page).locator('[data-cinematic-record]')).toHaveAttribute('aria-pressed', 'false')
	await expect(page.getByText(/^Recorded the camera from 0s to /)).toBeVisible()
	const keys = (await lane(page, 'camera'))!.items
	expect(keys[0]).toMatchObject({ at: 0, value: { x: 20 } })
	expect(Math.max(...keys.map((key: Anything) => key.value.x ?? 0))).toBeGreaterThan(20)
	expect(errors).toEqual([])
})
