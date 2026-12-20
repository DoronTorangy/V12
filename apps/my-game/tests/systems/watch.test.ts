/** The Watch, tested with no page (`book-two.md` §6, T12): at night a Warden on watch fires at a crosser, unless held */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { holdFire, restraintOf } from '../../src/game/systems/orders'
import { isNight, onWatch, setWatch, watchFired, watchHeld } from '../../src/game/systems/watch'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** A fence north to south at x = 40, a Warden on watch beside it, and the hour */
async function fence(hour: number) {
	const map = createMap({ width: 80, depth: 80, game: 'warden', name: 'Watch test' })
	world = await createWorldFromMap({ map, rules, seed: 4 })
	world.clock.setHour(hour)
	for (let z = 30; z <= 50; z++) world.spawn(UNIT.fence, PLAYER, { x: 40.5, z: z + 0.5 })
	const watcher = world.spawn(UNIT.warden, PLAYER, { x: 37, z: 40 })
	setWatch(watcher)
	return watcher
}

/** What the world said of an event over some seconds */
function heard<T>(event: { id: string }, seconds: number): T[] {
	const got: T[] = []
	world.events.on(event as never, (payload: T) => got.push(payload))
	run(world, seconds)
	return got
}

describe('the Watch', () => {
	it('keeps the night by the map’s day: twenty to five', async () => {
		await fence(22)
		expect(isNight(world)).toBe(true)
		world.clock.setHour(4.5)
		expect(isNight(world)).toBe(true)
		world.clock.setHour(12)
		expect(isNight(world)).toBe(false)
	})

	it('fires at night at a man crossing the fence near him', async () => {
		const watcher = await fence(22)
		world.spawn(UNIT.herder, ENEMY, { x: 41.8, z: 40 })
		const fired = heard<{ watcher: number; scripted: boolean }>(watchFired, 1.2)
		expect(fired).toEqual([expect.objectContaining({ watcher: watcher.id, scripted: false })])
	})

	it('does not by day, nor at cattle', async () => {
		await fence(12)
		world.spawn(UNIT.herder, ENEMY, { x: 41.8, z: 40 })
		expect(heard(watchFired, 1.2)).toEqual([])
		world.clock.setHour(22)
		world.kill([...world.units.values()].find((each) => each.def.id === UNIT.herder)!)
		world.spawn(UNIT.cow, ENEMY, { x: 41.8, z: 41 })
		expect(heard(watchFired, 1.2)).toEqual([])
	})

	it('holds its fire under the standing order, and the restraint is counted', async () => {
		await fence(22)
		holdFire(world, PLAYER, true)
		const before = restraintOf(world, PLAYER)
		world.spawn(UNIT.herder, ENEMY, { x: 41.8, z: 40 })
		expect(heard(watchFired, 1.2)).toEqual([])
		expect(restraintOf(world, PLAYER)).toBeGreaterThan(before)
	})

	it('is a Warden’s to stand and stand down (Stand Watch)', async () => {
		const map = createMap({ width: 48, depth: 48, game: 'warden', name: 'Watch test' })
		world = await createWorldFromMap({ map, rules, seed: 4 })
		const warden = world.spawn(UNIT.warden, PLAYER, { x: 20, z: 20 })
		order(world, [warden], { type: 'cast', ability: 'standWatch', point: warden.pos })
		run(world, 0.5)
		expect(warden.get(onWatch)).toBe(true)
		run(world, 1.5)
		order(world, [warden], { type: 'cast', ability: 'standWatch', point: warden.pos })
		run(world, 0.5)
		expect(warden.get(onWatch)).toBeFalsy()
		expect(heard(watchHeld, 0.1)).toEqual([])
	})
})
