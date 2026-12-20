/**
 * The warm-up and the first-seen report on the GPU (`client.warm`, `client.firstSeen`): the loading screen's warm-up
 * done before the game starts, a unit type's model read ahead in code and its pipelines made, so that one made up
 * close builds nothing in its frame; a warm-up in the background stopped by its
 * signal; and the report's frames over the budget in the 📊 window's sample
 */
import { expect, passed, test } from './fixture'

/** The game as these tests ask it: anything it has by name */
type Anything = any

test('copies warmed ahead are taken by the units that come, and the report says what each frame made', async ({ page }) => {
	test.setTimeout(600_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	// (a first visit to the dev server bundles what it needs and reloads the page: tried again)
	for (let attempt = 0; ; attempt++) {
		try {
			await page.goto('/?plain')
			await page.locator('button', { hasText: 'Dev sandbox' }).click()
			await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30 && window.__v12.game.warmed, undefined, {
				timeout: 240_000
			})
			break
		} catch (error) {
			if (attempt >= 2) throw error
		}
	}
	// behind the loading screen: the types on the map, the cut's pass, each piece compiled (the view is the loading
	// screen's own frames on this renderer, `LiteGameClient.prepare`, not a piece of the warm-up)
	const behind = await page.evaluate(() => {
		const warmed = window.__v12.game.warmed!
		return {
			kinds: [...new Set(warmed.warmed.map((item) => item.kind))],
			ready: warmed.warmed.filter((item) => item.ready).length,
			all: warmed.warmed.length
		}
	})
	expect(behind.kinds).toEqual(expect.arrayContaining(['unit', 'transition']))
	expect(behind.ready).toBeGreaterThan(0)
	await page.evaluate(() => window.__v12.game.debugTools.toggles.find((toggle: Anything) => toggle.id === 'ai')?.set(false))
	await passed(page, { frames: 5 })
	// riflemen in the player's colour, in code: on this renderer one piece a type, its model read and its pipelines made
	// (a copy is a place in a batch, nothing to build ahead: `copies` asks for nothing more)
	const result = await page.evaluate(async () => {
		const { game } = window.__v12
		const told: number[] = []
		const result = await game.warm(
			{ units: ['rifleman'], colors: [game.session.playerId], copies: 2, transitions: false },
			{ onProgress: (progress) => told.push(progress.done) }
		)
		return { warmed: result.warmed.map((item) => [item.kind, item.name, item.ready]), told, frame: game.firstSeen.frame }
	})
	expect(result.warmed).toEqual([['unit', 'rifleman', true]])
	expect(result.told).toEqual([1])
	// one made where the camera looks: its copy taken from those kept, nothing built in its frame
	await page.evaluate(() => {
		const { game } = window.__v12
		const at = game.camera.focus
		game.debugTools.setSpawnTool({ player: game.session.playerId, unitType: 'rifleman', count: 1 })
		game.debugTools.spawnAt({ x: at.x, z: at.z })
		game.debugTools.setSpawnTool(null)
	})
	await passed(page, { frames: 10 })
	const built = await page.evaluate(
		(since) =>
			window.__v12.game.firstSeen
				.events(since)
				.filter((event) => event.kind === 'model' && event.unit === 'rifleman' && event.cause !== 'warm')
				.map((event) => event.cause),
		result.frame
	)
	expect(built).toEqual([])
	// in the background, stopped: what was not begun is skipped
	const stopped = await page.evaluate(async () => {
		const { game } = window.__v12
		const stop = new AbortController()
		const running = game.warm({ units: 'all', colors: 'players', transitions: false }, { priority: 'background', signal: stop.signal })
		stop.abort()
		const result = await running
		return result.skipped.map((skip) => skip.why)
	})
	expect(stopped.length).toBeGreaterThan(0)
	expect(stopped.every((why) => why === 'aborted')).toBe(true)
	// the report in the 📊 window's sample, and in code
	const report = await page.evaluate(async () => {
		const { game } = window.__v12
		const { perf } = game.debugTools
		perf.enabled = true
		await new Promise((done) => setTimeout(done, 300))
		const sample = perf.sample(0)
		perf.enabled = false
		return { sampled: sample?.firstSeen?.overMs, hitches: Array.isArray(game.firstSeen.hitches()), shaders: sample?.firstSeen?.shaders.count ?? 0 }
	})
	expect(report.sampled).toBe(25)
	expect(report.hitches).toBe(true)
	expect(report.shaders).toBeGreaterThan(0)
	expect(errors).toEqual([])
})
