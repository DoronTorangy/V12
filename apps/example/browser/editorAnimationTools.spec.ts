/**
 * The Animation panel's tools (E2E plan AN8), in the real editor on a real stage: a bone picked by name; W and E switch
 * the gizmo between moving and turning it, and the stage's buttons say which; the arrows dragged move the bone, a key of
 * its place at the playhead (from where the file rests it at 0); its turn typed in degrees in the Bone tab, keyed there;
 * R puts it back; the row above the timeline marks the playhead: the blow, a footstep, an effect named, each on the ruler
 * in its colour and listed in the Marks tab; the look said to be changed until written. And a file of clips with no mesh
 * (what Blender writes of a Mixamo clip) brought in under a plain name comes in as an animation file, applied and
 * previewed on the footman, played at its own pace (the Bone tab asked every frame whether a bone is keyed there)
 */
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

const panel = (page: Page) => page.locator('[data-animation-panel]')

test('The Animation panel moves and turns a bone by gizmo, keys and numbers, and marks the blow, a footstep and an effect', async ({ page }) => {
	test.setTimeout(300_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	await openEditor(page)
	await page.locator('[data-empty-map]').getByRole('button', { name: 'Close' }).click()
	await page.evaluate(() => window.__v12.editor.dock!.open('animation'))
	const on = panel(page).getByRole('combobox', { name: 'Model' })
	await on.fill('Footman')
	await page.getByRole('option').filter({ hasText: 'Footman' }).first().click()
	await expect(panel(page).locator('[data-animation-clip]').first()).toBeVisible({ timeout: 60_000 })
	await expect.poll(() => page.evaluate(() => !!window.__v12.animationStage?.shown), { timeout: 30_000 }).toBe(true)
	await panel(page).locator('[data-animation-new]').click()
	const ask = panel(page).locator('[data-animation-ask="new"]')
	await ask.locator('[data-animation-ask-name]').fill('Shoot')
	await ask.locator('[data-animation-ask-name]').press('Enter')
	await expect(panel(page).locator('[data-animation-clip="Shoot"]')).toHaveAttribute('data-picked', 'true')

	// a bone by name (the Bone tab): the stage's Turn and Move buttons wake, Turn pressed
	const name = 'hand.r'
	const byName = panel(page).getByRole('combobox', { name: 'A bone, by its name' })
	await byName.click()
	await byName.fill(name)
	await page.getByRole('option', { name, exact: true }).click()
	await expect(panel(page).locator('[data-animation-bone-name]')).toContainText(name)
	const turnTool = panel(page).locator('[data-animation-how="turn"]')
	const moveTool = panel(page).locator('[data-animation-how="move"]')
	await expect(turnTool).toHaveAttribute('aria-pressed', 'true')

	// the playhead later; W with the keyboard in the panel: Move
	const ruler = panel(page).locator('[data-v12-timeline] [data-ruler]')
	const box = (await ruler.boundingBox())!
	await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
	await panel(page)
		.locator('[data-animation-bar]')
		.click({ position: { x: 700, y: 8 } })
	await page.keyboard.press('w')
	await expect(moveTool).toHaveAttribute('aria-pressed', 'true')
	await expect(panel(page).locator('[data-animation-hint]')).toContainText(`move ${name}`)

	// an arrow dragged: the hand moved, its place keyed at the playhead, from its rest at 0
	const canvas = panel(page).locator('[data-animation-stage]')
	const frame = (await canvas.boundingBox())!
	const rest = await page.evaluate((bone) => window.__v12.animationStage.restOf(bone)!.translation, name)
	await page.waitForTimeout(300)
	const handle = await page.evaluate(() => window.__v12.animationStage.handleAt())
	expect(handle, 'the gizmo has an arrow to grab').toBeDefined()
	const from = { x: frame.x + handle!.x, y: frame.y + handle!.y }
	const away = { x: handle!.x - handle!.about.x, y: handle!.y - handle!.about.y }
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move(from.x + away.x * 0.3, from.y + away.y * 0.3, { steps: 4 })
	await page.mouse.move(from.x + away.x, from.y + away.y, { steps: 8 })
	await page.mouse.up()
	const placeKeys = () =>
		page.evaluate(
			(bone) =>
				window.__v12.animationStage
					.clipOf('Shoot')
					?.tracks.find((track) => track.bone === bone && track.path === 'translation')
					?.keys.map((key) => ({ at: key.at, value: key.value })) ?? [],
			name
		)
	await expect.poll(async () => (await placeKeys()).length).toBe(2)
	const keys = await placeKeys()
	expect(keys[0].value).toEqual(rest)
	expect(Math.hypot(...keys[1].value.map((value, i) => value - rest[i]))).toBeGreaterThan(0.01)
	await expect(panel(page).locator('[data-animation-keyed-here]')).toContainText('keyed here')

	// E: Turn again; its turn typed in degrees: keyed at the playhead
	await panel(page)
		.locator('[data-animation-bar]')
		.click({ position: { x: 700, y: 8 } })
	await page.keyboard.press('e')
	await expect(turnTool).toHaveAttribute('aria-pressed', 'true')
	const turnY = panel(page).locator('[data-animation-triple="turn"]').getByRole('spinbutton', { name: 'Turn ° y' })
	await turnY.fill('45')
	await turnY.press('Enter')
	await expect
		.poll(() => page.evaluate((bone) => window.__v12.animationStage.boneOf(bone)!.rotation, name))
		.not.toEqual(await page.evaluate((bone) => window.__v12.animationStage.restOf(bone)!.rotation, name))
	const turned = await page.evaluate((bone) => window.__v12.animationStage.boneOf(bone)!.rotation, name)
	// R puts it back as it rests
	await panel(page)
		.locator('[data-animation-bar]')
		.click({ position: { x: 700, y: 8 } })
	await page.keyboard.press('r')
	await expect.poll(() => page.evaluate((bone) => window.__v12.animationStage.boneOf(bone)!.rotation, name)).not.toEqual(turned)

	// the row above the timeline: a hit here, a footstep earlier, an effect named: on the ruler, listed in the Marks tab
	await panel(page).locator('[data-animation-mark-add="hit"]').click()
	await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2)
	await panel(page).locator('[data-animation-mark-add="foot"]').click()
	const effect = panel(page).getByRole('combobox', { name: 'Mark an effect at the playhead' })
	await effect.click()
	await effect.fill('bowFrost')
	await page
		.getByRole('option', { name: /bowFrost/ })
		.first()
		.click()
	const timeline = panel(page).locator('[data-v12-timeline]')
	await expect(timeline.locator('[data-marker="hit"]')).toBeVisible()
	await expect(timeline.locator('[data-marker="foot"]')).toBeVisible()
	await expect(timeline.locator('[data-marker="fx:bowFrost"]')).toBeVisible()
	await panel(page)
		.getByRole('tab', { name: /^Marks/ })
		.click()
	await expect(panel(page).locator('[data-animation-mark-row]')).toHaveCount(3)
	await expect(panel(page).locator('[data-animation-hit-note]')).toContainText('damagePoint')
	const marks = await page.evaluate(() => {
		const panelApi = window.__v12.editor.panels.api('animation')
		return !!panelApi
	})
	expect(marks).toBe(true)
	// the look changed: said in the bar until written
	await expect(panel(page).locator('[data-animation-look-changed]')).toBeVisible()
	await page.mouse.move(frame.x + 4, frame.y + 4)
	await page.waitForTimeout(300)
	await panel(page).screenshot({ path: '../../docs/screenshots/an8/marks-1440x900.png' })
})

test('A GLB of clips with no mesh comes in as an animation file, and is applied and previewed on a unit at its own pace', async ({ page }) => {
	test.setTimeout(300_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	await openEditor(page)
	await page.locator('[data-empty-map]').getByRole('button', { name: 'Close' }).click()
	// the KayKit rig's clips, no mesh: as Blender writes an armature and its actions, under the name Blender gives
	const bytes = [...readFileSync('../../packages/assets/groups/characters/models/characters/rig_medium_clips.glb')]
	await page.evaluate(async (data) => {
		await window.__v12.editor.dock!.open('assets')
		window.__v12.editor.importFiles([new File([new Uint8Array(data)], 'Untitled.glb', { type: 'model/gltf-binary' })])
	}, bytes)
	await expect.poll(() => page.evaluate(() => window.__v12.editor.animationFiles()), { timeout: 30_000 }).toContain('animations/untitled.anim.glb')
	await expect(page.locator('[data-assets-panel]')).toContainText(/an animation \(clips, no mesh\)/)
	// applied to the footman (what Assets' Apply to a model… opens): its bones by their names, previewed, played
	await page.evaluate(() =>
		window.__v12.editor.panels
			.when('animation', { open: true })
			.then((opened) => opened.api?.open({ type: 'footman', apply: 'animations/untitled.anim.glb' }))
	)
	await expect(panel(page).locator('[data-animation-files-bones]')).toBeVisible({ timeout: 60_000 })
	await expect.poll(() => page.evaluate(() => !!window.__v12.animationStage?.shown), { timeout: 60_000 }).toBe(true)
	await panel(page).locator('[data-animation-files-preview]').click()
	const clip = 'animations/untitled.anim.glb'
	const at = () => page.evaluate((name) => window.__v12.animationStage.timeOf(name) ?? -1, clip)
	await expect.poll(at, { timeout: 30_000 }).toBeGreaterThan(0.05)
	// played at its own pace: the page is not held up a frame at a time. Sampled over spans shorter than the clip (it loops)
	const length = await page.evaluate(
		(name) => window.__v12.animationStage.clipOf(name)!.tracks.reduce((most, track) => Math.max(most, track.keys.at(-1)?.at ?? 0), 0),
		clip
	)
	// the page's frames counted as it plays: a frame moves the stage's clock by its own time, up to a twentieth of a second
	// (the stage's step), so a page drawn in software at a few frames a second plays slower than the wall, never a frame's worth less
	await page.evaluate(() => {
		const counter = window as unknown as { stageFrames: number }
		counter.stageFrames = 0
		const count = () => {
			counter.stageFrames++
			requestAnimationFrame(count)
		}
		requestAnimationFrame(count)
	})
	const framesNow = () => page.evaluate(() => (window as unknown as { stageFrames: number }).stageFrames)
	let went = 0
	let last = await at()
	const began = Date.now()
	const firstFrame = await framesNow()
	for (let i = 0; i < 8; i++) {
		await page.waitForTimeout(100)
		const now = await at()
		went += (now - last + length) % length
		last = now
	}
	const seconds = (Date.now() - began) / 1000
	const most = Math.min(seconds, ((await framesNow()) - firstFrame) * 0.05)
	expect(went).toBeGreaterThan(most * 0.5)
})
