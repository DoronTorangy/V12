/**
 * Menus that move (UX1), in the app as a player has it: the example's menu has its buttons come in one after another,
 * each a step after the one before, and slides off as the next scene comes in over it. Where the system asks for no
 * motion (what the specs run with: playwright.config.ts) nothing moves and nothing waits. Waited on by the animations'
 * own ends, never by time
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

declare const window: Window & { leaving?: string[] }

/** The example's menu, from the list: its buttons, once they are there */
async function openMenu(page: Page) {
	await page.goto('/')
	await page
		.locator('button', { hasText: /^Title/ })
		.first()
		.click()
	const buttons = page.locator('[data-menu-buttons] > button')
	await expect(buttons.first()).toBeVisible({ timeout: 120_000 })
	return buttons
}

/** What the menu's buttons go by as its scene is first said to be leaving (`data-scene-leaving`), each time it is */
async function watchLeaving(page: Page) {
	await page.evaluate(() => {
		window.leaving = []
		new MutationObserver(() => {
			const leaving = document.querySelector('[data-scene-leaving] [data-menu-buttons]')
			if (leaving) window.leaving!.push(getComputedStyle(leaving).animationName)
		}).observe(document.body, { attributes: true, attributeFilter: ['data-scene-leaving'], subtree: true })
	})
}

test('the menu’s buttons come in one after another, and slide off as the next scene comes in', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	await page.emulateMedia({ reducedMotion: 'no-preference' })
	const buttons = await openMenu(page)
	const looks = await buttons.evaluateAll((each) =>
		each.map((button) => ({ name: getComputedStyle(button).animationName, delay: parseFloat(getComputedStyle(button).animationDelay) }))
	)
	expect(looks.length).toBeGreaterThan(3)
	for (const [index, look] of looks.entries()) {
		expect(look.name).toBe('hud-in')
		expect(look.delay).toBeCloseTo(Math.min(index, 7) * 0.045, 4)
	}
	// all of them in: their own animations over
	await page
		.locator('[data-menu-buttons]')
		.evaluate((box) => Promise.all([...box.children].flatMap((child) => child.getAnimations().map((animation) => animation.finished))))
	expect(await buttons.evaluateAll((each) => each.map((button) => getComputedStyle(button).opacity))).toEqual(looks.map(() => '1'))

	await watchLeaving(page)
	await page.getByRole('button', { name: 'Credits', exact: true }).click()
	await expect(page.locator('[data-credits]')).toBeVisible()
	await expect(page.locator('[data-scene-layer]')).toHaveCount(1)
	// the menu was leaving while the credits came in over it, its buttons going
	expect(await page.evaluate(() => window.leaving)).toContain('hud-out')
	await expect(page.locator('[data-scene-leaving]')).toHaveCount(0)
})

test('with no motion asked for, the menu is there at once and goes at once', async ({ page }) => {
	// a game started in software (WebGPU in SwiftShader) takes its time before its first ticks
	test.setTimeout(240_000)
	const buttons = await openMenu(page)
	expect(await buttons.evaluateAll((each) => each.map((button) => getComputedStyle(button).animationDuration))).toEqual(
		await buttons.evaluateAll((each) => each.map(() => '0s'))
	)
	await watchLeaving(page)
	await page.getByRole('button', { name: 'Credits', exact: true }).click()
	await expect(page.locator('[data-credits]')).toBeVisible()
	await expect(page.locator('[data-scene-layer]')).toHaveCount(1)
	// a cut: never a frame of the menu leaving
	expect(await page.evaluate(() => window.leaving)).toEqual([])
})
