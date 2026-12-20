/**
 * What the engine does with a game's units on their own, on the fixture game: walking and formations, orders and their
 * queue, combat, research, gathering, building and training, the fog, scenery, the lookups of the world, and the same
 * battle twice
 */
import { messageSent } from '@v12-engine/engine'
import {
	FogOfWar,
	angleDiff,
	applyBuff,
	baseStats,
	createRegistry,
	createWorld,
	dist,
	edgeDistance,
	generateTerrain,
	harvesterOf,
	heroesOf,
	statsOf,
	underConstruction,
	productionOf,
	type Message,
	type Terrain,
	moving,
	deposit
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run, testWorld as fixtureWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { findResource } from '#engine/orders/harvest'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const testWorld = (terrain?: Terrain) => fixtureWorld(fixtureGame(), { terrain })
/** What a unit type of the fixture starts with */
const base = (type: string) => {
	const game = createRegistry(fixtureGame())
	return baseStats(game.unit(type), game)
}

describe('movement', () => {
	it('walks to the ordered point', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 30, z: 24 } })
		const time = run(world, 20, () => unit.orders.length === 0 && world.tick > 1)
		expect(dist(unit.pos, { x: 30, z: 24 })).toBeLessThan(0.3)
		// 24 units at 4/s
		expect(time).toBeLessThan(8)
	})

	it('walks around buildings', async () => {
		const world = await testWorld()
		world.spawn('barracks', PLAYER, { x: 20, z: 20 })
		const unit = world.spawn('soldier', PLAYER, { x: 14, z: 20 })
		order(world, [unit], { type: 'move', point: { x: 26, z: 20 } })
		let minEdge = Infinity
		const barracks = [...world.entities.values()][0]
		run(world, 20, () => {
			minEdge = Math.min(minEdge, edgeDistance(unit, barracks))
			return unit.orders.length === 0 && world.tick > 1
		})
		expect(dist(unit.pos, { x: 26, z: 20 })).toBeLessThan(0.3)
		expect(minEdge).toBeGreaterThan(-0.01)
	})

	it('moves a group into a formation without stacking units', async () => {
		const world = await testWorld()
		const units = Array.from({ length: 12 }, (_, i) => world.spawn('soldier', PLAYER, { x: 6 + (i % 4) * 1.5, z: 6 + Math.floor(i / 4) * 1.5 }))
		order(world, units, { type: 'move', point: { x: 34, z: 34 } })
		const time = run(world, 30, () => world.tick > 1 && units.every((u) => u.orders.length === 0))
		expect(time).toBeLessThan(15)
		for (const a of units) {
			expect(dist(a.pos, { x: 34, z: 34 })).toBeLessThan(5)
			for (const b of units) if (a !== b) expect(dist(a.pos, b.pos)).toBeGreaterThan(0.6)
		}
	})

	it('gets out of a tight group of idle units', async () => {
		const world = await testWorld()
		const units = Array.from({ length: 9 }, (_, i) => world.spawn('worker', PLAYER, { x: 20 + (i % 3) * 1.3, z: 20 + Math.floor(i / 3) * 1.3 }))
		// the one in the corner has to cross the whole group
		order(world, [units[0]], { type: 'move', point: { x: 34, z: 27 } })
		const time = run(world, 20, () => world.tick > 1 && units[0].orders.length === 0)
		expect(dist(units[0].pos, { x: 34, z: 27 })).toBeLessThan(0.3)
		expect(time).toBeLessThan(7)
		// the others stepped aside, they did not wander off
		for (const unit of units.slice(1)) expect(dist(unit.pos, { x: 21.3, z: 21.3 })).toBeLessThan(4)
	})

	it('a group ends up facing the way it was sent', async () => {
		const world = await testWorld()
		const units = Array.from({ length: 12 }, (_, i) => world.spawn('soldier', PLAYER, { x: 6 + (i % 4) * 1.5, z: 20 + Math.floor(i / 4) * 1.5 }))
		order(world, units, { type: 'move', point: { x: 36, z: 21.5 } })
		run(world, 40, () => world.tick > 1 && units.every((u) => u.orders.length === 0))
		// those who were in the way of the last ones to arrive step back into line
		run(world, 5, () => units.every((u) => u.get(moving)!.status !== 'moving'))
		run(world, 1.5)
		// sent towards +x
		for (const unit of units) expect(Math.abs(angleDiff(unit.facing, Math.PI / 2))).toBeLessThan(0.05)
	})

	it('gathers a scattered group around the target', async () => {
		const world = await testWorld()
		const units = Array.from({ length: 9 }, (_, i) => world.spawn('soldier', PLAYER, { x: 5 + (i % 3) * 12, z: 5 + Math.floor(i / 3) * 12 }))
		order(world, units, { type: 'move', point: { x: 24, z: 40 } })
		run(world, 30, () => world.tick > 1 && units.every((u) => u.orders.length === 0))
		for (const unit of units) {
			expect(unit.orders.length).toBe(0)
			expect(dist(unit.pos, { x: 24, z: 40 })).toBeLessThan(4)
		}
	})

	it('does not walk over ground that is too steep', async () => {
		const terrain = generateTerrain({ width: 48, depth: 48, seed: 1, hillHeight: 0, rocks: [{ x: 24, z: 24, radius: 5, height: 8 }] })
		const world = await testWorld(terrain)
		const unit = world.spawn('soldier', PLAYER, { x: 12, z: 24 })
		order(world, [unit], { type: 'move', point: { x: 36, z: 24 } })
		let closest = Infinity
		run(world, 30, () => {
			closest = Math.min(closest, dist(unit.pos, { x: 24, z: 24 }))
			return unit.orders.length === 0 && world.tick > 1
		})
		expect(dist(unit.pos, { x: 36, z: 24 })).toBeLessThan(0.3)
		expect(closest).toBeGreaterThan(3)
	})
})

describe('orders', () => {
	it('runs shift-queued orders one after another', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 20, z: 10 } })
		order(world, [unit], { type: 'move', point: { x: 20, z: 20 } }, true)
		order(world, [unit], { type: 'move', point: { x: 10, z: 20 } }, true)
		world.step()
		expect(unit.orders.length).toBe(3)

		const visited: number[] = []
		run(world, 30, () => {
			if (dist(unit.pos, { x: 20, z: 10 }) < 0.5 && !visited.includes(1)) visited.push(1)
			if (dist(unit.pos, { x: 20, z: 20 }) < 0.5 && !visited.includes(2)) visited.push(2)
			return unit.orders.length === 0
		})
		expect(visited).toEqual([1, 2])
		expect(dist(unit.pos, { x: 10, z: 20 })).toBeLessThan(0.3)
	})

	it('replaces the queue when an order is not queued', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 30, z: 10 } })
		order(world, [unit], { type: 'move', point: { x: 30, z: 30 } }, true)
		run(world, 1)
		order(world, [unit], { type: 'move', point: { x: 10, z: 14 } })
		run(world, 10, () => unit.orders.length === 0)
		expect(dist(unit.pos, { x: 10, z: 14 })).toBeLessThan(0.3)
	})

	it('moving to another unit ends once it is reached', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const friend = world.spawn('soldier', PLAYER, { x: 25, z: 10 })
		order(world, [unit], { type: 'move', target: friend.id })
		const time = run(world, 20, () => world.tick > 1 && unit.orders.length === 0)
		expect(time).toBeLessThan(6)
		expect(edgeDistance(unit, friend)).toBeLessThan(1)
		expect(unit.get(moving)!.status).toBe('idle')

		// and it catches up with one that is walking away
		order(world, [friend], { type: 'move', point: { x: 25, z: 40 } })
		run(world, 2)
		order(world, [unit], { type: 'move', target: friend.id })
		run(world, 30, () => world.tick > 1 && unit.orders.length === 0 && friend.orders.length === 0)
		expect(unit.orders.length).toBe(0)
		expect(edgeDistance(unit, friend)).toBeLessThan(1.5)
	})

	it('stops', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		order(world, [unit], { type: 'move', point: { x: 40, z: 10 } })
		run(world, 1)
		world.issue({ type: 'stop', player: PLAYER, entities: [unit.id] })
		run(world, 0.5)
		const at = { ...unit.pos }
		run(world, 2)
		expect(unit.orders.length).toBe(0)
		expect(dist(unit.pos, at)).toBeLessThan(0.1)
	})

	it('ignores commands for units of another player', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		world.issue({ type: 'order', player: PLAYER, entities: [unit.id], order: { type: 'move', point: { x: 30, z: 10 } } })
		run(world, 1)
		expect(unit.orders.length).toBe(0)
	})
})

describe('combat', () => {
	it('kills the target of an attack order', async () => {
		const world = await testWorld()
		const attacker = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const victim = world.spawn('worker', ENEMY, { x: 19, z: 10 })
		run(world, 0.2)
		order(world, [attacker], { type: 'attack', target: victim.id })
		run(world, 60, () => !victim.alive)
		expect(victim.alive).toBe(false)
		expect(world.entities.has(victim.id)).toBe(false)
		run(world, 0.5)
		expect(attacker.orders.length).toBe(0)
	})

	it('idle units attack enemies that come close and go back afterwards', async () => {
		const world = await testWorld()
		const guard = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const intruder = world.spawn('worker', ENEMY, { x: 20, z: 40 })
		order(world, [intruder], { type: 'move', point: { x: 20, z: 25 } })
		run(world, 40, () => !intruder.alive)
		expect(intruder.alive).toBe(false)
		run(world, 5)
		expect(dist(guard.pos, { x: 20, z: 20 })).toBeLessThan(1.1)
	})

	it('attack-move fights on the way and then carries on', async () => {
		const world = await testWorld()
		const units = [0, 1, 2].map((i) => world.spawn('soldier', PLAYER, { x: 8 + i * 1.5, z: 8 }))
		const enemy = world.spawn('soldier', ENEMY, { x: 24, z: 10 })
		// let the enemy hold still so it is only found by walking into it
		order(world, [enemy], { type: 'hold' })
		order(world, units, { type: 'attackMove', point: { x: 40, z: 10 } })
		run(world, 60, () => world.tick > 1 && units.every((u) => u.orders.length === 0))
		expect(enemy.alive).toBe(false)
		for (const unit of units) expect(dist(unit.pos, { x: 40, z: 10 })).toBeLessThan(3)
	})

	it('a plain move ignores enemies', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const enemy = world.spawn('worker', ENEMY, { x: 24, z: 11 })
		order(world, [unit], { type: 'move', point: { x: 40, z: 8 } })
		run(world, 30, () => world.tick > 1 && unit.orders.length === 0)
		expect(enemy.health).toBe(enemy.def.stats.health)
		expect(dist(unit.pos, { x: 40, z: 8 })).toBeLessThan(0.3)
	})

	it('hold position does not chase', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const enemy = world.spawn('archer', ENEMY, { x: 20, z: 26 })
		order(world, [unit], { type: 'hold' })
		order(world, [enemy], { type: 'hold' })
		run(world, 5)
		expect(dist(unit.pos, { x: 20, z: 20 })).toBeLessThan(0.1)
		expect(unit.health).toBeLessThan(unit.def.stats.health)
	})

	it('ranged units shoot from a distance', async () => {
		const world = await testWorld()
		const archer = world.spawn('archer', PLAYER, { x: 10, z: 10 })
		const victim = world.spawn('soldier', ENEMY, { x: 10, z: 19 })
		order(world, [victim], { type: 'hold' })
		run(world, 0.2)
		order(world, [archer], { type: 'attack', target: victim.id })
		run(world, 10, () => victim.health < victim.def.stats.health)
		expect(victim.health).toBeLessThan(victim.def.stats.health)
		expect(edgeDistance(archer, victim)).toBeGreaterThan(5)
	})

	it('towers defend themselves', async () => {
		const world = await testWorld()
		world.spawn('tower', PLAYER, { x: 20, z: 20 })
		const enemy = world.spawn('worker', ENEMY, { x: 20, z: 25 })
		run(world, 30, () => !enemy.alive)
		expect(enemy.alive).toBe(false)
	})

	it('cannot attack what is hidden by the fog', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		const enemy = world.spawn('worker', ENEMY, { x: 40, z: 40 })
		run(world, 0.5)
		expect(world.isVisibleTo(enemy, 1)).toBe(false)
		expect(world.isVisibleTo(unit, 1)).toBe(true)
	})
})

describe('stop', () => {
	it('is a plain interrupt: a stopped unit still fights what comes near, as in classic RTS games', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const enemy = world.spawn('worker', ENEMY, { x: 20, z: 24 })
		order(world, [enemy], { type: 'hold' })
		world.issue({ type: 'stop', player: PLAYER, entities: [unit.id] })
		run(world, 30, () => !enemy.alive)
		expect(enemy.alive).toBe(false)
	})
})

describe('research', () => {
	it('upgrades improve the units of the player who researched them', async () => {
		const world = await testWorld()
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const mine = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		const theirs = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		run(world, 0.1)
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(1)
		expect(world.player(PLAYER).resources.gold).toBe(1000 - 100)
		expect(statsOf(world, mine).armor).toBe(base('soldier').armor)

		// 20 seconds of research, +10 armor
		run(world, 21)
		expect(world.player(PLAYER).upgrades.get('armour')).toBe(1)
		expect(statsOf(world, mine).armor).toBe(base('soldier').armor + 10)
		expect(statsOf(world, theirs).armor).toBe(base('soldier').armor)

		// its second level, called off: paid back
		world.issue({ type: 'research', player: PLAYER, building: barracks.id, upgrade: 'armour' })
		run(world, 1)
		world.issue({ type: 'cancelTrain', player: PLAYER, building: barracks.id, index: 0 })
		run(world, 0.1)
		expect(world.player(PLAYER).resources.gold).toBe(1000 - 100)
		expect(world.player(PLAYER).researching.size).toBe(0)
	})
})

describe('economy', () => {
	it('workers bring gold home', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const mine = world.spawn('mine', NEUTRAL, { x: 24, z: 24 })
		const workers = [0, 1, 2, 3, 4].map((i) => world.spawn('worker', PLAYER, { x: 16, z: 20 + i * 1.2 }))
		const before = world.player(PLAYER).resources.gold
		// one tick for the workers to take a look around: a mine nobody has seen cannot be targeted
		world.step()
		order(world, workers, { type: 'harvest', target: mine.id })
		run(world, 60)
		const earned = world.player(PLAYER).resources.gold - before
		// one worker at a time in the mine, 10 gold a second at best
		expect(earned).toBeGreaterThanOrEqual(400)
		expect(earned).toBeLessThanOrEqual(600)
		expect(mine.get(deposit)!.amount + earned + workers.reduce((sum, w) => sum + harvesterOf(w)!.carrying, 0)).toBe(10000)
	})

	it('a worker pulled out of the mine comes back into the world', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const mine = world.spawn('mine', NEUTRAL, { x: 24, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 24 })
		world.step()
		order(world, [worker], { type: 'harvest', target: mine.id })
		run(world, 10, () => worker.hidden)
		expect(worker.hidden).toBe(true)
		order(world, [worker], { type: 'move', point: { x: 30, z: 40 } })
		run(world, 15, () => worker.orders.length === 0)
		expect(worker.hidden).toBe(false)
		expect(mine.get(deposit)!.occupants).toBe(0)
		expect(dist(worker.pos, { x: 30, z: 40 })).toBeLessThan(0.3)
	})

	it('counts supply', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		world.spawn('supply', PLAYER, { x: 20, z: 24 })
		world.spawn('soldier', PLAYER, { x: 20, z: 30 })
		world.spawn('worker', PLAYER, { x: 22, z: 30 })
		run(world, 0.1)
		const player = world.player(PLAYER)
		// 10 from the hall, 10 from the supply; 2 for the soldier, 1 for the worker
		expect(player.supplyCap).toBe(20)
		expect(player.supplyUsed).toBe(3)
	})
})

describe('buildings', () => {
	it('a worker builds what it is told to', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 24 })
		run(world, 0.1)
		const before = world.player(PLAYER).resources.gold
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 30, z: 24 } })
		run(world, 8, () => [...world.entities.values()].some((e) => e.def.id === 'supply'))
		const site = [...world.entities.values()].find((e) => e.def.id === 'supply')!
		expect(site).toBeDefined()
		expect(underConstruction(site)).toBeDefined()
		expect(world.player(PLAYER).resources.gold).toBe(before - 50)
		expect(world.player(PLAYER).supplyCap).toBe(10)

		const time = run(world, 30, () => !underConstruction(site))
		// 10 seconds to build
		expect(time).toBeGreaterThan(9)
		expect(time).toBeLessThan(11)
		expect(site.health).toBeCloseTo(site.def.stats.health, 0)
		run(world, 0.2)
		expect(world.player(PLAYER).supplyCap).toBe(20)
		expect(worker.orders.length).toBe(0)
		expect(edgeDistance(worker, site)).toBeGreaterThanOrEqual(0)
	})

	it('refuses to build on top of something else or without gold', async () => {
		const world = await testWorld()
		world.spawn('barracks', PLAYER, { x: 30, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 24 })
		const messages: Message[] = []
		world.events.on(messageSent, (m) => messages.push(m.message))
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 30, z: 24 } })
		run(world, 10, () => world.tick > 1 && worker.orders.length === 0)
		expect(messages).toEqual([{ key: 'cannotBuildThere' }])

		world.player(PLAYER).resources.gold = 10
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 20, z: 30 } })
		run(world, 10, () => world.tick > 1 && worker.orders.length === 0)
		expect(messages).toEqual([{ key: 'cannotBuildThere' }, { key: 'notEnough', params: { resource: 'gold' } }])
		expect([...world.entities.values()].filter((e) => e.def.id === 'supply')).toHaveLength(0)
	})

	it('builds where units are standing, and moves them out of the way', async () => {
		const world = await testWorld()
		const worker = world.spawn('worker', PLAYER, { x: 14, z: 24 })
		const crowd = Array.from({ length: 9 }, (_, i) => world.spawn('soldier', PLAYER, { x: 23 + (i % 3), z: 23 + Math.floor(i / 3) }))
		order(world, crowd, { type: 'hold' })
		order(world, [worker], { type: 'build', unitType: 'barracks', point: { x: 24.5, z: 24.5 } })
		run(world, 15, () => [...world.entities.values()].some((e) => e.def.id === 'barracks'))
		const barracks = [...world.entities.values()].find((e) => e.def.id === 'barracks')!
		expect(barracks).toBeDefined()
		run(world, 1)
		for (const unit of crowd) expect(edgeDistance(unit, barracks)).toBeGreaterThan(0)
	})

	it('several workers build faster', async () => {
		const world = await testWorld()
		const workers = [0, 1].map((i) => world.spawn('worker', PLAYER, { x: 18, z: 22 + i * 2 }))
		order(world, [workers[0]], { type: 'build', unitType: 'supply', point: { x: 24, z: 24 } })
		run(world, 5, () => [...world.entities.values()].some((e) => e.def.id === 'supply'))
		const site = [...world.entities.values()].find((e) => e.def.id === 'supply')!
		order(world, [workers[1]], { type: 'construct', target: site.id })
		const time = run(world, 30, () => !underConstruction(site))
		// alone it would take its 10 seconds
		expect(time).toBeLessThan(9)
	})

	it('trains units and sends them to the rally point', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		run(world, 0.1)
		world.issue({ type: 'rally', player: PLAYER, buildings: [barracks.id], point: { x: 36, z: 36 } })
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(2)
		expect(world.player(PLAYER).resources.gold).toBe(1000 - 200)
		expect(world.player(PLAYER).supplyUsed).toBe(4)

		// 10 seconds each
		run(world, 21)
		const soldiers = [...world.entities.values()].filter((e) => e.def.id === 'soldier')
		expect(soldiers).toHaveLength(2)
		run(world, 15)
		for (const soldier of soldiers) expect(dist(soldier.pos, { x: 36, z: 36 })).toBeLessThan(2)
	})

	it('cannot train without food', async () => {
		const world = await testWorld()
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const messages: Message[] = []
		world.events.on(messageSent, (m) => messages.push(m.message))
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
		expect(messages).toEqual([{ key: 'supplyBlocked' }])
		expect(world.player(PLAYER).resources.gold).toBe(1000)
	})

	it('refunds cancelled training', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 1)
		expect(world.player(PLAYER).resources).toMatchObject({ gold: 1000 - 100, lumber: 1000 - 20 })
		world.issue({ type: 'cancelTrain', player: PLAYER, building: barracks.id, index: 0 })
		run(world, 0.1)
		expect(world.player(PLAYER).resources).toMatchObject({ gold: 1000, lumber: 1000 })
		expect(world.player(PLAYER).supplyUsed).toBe(0)
	})
})

describe('fog of war', () => {
	it('reveals what units see and remembers where they have been', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		run(world, 0.2)
		expect(world.fog.isVisible(1, 8, 8)).toBe(true)
		expect(world.fog.isVisible(1, 8, 16)).toBe(true)
		expect(world.fog.isVisible(1, 8, 20)).toBe(false)
		expect(world.fog.isExplored(1, 40, 40)).toBe(false)
		expect(world.fog.isVisible(2, 8, 8)).toBe(false)

		order(world, [unit], { type: 'move', point: { x: 40, z: 40 } })
		run(world, 20, () => world.tick > 10 && unit.orders.length === 0)
		expect(world.fog.isVisible(1, 40, 40)).toBe(true)
		expect(world.fog.isVisible(1, 8, 8)).toBe(false)
		expect(world.fog.isExplored(1, 8, 8)).toBe(true)
	})

	it('keeps track of who has seen a building, whatever numbers the teams have', async () => {
		// team 1000 used to share its bit with team 8: 1 << 1000 is 1 << 8 in JavaScript
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: fixtureGame(),
			players: [
				{ id: 1, name: 'Builder', team: 1, color: [0, 0, 1] },
				{ id: 2, name: 'Far away', team: 8, color: [1, 0, 0] },
				{ id: 3, name: 'Creeps', team: 1000, color: [0.4, 0.3, 0.2], creeps: true }
			]
		})
		const supply = world.spawn('supply', 1, { x: 10, z: 10 })
		world.spawn('soldier', 2, { x: 40, z: 40 })
		world.spawn('soldier', 3, { x: 14, z: 10 })
		run(world, 0.2)
		expect(world.sight.hasSeen(supply, 1000)).toBe(true)
		expect(world.sight.hasSeen(supply, 8)).toBe(false)
	})

	it('refuses more teams than a team mask has bits', () => {
		const teams = Array.from({ length: 33 }, (_, i) => i + 1)
		expect(() => new FogOfWar(8, 8, teams)).toThrow(/at most 32 teams/)
	})
})

describe('scenery', () => {
	it('leaves trees and mines out of the work of every tick', async () => {
		const world = await testWorld()
		const tree = world.spawn('tree', NEUTRAL, { x: 20.5, z: 20.5 })
		const mine = world.spawn('mine', NEUTRAL, { x: 30, z: 30 })
		const supply = world.spawn('supply', PLAYER, { x: 10, z: 10 })
		const soldier = world.spawn('soldier', PLAYER, { x: 14, z: 14 })
		expect(tree.scenery && mine.scenery).toBe(true)
		// a building of a player counts for supply, sight and victory: never scenery
		expect(supply.scenery || soldier.scenery).toBe(false)
		expect([...world.units.keys()]).toEqual([supply.id, soldier.id])

		// still found by whoever looks around
		run(world, 0.1)
		expect(world.spatial.query(20.5, 20.5, 1)).toContain(tree)
	})

	it('wakes up scenery that gets something to do, and forgets felled trees', async () => {
		const world = await testWorld()
		world.registry.buffs.define({ id: 'brief', name: 'Brief', duration: 0.5 })
		const tree = world.spawn('tree', NEUTRAL, { x: 20.5, z: 20.5 })
		applyBuff(world, tree, 'brief')
		expect(tree.scenery).toBe(false)
		expect(world.units.has(tree.id)).toBe(true)
		// and the buff runs out like on anything else
		run(world, 1)
		expect(tree.buffs).toEqual([])
		expect(world.spatial.query(20.5, 20.5, 1)).toContain(tree)

		const other = world.spawn('tree', NEUTRAL, { x: 24.5, z: 20.5 })
		world.kill(other)
		run(world, 0.1)
		expect(world.entities.has(other.id)).toBe(false)
		expect(world.spatial.query(24.5, 20.5, 1)).not.toContain(other)
	})

	it('catches scenery that was given something without being woken up', async () => {
		const world = await testWorld()
		world.registry.buffs.define({ id: 'brief', name: 'Brief', duration: 0.5 })
		const tree = world.spawn('tree', NEUTRAL, { x: 20.5, z: 20.5 })
		tree.addBuff({ id: 'brief', level: 1, remaining: 0.5, elapsed: 0, source: 0 })
		expect(() => world.step()).toThrow(/nothing woke it up/)
	})
})

describe('lookups', () => {
	it('files entities by owner, heroes and shops, and lets go of the dead', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const hero = world.spawn('hero', PLAYER, { x: 12, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		expect([...world.index.ownedBy(PLAYER)]).toEqual([soldier, hero])
		expect([...world.index.ownedBy(ENEMY)]).toEqual([enemy])
		expect(heroesOf(world, PLAYER)).toEqual([hero])

		world.kill(soldier)
		run(world, 0.1)
		expect([...world.index.ownedBy(PLAYER)]).toEqual([hero])
		// fallen heroes wait to be brought back, and are still the player's
		world.kill(hero)
		run(world, 0.1)
		expect(heroesOf(world, PLAYER)).toEqual([hero])
	})

	it('finds the closest resource, near or far', async () => {
		const world = await testWorld()
		const far = world.spawn('tree', NEUTRAL, { x: 30.5, z: 10.5 })
		// nothing within the first steps of the search: it has to look further
		expect(findResource(world, { x: 10, z: 10 }, 30, 'lumber')).toBe(far)
		expect(findResource(world, { x: 10, z: 10 }, 15, 'lumber')).toBeUndefined()
		expect(findResource(world, { x: 10, z: 10 }, 30, 'gold')).toBeUndefined()

		// two as close as each other: the older one, whichever order the grid gives them in
		// the older one is in a cell the grid gives later
		const right = world.spawn('tree', NEUTRAL, { x: 12.5, z: 10.5 })
		const left = world.spawn('tree', NEUTRAL, { x: 7.5, z: 10.5 })
		expect(findResource(world, { x: 10, z: 10.5 }, 30, 'lumber')).toBe(right)
		world.kill(right)
		expect(findResource(world, { x: 10, z: 10.5 }, 30, 'lumber')).toBe(left)
	})

	it('finds the edge of a big structure from a point near it', async () => {
		const world = await testWorld()
		const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 20 })
		run(world, 0.1)
		// the mine is 4 by 4: its corner is almost 3 from its center, in another cell of the grid
		const near = world.spatial.query(mine.pos.x + 2.4, mine.pos.z + 2.4, 0.5)
		expect(near).toContain(mine)
	})

	it('gives the structures alone around a point, the units among them left out', async () => {
		const world = await testWorld()
		const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 20 })
		const supply = world.spawn('supply', PLAYER, { x: 26, z: 20 })
		const soldier = world.spawn('soldier', PLAYER, { x: 23, z: 20 })
		run(world, 0.1)
		expect(world.spatial.query(23, 20, 5)).toEqual(expect.arrayContaining([mine, supply, soldier]))
		const structures = world.spatial.queryStatic(23, 20, 5)
		expect(structures).toEqual(expect.arrayContaining([mine, supply]))
		expect(structures).not.toContain(soldier)
		// each once, though it covers many cells
		expect(structures.filter((entity) => entity === mine)).toHaveLength(1)
	})
})

describe('determinism', () => {
	it('two runs of the same battle end the same way', async () => {
		const battle = async () => {
			const world = await testWorld()
			const mine = [0, 1, 2, 3, 4, 5].map((i) => world.spawn(i % 2 ? 'archer' : 'soldier', PLAYER, { x: 10, z: 14 + i * 1.5 }))
			for (let i = 0; i < 6; i++) world.spawn('soldier', ENEMY, { x: 38, z: 14 + i * 1.5 })
			order(world, mine, { type: 'attackMove', point: { x: 40, z: 20 } })
			run(world, 40)
			return [...world.entities.values()].map((e) => `${e.id}:${e.def.id}:${e.health.toFixed(3)}:${e.pos.x.toFixed(3)},${e.pos.z.toFixed(3)}`).join('|')
		}
		expect(await battle()).toBe(await battle())
	})
})
