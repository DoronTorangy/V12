/**
 * The Animation panel (E2E plan AN4, folded by AN7), in the real editor on a real stage: opened from the dock, the footman
 * picked (Model), its attack clip picked in the list, its keys on the timeline; the ruler pressed holds the stage at that
 * moment (the picture changes); a hit mark put there from the row above the timeline, the loop's in and out drawn on the ruler; the stage made
 * wider by the splitter (its canvas resizes); a bone picked by name gets its lane and the gizmo at once; the clip retimed
 * and written to the model's file of clips beside it (read back as long as it was made); Write the look names the file
 * and keeps the mark and the loop in looks.json; the panel floats; Set up as a unit's link opens the panel at its model
 * and attack clip. Pictures of the panel at 1280×720 and 1440×900 go under docs/screenshots/an4 (AN7's are under an7)
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, stateOf } from './editorPage'

const SHOTS = '../../docs/screenshots/an4'

/** Seconds of the bar's time (`0s 26f · 1.33 s`): the playhead, and how long the clip is */
function timesOf(text: string): { at: number; length: number } {
	const [head, tail] = text.split('·')
	const minutes = head.match(/(\d+):(\d+)/)
	const seconds = minutes ? Number(minutes[1]) * 60 + Number(minutes[2]) : Number(head.match(/(\d+)s/)?.[1] ?? 0)
	const frames = Number(head.match(/(\d+)f/)?.[1] ?? 0)
	return { at: seconds + frames / 60, length: Number(tail.match(/([\d.]+) s/)?.[1] ?? 0) }
}

const panel = (page: Page) => page.locator('[data-animation-panel]')

test('The Animation panel previews a model, puts a clip’s keys on its timeline, scrubs its stage, marks, loops, poses and writes', async ({
	page
}) => {
	test.setTimeout(240_000)
	await page.setViewportSize({ width: 1280, height: 720 })
	const looks: { url: string; body: unknown }[] = []
	await page.route('**/__editor/looks?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		looks.push({ url: route.request().url(), body: JSON.parse(route.request().postData() ?? 'null') })
		await route.fulfill({ json: { ok: true } })
	})
	await openEditor(page)
	const { src, attack } = await page.evaluate(() => {
		const model = window.__v12.editor.view.units.looks.footman.model!
		return { src: model.src, attack: model.animations?.attack ?? 'Melee_1H_Attack_Chop' }
	})
	const clipsPath = src.replace(/\.glb$/, '.clips.glb')

	// (the welcome of an empty map put away, so the pictures show the panel under the map)
	await page.locator('[data-empty-map]').getByRole('button', { name: 'Close' }).click()
	// the panel opened from the dock (Window › Animation does the same): nothing on it yet, said
	await page.evaluate(() => window.__v12.editor.dock!.open('animation'))
	await expect(panel(page)).toBeVisible()
	await expect(panel(page).locator('[data-animation-empty]')).toContainText(/Pick a model/)
	expect(await stateOf(page, 'animation')).not.toBe('closed')

	// Model: the footman, its look's model on the stage, its clips listed, the attack picked
	const on = panel(page).getByRole('combobox', { name: 'Model' })
	await on.fill('Footman')
	await page.getByRole('option').filter({ hasText: 'Footman' }).first().click()
	const clip = panel(page).locator(`[data-animation-clip="${attack}"]`)
	await expect(clip).toBeVisible({ timeout: 30_000 })
	await clip.click()
	await expect(clip).toHaveAttribute('data-picked', 'true')
	const timeline = panel(page).locator('[data-v12-timeline]')
	const allKeys = timeline.locator('[data-lane-row="all"] [data-item]')
	await expect(allKeys.first()).toBeVisible({ timeout: 15_000 })
	expect(await allKeys.count()).toBeGreaterThan(1)
	const time = panel(page).locator('[data-animation-time]')
	await expect(time).toHaveText(/^0s · [\d.]+ s$/)
	const length = timesOf(await time.innerText()).length
	expect(length).toBeGreaterThan(0.2)
	await expect.poll(() => page.evaluate(() => !!window.__v12.animationStage?.shown)).toBe(true)

	// the ruler pressed: the playhead there, the stage held at that moment (the ruler shows a second of room past the end)
	const canvas = panel(page).locator('[data-animation-stage]')
	await page.waitForTimeout(400)
	const before = await canvas.screenshot()
	const ruler = timeline.locator('[data-ruler]')
	const box = (await ruler.boundingBox())!
	const share = length / (length + 1)
	await page.mouse.click(box.x + box.width * 0.4 * share, box.y + box.height / 2)
	await expect(time).not.toHaveText(/^0s ·/)
	const pressed = timesOf(await time.innerText())
	expect(pressed.at).toBeGreaterThan(0.2 * length)
	expect(pressed.at).toBeLessThan(0.7 * length)
	await page.waitForTimeout(400)
	expect((await canvas.screenshot()).equals(before)).toBe(false)

	// a hit mark here, from the row above the timeline, on the ruler; the loop's in here and out further on (the Clip tab), drawn on the ruler
	await panel(page).locator('[data-animation-mark-add="hit"]').click()
	await expect(ruler.locator('[data-marker="hit"]')).toBeVisible()
	await panel(page).getByRole('tab', { name: /^Clip/ }).click()
	await panel(page).locator('[data-animation-in]').click()
	const again = (await ruler.boundingBox())!
	await page.mouse.click(again.x + again.width * 0.8 * share, again.y + again.height / 2)
	await expect.poll(async () => timesOf(await time.innerText()).at).toBeGreaterThan(pressed.at)
	await panel(page).locator('[data-animation-out]').click()
	await expect(ruler.locator('[data-loop="on"]')).toBeVisible()
	await page.screenshot({ path: `${SHOTS}/editor-1280x720.png` })
	await panel(page).screenshot({ path: `${SHOTS}/panel-1280x720.png` })

	// the stage's canvas resizes with the splitter: dragged right, the canvas is wider
	const wasWide = (await canvas.boundingBox())!.width
	const bar = panel(page).getByRole('separator', { name: 'Share the room between the stage and the timeline' })
	const barBox = (await bar.boundingBox())!
	await page.mouse.move(barBox.x + barBox.width / 2, barBox.y + barBox.height / 2)
	await page.mouse.down()
	await page.mouse.move(barBox.x + 120, barBox.y + barBox.height / 2, { steps: 6 })
	await page.mouse.up()
	await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(wasWide + 60)
	// its pixels follow at the next frame the stage draws (the renderer's view resized as it comes)
	const ratio = await page.evaluate(() => window.devicePixelRatio)
	await expect
		.poll(() =>
			page.evaluate((dpr) => {
				const canvas = document.querySelector<HTMLCanvasElement>('[data-animation-stage]')!
				return Math.abs(canvas.width / canvas.clientWidth - dpr)
			}, ratio)
		)
		.toBeLessThan(0.1)

	// a bone picked by name (the Bone tab): its own lane of keys, its name in the bar, and the gizmo on it on the stage at once
	await page.waitForTimeout(300)
	const still = await canvas.screenshot()
	await panel(page).getByRole('tab', { name: /^Bone/ }).click()
	await panel(page).getByRole('combobox', { name: 'A bone, by its name' }).click()
	await panel(page).getByRole('combobox', { name: 'A bone, by its name' }).fill('upperarm.r')
	await page.getByRole('option', { name: 'upperarm.r', exact: true }).first().click()
	await expect(timeline.locator('[data-lane-row="bone:upperarm.r"] [data-item]').first()).toBeVisible()
	await expect(panel(page).locator('[data-animation-bone-name]')).toContainText('upperarm.r')
	// the clip is held, so what changes on the stage is the gizmo's rings on the bone
	await expect.poll(async () => (await canvas.screenshot()).equals(still), { timeout: 10_000 }).toBe(false)
	await canvas.screenshot({ path: `${SHOTS}/pose.png` })
	// Hide (P) puts the gizmo away and brings it back
	const pose = panel(page).locator('[data-animation-pose]')
	await pose.click()
	await expect(panel(page).locator('[data-animation-hint]')).toContainText(/gizmo put away/)
	await pose.click()

	// the clip made to last 2.5 s (the Clip tab): every key in step, and written beside the model (the Files tab)
	await panel(page).getByRole('tab', { name: /^Clip/ }).click()
	const lasts = panel(page).locator('[data-animation-retime] input')
	await lasts.fill('2.5')
	await lasts.press('Enter')
	await expect(time).toHaveText(/· 2\.50 s$/)
	await expect(clip).toContainText('•')
	await panel(page)
		.getByRole('tab', { name: /^Files/ })
		.click()
	await panel(page).locator('[data-animation-write]').click()
	await expect(panel(page).locator('[data-animation-message]')).toHaveText(/1 clip in .*\.clips\.glb/, { timeout: 30_000 })
	const bytes = await page.evaluate(async (path) => [...new Uint8Array(await window.__v12.editor.modelBytes(path))], clipsPath)
	await MeshoptDecoder.ready
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
	const file = await io.readBinary(new Uint8Array(bytes))
	expect(file.getRoot().listMeshes()).toEqual([])
	const [written] = file.getRoot().listAnimations()
	expect(written.getName()).toBe(attack)
	const end = Math.max(...written.listSamplers().map((sampler) => sampler.getInput()!.getMax([0])[0]))
	expect(end).toBeCloseTo(2.5, 2)

	// the look names the file, with the mark and the loop
	await panel(page).locator('[data-animation-write-look]').click()
	await expect.poll(() => looks.length, { timeout: 15_000 }).toBeGreaterThan(0)
	const body = JSON.stringify(looks.at(-1)!.body)
	expect(body).toContain(`"clipsFile":"${clipsPath}"`)
	expect(body).toMatch(/"marks":\[\{"name":"hit","at":0\.\d+\}\]/)
	expect(body).toMatch(/"loop":\{"from":0\.\d+,"to":0\.\d+\}/)
	expect(body).not.toContain('hitAt')
	await expect(panel(page).locator('[data-animation-message]')).toHaveText(/Footman’s look names the clips/)

	// bigger: the same at 1440×900, and floating on its own
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.waitForTimeout(600)
	await page.screenshot({ path: `${SHOTS}/editor-1440x900.png` })
	await panel(page).screenshot({ path: `${SHOTS}/panel-1440x900.png` })
	// floating (the panel made anew by the dock): the same model, clip and an edit not yet written come back
	await panel(page).getByRole('tab', { name: /^Clip/ }).click()
	await lasts.fill('3')
	await lasts.press('Enter')
	await expect(time).toHaveText(/· 3\.00 s$/)
	await page.evaluate(() => window.__v12.editor.dock!.float('animation'))
	await expect.poll(() => stateOf(page, 'animation')).toBe('floating')
	// (the dock makes the panel anew in its floating box; the one docked goes a moment after)
	await expect(panel(page).last().locator('[data-animation-stage]')).toBeVisible()
	await expect(panel(page)).toHaveCount(1, { timeout: 15_000 })
	await expect(panel(page).getByRole('combobox', { name: 'Model' })).toHaveValue('Footman', { timeout: 30_000 })
	await expect(panel(page).locator(`[data-animation-clip="${attack}"]`)).toHaveAttribute('data-picked', 'true', { timeout: 30_000 })
	await expect(panel(page).locator('[data-animation-time]')).toHaveText(/· 3\.00 s$/, { timeout: 15_000 })
	await expect(panel(page).locator(`[data-animation-clip="${attack}"]`)).toContainText('•')
	await expect(panel(page).locator('[data-animation-stage]')).toBeVisible()
	await expect.poll(() => page.evaluate(() => !!window.__v12.animationStage?.shown), { timeout: 30_000 }).toBe(true)
	await page.waitForTimeout(800)
	await page.screenshot({ path: `${SHOTS}/floating-1440x900.png` })
})

test('Set up as a unit links to the Animation panel, opened at its model and attack clip', async ({ page }) => {
	test.setTimeout(180_000)
	await page.setViewportSize({ width: 1280, height: 720 })
	await openEditor(page)
	const { src, attack } = await page.evaluate(() => {
		const model = window.__v12.editor.view.units.looks.footman.model!
		return { src: model.src, attack: model.animations?.attack ?? 'Melee_1H_Attack_Chop' }
	})
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), src)
	await page.locator('[data-assets-panel]').getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup).toBeVisible()
	await expect(setup.locator('[data-setup-attack-bars]')).toBeAttached({ timeout: 30_000 })
	// no Animation button at the top any more: the link in the Animations section
	await expect(setup.locator('[data-setup-animation-tab]')).toHaveCount(0)
	// the model on the dialog's stage, its clips known: the attack's row has its clip, as the dialog guesses it from the clips' names (a stage made in software is slow to come)
	const attacking = setup.locator('[data-setup-roles] > div', { hasText: 'Attacking' }).getByRole('combobox')
	await expect(attacking).toHaveValue(attack, { timeout: 60_000 })
	const link = setup.locator('[data-setup-animation-link]')
	await link.scrollIntoViewIfNeeded()
	await link.click()
	// the dialog closes, the panel opens at the footman, its attack clip picked
	await expect(setup).toBeHidden()
	await expect(panel(page)).toBeVisible()
	await expect(panel(page).getByRole('combobox', { name: 'Model' })).toHaveValue('Footman', { timeout: 30_000 })
	await expect(panel(page).locator(`[data-animation-clip="${attack}"]`)).toHaveAttribute('data-picked', 'true', { timeout: 30_000 })
	await expect(panel(page).locator('[data-v12-timeline] [data-lane-row="all"] [data-item]').first()).toBeVisible({ timeout: 15_000 })
	await expect(panel(page).locator('[data-animation-save]')).toBeEnabled()
	await panel(page).screenshot({ path: `${SHOTS}/from-set-up.png` })
})
