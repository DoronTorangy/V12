/**
 * Grass as the rules have it, in the editor's Play here (melee with grass that burns: the `grass-editor` scene): a
 * unit standing in the bushes is hidden from the enemy beside them; **Hides units inside** ticked off in the style's
 * Gameplay group (the map shown, edited, then the game again) and the enemy sees it at once. The Cheats' **Ignite**
 * brush armed and the game's map clicked over the bushes: the grass burns, the **Grass state** overlay finds it over
 * the game's ground and Metrics counts its cells burning. Nothing is saved: no file of the project is written
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any

/** Opens the editor on melee with grass that burns, by its address alone (it is on no list) */
async function openGrassEditor(page: Page): Promise<void> {
	await page.goto('/?run=gr16&scene=grass-editor')
	await page.waitForFunction(() => window.__v12?.editor?.dock !== undefined, undefined, { timeout: 120_000 })
	await page.locator('[data-tool-strip]').waitFor({ timeout: 60_000 })
}

/** Whether the enemy's team sees the unit put in the grass, and how many cells of the bushes burn, in the world played here */
const seen = (page: Page) =>
	page.evaluate(() => {
		const world = window.__v12.editor.world as Anything
		const hidden = world.find({ type: 'peasant', owner: 1 })[0]
		return world.isVisibleTo(hidden, 2) as boolean
	})
const burning = (page: Page) =>
	page.evaluate(() => {
		const states = (window.__v12.editor.world as Anything).terrain.cells['bush.state'] as Uint8Array | undefined
		return states ? states.filter((each) => each === 3).length : 0
	})

test('a style that stops hiding shows who stands in it in Play here, and the Ignite brush sets the grass alight', async ({ page }) => {
	// the editor, Play here and a fire, on a machine that may be loaded
	test.setTimeout(420_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openGrassEditor(page)

	// a map to play: a hall for the first player, a field of bushes in the middle, the view on it
	await page.evaluate(() => {
		const { editor } = window.__v12 as Anything
		editor.playRevealed = true
		editor.edit((map: Anything) => void map.objects.place('townhall', editor.map.players[0].id, { x: 20, z: 20 }), 'A hall')
		editor.styles.selectShape('bush', { kind: 'rect', x: 64, z: 64, width: 24, depth: 24 })
		editor.styles.paintSelection(1)
		editor.styles.clearSelection()
		editor.camera.lookAt({ x: 64, z: 64 })
	})
	expect(await page.evaluate(() => (window.__v12.editor as Anything).styles.styleRules('bush', 1))).toMatchObject({ conceals: true, flammable: 1 })

	await page.locator('[data-play-here]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 120_000 }).toBe('running')
	// one of the first player's in the bushes, the enemy's beside them outside: hidden
	await page.evaluate(() => {
		const world = window.__v12.editor.world as Anything
		const hidden = world.spawn('peasant', 1, { x: 74, z: 64 })
		const watcher = world.spawn('peasant', 2, { x: 78, z: 64 })
		for (const unit of [hidden, watcher]) unit.orders?.clear?.()
	})
	await expect.poll(() => seen(page), { timeout: 30_000 }).toBe(false)
	// hidden by the grass: the enemy would see it four cells off on bare ground
	expect(await page.evaluate(() => (window.__v12.editor.world as Anything).find({ type: 'peasant', owner: 2 })[0].def.sight)).toBeGreaterThan(5)

	// Hides units inside, off: the map shown to be edited, the style's settings, the box; the game again
	await page.evaluate(() => {
		const { editor } = window.__v12 as Anything
		editor.plays.showMap(true)
		editor.dock.open('terrain')
	})
	const styles = page.locator('[data-foliage-styles="bush"]')
	await expect(styles).toBeVisible({ timeout: 30_000 })
	await styles.locator('[data-style-row="bush:1"]').click()
	// its rules, a fold of their own: folded until opened (and as it was left)
	const gameplay = styles.locator('[data-look-fold="Gameplay"]').first()
	await gameplay.waitFor()
	if ((await gameplay.getAttribute('data-state')) !== 'open') await gameplay.locator('button').first().click()
	const hides = styles.locator('[data-gameplay-field="conceals"]')
	await expect(hides).toBeVisible()
	await hides.getByText('Hides units inside').click()
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor as Anything).map.definitions?.cellLayers?.bush?.values?.[1]))
		.toEqual({ foliage: { conceals: false } })
	await page.evaluate(() => (window.__v12.editor as Anything).plays.showMap(false))
	// pushed into the game as it was set: seen at once
	await expect.poll(() => seen(page), { timeout: 30_000 }).toBe(true)
	expect(await page.evaluate(() => (window.__v12.editor.world as Anything).registry.cellLayers.find((def: Anything) => def.id === 'bush').values[0].foliage)).toEqual({
		conceals: false
	})

	// the Ignite brush, armed in the Cheats, and the game's map clicked over the bushes
	await page.evaluate(() => (window.__v12.editor as Anything).dock.open('cheats'))
	const brush = page.locator('[data-grass-brush="ignite"]')
	await expect(brush).toBeVisible({ timeout: 30_000 })
	await expect(page.locator('[data-grass-brush="extinguish"]')).toBeEnabled()
	await brush.click()
	await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).grassBrush.picked)).toEqual({ act: 'ignite', layer: 'bush', radius: 2 })
	// where the game's view looks: the middle of the bushes
	const box = (await page.locator('canvas').first().boundingBox())!
	const ground = await page.evaluate(
		({ x, y }) => (window.__v12.editor as Anything).played.groundAt(x, y),
		{ x: box.width / 2, y: box.height / 2 }
	)
	expect(Math.abs(ground.x - 64)).toBeLessThan(11)
	expect(Math.abs(ground.z - 64)).toBeLessThan(11)
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
	await expect.poll(() => burning(page), { timeout: 30_000 }).toBeGreaterThan(0)

	// the Grass state overlay over the game's ground, and Metrics' cells burning
	await page.evaluate(() => (window.__v12.editor as Anything).toggleOverlay('grassState'))
	await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).playedFoliage.counts?.burning ?? 0), { timeout: 10_000 }).toBeGreaterThan(0)
	await page.evaluate(() => (window.__v12.editor as Anything).dock.open('metrics'))
	const metric = page.locator('[data-foliage-metrics="bush"] [data-metric="burning"]')
	await expect(metric).toBeVisible({ timeout: 30_000 })
	await expect.poll(async () => Number((await metric.textContent())?.replace(/,/g, '')), { timeout: 10_000 }).toBeGreaterThan(0)
	await expect(page.locator('[data-foliage-metrics="bush"] [data-metric="instances"]')).toContainText('/')

	// Esc lets the brush go; stopped, the overlay is off the game's ground
	await page.keyboard.press('Escape')
	await expect.poll(() => page.evaluate(() => (window.__v12.editor as Anything).grassBrush.picked ?? null)).toBeNull()
	await page.evaluate(() => (window.__v12.editor as Anything).plays.playOrStop())
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 30_000 }).toBe('stopped')
	expect(await page.evaluate(() => (window.__v12.editor as Anything).playedFoliage.counts ?? null)).toBeNull()
	expect(errors).toEqual([])
})
