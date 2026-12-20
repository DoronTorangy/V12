/**
 * The Stats window (📊) of the dev sandbox: the simulation's systems and, under them, the computer player's thinks
 * (AI plan F1): its time a think, the longest, and while the window is open what its snapshot and each module take
 */
import { expect, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

test('shows each computer player’s think, its snapshot and its modules', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	await page.getByRole('button', { name: 'Stats', exact: true }).click()
	const stats = page.locator('section[aria-label="Stats"]')
	await expect(stats).toContainText('Computers, per think')
	// the computer's player by name, and once profiled a while, its snapshot and its one module
	await expect(stats).toContainText('snapshot', { timeout: 30_000 })
	await expect(stats).toContainText('melee.army')
	await stats.screenshot({ path: test.info().outputPath('stats.png') })
	expect(errors).toEqual([])
})
