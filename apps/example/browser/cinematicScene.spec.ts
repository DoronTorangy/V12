/**
 * A scene that is only a cinematic (cinematic plan D4), at 2x DPR as the user sees it: the example's intro from a cold
 * start, the HUD never shown (not for a frame), the world held, the letterbox and a line on the picture; Esc goes to
 * the list of scenes with the cinematic skipped, and played to its end it goes there too, ended
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

declare const window: Window & { hudSeen: boolean; outcome?: string }

const SHOTS = process.env.SHOTS

test.use({ deviceScaleFactor: 2 })
// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** Opens the intro from the list of scenes, the HUD watched from before anything is drawn */
async function openIntro(page: Page) {
	await page.addInitScript(() => {
		window.hudSeen = false
		new MutationObserver(() => {
			if (document.querySelector('[data-hud]')) window.hudSeen = true
		}).observe(document, { childList: true, subtree: true })
	})
	await page.goto('/?stress')
	await page.getByRole('button', { name: /^Intro/ }).click()
	await page.waitForFunction(() => window.__v12?.game?.cinematics.current?.id === 'intro', undefined, { timeout: 240_000 })
	// how it ends, heard as it does
	await page.evaluate(() => void window.__v12.game.cinematics.current!.done.then((outcome: string) => (window.outcome = outcome)))
}

const scenesList = (page: Page) => page.getByRole('button', { name: /^Dev sandbox/ })

test('the intro plays from a cold start with no HUD, and Esc goes to the list of scenes, skipped', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openIntro(page)
	// the world stands still for it, and nothing of the game was recorded
	expect(await page.evaluate(() => window.__v12.game.session.speed)).toBe(0)
	const tick = await page.evaluate(() => window.__v12.game.state.tick)
	// a line on the picture, in the letterbox
	await expect(page.locator('[data-dialog]')).toContainText('Dawn breaks', { timeout: 240_000 })
	expect(await page.evaluate(() => window.__v12.game.screenPass.state.bars.kind)).toBe('letterbox')
	expect(await page.evaluate(() => window.__v12.game.state.tick)).toBe(tick)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/d4-intro.png` })
	expect(await page.evaluate(() => window.hudSeen)).toBe(false)

	await page.keyboard.press('Escape')
	await expect(scenesList(page)).toBeVisible({ timeout: 30_000 })
	expect(await page.evaluate(() => window.outcome)).toBe('skipped')
	expect(await page.evaluate(() => window.hudSeen)).toBe(false)
	expect(errors).toEqual([])
})

test('played to its end, the intro goes to the list of scenes, ended', async ({ page }) => {
	// (the intro is 44 s since 318d1971, the storm a stress scene: the software renderer here moves it on some 0.2 s a
	// second even four times as fast, so it is played from its march, 23 s in, with the wait that gives up and the storm)
	test.setTimeout(600_000)
	await openIntro(page)
	await page.evaluate(() => {
		const playing = window.__v12.game.cinematics.current
		// the march section's marker (cinematics/intro.json)
		playing!.seek(23)
		playing!.rate(4)
	})
	await expect(scenesList(page)).toBeVisible({ timeout: 360_000 })
	expect(await page.evaluate(() => window.outcome)).toBe('ended')
	expect(await page.evaluate(() => window.hudSeen)).toBe(false)
})

test('the intro’s director puts two riders down and sends them with the column, in a world it holds (campaign plan CI1)', async ({ page }) => {
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openIntro(page)
	// the rules hear that it plays: its director's commands are taken
	await expect.poll(() => page.evaluate(() => (window.__v12.game.session as any).world.state({ id: 'director.playing' }))).toEqual({ 1: 'intro' })
	await page.evaluate(() => window.__v12.game.cinematics.current!.seek(21.5))
	const rider = () =>
		page.evaluate(() => {
			const world = (window.__v12.game.session as any).world
			const one = world.named('rider1')
			return one ? { type: one.def.id, owner: one.owner, x: one.pos.x } : null
		})
	await expect.poll(rider, { timeout: 120_000 }).toMatchObject({ type: 'footman', owner: 1 })
	const at = (await rider())!.x
	// sent with the column: it walks while the cinematic holds the rest of the world
	await expect.poll(async () => (await rider())!.x, { timeout: 120_000 }).not.toBe(at)
	await page.keyboard.press('Escape')
	await expect(scenesList(page)).toBeVisible({ timeout: 30_000 })
	expect(errors).toEqual([])
})
