/**
 * Scenes change behind a transition (LD1), in the app as a player has it. The list stays whole on the page while the
 * next scene gets ready behind it, out of sight, its loading screen with it; the next fades in over it, frame by frame,
 * and only then the list goes: nothing is seen between them. Where the system asks for no motion (what the specs run
 * with: playwright.config.ts) it is a cut
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

declare const window: Window & { sceneFrames: { state: string; opacity: number }[][] }

/** Each frame: the layers on the page, and how much each is seen */
async function watchFrames(page: Page) {
	await page.addInitScript(() => {
		window.sceneFrames = []
		const frame = () => {
			const layers = [...document.querySelectorAll<HTMLElement>('[data-scene-layer]')]
			if (layers.length)
				window.sceneFrames.push(layers.map((layer) => ({ state: layer.dataset['sceneLayer']!, opacity: Number(getComputedStyle(layer).opacity) })))
			requestAnimationFrame(frame)
		}
		requestAnimationFrame(frame)
	})
}
const frames = (page: Page) => page.evaluate(() => window.sceneFrames)
const theList = (page: Page) => page.getByRole('button', { name: /^Dev sandbox/ })

test('a scene fades in over the list, and only then the list goes', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' })
	await watchFrames(page)
	await page.goto('/?stress')
	await page.getByRole('button', { name: /^Replays/ }).click()
	await expect(theList(page)).toHaveCount(0, { timeout: 30_000 })
	const seen = await frames(page)
	const two = seen.filter((frame) => frame.length === 2)
	// the list whole for every frame there are two: what is seen is never the page
	for (const [shown] of two) expect(shown).toMatchObject({ state: 'shown', opacity: 1 })
	for (const frame of two.filter((each) => each[1]!.state === 'held')) expect(frame[1]!.opacity).toBe(0)
	// a fade that is one, coming up frame by frame
	const fade = two.filter((frame) => frame[1]!.state === 'fade').map((frame) => frame[1]!.opacity)
	expect(fade.some((opacity) => opacity > 0 && opacity < 1)).toBe(true)
	expect(fade).toEqual([...fade].sort((a, b) => a - b))
	await expect.poll(async () => (await frames(page)).at(-1)).toMatchObject([{ state: 'shown', opacity: 1 }])
})

test('a game gets ready behind the list, and ends as the list comes back; a cut, with no motion asked for', async ({ page }) => {
	test.setTimeout(240_000)
	await watchFrames(page)
	await page.goto('/?stress')
	await page.getByRole('button', { name: /^Intro/ }).click()
	await page.waitForFunction(() => window.__v12?.game?.cinematics.current?.id === 'intro', undefined, { timeout: 120_000 })
	await expect(page.locator('[data-scene-layer]')).toHaveCount(1)
	const seen = await frames(page)
	// behind the list for a while, out of sight; never a fade; never a frame with nothing whole on the page
	expect(seen.some((frame) => frame.length === 2 && frame[1]!.state === 'held' && frame[1]!.opacity === 0)).toBe(true)
	for (const frame of seen) {
		expect(frame[0]).toMatchObject({ state: 'shown', opacity: 1 })
		expect(frame.some((layer) => layer.state === 'fade')).toBe(false)
	}
	await page.keyboard.press('Escape')
	await expect(theList(page)).toBeVisible()
	await expect(page.locator('[data-scene-layer]')).toHaveCount(1)
	await expect.poll(() => page.evaluate(() => window.__v12.game === undefined)).toBe(true)
})
