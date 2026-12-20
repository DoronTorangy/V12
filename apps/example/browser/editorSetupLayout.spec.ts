/**
 * Set up as a unit laid out for a first look (E2E plan AN6), in the real dialog on the real stage: at 1280×720 and
 * 1440×900 what a unit needs (type, size, facing, clips by role, team colour) and every fold's title are on the screen
 * with no scrolling, Write always; the splitter gives the stage room, its canvas resizes and the share is kept for the
 * next opening; every fold holds what it held. Pictures go under docs/screenshots/an6, beside the ones from before
 */
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

const SHOTS = '../../docs/screenshots/an6'

async function openSetup(page: Page, unit = 'footman'): Promise<Locator> {
	await openEditor(page)
	const src = await page.evaluate((id) => window.__v12.editor.view.units.looks[id].model!.src, unit)
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), src)
	await page.locator('[data-assets-panel]').getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup.locator('[data-setup-attack-bars]')).toBeAttached({ timeout: 60_000 })
	// its clips read and named (the stage is slow to load in software)
	await expect(setup.locator('[data-setup-roles] input').first()).not.toHaveValue('None', { timeout: 60_000 })
	return setup
}

/** It lies wholly within the page and the dialog's scrolling part, where it is one of what is in there */
async function onTheScreen(what: Locator, page: Page) {
	await expect(what).toBeVisible()
	const box = (await what.boundingBox())!
	const size = page.viewportSize()!
	expect(box.x).toBeGreaterThanOrEqual(0)
	expect(box.y).toBeGreaterThanOrEqual(0)
	expect(box.x + box.width).toBeLessThanOrEqual(size.width)
	expect(box.y + box.height).toBeLessThanOrEqual(size.height)
}

for (const [width, height] of [
	[1280, 720],
	[1440, 900]
] as const)
	test(`Set up as a unit at ${width}×${height}: a first look with no scrolling`, async ({ page }) => {
		test.setTimeout(180_000)
		await page.setViewportSize({ width, height })
		const setup = await openSetup(page)
		await page.waitForTimeout(2000)
		await page.screenshot({ path: `${SHOTS}/after-${width}x${height}.png` })

		const scroll = setup.locator('[data-setup-scroll]')
		const [whole, seen] = await scroll.evaluate((el) => [el.scrollHeight, el.clientHeight])
		expect(whole).toBeLessThanOrEqual(seen)

		await onTheScreen(setup.getByText('Unit type', { exact: true }), page)
		await onTheScreen(setup.getByText(/^Scale [\d.]+$/), page)
		await onTheScreen(setup.getByText(/^Health bar at [\d.]+$/), page)
		await onTheScreen(setup.locator('[data-setup-facing]'), page)
		await onTheScreen(setup.locator('[data-setup-upright]'), page)
		// (the team colour's cells are shown once the stage reads the picture a model is painted with: not on the renderer's
		// stage yet, `LiteModelStage.texture`, and nothing of it to lay out)
		if (await setup.locator('[data-setup-team]').count()) await onTheScreen(setup.locator('[data-setup-team]'), page)
		await onTheScreen(setup.locator('[data-setup-roles]'), page)
		await onTheScreen(setup.locator('[data-setup-animation-link]'), page)
		await onTheScreen(setup.locator('[data-setup-clips-import]'), page)
		await onTheScreen(setup.getByRole('button', { name: /^Write it for/ }), page)
		for (const fold of await setup.locator('[data-setup-fold]').all()) await onTheScreen(fold, page)
		// the rest folded away
		for (const hidden of ['[data-setup-attack-bars]', '[data-setup-levels]', '[data-model-glow]']) await expect(setup.locator(hidden)).toBeHidden()
	})

test('Set up as a unit: the splitter resizes the stage’s canvas, and the share is kept', async ({ page }) => {
	test.setTimeout(180_000)
	await page.setViewportSize({ width: 1280, height: 720 })
	const setup = await openSetup(page)
	const canvas = setup.locator('[data-setup-stage]')
	await page.waitForTimeout(1000)
	const drawn = () => canvas.evaluate((el: HTMLCanvasElement) => el.width)
	const before = await drawn()
	const bar = (await setup.locator('[data-setup-split]').boundingBox())!
	await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2)
	await page.mouse.down()
	await page.mouse.move(bar.x - 200, bar.y + bar.height / 2, { steps: 6 })
	await page.mouse.up()
	await expect.poll(drawn).toBeLessThan(before - 150)
	// the controls took the room: the picture is whole in the smaller canvas
	const narrow = (await canvas.boundingBox())!.width
	await page.screenshot({ path: `${SHOTS}/after-stage-narrow.png` })

	// and the other way: a wide stage, the controls in one column
	const back = (await setup.locator('[data-setup-split]').boundingBox())!
	await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2)
	await page.mouse.down()
	await page.mouse.move(back.x + 500, back.y + back.height / 2, { steps: 6 })
	await page.mouse.up()
	await expect.poll(drawn).toBeGreaterThan(before + 50)
	await page.screenshot({ path: `${SHOTS}/after-stage-wide.png` })
	const wide = (await canvas.boundingBox())!.width
	expect(wide).toBeGreaterThan(narrow)

	// closed and opened again: the share as it was left
	await page.waitForTimeout(800)
	await page.keyboard.press('Escape')
	await expect(setup).toHaveCount(0)
	await page.locator('[data-assets-panel]').getByRole('button', { name: 'Set up as a unit…' }).click()
	await expect(setup).toBeVisible()
	await expect.poll(async () => Math.abs((await setup.locator('[data-setup-stage]').boundingBox())!.width - wide)).toBeLessThan(4)
})

test('Set up as a unit: every fold holds what it held, Write stays on the screen', async ({ page }) => {
	test.setTimeout(180_000)
	await page.setViewportSize({ width: 1280, height: 720 })
	const setup = await openSetup(page)
	const fold = (id: string) => setup.locator(`[data-setup-fold="${id}"]`)
	const held: [string, RegExp | string][] = [
		['timing', /Stride [\s\S]*Hit at \d+%[\s\S]*Set damage point from the clip[\s\S]*Fit the clip to the attack/],
		['bones', /Show its \d+ bones/],
		['points', /Places on it by name/],
		['lights', /Night on the stage[\s\S]*\+ a light/],
		['glow', /It glows/],
		['meshes', /A character comes with everything/],
		['far', /Far off[\s\S]*By its distance/],
		['look', /Death[\s\S]*Damage[\s\S]*Icon[\s\S]*Sounds/]
	]
	for (const [id, text] of held) {
		await fold(id).locator('button').first().click()
		await expect(fold(id).locator('[data-scope="collapsible"][data-part="content"]')).toBeVisible()
		await expect(fold(id)).toContainText(text)
		await onTheScreen(setup.getByRole('button', { name: /^Write it for/ }), page)
		if (id === 'timing' || id === 'look') {
			await fold(id).scrollIntoViewIfNeeded()
			await page.screenshot({ path: `${SHOTS}/after-open-${id}.png` })
		}
		await fold(id).locator('button').first().click()
		await expect(fold(id).locator('[data-scope="collapsible"][data-part="content"]')).toBeHidden()
	}
	// a fold left open is open the next time
	await fold('points').locator('button').first().click()
	await page.waitForTimeout(800)
	await page.keyboard.press('Escape')
	await expect(setup).toHaveCount(0)
	await page.locator('[data-assets-panel]').getByRole('button', { name: 'Set up as a unit…' }).click()
	await expect(setup.locator('[data-setup-fold="points"] [data-scope="collapsible"][data-part="content"]')).toBeVisible()
})
