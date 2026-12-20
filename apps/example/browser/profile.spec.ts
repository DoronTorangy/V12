/**
 * A player's profile (campaign plan SH3): from the example's menu, what they played of melee and its achievements,
 * those earned with when and those still to earn, as this browser keeps them
 */
import { expect, test } from './fixture'

test('the profile from the menu: what was played, and melee’s achievements earned and to earn', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/')
	// as this browser kept it after some games (the app's storage: `v12:`)
	await page.evaluate(() =>
		localStorage.setItem('v12:profile:melee', JSON.stringify({ game: 'melee', earned: { victor: { at: Date.UTC(2026, 9, 28) } }, played: 5, won: 2, seconds: 3000 }))
	)
	await page.locator('button', { hasText: /^Title/ }).first().click()
	const button = page.getByRole('button', { name: 'Profile', exact: true })
	await expect(button).toBeVisible({ timeout: 60_000 })
	await button.click()
	const profile = page.locator('[data-profile]')
	await expect(profile).toBeVisible()
	await expect(profile.locator('[data-profile-played]')).toHaveText('5games2won50 minplayed')
	await expect(profile.locator('[data-achievement]')).toHaveCount(4)
	await expect(profile.locator('[data-achievement][data-earned]')).toHaveAttribute('data-achievement', 'victor')
	await page.screenshot({ path: 'test-results/profile.png' })
	await page.getByRole('button', { name: 'Back' }).click()
	await expect(page.getByRole('button', { name: 'Profile', exact: true })).toBeVisible({ timeout: 30_000 })
	expect(errors).toEqual([])
})
