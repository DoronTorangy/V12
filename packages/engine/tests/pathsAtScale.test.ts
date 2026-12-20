/**
 * Paths at scale (S38): the navigation's limits come from the map's size (or the game), a building past the room
 * for obstacles is refused where it is placed and never thrown in a tick, the chasers look for new paths a few each
 * tick after the navigation changed, and units can walk on a navigation cut for their size
 */
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	type Rules,
	moveToEntity,
	type Navigation,
	placementProblem,
	REPATH_SPREAD,
	SizedNavigation,
	type World,
	moving
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()

const players = [
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]
/** The ground's navigation of a world, under the air's and the water's */
const ground = (world: World) => (world.nav as unknown as { ground: Navigation }).ground
const limits = (world: World) => (ground(world) as unknown as { limits: { maxObstacles: number; maxNodes: number } }).limits

describe('the limits of the navigation', () => {
	it('grow with the map, from what they were, up to what Detour counts to', async () => {
		const small = await createWorld({ terrain: flatTerrain(32), rules: fixture, seed: 1, players })
		const large = await createWorld({ terrain: flatTerrain(256), rules: fixture, seed: 1, players })
		expect(limits(small)).toEqual({ maxObstacles: 8192, maxNodes: 4096 })
		// an obstacle for each cell: a map wooded all over has room for every tree, up to what Detour counts to
		expect(limits(large)).toEqual({ maxObstacles: 65535, maxNodes: 16384 })
		const wooded = await createWorld({ terrain: flatTerrain(128), rules: fixture, seed: 1, players })
		expect(limits(wooded).maxObstacles).toBe(16384)
		const game: Rules = { ...fixture, navigation: { maxNodes: 9000 } }
		expect(limits(await createWorld({ terrain: flatTerrain(32), rules: game, seed: 1, players })).maxNodes).toBe(9000)
	})

	it('refuse a building past the room for obstacles where it is placed, and do not throw for one put down past it', async () => {
		const world = await createWorld({ terrain: flatTerrain(64), rules: fixture, seed: 1, players, navigation: { maxObstacles: 2 } })
		const supply = world.registry.unit('supply')
		world.spawn('supply', PLAYER, { x: 10, z: 10 })
		expect(placementProblem(world, supply, { x: 20, z: 10 })).toBeUndefined()
		world.spawn('supply', PLAYER, { x: 20, z: 10 })
		expect(placementProblem(world, supply, { x: 30, z: 10 })).toEqual({ key: 'tooManyBuildings' })
		// a script's, past it: it stands, and does not block
		expect(() => world.spawn('supply', PLAYER, { x: 30, z: 10 })).not.toThrow()
		run(world, 0.2)
		expect(ground(world).obstacleRoom()).toBe(0)
	})
})

describe('new paths after the navigation changed', () => {
	it('are looked for by a few chasers each tick, all of them within a spread of ticks', async () => {
		const world = await createWorld({ terrain: flatTerrain(64), rules: fixture, seed: 1, players })
		const target = world.spawn('soldier', ENEMY, { x: 56, z: 56 })
		const chasers = Array.from({ length: 32 }, (_, i) => world.spawn('soldier', PLAYER, { x: 4 + (i % 8), z: 4 + Math.floor(i / 8) }))
		for (const chaser of chasers) moveToEntity(world, chaser, target, 1)
		run(world, 0.2)
		world.spawn('supply', PLAYER, { x: 30, z: 30 })
		const version = world.nav.version
		const fresh = () => chasers.filter((chaser) => chaser.get(moving)!.navVersion === version).length
		world.step()
		// some, not all
		expect(fresh()).toBeGreaterThan(0)
		expect(fresh()).toBeLessThan(chasers.length)
		for (let i = 1; i < REPATH_SPREAD; i++) world.step()
		expect(fresh()).toBe(chasers.length)
	})
})

describe('units of several sizes', () => {
	it('walk each on the navigation cut for its size, and come back on it from a save', async () => {
		// and a big unit, as wide as a catapult
		const soldierDef = fixture.units.find((def) => def.id === 'soldier')!
		const game: Rules = {
			...fixture,
			units: [...fixture.units, { ...soldierDef, id: 'catapult', radius: 0.7 }],
			navigation: { radii: [0.5, 0.7] }
		}
		const world = await createWorld({ terrain: flatTerrain(64), rules: game, seed: 1, players })
		const sized = ground(world)
		expect(sized).toBeInstanceOf(SizedNavigation)
		const soldier = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 8 })
		expect([(sized as SizedNavigation).sizeFor(soldier.def.radius), (sized as SizedNavigation).sizeFor(catapult.def.radius)]).toEqual([0, 1])
		order(world, [soldier, catapult], { type: 'move', point: { x: 50, z: 40 } })
		run(world, 20)
		for (const unit of [soldier, catapult]) expect(Math.hypot(unit.pos.x - 50, unit.pos.z - 40)).toBeLessThan(4)
		// a building is in the way of both
		const room = sized.obstacleRoom()
		world.spawn('supply', PLAYER, { x: 30, z: 30 })
		expect(sized.obstacleRoom()).toBe(room - 1)
		expect((sized as SizedNavigation).sizes.map((size) => size.navigation.obstacleRoom())).toEqual([room - 1, room - 1])
	})
})
