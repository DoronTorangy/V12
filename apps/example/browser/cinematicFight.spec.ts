/**
 * A fight with a fixed outcome (cinematic plan CN4) in the game: two riflemen (their shoot clip has a `hit` mark) of enemy players, put down by the
 * director, fight as the units do (their own attack clips, the hit marks of them), both held harmless; the target
 * flashes on each blow and dies on the first blow from the seconds less the swing, the attacker standing unhurt
 */
import { expect, test } from './fixture'

/** The page's game as this test asks it: anything it has by name */
type Anything = any
declare const window: Window & { playing: Anything; blows: number[]; flashes: number[]; seen: Anything[] }

// (a small picture: the world is simulated at the pace the software-drawn frames let the page go)
test.use({ deviceScaleFactor: 1, viewport: { width: 480, height: 320 } })

test('a rifleman kills another on a blow of its clip after the seconds less the swing, both unhurt until then', async ({ page }) => {
	test.setTimeout(420_000)
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await page.goto('/?plain')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 240_000 })
	const at = await page.evaluate(() => {
		const { game } = window.__v12 as Anything
		const me = game.session.playerId
		const mine = [...game.session.world.entities.values()].find((entity: Anything) => entity.owner === me) as Anything
		window.blows = []
		window.flashes = []
		// the struck flash, as the units' view lays it (`UnitsView.flashOn`, which the feel of a hit calls)
		const { units } = game.world
		const flashOn = units.flashOn.bind(units)
		units.flashOn = (...args: unknown[]) => (window.flashes.push(game.session.world.tick), flashOn(...args))
		const first = Math.max(...[...game.session.world.entities.keys()])
		return { x: mine.pos.x + 4, z: mine.pos.z + 4, me, first }
	})
	await page.evaluate((spot) => {
		const { game } = window.__v12 as Anything
		window.playing = game.cinematics.play(
			{
				// the one id the melee game's director plays in (`directorPack`)
				id: 'intro',
				lanes: [
					{
						id: 'units',
						kind: 'units',
						items: [
							{ at: 0, unit: 'a', spawn: 'rifleman', owner: spot.me, place: { x: spot.x, z: spot.z } },
							{ at: 0, unit: 'b', spawn: 'rifleman', owner: 1 - spot.me > 0 ? 1 : 2, place: { x: spot.x + 3, z: spot.z } },
							{ at: 0.5, unit: 'a', fight: { target: 'b', outcome: 'kill', seconds: 3 } }
						]
					},
					{ id: 'control', kind: 'control', items: [{ at: 0.6, wait: 'until', until: { dead: 'b' }, timeout: 60 }] }
				],
				markers: []
			},
			{ letterbox: false }
		)
	}, at)
	// the two are put down: their blows are listened to, and their health looked at as it goes
	await page.waitForFunction(
		({ first, me }) => {
			const { game } = window.__v12 as Anything
			// the two put down are the footmen newer than any there was: ours is a, the enemy's b
			const fresh = [...game.session.world.entities.values()].filter(
				(entity: Anything) => entity.id > first && entity.def.id === 'rifleman'
			) as Anything[]
			const named = (name: string) => fresh.find((entity: Anything) => (entity.owner === me) === (name === 'a'))
			const a = named('a')
			const b = named('b')
			if (!a || !b) return false
			// the fight's blows: those struck under the attack order it gives at 0.5 s. Put down 3 cells from an enemy, the
			// rifleman takes it on by itself a tick or so before (at tick 28 of a fight begun at 33 here): a shot the fight
			// never claimed, and does not flash on
			const fighting = () => a.orders.some((order: Anything) => order.type === 'attack' && order.init.target === b.id)
			game.renderer.kit.onMark(a.id, (mark: string) => mark === 'hit' && fighting() && window.blows.push(game.session.world.tick))
			window.seen = []
			const watch = setInterval(() => {
				const now = game.session.world.entities.get(b.id)
				window.seen.push({ tick: game.session.world.tick, b: now?.alive ? now.health : null, a: a.health })
				if (!now?.alive) clearInterval(watch)
			}, 40)
			return true
		},
		at,
		{ timeout: 60_000 }
	)
	await expect.poll(() => page.evaluate(() => window.__v12.game.cinematics.current), { timeout: 120_000 }).toBeNull()
	const { seen, blows, flashes } = await page.evaluate(() => ({ seen: window.seen, blows: window.blows, flashes: window.flashes }))
	const dead = seen.findIndex((each: Anything) => each.b === null)
	expect(dead).toBeGreaterThan(0)
	const full = seen[0].b
	// neither was hurt up to the kill: the riflemen fought, the director held the rules' blows
	for (const each of seen.slice(0, dead)) {
		expect(each.b).toBe(full)
		expect(each.a).toBe(seen[0].a)
	}
	// the blows were told by the clip's mark, the target flashed on them, and it died on the last of them, a swing from the 3 s less its length on
	expect(blows.length).toBeGreaterThan(0)
	expect(flashes.length).toBeGreaterThanOrEqual(blows.length)
	const killedAt = seen[dead].tick
	const lastBlow = blows.at(-1)!
	expect(killedAt - lastBlow).toBeLessThanOrEqual(6)
	expect(killedAt - lastBlow).toBeGreaterThanOrEqual(0)
	process.stdout.write(`fight: ${blows.length} blows at ticks ${blows.join(', ')}, ${flashes.length} flashes, the target died at tick ${killedAt}\n`)
	expect(errors).toEqual([])
})
