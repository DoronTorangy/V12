/** Fire, tested with no page: a building set alight burns, the fire leaps to its neighbour, and buckets put it out */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { burning, caught, ignite } from '../../src/game/systems/fire'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Dry ground with a ditch of water along the west (x under 3) */
async function farm(): Promise<World> {
	const map = createMap({ width: 48, depth: 48, game: 'warden', name: 'Fire test' })
	for (let z = 0; z < 48; z++) for (let x = 0; x < 3; x++) map.water[z * 48 + x] = 1
	world = await createWorldFromMap({ map, rules, seed: 2 })
	return world
}

describe('fire', () => {
	it('burns a building of thatch down, and not one of stone', async () => {
		await farm()
		const granary = world.spawn(UNIT.granary, PLAYER, { x: 20.5, z: 20.5 })
		const dyke = world.spawn(UNIT.dyke, PLAYER, { x: 30.5, z: 20.5 })
		expect(ignite(world, granary)).toBe(true)
		expect(ignite(world, dyke)).toBe(false)
		run(world, 200, () => !granary.alive)
		expect(granary.alive).toBe(false)
	})

	it('leaps to what stands beside a building on fire', async () => {
		await farm()
		const tent = world.spawn(UNIT.tent, PLAYER, { x: 20, z: 20 })
		const next = world.spawn(UNIT.tent, PLAYER, { x: 23, z: 20 })
		const said: number[] = []
		world.events.on(caught, ({ building }) => said.push(building))
		ignite(world, tent, 4)
		run(world, 60, () => !!next.get(burning))
		expect(next.get(burning)).toBeDefined()
		expect(said).toContain(next.id)
	})

	it('is put out by Kinsmen with buckets from the water near, a throw at a time', async () => {
		await farm()
		const house = world.spawn(UNIT.house, PLAYER, { x: 8, z: 20 })
		const kinsmen = [0, 1].map((i) => world.spawn(UNIT.kinsman, PLAYER, { x: 6 + i * 4, z: 18 }))
		ignite(world, house, 2)
		for (const kinsman of kinsmen) order(world, [kinsman], { type: 'cast', ability: 'douse', target: house.id, point: house.pos })
		run(world, 4)
		expect(house.get(burning)).toBeUndefined()
		expect(house.alive).toBe(true)
	})

	it('is set by Brannoc’s Burn', async () => {
		await farm()
		const hut = world.spawn(UNIT.granary, PLAYER, { x: 20.5, z: 20.5 })
		const brannoc = world.spawn(UNIT.brannoc, ENEMY, { x: 23, z: 20 })
		const { learn } = await import('@v12-engine/engine')
		learn(world, brannoc, 'burn')
		brannoc.mana = 500
		run(world, 0.5)
		order(world, [brannoc], { type: 'cast', ability: 'burn', target: hut.id, point: hut.pos })
		run(world, 3)
		expect(hut.get(burning)).toBeDefined()
	})
})
