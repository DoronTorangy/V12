import { impact } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { dist, distanceToEdge, type Rules, LocalSession, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** Siege the fixture has not: it throws at the ground, hits an area, and fells trees */
const catapult: UnitTypeDef = {
	id: 'catapult',
	name: 'Catapult',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 500, attackDamage: 60, attackSpeed: 0.25, attackRange: 12, armor: 10, moveSpeed: 3 },
	sight: 10,
	turnRate: 2.5,
	attacks: [{ damagePoint: 0.6, acquisitionRange: 11, projectileSpeed: 10, splash: 2.2, ground: true, fells: true }]
}
const game: Rules = { ...fixtureGame(), units: [...fixtureGame().units, catapult] }

describe('catapult', () => {
	it('bombards a spot on the ground and hits everyone around it', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 24 })
		const close = world.spawn('soldier', ENEMY, { x: 22, z: 24 })
		const edge = world.spawn('soldier', ENEMY, { x: 22, z: 26.2 })
		const far = world.spawn('soldier', ENEMY, { x: 22, z: 30 })
		const friend = world.spawn('soldier', PLAYER, { x: 22, z: 22.4 })
		standDown(world, [friend])
		standDown(world, [close, edge, far])
		world.issue({ type: 'order', player: ENEMY, entities: [close.id, edge.id, far.id], order: { type: 'hold' } })
		world.step()
		order(world, [catapult], { type: 'attackGround', point: { x: 22, z: 24 } })
		run(world, 3, () => close.health < close.maxHealth)

		expect(catapult.orders[0].type).toBe('attackGround')
		// it stayed where it was, the spot is in range
		expect(dist(catapult.pos, { x: 12, z: 24 })).toBeLessThan(0.5)
		const full = close.maxHealth - close.health
		const half = edge.maxHealth - edge.health
		expect(full).toBeGreaterThan(40)
		expect(half).toBeGreaterThan(0)
		expect(half).toBeCloseTo(full / 2, 5)
		expect(far.health).toBe(far.maxHealth)
		// friends are not spared
		expect(friend.maxHealth - friend.health).toBeCloseTo(half, 5)

		// and it goes on until told otherwise
		run(world, 5)
		expect(close.maxHealth - close.health).toBeGreaterThan(full)
		expect(catapult.orders[0].type).toBe('attackGround')
	})

	it('attack-moves like everyone else when told to attack', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 24 })
		const soldier = world.spawn('soldier', PLAYER, { x: 12, z: 27 })
		world.step()
		world.issue({ type: 'attack', player: PLAYER, entities: [catapult.id, soldier.id], point: { x: 30, z: 24 } })
		world.step()
		expect(catapult.orders[0].type).toBe('attackMove')
		expect(soldier.orders[0].type).toBe('attackMove')
	})

	it('drives into range first', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 6, z: 24 })
		const point = { x: 40, z: 24 }
		world.step()
		order(world, [catapult], { type: 'attackGround', point })
		let hit = false
		world.events.on(impact, () => (hit = true))
		run(world, 25, () => hit)
		expect(hit).toBe(true)
		const range = catapult.def.stats.attackRange! + catapult.def.radius
		expect(dist(catapult.pos, point)).toBeLessThanOrEqual(range + 0.1)
		expect(dist(catapult.pos, point)).toBeGreaterThan(range - 2)
	})

	it('brings down the trees it hits, and leaves gold mines standing', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 10, z: 24 })
		const trees = []
		for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) trees.push(world.spawn('tree', NEUTRAL, { x: 17.5 + i, z: 21.5 + j }))
		const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 31 })
		world.step()
		order(world, [catapult], { type: 'attackGround', point: { x: 20.5, z: 24.5 } })
		let hits = 0
		world.events.on(impact, () => hits++)
		run(world, 3, () => hits > 0)

		const fallen = trees.filter((tree) => !tree.alive)
		expect(fallen.length).toBeGreaterThan(8)
		expect(fallen.length).toBeLessThan(49)
		for (const tree of trees) expect(tree.alive).toBe(distanceToEdge({ x: 20.5, z: 24.5 }, tree) > 2.2)
		expect(mine.alive).toBe(true)
		// where they stood, one can walk and build again
		expect(world.grid.canPlace(20, 24, 1, 1)).toBe(true)
	})

	it('right-clicking a tree brings that one down, and that is it', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 10, z: 24 })
		const tree = world.spawn('tree', NEUTRAL, { x: 18.5, z: 24.5 })
		world.step()
		world.issue({ type: 'smart', player: PLAYER, entities: [catapult.id], point: tree.pos, target: tree.id })
		world.step()
		expect(catapult.orders[0]?.type).toBe('attackGround')
		run(world, 4, () => catapult.orders.length === 0)
		expect(tree.alive).toBe(false)
		expect(catapult.orders.length).toBe(0)
	})

	it('a worker whose tree is shot away goes on with the next one', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 34 })
		const catapult = world.spawn('catapult', PLAYER, { x: 10, z: 20 })
		const tree = world.spawn('tree', NEUTRAL, { x: 22.5, z: 20.5 })
		const other = world.spawn('tree', NEUTRAL, { x: 22.5, z: 28.5 })
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 20.5 })
		world.step()
		order(world, [worker], { type: 'harvest', target: tree.id })
		run(world, 3)
		world.issue({ type: 'smart', player: PLAYER, entities: [catapult.id], point: tree.pos, target: tree.id })
		run(world, 4, () => !tree.alive)
		expect(tree.alive).toBe(false)
		expect(worker.alive).toBe(true)
		run(world, 1)
		expect(worker.orders[0].type).toBe('harvest')
		expect(worker.orders[0].init.target).toBe(other.id)
	})

	it('attacks units on its own, where they stood when it fired', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 24 })
		const enemy = world.spawn('soldier', ENEMY, { x: 20, z: 24 })
		world.issue({ type: 'order', player: ENEMY, entities: [enemy.id], order: { type: 'hold' } })
		run(world, 4, () => enemy.health < enemy.maxHealth)
		expect(enemy.health).toBeLessThan(enemy.maxHealth)
		expect(catapult.alive).toBe(true)
	})

	it('shots and where they land are told to those who can see them', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 24 })
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		world.step()
		order(world, [catapult], { type: 'attackGround', point: { x: 22, z: 24 } })
		const seen = { shots: 0, impacts: 0, theirShots: 0, theirImpacts: 0 }
		for (let i = 0; i < 90; i++) {
			world.step()
			const a = mine.snapshot()
			const b = theirs.snapshot()
			if (a.projectiles.some((p) => p.to?.x === 22 && p.from)) seen.shots++
			seen.impacts += a.events.filter((event) => event.type === 'impact').length
			seen.theirShots += b.projectiles.length
			seen.theirImpacts += b.events.filter((event) => event.type === 'impact').length
		}
		expect(seen.shots).toBeGreaterThan(5)
		expect(seen.impacts).toBe(1)
		expect(seen.theirShots).toBe(0)
		expect(seen.theirImpacts).toBe(0)
	})
})
