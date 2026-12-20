/**
 * A game launched with its simulation in a worker (`launch.html?worker`, S54): it draws and goes on, the world is not
 * the page's, the pause menu holds it, it is saved from its HUD's controller, and the debug tools follow what they ask
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { drawn } from './pixels'

interface WorkerGame {
	state: { tick: number; entities: Map<number, { id: number; owner: number }> }
	session: {
		world?: unknown
		speed?: number
		save?(): Promise<{ tick: number }>
		timing?(): { tick: number } | undefined
		debug?: { inspect(target: unknown): void; inspection: unknown }
	}
	menu: { show(): void; close(): void }
	saves?: { save(name?: string): Promise<{ name: string; seconds: number } | undefined>; list(): { name: string }[] }
}
declare const window: Window & { launched?: { ready: Promise<WorkerGame> }; played?: WorkerGame }

const tick = (page: Page) => page.evaluate(() => window.played!.state.tick)

test('a game in a worker draws, is held by the pause menu, saved, and shown to the debug tools', async ({ page }) => {
	// (its first frames in software WebGPU are its shaders made: half a minute and more on CI)
	test.setTimeout(240_000)
	await page.goto('/launch.html?worker')
	await page.waitForFunction(() => window.launched !== undefined)
	await page.evaluate(async () => void (window.played = await window.launched!.ready))
	const canvas = page.locator('#game canvas').first()
	await expect.poll(async () => drawn(await canvas.screenshot()), { timeout: 120_000 }).toBe(true)
	// the world is the worker's: the page has a seat at it
	expect(await page.evaluate(() => window.played!.session.world)).toBeUndefined()
	const began = await tick(page)
	await expect.poll(() => tick(page)).toBeGreaterThan(began + 10)
	await expect.poll(() => page.evaluate(() => window.played!.session.timing?.()?.tick ?? 0), { timeout: 10_000 }).toBeGreaterThan(0)

	// the pause menu holds it, where it runs (the screen goes on for a moment, with the ticks it had); closed, it goes on
	const worldTick = () => page.evaluate(async () => (await window.played!.session.save!()).tick)
	await page.evaluate(() => window.played!.menu.show())
	// the worker's world runs on its own clock in its own thread: the page's frames say nothing of it, wall time does
	await page.waitForTimeout(300)
	const held = await worldTick()
	await page.waitForTimeout(600)
	expect(await worldTick()).toBe(held)
	await page.evaluate(() => window.played!.menu.close())
	await expect.poll(() => worldTick()).toBeGreaterThan(held + 5)

	// saved, from where it runs
	const saved = await page.evaluate(() => window.played!.saves!.save('From the worker'))
	expect(saved?.name).toBe('From the worker')
	expect(await page.evaluate(() => window.played!.saves!.list().map((each) => each.name))).toContain('From the worker')

	// the debug tools follow an entity of it
	await page.evaluate(() => {
		const game = window.played!
		const [first] = game.state.entities.values()
		game.session.debug!.inspect({ entity: first.id })
	})
	await expect.poll(() => page.evaluate(() => window.played!.session.debug!.inspection !== null)).toBe(true)
})
