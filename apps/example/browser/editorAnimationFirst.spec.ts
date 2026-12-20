/**
 * A first animation with no reading (E2E plan AN7), in the real editor on a real stage, by real pointer events on the
 * canvas: the Animation panel opened and empty, saying what to do first; the footman picked as the Model; New, named;
 * a bone hovered on the model (lit, the cursor a hand) and clicked (its name in the bar, the gizmo on it); the ruler
 * clicked later; the gizmo's ring dragged: a key at the playhead by itself, the clip now lasting to it; clicked later
 * still and dragged again: a third key; the bone's rotation read between two keys is between their values; ▶ moves the
 * bone and the playhead; Ctrl+Z and the Undo button take the last keys back; Save asks a name once and writes
 * animations/<name>.anim.glb, and writes it again without asking; the rest is in the inspector's tabs. Pictures at 1280×720 and
 * 1440×900 go under docs/screenshots/an7, for the user's look
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

const SHOTS = '../../docs/screenshots/an7'

const panel = (page: Page) => page.locator('[data-animation-panel]')

/** Seconds of the bar's time (`0s 26f · 1.33 s`): the playhead, and how long the clip is */
function timesOf(text: string): { at: number; length: number } {
	const [head, tail] = text.split('·')
	const minutes = head.match(/(\d+):(\d+)/)
	const seconds = minutes ? Number(minutes[1]) * 60 + Number(minutes[2]) : Number(head.match(/(\d+)s/)?.[1] ?? 0)
	const frames = Number(head.match(/(\d+)f/)?.[1] ?? 0)
	return { at: seconds + frames / 60, length: Number(tail.match(/([\d.]+) s/)?.[1] ?? 0) }
}

/** The angle between two turns, in radians */
const angleBetween = (a: number[], b: number[]) => {
	const dot = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))
	return 2 * Math.acos(dot)
}

test('A first animation with no reading: New, a bone clicked on the model, posed as keys, played between them, undone, saved', async ({ page }) => {
	test.setTimeout(300_000)
	await page.setViewportSize({ width: 1280, height: 720 })
	await openEditor(page)
	await page.locator('[data-empty-map]').getByRole('button', { name: 'Close' }).click()

	// the panel opened, empty: it says what to do first
	await page.evaluate(() => window.__v12.editor.dock!.open('animation'))
	await expect(panel(page)).toBeVisible()
	const empty = panel(page).locator('[data-animation-empty]')
	await expect(empty).toContainText(/Pick a model/)
	await expect(empty).toContainText(/New/)
	await expect(empty).toContainText(/click a bone/i)
	await expect(panel(page).locator('[data-animation-new]')).toBeDisabled()
	await panel(page).screenshot({ path: `${SHOTS}/empty-1280x720.png` })

	// the footman picked as the Model: on the stage with its skeleton, its clips listed
	const on = panel(page).getByRole('combobox', { name: 'Model' })
	await on.fill('Footman')
	await page.getByRole('option').filter({ hasText: 'Footman' }).first().click()
	await expect(panel(page).locator('[data-animation-clip]').first()).toBeVisible({ timeout: 60_000 })
	await expect.poll(() => page.evaluate(() => !!window.__v12.animationStage?.shown), { timeout: 30_000 }).toBe(true)
	await expect.poll(() => page.evaluate(() => window.__v12.animationStage.bones().length)).toBeGreaterThan(10)
	const time = panel(page).locator('[data-animation-time]')

	// New: a name asked for in a row under the bar; given, a clip of one key, picked, lasting 0 s, the hint saying to click a bone
	await panel(page).locator('[data-animation-new]').click()
	const ask = panel(page).locator('[data-animation-ask="new"]')
	await expect(ask).toBeVisible()
	await ask.locator('[data-animation-ask-name]').fill('Wave')
	await ask.locator('[data-animation-ask-name]').press('Enter')
	await expect(ask).toBeHidden()
	const wave = panel(page).locator('[data-animation-clip="Wave"]')
	await expect(wave).toHaveAttribute('data-picked', 'true')
	await expect(time).toHaveText(/^0s · 0\.00 s$/)
	const timeline = panel(page).locator('[data-v12-timeline]')
	const allKeys = timeline.locator('[data-lane-row="all"] [data-item]')
	await expect(allKeys).toHaveCount(1)
	await expect(panel(page).locator('[data-animation-hint]')).toContainText(/Click a bone on the model/)
	await expect(panel(page).locator('[data-animation-no-bone]')).toContainText(/Click a bone/)

	// a bone of the arm, where no other joint is within reach of it on the canvas (the stage says where each joint is drawn)
	const canvas = panel(page).locator('[data-animation-stage]')
	const frame = (await canvas.boundingBox())!
	const points = await page.evaluate(() => {
		const stage = window.__v12.animationStage
		return stage.bones().map((bone) => ({ name: bone.name, at: stage.bonePoint(bone.name) }))
	})
	const apart = (name: string, by: number) => {
		const mine = points.find((point) => point.name === name)?.at
		return !!mine && points.every((other) => other.name === name || !other.at || Math.hypot(other.at.x - mine.x, other.at.y - mine.y) > by)
	}
	const names = points.map((point) => point.name)
	const wanted = names.filter((name) => /forearm|hand|upperarm|head/i.test(name))
	const pickable = [24, 16, 10].flatMap((by) => [...wanted, ...names].filter((name) => apart(name, by)))
	const bone = pickable.length ? { name: pickable[0], at: points.find((point) => point.name === pickable[0])!.at! } : undefined
	expect(bone, `a bone of the model stands apart on the canvas (${frame.width}×${frame.height}): ${JSON.stringify(points)}`).toBeDefined()
	const boneAt = { x: frame.x + bone!.at.x, y: frame.y + bone!.at.y }

	// hovered: the joint is lit (the stage says which), the cursor a hand; clicked: its name in the bar, the gizmo on it
	await page.mouse.move(boneAt.x, boneAt.y)
	await expect.poll(() => page.evaluate(() => window.__v12.animationStage.hoveredBone())).toBe(bone!.name)
	await expect(canvas).toHaveCSS('cursor', 'pointer')
	await page.waitForTimeout(300)
	const plain = await canvas.screenshot()
	await page.mouse.click(boneAt.x, boneAt.y)
	await expect(panel(page).locator('[data-animation-bone-name]')).toContainText(bone!.name)
	await expect(panel(page).locator('[data-animation-hint]')).toContainText(`turn ${bone!.name}`)
	await expect(timeline.locator(`[data-lane-row="bone:${bone!.name}"]`)).toBeVisible()
	// the gizmo's rings appear on the stage
	await expect.poll(async () => (await canvas.screenshot()).equals(plain), { timeout: 10_000 }).toBe(false)
	await page.mouse.move(frame.x + 4, frame.y + 4)

	/** The gizmo's ring grabbed and dragged along its tangent: the bone turned, and let go of */
	const dragGizmo = async (pixels: number) => {
		const handle = await page.evaluate(() => window.__v12.animationStage.handleAt())
		expect(handle, 'the gizmo has a ring to grab').toBeDefined()
		const dx = handle!.x - handle!.about.x
		const dy = handle!.y - handle!.about.y
		const d = Math.hypot(dx, dy) || 1
		const tangent = { x: -dy / d, y: dx / d }
		const from = { x: frame.x + handle!.x, y: frame.y + handle!.y }
		await page.mouse.move(from.x, from.y)
		await page.mouse.down()
		await page.mouse.move(from.x + tangent.x * pixels * 0.3, from.y + tangent.y * pixels * 0.3, { steps: 4 })
		await page.mouse.move(from.x + tangent.x * pixels, from.y + tangent.y * pixels, { steps: 8 })
		await page.mouse.up()
	}
	const rotationOf = () => page.evaluate((name) => window.__v12.animationStage.boneOf(name)!.rotation, bone!.name)
	const keysOf = () =>
		page.evaluate((name) => {
			const track = window.__v12.animationStage.clipOf('Wave')?.tracks.find((track) => track.bone === name && track.path === 'rotation')
			return track?.keys.map((key) => ({ at: key.at, value: key.value })) ?? []
		}, bone!.name)

	// the ruler clicked later (the timeline shows two seconds for a clip of one key), the gizmo dragged: a key there by itself
	const ruler = timeline.locator('[data-ruler]')
	let box = (await ruler.boundingBox())!
	await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
	await expect.poll(async () => timesOf(await time.innerText()).at).toBeGreaterThan(0.6)
	const first = timesOf(await time.innerText()).at
	expect(first).toBeLessThan(1.4)
	const restRotation = await rotationOf()
	await dragGizmo(70)
	await expect(allKeys).toHaveCount(2)
	await expect.poll(async () => timesOf(await time.innerText()).length).toBeCloseTo(first, 1)
	const keys2 = await keysOf()
	expect(keys2.map((key) => key.at)).toHaveLength(2)
	expect(keys2[1].at).toBeCloseTo(first, 3)
	expect(angleBetween(keys2[0].value, keys2[1].value)).toBeGreaterThan(0.05)
	expect(angleBetween(restRotation, keys2[1].value)).toBeGreaterThan(0.05)
	await expect(wave).toContainText('•')

	// later still, dragged again: a third key, the clip lasting to it
	box = (await ruler.boundingBox())!
	await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2)
	await expect.poll(async () => timesOf(await time.innerText()).at).toBeGreaterThan(first + 0.3)
	const second = timesOf(await time.innerText()).at
	await dragGizmo(70)
	await expect(allKeys).toHaveCount(3)
	await expect.poll(async () => timesOf(await time.innerText()).length).toBeCloseTo(second, 1)
	const keys3 = await keysOf()
	expect(keys3.map((key) => key.at)).toHaveLength(3)
	expect(keys3[1].at).toBeCloseTo(first, 3)
	expect(keys3[2].at).toBeCloseTo(second, 3)
	await page.screenshot({ path: `${SHOTS}/editor-1280x720.png` })
	await panel(page).screenshot({ path: `${SHOTS}/panel-1280x720.png` })
	await canvas.screenshot({ path: `${SHOTS}/stage-1280x720.png` })

	// the playhead between the first two keys: the bone's turn is between their values (closer to each than they are to each other)
	box = (await ruler.boundingBox())!
	const span = second + 1
	await page.mouse.click(box.x + box.width * (first / 2 / span), box.y + box.height / 2)
	await expect.poll(async () => timesOf(await time.innerText()).at).toBeGreaterThan(first * 0.2)
	const mid = timesOf(await time.innerText()).at
	expect(mid).toBeLessThan(first * 0.8)
	await page.waitForTimeout(200)
	const between = await rotationOf()
	const whole = angleBetween(keys3[0].value, keys3[1].value)
	const toStart = angleBetween(keys3[0].value, between)
	const toEnd = angleBetween(between, keys3[1].value)
	expect(toStart).toBeGreaterThan(whole * 0.1)
	expect(toEnd).toBeGreaterThan(whole * 0.1)
	expect(toStart).toBeLessThan(whole)
	expect(toEnd).toBeLessThan(whole)
	expect(Math.abs(toStart + toEnd - whole)).toBeLessThan(whole * 0.25)

	// ▶: the playhead moves on and the bone turns; ▶ again holds it
	const play = panel(page).locator('[data-animation-play]')
	await play.click()
	await expect(play).toHaveAttribute('aria-label', 'Hold it')
	const playing1 = timesOf(await time.innerText()).at
	const turn1 = await rotationOf()
	// (a frame of the stage takes a while with WebGL drawn in software: the playhead and the bone are given the time to move)
	await expect.poll(async () => timesOf(await time.innerText()).at, { timeout: 10_000 }).not.toBe(playing1)
	await expect.poll(async () => angleBetween(turn1, await rotationOf()), { timeout: 10_000 }).toBeGreaterThan(0.001)
	await play.click()
	await expect(play).toHaveAttribute('aria-label', 'Play')

	// Ctrl+Z with the keyboard in the panel takes the last key back; the Undo button the one before
	await panel(page)
		.locator('[data-animation-bar]')
		.click({ position: { x: 600, y: 8 } })
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
	await expect(allKeys).toHaveCount(2)
	await expect.poll(async () => timesOf(await time.innerText()).length).toBeCloseTo(first, 1)
	await panel(page).locator('[data-animation-undo]').click()
	await expect(allKeys).toHaveCount(1)
	await expect(time).toHaveText(/· 0\.00 s$/)
	// and redone: the editor's Redo
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+z' : 'Control+Shift+z')
	await expect(allKeys).toHaveCount(2)
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+z' : 'Control+Shift+z')
	await expect(allKeys).toHaveCount(3)

	// Save: the first time asks the file's name, the clip's to start with; written as animations/Wave.anim.glb with the three keys
	await panel(page).locator('[data-animation-save]').click()
	const saveAsk = panel(page).locator('[data-animation-ask="save"]')
	await expect(saveAsk).toBeVisible()
	await expect(saveAsk.locator('[data-animation-ask-name]')).toHaveValue('Wave')
	await saveAsk.locator('[data-animation-ask-ok]').click()
	const message = panel(page).locator('[data-animation-message]')
	await expect(message).toHaveText(/Saved as animations\/Wave\.anim\.glb/, { timeout: 30_000 })
	const bytes = await page.evaluate(async () => [...new Uint8Array(await window.__v12.editor.modelBytes('animations/Wave.anim.glb'))])
	await MeshoptDecoder.ready
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
	const file = await io.readBinary(new Uint8Array(bytes))
	expect(file.getRoot().listMeshes()).toEqual([])
	const [written] = file.getRoot().listAnimations()
	expect(written.getName()).toBe('Wave')
	const end = Math.max(...written.listSamplers().map((sampler) => sampler.getInput()!.getMax([0])[0]))
	expect(end).toBeCloseTo(second, 1)
	// again: written there again, nothing asked
	await panel(page).locator('[data-animation-save]').click()
	await expect(message).toHaveText(/Saving…|Saved as/)
	await expect(message).toHaveText(/Saved as animations\/Wave\.anim\.glb/, { timeout: 30_000 })
	await expect(saveAsk).toHaveCount(0)

	// everything else is in the inspector at the right, in tabs: Bone, Marks, Clip, Files
	const tab = (name: string) => panel(page).getByRole('tab', { name: new RegExp(`^${name}`) })
	await expect(panel(page).getByRole('combobox', { name: 'A bone, by its name' })).toBeVisible()
	await expect(panel(page).locator('[data-animation-triple="turn"]')).toBeVisible()
	await expect(panel(page).locator('[data-animation-how="turn"]')).toHaveAttribute('aria-pressed', 'true')
	await expect(panel(page).locator('[data-animation-mark-add="hit"]')).toBeVisible()
	await tab('Clip').click()
	await expect(panel(page).locator('[data-animation-ease="smooth"]')).toBeVisible()
	await expect(panel(page).locator('[data-animation-retime]')).toBeVisible()
	await expect(panel(page).locator('[data-animation-blends]')).toBeVisible()
	await tab('Files').click()
	await expect(panel(page).locator('[data-animation-write]')).toBeVisible()
	await expect(panel(page).locator('[data-animation-write-look]')).toBeVisible()
	await expect(panel(page).locator('[data-animation-files-open]')).toBeVisible()
	await tab('Marks').click()
	await expect(panel(page).locator('[data-animation-marks]')).toContainText(/What each kind does/)
	// the timeline is still there beside it
	await expect(allKeys).toHaveCount(3)
	// (the pointer off the controls, so no tip is in the picture)
	await page.mouse.move(frame.x + 4, frame.y + 4)
	await page.waitForTimeout(300)
	await page.screenshot({ path: `${SHOTS}/inspector-1280x720.png` })

	// bigger: the same at 1440×900
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.waitForTimeout(600)
	await page.screenshot({ path: `${SHOTS}/editor-1440x900.png` })
	await panel(page).screenshot({ path: `${SHOTS}/panel-1440x900.png` })
})
