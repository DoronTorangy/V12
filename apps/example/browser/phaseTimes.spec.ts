/**
 * The frame's phases timed (PF7): with the stats on, the game's sample names every phase of the frame, the parts of the
 * world and the overlay among them, and keeps a log of hitches; and what the frame's one budget gave each work (PF6). It reads; what the numbers are is the machine's, and
 * software drawing under load says nothing of a card's frame, so no time is asserted but that it is not negative
 */
import { expect, passed, reached, test } from './fixture'

test('the stats window names each phase of the frame, and its parts, while it measures', async ({ page }) => {
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 30, undefined, { timeout: 120_000 })
	// not measuring: nothing kept
	expect(await page.evaluate(() => window.__v12.game.debugTools.perf.phases.enabled)).toBe(false)
	await page.evaluate(() => window.__v12.game.debugTools.profile(true))
	// the game's own time, not the wall's: a few seconds of play, however slowly this page is drawn
	await passed(page, { frames: 4 })
	let phases: { name: string; of?: string; ms: number }[] = []
	await reached(
		page,
		async () => {
			phases = await page.evaluate(() => window.__v12.game.debugTools.perf.sample(0)!.phases)
			return phases.some((phase) => phase.name === 'hud')
		},
		{ seconds: 20 }
	)
	const names = phases.map((phase) => phase.name)
	for (const name of [
		'measure',
		'simulate',
		'apply',
		'settle',
		'light',
		'follow',
		'cinematic',
		'camera',
		'world',
		'marks',
		'render',
		'overlay',
		'hud'
	])
		expect(names).toContain(name)
	// the parts of the world's frame and of the overlay
	for (const part of ['shadows', 'ground', 'detail', 'doodads', 'fog', 'entities'])
		expect(phases.find((phase) => phase.name === part)?.of, part).toBe('world')
	expect(phases.find((phase) => phase.name === 'plates')?.of).toBe('overlay')
	expect(phases.every((phase) => phase.ms >= 0 && Number.isFinite(phase.ms))).toBe(true)
	// a part follows its phase
	const world = names.indexOf('world')
	expect(names.indexOf('fog')).toBeGreaterThan(world)
	expect(names.indexOf('fog')).toBeLessThan(names.indexOf('marks'))
	// the hitch log is a list (what is in it is the machine's)
	const hitches = await page.evaluate(() => window.__v12.game.debugTools.perf.sample(0)!.hitches)
	expect(Array.isArray(hitches)).toBe(true)
	expect(hitches.length).toBeLessThanOrEqual(20)
	// the frame's one budget of the work done in pieces (PF6): its total and each work, in the order they have the room in
	const budget = await page.evaluate(() => window.__v12.game.debugTools.perf.sample(0)!.budget!)
	expect(budget.total).toBe(6)
	expect(budget.works.map((work) => work.name)).toEqual(['dressing', 'debris', 'switches', 'merging', 'foliage'])
	expect(budget.works.every((work) => work.ms >= 0 && work.ms <= work.most + 50)).toBe(true)
	expect(budget.longest).toBeGreaterThanOrEqual(budget.ms)
	// stopped, it measures no more
	await page.evaluate(() => window.__v12.game.debugTools.profile(false))
	expect(await page.evaluate(() => window.__v12.game.debugTools.perf.phases.enabled)).toBe(false)
	expect(errors).toEqual([])
})
