/**
 * The rules and the screen talk both ways (cinematic plan A4), in the real client: a cinematic the rules play waits
 * for the rules' cue, and when it is over the screen tells the rules how, as a command the world hears as
 * `cinematicEnded`
 */
import { expect, test } from './fixture'

// a game started in software WebGPU (`webgpu.ts`) takes a while to tick: on CI's machine twice this one's
test.describe.configure({ timeout: 420_000 })

/** The game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { ended: Anything; steps: string[] }

test('a cinematic of the rules waits for their cue, and the rules hear it end', async ({ page }) => {
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 240_000 })
	await page.evaluate(() => {
		const { game } = window.__v12
		window.steps = []
		// a cinematic of the view's that waits for the rules
		game.view.cinematics = {
			...game.view.cinematics,
			defs: {
				...game.view.cinematics?.defs,
				'test.waits': {
					play: async (cut: Anything) => {
						await cut.untilCue('go')
						window.steps.push('cued')
					},
					hooks: { 'cue:go': (_cut: Anything, event: Anything) => void window.steps.push(`hook ${event.params?.n}`) }
				}
			}
		}
		const { world } = game.session
		world.events.on({ id: 'cinematicEnded' }, (event: Anything) => (window.ended = { ...event }))
		// as `playCinematic` and `cueCinematic` emit them
		world.events.emit({ id: 'cinematicCue' }, { id: 'test.waits', hold: false, skippable: true })
	})
	await expect.poll(() => page.evaluate(() => window.__v12.game.cinematics.current?.id ?? null), { timeout: 30_000 }).toBe('test.waits')
	await expect.poll(() => page.evaluate(() => window.__v12.game.screenPass.frameBars.amount as number), { timeout: 30_000 }).toBe(1)
	await page.evaluate(() => window.__v12.game.session.world.events.emit({ id: 'cinematicCued' }, { cue: 'go', params: { n: 3 } }))
	await expect.poll(() => page.evaluate(() => window.steps), { timeout: 30_000 }).toEqual(['hook 3', 'cued'])
	// over on the screen, and the rules hear it a tick later
	await expect
		.poll(() => page.evaluate(() => window.ended ?? null), { timeout: 30_000 })
		.toMatchObject({
			cinematic: 'test.waits',
			outcome: 'ended',
			player: await page.evaluate(() => window.__v12.game.session.playerId)
		})
	await expect.poll(() => page.evaluate(() => window.__v12.game.screenPass.frameBars.amount as number), { timeout: 30_000 }).toBe(0)
})
