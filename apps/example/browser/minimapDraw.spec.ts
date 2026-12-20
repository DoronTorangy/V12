/**
 * The minimap drawn as little as it can be (frames-plan F6): its fog a pixel a cell, softened as it is drawn over the
 * map, written as the fog changes and once for a fog lifted; the entities' dots ten times a second, or every frame
 * where the game says so (`MinimapLook.dotsEvery`)
 */
import { expect, passed, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as these tests ask it: anything it has by name */
type Anything = any

/**
 * How many times the dots and the fog were drawn in so many seconds of play (one where left out): the frames of a page
 * drawn in software are few, a second or two of them far from enough to tell the dots' rate from the frames'
 */
const drawnInASecond = (page: import('@playwright/test').Page, seconds = 1) =>
	page.evaluate(
		(seconds) =>
			new Promise<{ dots: number; fog: number; frames: number }>((done) => {
				// its drawing, counted from inside (private: what it draws a frame)
				const minimap = window.__v12.game.hud.minimapView as Anything
				const counts = { dots: 0, fog: 0, frames: 0 }
				const dots = minimap!.drawDots.bind(minimap)
				const put = minimap!.fogContext.putImageData.bind(minimap!.fogContext)
				const draw = minimap!.draw.bind(minimap)
				minimap!.drawDots = (...args: Anything[]) => (counts.dots++, dots(...args))
				minimap!.fogContext.putImageData = (...args: Anything[]) => (counts.fog++, put(...args))
				minimap!.draw = (...args: Anything[]) => (counts.frames++, draw(...args))
				setTimeout(() => {
					minimap!.drawDots = dots
					minimap!.fogContext.putImageData = put
					minimap!.draw = draw
					done(counts)
				}, seconds * 1000)
			}),
		seconds
	)

test('the minimap’s fog is a pixel a cell, its dots ten times a second unless the game asks for every frame', async ({ page }) => {
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).first().click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	const { width, depth } = await page.evaluate(() => window.__v12.game.session.terrain)
	expect(
		await page.evaluate(() => [(window.__v12.game.hud.minimapView as Anything).fog.width, (window.__v12.game.hud.minimapView as Anything).fog.height])
	).toEqual([width, depth])

	// (the software renderer of these tests draws a frame or a few a second: the dots asked for every two seconds, over six)
	await page.evaluate(() => window.__v12.game.hud.setMinimap({ dotsEvery: 2 }))
	const slow = await drawnInASecond(page, 6)
	expect(slow.dots).toBeLessThanOrEqual(4)
	expect(slow.dots).toBeLessThan(slow.frames)

	await page.evaluate(() => window.__v12.game.hud.setMinimap({ dotsEvery: 0 }))
	const every = await drawnInASecond(page, 3)
	expect(every.dots).toBe(every.frames)

	// the fog lifted: cleared once, then not written again
	await page.evaluate(() => window.__v12.game.debugTools.toggles.find((toggle: Anything) => toggle.id === 'fog')!.set(false))
	await passed(page, { frames: 3 })
	const lifted = await drawnInASecond(page, 3)
	expect(lifted.fog).toBe(0)
	expect(
		await page.evaluate(() =>
			(window.__v12.game.hud.minimapView as Anything).fogImage.data.some((value: number, i: number) => i % 4 === 3 && value > 0)
		)
	).toBe(false)
})

test('a game’s layers are drawn in their places: on the ground, with the units, over the fog; taken away again (OH10)', async ({ page }) => {
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).first().click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	const drawn = await page.evaluate(
		() =>
			new Promise<{ order: string[]; middle: { x: number; y: number }; size: number; scale: number; captures: boolean }>((resolve) => {
				const order: string[] = []
				let middle = { x: 0, y: 0 }
				let size = 0
				let scale = 0
				const { width, depth } = window.__v12.game.session.terrain
				const layer = (id: string, at?: 'ground' | 'units') => ({
					id,
					at,
					draw: (_context: CanvasRenderingContext2D, frame: Anything) => {
						order.push(id)
						middle = frame.toMap(width / 2, depth / 2)
						size = frame.size
						scale = frame.scale.x
					}
				})
				// added out of order: each is drawn in its place all the same
				const stops = [
					window.__v12.game.hud.addMinimapLayer(layer('over')),
					window.__v12.game.hud.addMinimapLayer(layer('units', 'units')),
					window.__v12.game.hud.addMinimapLayer(layer('ground', 'ground'))
				]
				const captures = window.__v12.game.hud.minimap()!.layers!.some((each: Anything) => each.id === 'captures')
				setTimeout(() => {
					for (const stop of stops) stop()
					// a frame that draws them all, from its first: the layers under the fog are drawn at the dots' rate,
					// those over it every frame (PF10), so a frame of 'over' alone may come before
					const first = order.indexOf('ground')
					resolve({ order: first < 0 ? order.slice(0, 3) : order.slice(first, first + 3), middle, size, scale, captures })
					// (long enough for a frame of the dots' rate, a page drawn in software drawing a frame or a few a second)
				}, 6000)
			})
	)
	expect(drawn.order).toEqual(['ground', 'units', 'over'])
	expect(drawn.middle.x).toBeCloseTo(drawn.size / 2, 0)
	expect(drawn.middle.y).toBeCloseTo(drawn.size / 2, 0)
	expect(drawn.scale).toBeGreaterThan(0)
	// the melee's own layers stay when the others are taken away: the blight of the Restless (RV96) and its capture
	// points (`captureMinimapLayer`)
	expect(drawn.captures).toBe(true)
	expect(await page.evaluate(() => window.__v12.game.hud.minimap()!.layers!.map((each: Anything) => each.id))).toEqual(['blight', 'captures'])
})
