/**
 * The ping wheel in the dev sandbox (ED7; indicators-plan P2): held open at the pointer with Ctrl and the left button,
 * the item it is dragged toward picked and sent as it is let go (its mark on the map, its line in the chat); opened
 * again, the arrows go round it and Enter sends what is picked. A picture of it at 2× for the eye
 */
import { expect, test } from './fixture'

/** The game as these tests ask it: what is not of its public types */
type Anything = any

// as the user sees it: a sharp screen
test.use({ deviceScaleFactor: 2 })

test('the ping wheel: opened by the pointer, sent as it is let go; gone round by the arrows and sent by Enter', async ({ page }) => {
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.setViewportSize({ width: 1280, height: 800 })
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	const marks = () => page.evaluate(() => (window.__v12.game as Anything).talk.pingMarks.count as number)
	const lines = page.locator('[data-chat-at]')
	/** Whether the wheel is open: its state, however the game draws it (as elements, on the canvas) */
	const open = () => page.evaluate(() => !!(window.__v12.game as Anything).pingWheel.state())
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
	const marksBefore = await marks()
	const linesBefore = await lines.count()

	// held open with Ctrl and the left button, dragged down: the item across from the first (a look, which says nothing), picked
	await page.keyboard.down('Control')
	await page.mouse.move(middle.x, middle.y)
	await page.mouse.down()
	await page.mouse.move(middle.x, middle.y + 100, { steps: 5 })
	await expect.poll(open).toBe(true)
	const picked = await page.evaluate(() => (window.__v12.game as Anything).pingWheel.state()?.hovered)
	expect(picked).toBeTruthy()
	expect(picked).not.toBe('look')
	await page.screenshot({ path: 'test-results/ping-wheel.png' })
	// let go: sent, its mark on the map and its line in the chat
	await page.mouse.up()
	await page.keyboard.up('Control')
	await expect.poll(open).toBe(false)
	await expect.poll(marks).toBe(marksBefore + 1)
	await expect(lines).toHaveCount(linesBefore + 1)

	// opened again and held: the arrows go round it (the first, a look; then the next, which speaks), Enter sends what is picked
	await page.keyboard.down('Control')
	await page.mouse.down()
	await page.keyboard.up('Control')
	await expect.poll(open).toBe(true)
	await page.keyboard.press('ArrowRight')
	await page.keyboard.press('ArrowRight')
	const turned = await page.evaluate(() => (window.__v12.game as Anything).pingWheel.state()?.hovered)
	expect(turned).toBeTruthy()
	expect(turned).not.toBe('look')
	await page.keyboard.press('Enter')
	await expect.poll(open).toBe(false)
	await page.mouse.up()
	await expect.poll(marks).toBe(marksBefore + 2)
	await expect(lines).toHaveCount(linesBefore + 2)
	expect(errors).toEqual([])
})
