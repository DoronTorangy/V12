/**
 * The debug panel's switches (Fog of war and the rest) by real pointer events, at their own coordinates. Pressed with
 * the pointer kept (which a browser grants only outside the headless shell: hence `channel`), the label's click on its
 * box was once taken for the pointer's and sent back to the label, and the switch never heard it. With the game
 * paused by the panel, what the panel asked for waited for a tick that never came, its own way out included. With the
 * simulation behind, every second click asked for what was so already and did nothing
 */
import { expect, test } from './fixture'
import type { Locator, Page } from '@playwright/test'

/** The game as these tests ask it */
type Anything = any

test.use({ channel: 'chromium' })

async function open(page: Page) {
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	await page.keyboard.press('Alt+Shift+KeyD')
	const panel = page.locator('aside[aria-label="Debug panel"]')
	await expect(panel).toBeVisible()
	return panel
}

/** A switch's row of the panel, by what it says */
const row = (panel: Locator, name: RegExp) => panel.locator('label:has(> label input[type=checkbox])').filter({ hasText: name }).first()

const said = (page: Page, id: string) =>
	page.evaluate((id) => (window.__v12.game as Anything).debugTools.toggles.find((t: Anything) => t.id === id).get() as boolean, id)
const shown = (switchRow: Locator) => switchRow.locator('[data-part=root]').getAttribute('data-state')

async function middle(switchRow: Locator) {
	await switchRow.scrollIntoViewIfNeeded()
	const box = (await switchRow.locator('[data-part=control]').boundingBox())!
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** A press and a let go where the pointer is, by the mouse */
async function press(page: Page) {
	await page.mouse.down()
	await page.mouse.up()
}

/** The switch's own coordinates, by a real press, what is on top there the switch itself */
async function pressSwitch(page: Page, switchRow: Locator) {
	const { x, y } = await middle(switchRow)
	const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-part=root]')?.tagName, [x, y])
	expect(top).toBe('LABEL')
	await page.mouse.move(x, y)
	await press(page)
}

/** Moves the kept pointer, which goes by how far the mouse moved, to a place: true once it is there */
async function steer(page: Page, to: { x: number; y: number }, from: { x: number; y: number }) {
	const mouse = { ...from }
	for (let step = 0; step < 40; step++) {
		const at = await page.evaluate(() => (window.__v12.game as Anything).pointerLock.at())
		const dx = to.x - at.x
		const dy = to.y - at.y
		if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return true
		mouse.x += dx
		mouse.y += dy
		await page.mouse.move(mouse.x, mouse.y)
		await page.waitForTimeout(40)
	}
	return false
}

test('the switches click with the pointer kept, on the box and on the words', async ({ page }) => {
	test.setTimeout(420_000)
	const panel = await open(page)
	const fog = row(panel, /^Fog of war/)
	const paths = row(panel, /^Show paths$/)
	await page.evaluate(() => ((window.__v12.game as Anything).pointerLock.keep = 'always'))
	await page.mouse.move(300, 300)
	await press(page)
	await expect.poll(() => page.evaluate(() => (window.__v12.game as Anything).pointerLock.locked())).toBe(true)

	const pressKept = async (switchRow: Locator, to?: { x: number; y: number }) => {
		const place = to ?? (await middle(switchRow))
		expect(await steer(page, place, await page.evaluate(() => (window.__v12.game as Anything).pointerLock.at()))).toBe(true)
		await press(page)
	}
	// a switch the simulation does
	const was = await said(page, 'fog')
	await pressKept(fog)
	await expect.poll(() => said(page, 'fog')).toBe(!was)
	await expect.poll(() => shown(fog)).toBe(!was ? 'checked' : 'unchecked')
	await pressKept(fog)
	await expect.poll(() => said(page, 'fog')).toBe(was)
	// one the client does, and by the words next to it
	await pressKept(paths)
	await expect.poll(() => said(page, 'paths')).toBe(true)
	const box = (await paths.boundingBox())!
	await pressKept(paths, { x: box.x + box.width - 20, y: box.y + box.height / 2 })
	await expect.poll(() => said(page, 'paths')).toBe(false)
	expect(await page.evaluate(() => (window.__v12.game as Anything).pointerLock.locked())).toBe(true)
})

test('the panel paused the game and goes on from it: what it asks for is done, and so is going on', async ({ page }) => {
	test.setTimeout(420_000)
	const panel = await open(page)
	const fog = row(panel, /^Fog of war/)
	const speed = panel.getByRole('group', { name: 'Game speed' })
	const tick = () => page.evaluate(() => window.__v12.game.session.world.tick)
	await speed.getByRole('button', { name: 'Pause' }).click()
	await expect.poll(() => page.evaluate(() => (window.__v12.game as Anything).speed)).toBe(0)
	const was = await said(page, 'fog')
	await pressSwitch(page, fog)
	await expect.poll(() => said(page, 'fog')).toBe(!was)
	await expect.poll(() => shown(fog)).toBe(!was ? 'checked' : 'unchecked')
	// paused still: the tick the switch took is all that passed
	const stood = await tick()
	await page.waitForTimeout(500)
	expect(await tick()).toBe(stood)
	await speed.getByRole('button', { name: '1x' }).click()
	await expect.poll(() => page.evaluate(() => (window.__v12.game as Anything).speed)).toBe(1)
	await expect.poll(tick).toBeGreaterThan(stood)
})

test('with the simulation behind, no click is lost: each asks, and what it asks lands', async ({ page }) => {
	test.setTimeout(420_000)
	const panel = await open(page)
	const fog = row(panel, /^Fog of war/)
	await page.evaluate(() => {
		const game = window.__v12.game as Anything
		const toggle = game.debugTools.toggles.find((t: Anything) => t.id === 'fog')
		const set = toggle.set
		;(window as Anything).__asked = []
		toggle.set = (value: boolean) => {
			;(window as Anything).__asked.push(value)
			set(value)
		}
		game.session.speed = 0
	})
	const was = await said(page, 'fog')
	const asked = () => page.evaluate(() => (window as Anything).__asked as boolean[])
	await pressSwitch(page, fog)
	await expect.poll(asked).toEqual([!was])
	await page.waitForTimeout(100)
	await pressSwitch(page, fog)
	await expect.poll(asked).toEqual([!was, !was])
	await page.evaluate(() => ((window.__v12.game as Anything).session.speed = 1))
	await expect.poll(() => said(page, 'fog')).toBe(!was)
	await expect.poll(() => shown(fog)).toBe(!was ? 'checked' : 'unchecked')
	expect(await fog.locator('input').isChecked()).toBe(!was)
	await pressSwitch(page, fog)
	await expect.poll(() => said(page, 'fog')).toBe(was)
})

for (const scale of [1, 2, 3]) {
	test.describe(`at a device pixel ratio of ${scale}`, () => {
		test.use({ deviceScaleFactor: scale })
		test('frames slow, the panel scrolled: the same element takes every click', async ({ page }) => {
			test.setTimeout(420_000)
			const panel = await open(page)
			const paths = row(panel, /^Show paths$/)
			await page.evaluate(() => {
				const box = document.querySelector('aside[aria-label="Debug panel"]')!
				box.scrollTop = 60
				// frames of 120 ms
				const slow = () => {
					const until = performance.now() + 120
					while (performance.now() < until);
					;(window as Anything).__slow = requestAnimationFrame(slow)
				}
				slow()
				;(window as Anything).__gone = 0
				new MutationObserver((changes) => {
					for (const change of changes)
						for (const node of change.removedNodes)
							if (node instanceof Element && node.querySelector?.('[data-part=control]')) (window as Anything).__gone++
				}).observe(box, { childList: true, subtree: true })
			})
			let want = await said(page, 'paths')
			for (let n = 0; n < 6; n++) {
				want = !want
				await pressSwitch(page, paths)
				await expect.poll(() => said(page, 'paths')).toBe(want)
			}
			expect(await page.evaluate(() => (window as Anything).__gone)).toBe(0)
		})
	})
}
