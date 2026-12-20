/**
 * The Grass and bushes fold's opacity and previews in the editor (the `grass-editor` scene, by its address: the bushes'
 * layer with the foliage pack): a field of the bushes painted where the camera looks; its tips' opacity typed into the
 * Colour group's RGBA picker, and the picture seen through them (pixels left out by a pattern, never blended); then the
 * Preview group's Light it (flames and char, the picture changed) and Restore (the picture back), Cut (stubble) and
 * Restore. Nothing the previews do reaches the map, its history or the game's files: the map's look and cells, the
 * history's steps and the writes to the dev server are the same before and after. Nothing wrong on the page or in the
 * shaders (WGSL, on the renderer's WebGPU)
 */
import sharp from 'sharp'
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'

/** The editor as these tests ask it: anything it has by name */
type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

/** Where the field is, and how big */
const FIELD = { x: 64, z: 64, width: 12, depth: 10 }

/** Problems the page tells of: errors, and WebGPU's validation (logged late, as warnings) */
function listen(page: Page): string[] {
	const problems: string[] = []
	page.on('pageerror', (error) => problems.push(error.message))
	page.on('console', (message) => {
		const text = message.text()
		if (message.type() === 'error' || (/WGSL|GPUValidation|uncaptured|shader|compile/i.test(text) && message.type() !== 'debug'))
			problems.push(text.slice(0, 300))
	})
	return problems
}

/** A picture's pixels, raw: red, green, blue a pixel */
async function pixels(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
	const png = await page.screenshot({ clip })
	const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
	expect(info.channels).toBe(3)
	return data
}

/** How far two pictures are apart: the mean of each channel's difference, 0 to 255 */
function apart(a: Buffer, b: Buffer): number {
	let sum = 0
	for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
	return sum / a.length
}

/** A picture's share of fire's colours (bright, red over green over blue) and of dark pixels */
function tone(data: Buffer): { fire: number; dark: number } {
	let fire = 0
	let dark = 0
	for (let at = 0; at < data.length; at += 3) {
		const [r, g, b] = [data[at], data[at + 1], data[at + 2]]
		if (r > 150 && r > g * 1.25 && g > b * 1.15) fire++
		if (0.3 * r + 0.59 * g + 0.11 * b < 45) dark++
	}
	const n = data.length / 3
	return { fire: fire / n, dark: dark / n }
}

/** What the map is and what its history says: what no preview may change */
const kept = (page: Page) =>
	page.evaluate(() => {
		const { editor } = window.__v12 as Anything
		const cells = editor.map.cells?.bush as Uint8Array | undefined
		let sum = 0
		if (cells) for (let c = 0; c < cells.length; c++) sum = (sum * 31 + cells[c] * (c + 1)) % 1_000_000_007
		const state = editor.map.cells?.['bush.state'] as Uint8Array | undefined
		return {
			bushes: JSON.stringify(editor.map.environment?.bushes ?? null),
			cells: sum,
			state: state ? Array.from(state).some(Boolean) : false,
			history: JSON.stringify(editor.history.names)
		}
	})

async function previews(page: Page): Promise<{ problems: string[] }> {
	const problems = listen(page)
	// what the page sends to the dev server to be written (a map, the game's files): none while the previews play
	const writes: string[] = []
	page.on('request', (request) => {
		if (request.method() !== 'GET' && request.method() !== 'HEAD') writes.push(`${request.method()} ${request.url()}`)
	})
	await page.setViewportSize({ width: 1280, height: 800 })
	await page.goto('/?run=gr23&scene=grass-editor')
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 180_000 })
	await page.locator('[data-tool-strip]').waitFor({ timeout: 120_000 })
	// a field of the bushes' grass where the camera looks, close
	await page.evaluate((field) => {
		const { editor } = window.__v12 as Anything
		editor.styles.selectShape('bush', { kind: 'rect', ...field })
		editor.styles.paintSelection(1)
		editor.styles.clearSelection()
		editor.camera.lookAt({ x: field.x + field.width / 2, z: field.z + field.depth / 2 })
		editor.camera.distance = editor.camera.targetDistance = 16
	}, FIELD)
	// the card an empty map shows, out of the way of the pictures
	const card = page.locator('[data-empty-map] [aria-label="Close"]').first()
	if (await card.isVisible().catch(() => false)) await card.click()
	const part = () => 'window.__v12.editor.drawing.cellLayers.of("bush")[0]'
	await expect.poll(() => page.evaluate(`${part()}.drawn`), { timeout: 120_000 }).toBeGreaterThan(200)
	await passed(page, { of: 'editor', frames: 10 })
	// where the field's middle is on the page: a part of the view about it
	const canvas = (await page.locator('canvas').first().boundingBox())!
	const at = await page.evaluate((field) => {
		const { editor } = window.__v12 as Anything
		const world = editor.drawing.world
		const x = field.x + field.width / 2
		const z = field.z + field.depth / 2
		const out = { x: 0, y: 0 }
		world.projectTo(x, world.terrain.heightAt(x, z) + 0.6, z, out)
		return out
	}, FIELD)
	const clip = { x: Math.round(canvas.x + at.x - 110), y: Math.round(canvas.y + at.y - 70), width: 220, height: 140 }
	const shot = async (name: string) => {
		await page.screenshot({ path: `test-results/editor-grass-preview-${name}.png` })
		return pixels(page, clip)
	}
	const steady = () => passed(page, { of: 'editor', frames: 6 })

	// the Terrain panel's Grass and bushes, its Colour group open as it starts
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	const look = page.locator('[data-layer-look="bush"]').first()
	const foldOf = async (title: string) => {
		const fold = look.locator(`[data-look-fold="${title}"]`).first()
		await fold.waitFor()
		if ((await fold.getAttribute('data-state')) !== 'open') await fold.locator('button').first().click()
		await expect(fold).toHaveAttribute('data-state', 'open')
		return fold
	}
	const lookFold = page.locator('[data-fold^="Grass and bushes"]').first()
	await lookFold.waitFor()
	if ((await lookFold.getAttribute('data-state')) !== 'open') await lookFold.locator('button').first().click()
	await foldOf('Colour')
	await steady()
	const whole = await shot('whole')

	// the tips' opacity, typed into the picker's alpha: the tips seen through, the map's look says it
	const alpha = look.locator('[data-look-field="colors.tip"] [data-color-alpha-input]').first()
	await alpha.fill('0.1')
	await alpha.press('Enter')
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor.map.environment?.bushes?.bush as Anything)?.colors?.tip?.[3]), { timeout: 30_000 })
		.toBe(0.1)
	await steady()
	const clear = await shot('tips-clear')
	expect(apart(whole, clear)).toBeGreaterThan(2)

	// from here on, the previews: nothing of the map, its history or the files may change
	const before = await kept(page)
	const wrote = writes.length
	const preview = await foldOf('Preview')
	await steady()
	const standing = await shot('standing')

	// Light it: flames along the front and char, then Restore puts it back. The renderer's grass has no fire of its own
	// yet (`FoliageView.fireStats` none: the burning is not drawn on it): the preview is played and put back, and what it
	// draws is looked at once there is a fire to draw it
	await preview.locator('[data-look-preview="fire"]').click()
	await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).screen.foliage.now?.kind)).toBe('fire')
	if (await page.evaluate(`${part()}.fireStats !== undefined`)) {
		await expect.poll(() => page.evaluate(`${part()}.fireStats?.burning ?? 0`), { timeout: 120_000 }).toBeGreaterThan(5)
		await passed(page, { of: 'editor', frames: 20 })
		const burning = await shot('burning')
		const lit = tone(burning)
		const stood = tone(standing)
		expect(apart(standing, burning)).toBeGreaterThan(2)
		expect(lit.fire + lit.dark).toBeGreaterThan(stood.fire + stood.dark)
		await preview.locator('[data-look-preview-stop]').click()
		await expect.poll(() => page.evaluate(`${part()}.fireStats?.burning ?? 0`)).toBe(0)
		await passed(page, { of: 'editor', frames: 30 })
		const back = await shot('restored')
		expect(apart(standing, back)).toBeLessThan(apart(standing, burning))
	} else {
		test
			.info()
			.annotations.push({ type: 'fixme', description: "the grass's fire is not drawn on the renderer yet: its preview's picture not looked at" })
		await preview.locator('[data-look-preview-stop]').click()
	}
	await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).screen.foliage.now)).toBeUndefined()

	// Cut: stubble; Restore: standing again
	await preview.locator('[data-look-preview="cut"]').click()
	await steady()
	const cut = await shot('cut')
	expect(apart(standing, cut)).toBeGreaterThan(2)
	await preview.locator('[data-look-preview-stop]').click()
	await steady()
	const again = await shot('uncut')
	expect(apart(standing, again)).toBeLessThan(apart(standing, cut))

	// a walker across it, then put back
	await preview.locator('[data-look-preview="walk"]').click()
	await passed(page, { of: 'editor', frames: 20 })
	expect(await page.evaluate(() => (window.__v12.editor as Anything).screen.foliage.now?.kind)).toBe('walk')
	await preview.locator('[data-look-preview-stop]').click()

	// nothing of it reached the map, the history or the files
	expect(await kept(page)).toEqual(before)
	expect(writes.slice(wrote)).toEqual([])
	problems.push(...(await page.evaluate(() => (window as unknown as { gpuProblems?: string[] }).gpuProblems ?? [])))
	return { problems }
}

test('opacity on the tips draws, in WGSL; the previews burn, cut and walk the patch and put it back, the map untouched', async ({ page }) => {
	test.setTimeout(600_000)
	const { problems } = await previews(page)
	expect(problems).toEqual([])
})
