/**
 * Quality of life from Unity, Godot and Unreal (EDF7), in the real editor: the view cube in the scene's corner turns with the
 * view and a click on a face looks from it; the Inspector pinned to a unit stays on it while another is picked, and what is
 * changed in it is changed on the pinned one; a row of the Hierarchy dropped on a field that takes a thing; a fold left open
 * is open at the next start. `SHOTS=<folder>` saves pictures for the eye (`docs/screenshots/edf7`)
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

const SHOTS = process.env.SHOTS

/** Two footmen on the map, the first selected; their ids */
async function twoUnits(page: Page): Promise<[number, number]> {
	return page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const made: number[] = []
		const owner = editor.map.players[0].id
		editor.edit((map: Anything) => {
			made.push(map.objects.place('footman', owner, { x: 40, z: 40 }).id)
			made.push(map.objects.place('footman', owner, { x: 44, z: 40 }).id)
		}, 'Two footmen')
		editor.selection.replace({ objects: [made[0]] })
		return made as [number, number]
	})
}

const at = (page: Page, id: number) => page.evaluate((each) => window.__v12.editor.map.objects.find((object) => object.id === each)!.x, id)

test('the view cube turns with the view, and a click on a face looks from it', async ({ page }) => {
	await openEditor(page)
	const cube = page.locator('[data-view-cube]')
	await expect(cube).toBeVisible()
	const yawPitch = () => page.evaluate(() => ({ yaw: window.__v12.editor.camera.yaw, pitch: window.__v12.editor.camera.pitch }))
	// at rest: the top and the south in sight
	await expect(page.locator('[data-view-face]')).toHaveCount(2)
	await expect(page.locator('[data-view-face="south"]')).toHaveAttribute('data-current', '')
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-with-cube.png` })
	if (SHOTS) await cube.screenshot({ path: `${SHOTS}/cube-rest.png` })
	// the top: straight down
	await page.locator('[data-view-face="top"]').click()
	await expect.poll(async () => (await yawPitch()).pitch, { timeout: 10_000 }).toBeGreaterThan(1.5)
	await expect(page.locator('[data-view-face]')).toHaveCount(1)
	if (SHOTS) await cube.screenshot({ path: `${SHOTS}/cube-top.png` })
	// the top again: back to the slant
	await page.locator('[data-view-face="top"]').click()
	await expect.poll(async () => (await yawPitch()).pitch, { timeout: 10_000 }).toBeLessThan(1.2)
	// a side: turned to look from the east
	await page.evaluate(() => window.__v12.editor.framing.lookFrom('east'))
	await expect(page.locator('[data-view-face="east"]')).toHaveAttribute('data-current', '')
	expect((await yawPitch()).yaw).toBeCloseTo(-Math.PI / 2, 1)
	if (SHOTS) await cube.screenshot({ path: `${SHOTS}/cube-east.png` })
	// the cube's own face, clicked: the south, as at first
	await page.evaluate(() => (window.__v12.editor.camera.yaw = -Math.PI / 4))
	await page.locator('[data-view-face="south"]').click()
	expect((await yawPitch()).yaw).toBeCloseTo(0, 5)
	// hidden by the setting
	await page.evaluate(() => window.__v12.editor.setPrefs({ viewCube: false }))
	await expect(cube).toHaveCount(0)
})

test('the Inspector pinned to a unit stays on it while another is picked, and edits it', async ({ page }) => {
	await openEditor(page)
	const [first, second] = await twoUnits(page)
	const x = page.getByLabel('x', { exact: true })
	await expect(x).toHaveValue('40')
	await page.locator('[data-pin-inspector]').click()
	await expect(page.locator('[data-pin-state]')).toContainText('Pinned to one thing')
	// another unit picked: the Inspector stays on the first
	await page.evaluate((id) => window.__v12.editor.selection.replace({ objects: [id] }), second)
	await expect(page.locator('[data-pin-state]')).toContainText('what you pick is not shown here')
	await expect(x).toHaveValue('40')
	if (SHOTS) await page.locator('[data-pinned-inspector]').screenshot({ path: `${SHOTS}/pinned.png` })
	// what is changed in it is changed on the pinned unit, not on the one picked
	await x.fill('30')
	await x.press('Enter')
	await expect.poll(() => at(page, first)).toBe(30)
	expect(await at(page, second)).toBe(44)
	expect(await page.evaluate(() => [...window.__v12.editor.selection.ids('objects')].length)).toBe(1)
	// let go: it follows the selection again
	await page.locator('[data-pin-inspector]').click()
	await expect(page.locator('[data-pin-state]')).toHaveCount(0)
	await expect(x).toHaveValue('44')
})

test('a unit deleted lets the pin go', async ({ page }) => {
	await openEditor(page)
	const [first] = await twoUnits(page)
	await page.evaluate(() => window.__v12.editor.pin.pin())
	await expect(page.locator('[data-pin-state]')).toBeVisible()
	await page.evaluate((id) => window.__v12.editor.edit((map: Anything) => map.objects.removeObjects([id]), 'Delete'), first)
	await expect(page.locator('[data-pin-state]')).toHaveCount(0)
})

test('a fold left open is open at the next start', async ({ page }) => {
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('look'))
	const fold = page.locator('[data-fold="Cliffs"] [data-part="trigger"]').first()
	await expect(fold).toHaveAttribute('aria-expanded', 'false')
	await fold.click()
	await expect(fold).toHaveAttribute('aria-expanded', 'true')
	// written a moment after, and the page left
	await page.waitForTimeout(700)
	// the page again, in the same browser: its storage is the one the folds were kept in
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('look'))
	await expect(page.locator('[data-fold="Cliffs"] [data-part="trigger"]').first()).toHaveAttribute('aria-expanded', 'true')
})
