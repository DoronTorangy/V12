/**
 * The page behaves like a game (FS1), in a real browser: the app's menus have a full screen button that asks for it on
 * the app's element, so that it stays through the scenes; and the browser's own gestures are held off (Ctrl and the
 * wheel, Ctrl with +, the context menu), the back swipe kept on the page
 */
import { expect, test } from './fixture'

const element = () => document.fullscreenElement?.hasAttribute('data-vg-app') ?? false

test('the menu asks full screen for the app, and it stays as a scene opens', async ({ page }) => {
	await page.goto('/?stress')
	await page.getByRole('button', { name: 'Full screen', exact: true }).click()
	await expect.poll(() => page.evaluate(element)).toBe(true)
	await expect(page.getByRole('button', { name: 'Leave full screen' })).toBeVisible()
	// another scene: the app's element is the one in full screen, not a scene's
	await page.getByRole('button', { name: /^Replays/ }).click()
	await expect(page.getByRole('button', { name: /^Dev sandbox/ })).toHaveCount(0, { timeout: 30_000 })
	expect(await page.evaluate(element)).toBe(true)
	await page.evaluate(() => document.exitFullscreen())
	await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
})

test('the browser is held off: no zoom by Ctrl and the wheel or Ctrl with +, no menu of its own, no way back out of the page', async ({ page }) => {
	await page.goto('/?stress')
	const guards = () => page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)
	await expect.poll(guards).toBe('none')
	const prevented = await page.evaluate(() => {
		const sent = (event: Event) => (document.body.dispatchEvent(event), event.defaultPrevented)
		return {
			wheel: sent(new WheelEvent('wheel', { ctrlKey: true, bubbles: true, cancelable: true })),
			plain: sent(new WheelEvent('wheel', { bubbles: true, cancelable: true })),
			plus: sent(new KeyboardEvent('keydown', { key: '+', ctrlKey: true, bubbles: true, cancelable: true })),
			menu: sent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		}
	})
	expect(prevented).toEqual({ wheel: true, plain: false, plus: true, menu: true })
	// one step back from where the page is leaves the page where it is
	const url = page.url()
	await page.evaluate(() => history.back())
	await page.waitForTimeout(300)
	expect(page.url()).toBe(url)
})
