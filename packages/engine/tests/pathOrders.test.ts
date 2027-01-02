/**
 * The engine's orders that go along a path of the map (features-plan A5): `followPath` walks it, bend after bend, to
 * its far end; `attackPath` fights its way along it, as attack-move does to a point. Each sets out away from the end
 * it is nearer to, so that two sides sent along one lane from its two ends go towards each other
 */
import { describe, expect, it } from 'vitest'
import { createMap, createWorldFromMap, dist, loadWorld, saveWorld, statsOf, type Vec2, type World } from '@v12-engine/engine'
import { fixtureGame, run } from '@v12-engine/engine/testing'

const game = fixtureGame()

/** A lane with a bend in it, from the lower left to the upper right */
const LANE: Vec2[] = [
	{ x: 10, z: 10 },
	{ x: 10, z: 50 },
	{ x: 54, z: 54 }
]
const ONE = 1
const TWO = 2

async function laneWorld(): Promise<World> {
	const map = createMap({ width: 64, depth: 64 })
	map.paths.push({ id: 1, name: 'lane', points: LANE, width: 3 })
	return createWorldFromMap({ map, rules: game, seed: 3 })
}

const send = (world: World, owner: number, ids: number[], type: string) =>
	world.issue({ type: 'order', player: owner, entities: ids, order: { type, path: 'lane' } })

describe('going along a path', () => {
	it('walks it bend after bend to its far end, from either end', async () => {
		const world = await laneWorld()
		const up = world.spawn('soldier', ONE, { x: 11, z: 11 })
		const down = world.spawn('soldier', ONE, { x: 53, z: 53 })
		send(world, ONE, [up.id], 'followPath')
		send(world, ONE, [down.id], 'followPath')
		world.step()
		expect(up.orders[0]).toMatchObject({ type: 'followPath', init: { path: 'lane' } })
		// by the bend, on its way: not across the open ground to the end
		let passedBend = false
		for (let i = 0; i < 30 * 60 && (up.orders.length || down.orders.length); i++) {
			world.step()
			if (dist(up.pos, LANE[1]) < 3) passedBend = true
		}
		expect(passedBend).toBe(true)
		expect(dist(up.pos, LANE[2])).toBeLessThan(2.5)
		expect(dist(down.pos, LANE[0])).toBeLessThan(2.5)
		expect(up.orders).toEqual([])
	})

	it('fights its way along, with attackPath: two sides from the two ends meet and fight, and the winners go on', async () => {
		const world = await laneWorld()
		const ones = [0, 1, 2].map((i) => world.spawn('soldier', ONE, { x: 10 + i, z: 11 }))
		const twos = [world.spawn('worker', TWO, { x: 53, z: 53 })]
		send(
			world,
			ONE,
			ones.map((unit) => unit.id),
			'attackPath'
		)
		send(
			world,
			TWO,
			twos.map((unit) => unit.id),
			'attackPath'
		)
		run(world, 60)
		// the worker met them on the way, and lost
		expect(twos[0].alive).toBe(false)
		const left = ones.filter((unit) => unit.alive)
		expect(left.length).toBeGreaterThan(0)
		// and they went on to the end
		for (let i = 0; i < 30 * 60 && left.some((unit) => unit.orders.length); i++) world.step()
		for (const unit of left) expect(dist(unit.pos, LANE[2])).toBeLessThan(4)
	})

	it('goes on from where it was in a game loaded from a save', async () => {
		const world = await laneWorld()
		const unit = world.spawn('soldier', ONE, { x: 11, z: 11 })
		send(world, ONE, [unit.id], 'attackPath')
		run(world, 6)
		expect(unit.orders.length).toBe(1)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		const again = loaded.get(unit.id)!
		expect(again.orders[0]).toMatchObject({ type: 'attackPath', init: { path: 'lane' } })
		for (let i = 0; i < 30 * 60 && again.orders.length; i++) loaded.step()
		expect(dist(again.pos, LANE[2])).toBeLessThan(2.5)
	})

	it('is refused for a path the map does not have', async () => {
		const world = await laneWorld()
		const unit = world.spawn('soldier', ONE, { x: 11, z: 11 })
		world.issue({ type: 'order', player: ONE, entities: [unit.id], order: { type: 'followPath', path: 'nowhere' } })
		world.step()
		expect(unit.orders).toEqual([])
	})
})

describe('going on along a path after a fight', () => {
	/** A soldier led off the lane by its fight, and where it goes once that is over */
	async function strayed(leg: number, to: Vec2) {
		const world = await laneWorld()
		const unit = world.spawn('soldier', ONE, { x: 10, z: 12 })
		send(world, ONE, [unit.id], 'attackPath')
		run(world, 1)
		const state = unit.orders[0].state as { leg: number; resume?: boolean }
		expect(state.leg).toBe(1)
		// (as it is when the fight is over: somewhere else, and to go on)
		world.place(unit, to)
		state.resume = true
		world.step()
		expect(state.leg).toBe(leg)
		return { world, unit }
	}

	it('goes on from where it is beside the path, past a bend it has gone by', async () => {
		const { world, unit } = await strayed(2, { x: 24, z: 46 })
		let back = unit.pos.x
		let least = 0
		run(world, 3, () => {
			least = Math.min(least, unit.pos.x - back)
			back = unit.pos.x
			return false
		})
		// on towards the end, never back towards the bend
		expect(least).toBeGreaterThan(-0.05)
		expect(unit.pos.x).toBeGreaterThan(30)
	})

	it('keeps the bend it was going to where it is still before it', async () => {
		const { world, unit } = await strayed(1, { x: 14, z: 26 })
		run(world, 2)
		expect(unit.pos.z).toBeGreaterThan(30)
	})
})

describe('marching along a path', () => {
	it('keeps its rows and its pace past a bend, at the pace of the slowest', async () => {
		const map = createMap({ width: 64, depth: 64 })
		map.paths.push({ id: 1, name: 'lane', points: LANE, width: 3 })
		const marches = fixtureGame()
		marches.settings = { ...marches.settings, movement: { ...marches.settings?.movement, marches: () => true, nimble: () => true } }
		const world = await createWorldFromMap({ map, rules: marches, seed: 3 })
		const units = [0, 1, 2, 3, 4, 5].map((i) => world.spawn(i === 3 ? 'creep' : 'soldier', ONE, { x: 9 + (i % 3), z: 12 - Math.floor(i / 3) * 1.2 }))
		const slowest = Math.min(...units.map((unit) => statsOf(world, unit).moveSpeed))
		// (or there is nothing to wait for)
		expect(statsOf(world, units[0]).moveSpeed).toBeGreaterThan(slowest * 1.15)
		send(
			world,
			ONE,
			units.map((unit) => unit.id),
			'attackPath'
		)
		run(world, 2)
		const lead = { ...units[0].pos }
		let gone = 0
		let apart = 0
		run(world, 15, () => {
			gone += dist(units[0].pos, lead)
			Object.assign(lead, units[0].pos)
			for (const one of units) for (const other of units) apart = Math.max(apart, dist(one.pos, other.pos))
			return false
		})
		expect(gone / 15).toBeGreaterThan(slowest * 0.85)
		expect(gone / 15).toBeLessThan(slowest * 1.1)
		expect(apart).toBeLessThan(5)
	})
})
