/**
 * The example's showcase (master plan OG4): each of the library's ready-made scenes and the engine's game modes is a
 * button on the menu again: the sandbox with the Gold rush mod, a random map from melee's generator, lanes on
 * melee's units with the computer playing the other three, and the replays of the games played in this browser
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as this test asks it: anything it has by name */
type Anything = any

const running = (page: Page) => page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })

test('the sandbox with the Gold rush mod: its rules and its cheaper workers', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Gold rush' }).click()
	await running(page)
	const { supply, peasant } = await page.evaluate(() => {
		const { registry } = window.__v12.game.session.world
		return { supply: registry.settings.supply.max, peasant: registry.unit('peasant')!.cost!.gold }
	})
	expect(supply).toBe(150)
	expect(peasant).toBe(50)
	expect(errors).toEqual([])
})

test('a random map: the generator’s form, its picture, and Play into a game on the map shown', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Melee, a random map' }).click()
	const play = page.locator('[data-random-play]')
	await expect(play).toBeEnabled({ timeout: 30_000 })
	await play.click()
	await running(page)
	expect(await page.evaluate(() => window.__v12.game.session.world.terrain.width)).toBeGreaterThan(0)
	expect(errors).toEqual([])
})

test('lanes: two sides of two, a hero each, the computer playing the other three, waves out', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page
		.locator('button', { hasText: /^Lanes/ })
		.first()
		.click()
	await running(page)
	const seen = await page.evaluate(() => {
		const { world } = window.__v12.game.session
		return {
			computers: world.computers.list(),
			heroes: [...world.entities.values()].filter((entity: Anything) => entity.def.hero).length,
			cores: [...world.entities.values()].filter((entity: Anything) => entity.def.id === 'core').length
		}
	})
	expect(seen).toEqual({ computers: [2, 3, 4], heroes: 4, cores: 2 })
	expect(errors).toEqual([])
})

test('replays: a game played here is kept as it is left, and watched again from the list', async ({ page }) => {
	test.setTimeout(480_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).first().click()
	await running(page)
	// played long enough to be kept (ten seconds of the game), faster than by the clock
	await page.evaluate(() => (window.__v12.game.pace = 4))
	await page.waitForFunction(() => window.__v12.game.session.world.tick > window.__v12.game.session.world.tickRate * 12, undefined, {
		timeout: 180_000
	})
	// left the way a player leaves: the pause menu's way out to the scenes
	await page.evaluate(() => window.__v12.game.menu.show())
	await page.getByRole('button', { name: 'Scenes', exact: true }).last().click()
	await page.locator('button', { hasText: 'Replays' }).first().click()
	const watch = page.locator('button', { hasText: 'Watch' }).first()
	await expect(watch).toBeVisible({ timeout: 30_000 })
	await watch.click()
	// played back under its bar: held, a tick on at a time
	const step = page.locator('[data-replay-step]')
	await expect(step).toBeVisible({ timeout: 90_000 })
	await page.waitForFunction(() => (window.__v12?.game?.state?.entities?.size ?? 0) > 0, undefined, { timeout: 60_000 })
	await step.click()
	expect(errors).toEqual([])
})

test('the title menu’s Play: a game of melee on the Bay, the computer playing the other three starts', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page
		.locator('button', { hasText: /^Title/ })
		.first()
		.click()
	// the title's lines said, the menu over its fly-over
	const play = page.getByRole('button', { name: 'Play', exact: true })
	await expect(play).toBeVisible({ timeout: 120_000 })
	await play.click()
	await running(page)
	const seen = await page.evaluate(() => {
		const { world } = window.__v12.game.session
		return { computers: world.computers.list(), width: world.terrain.width }
	})
	expect(seen).toEqual({ computers: [2, 3, 4], width: 192 })
	expect(errors).toEqual([])
})
