/** The Herd, the Blood-Oath and the beacon, tested with no page */
import { createMap, createWorldFromMap, hasBuff, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { beaconChanged, BEACON_SIGHT, HERD_REACH, setBeacon, swear } from '../../src/game/systems/herd'
import { ALLY, ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Dry ground, with a lake in the north-east (x, z over 40) */
async function meadow(): Promise<World> {
	const map = createMap({ width: 64, depth: 64, game: 'warden', name: 'Herd test', players: 3 })
	for (let z = 40; z < 64; z++) for (let x = 40; x < 64; x++) map.water[z * 64 + x] = 1
	world = await createWorldFromMap({ map, rules, seed: 3 })
	return world
}

const near = (a: { pos: { x: number; z: number } }, b: { x: number; z: number }) => Math.hypot(a.pos.x - b.x, a.pos.z - b.z)

describe('the Herd', () => {
	it('follows its herder where he goes', async () => {
		await meadow()
		const herder = world.spawn(UNIT.herder, ALLY, { x: 10, z: 10 })
		const cows = [0, 1, 2, 3].map((i) => world.spawn(UNIT.cow, ALLY, { x: 11 + i, z: 11 }))
		order(world, [herder], { type: 'move', point: { x: 30, z: 20 } })
		run(world, 25)
		expect(near(herder, { x: 30, z: 20 })).toBeLessThan(1)
		for (const cow of cows) expect(near(cow, herder.pos)).toBeLessThan(HERD_REACH)
	})

	it('does not follow another people’s herder, and wanders with none', async () => {
		await meadow()
		const theirs = world.spawn(UNIT.herder, ENEMY, { x: 10, z: 10 })
		const cow = world.spawn(UNIT.cow, ALLY, { x: 11, z: 10 })
		order(world, [theirs], { type: 'move', point: { x: 30, z: 10 } })
		run(world, 20)
		expect(near(cow, theirs.pos)).toBeGreaterThan(HERD_REACH)
	})

	it('panics in water with no herder near, and the water takes it', async () => {
		await meadow()
		const cow = world.spawn(UNIT.cow, ALLY, { x: 52, z: 52 })
		run(world, 2)
		expect(hasBuff(cow, 'panic')).toBe(true)
		run(world, 40)
		expect(cow.health).toBeLessThan(cow.maxHealth)
	})
})

describe('the Blood-Oath', () => {
	it('makes the sworn fight harder near their chief, and breaks them when he falls', async () => {
		await meadow()
		const tarin = world.spawn(UNIT.tarin, ALLY, { x: 20, z: 20 })
		const riders = [0, 1, 2].map((i) => world.spawn(UNIT.oathRider, ALLY, { x: 22 + i, z: 20 }))
		const far = world.spawn(UNIT.oathRider, ALLY, { x: 5, z: 55 })
		swear([...riders, far], tarin)
		run(world, 1)
		for (const rider of riders) expect(hasBuff(rider, 'bloodOath')).toBe(true)
		expect(hasBuff(far, 'bloodOath')).toBe(false)
		world.kill(tarin)
		run(world, 1)
		for (const rider of riders) expect(hasBuff(rider, 'broken')).toBe(true)
	})
})

describe('the beacon', () => {
	it('lit, says so and lets its side see the hills round it; put out, says that too', async () => {
		await meadow()
		const beacon = world.spawn(UNIT.beacon, ALLY, { x: 20, z: 20 })
		const said: boolean[] = []
		world.events.on(beaconChanged, ({ lit }) => said.push(lit))
		const team = world.player(ALLY).team
		const far = { x: 20 + BEACON_SIGHT - 4, z: 20 }
		expect(world.fog.isVisible(team, far.x, far.z)).toBe(false)
		setBeacon(world, beacon, true)
		run(world, 1)
		expect(world.fog.isVisible(team, far.x, far.z)).toBe(true)
		setBeacon(world, beacon, false)
		run(world, 0.2)
		expect(said).toEqual([true, false])
		void PLAYER
	})
})
