/**
 * Play here from a panel (editor-panels D4): editor.playing() follows the game as it starts and stops, editor.world is
 * the running world and editor.played its client, a panel sends commands through its session as a player would, and
 * a panel of Play here (when: 'play') open as it last stopped opens by itself as it starts again
 */
import type { Page } from '@playwright/test'
import type { JSX } from 'solid-js'
import { expect, test } from './fixture'
import { openEditor, rail, stateOf } from './editorPage'

/** The editor as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { seen?: { playing: boolean[]; ticks: number } }

const state = (page: Page) => page.evaluate(() => window.__v12.editor.playState)

test('a panel of Play here follows the game, reads its world, sends a command, and comes back by itself', async ({ page }) => {
	// (Play here twice, each a game made and drawn in software)
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(async () => {
		const { editor } = window.__v12
		const seen: NonNullable<typeof window.seen> = { playing: [], ticks: 0 }
		window.seen = seen
		// a town hall for the first player: a map that can be played
		editor.playRevealed = true
		editor.edit((map: Anything) => void map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 }), 'A hall')
		// playing() is a signal: a component's text that reads it follows (a function given back is drawn reactively)
		editor.panels.add({
			id: 'test.watch',
			name: 'Watch',
			side: 'right',
			component: () =>
				(() => {
					seen.playing.push(editor.playing())
					return editor.playing() ? 'playing' : 'edited'
				}) as unknown as JSX.Element
		})
		editor.panels.add({
			id: 'test.live',
			name: 'Live',
			side: 'right',
			when: 'play',
			mount(element: HTMLElement, _editor: Anything, panel: Anything) {
				element.textContent = 'live'
				// the running world, read each tick the bus says; and a command through the session, as a player would
				panel.on('play.tick', ({ tick }: Anything) => void (seen.ticks = tick))
				const hall = editor.world!.find({ type: 'townhall' })[0]
				// (gold for it: the map's players start with none)
				editor.world!.player(hall.owner).resources.gold = 500
				editor.played!.session.send({ type: 'train', building: hall.id, unitType: 'peasant' })
			}
		})
	})
	await rail(page, 'test.watch').click()
	await expect(page.locator('[data-panel-root="test.watch"]')).toContainText('edited')
	// not while the map is edited: no icon on its rail
	await expect(rail(page, 'test.live')).toHaveCount(0)
	expect(await page.evaluate(() => [window.__v12.editor.playing(), window.__v12.editor.world ?? null, window.__v12.editor.played ?? null])).toEqual([
		false,
		null,
		null
	])

	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 120_000 }).toBe('running')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playing())).toBe(true)
	await expect(page.locator('[data-panel-root="test.watch"]')).toContainText('playing')
	expect(await page.evaluate(() => window.seen!.playing)).toEqual([false, true])
	await rail(page, 'test.live').click()
	await expect.poll(() => stateOf(page, 'test.live')).toBe('open')
	await expect.poll(() => page.evaluate(() => window.seen!.ticks)).toBeGreaterThan(0)
	// the command the panel sent is being carried out: the hall trains a peasant
	await expect
		.poll(() =>
			page.evaluate(() => (window.__v12.editor.world!.find({ type: 'townhall' })[0].components['core.production'] as Anything)?.queue.length ?? 0)
		)
		.toBeGreaterThan(0)

	// stop: the panel closes with the game; start again: it opens by itself
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playing())).toBe(false)
	await expect.poll(() => stateOf(page, 'test.live')).toBe('closed')
	await expect(page.locator('[data-panel-root="test.watch"]')).toContainText('edited')
	expect(await page.evaluate(() => window.__v12.editor.world ?? null)).toBeNull()
	await page.locator('[data-play-here]').click()
	await expect.poll(() => state(page), { timeout: 120_000 }).toBe('running')
	await expect.poll(() => stateOf(page, 'test.live')).toBe('open')
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => state(page)).toBe('stopped')
	expect(errors).toEqual([])
})
