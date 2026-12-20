import { attackStarted, messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { baseStats, createRegistry, dist, edgeDistance, LocalSession, type UnitTypeDef, type WorldEvents, fighting } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** Something to hit: it stands where it is put, cannot die, and is whole again a moment after it was last hit */
const dummy: UnitTypeDef = {
	id: 'dummy',
	name: 'Training Dummy',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 3000, moveSpeed: 3 },
	sight: 2,
	undying: true,
	recovers: 3,
	ignored: true,
	threat: 0
}
const game = { ...fixtureGame(), units: [...fixtureGame().units, dummy] }
const testWorld = () => worldOf(game)
const said = (message: WorldEvents['messageSent']) => message.message

describe('patrol', () => {
	it('walks back and forth between where it stood and where it was sent, until told otherwise', async () => {
		const world = await testWorld()
		const footman = world.spawn('soldier', PLAYER, { x: 10, z: 20 })
		world.step()
		order(world, [footman], { type: 'patrol', point: { x: 22, z: 20 } })
		const turns: number[] = []
		let heading = 1
		run(world, 25, () => {
			const direction = Math.sign(footman.pos.x - footman.prevPos.x)
			if (direction && direction !== heading) {
				heading = direction
				turns.push(footman.pos.x)
			}
			return false
		})
		expect(turns.length).toBeGreaterThanOrEqual(3)
		expect(turns[0]).toBeGreaterThan(21)
		expect(turns[1]).toBeLessThan(11)
		expect(turns[2]).toBeGreaterThan(21)
		expect(footman.orders[0].type).toBe('patrol')

		order(world, [footman], { type: 'move', point: { x: 10, z: 30 } })
		run(world, 10, () => footman.orders.length === 0)
		expect(dist(footman.pos, { x: 10, z: 30 })).toBeLessThan(1)
	})

	it('fights what it meets and goes on afterwards', async () => {
		const world = await testWorld()
		const patrol = [0, 1, 2].map((i) => world.spawn('soldier', PLAYER, { x: 10, z: 19 + i }))
		const enemy = world.spawn('worker', ENEMY, { x: 20, z: 24 })
		world.issue({ type: 'stop', player: ENEMY, entities: [enemy.id] })
		world.step()
		order(world, patrol, { type: 'patrol', point: { x: 30, z: 20 } })
		run(world, 15, () => !enemy.alive)
		expect(enemy.alive).toBe(false)
		// on to the far end, and back from there
		const furthest = patrol.map(() => 0)
		run(world, 12, () => {
			patrol.forEach((unit, i) => (furthest[i] = Math.max(furthest[i], unit.pos.x)))
			return false
		})
		for (const unit of patrol) expect(unit.orders[0].type).toBe('patrol')
		for (const x of furthest) expect(x).toBeGreaterThan(27)
		expect(Math.min(...patrol.map((unit) => unit.pos.x))).toBeLessThan(25)
	})
})

describe('follow', () => {
	it('stays with a unit wherever it goes, and is over when that one is gone', async () => {
		const world = await testWorld()
		const leader = world.spawn('soldier', PLAYER, { x: 10, z: 20 })
		const archer = world.spawn('archer', PLAYER, { x: 12, z: 26 })
		world.step()
		order(world, [archer], { type: 'follow', target: leader.id })
		run(world, 4)
		expect(edgeDistance(archer, leader)).toBeLessThan(3)
		expect(archer.orders[0].type).toBe('follow')

		order(world, [leader], { type: 'move', point: { x: 36, z: 30 } })
		run(world, 12, () => leader.orders.length === 0)
		run(world, 3)
		expect(dist(leader.pos, { x: 36, z: 30 })).toBeLessThan(1)
		expect(edgeDistance(archer, leader)).toBeLessThan(3)
		expect(archer.orders[0].type).toBe('follow')

		world.kill(leader)
		run(world, 0.2)
		expect(archer.orders).toHaveLength(0)
	})

	it('is what a right-click on a friend that walks does', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 24, z: 24 })
		const leader = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		const footman = world.spawn('soldier', PLAYER, { x: 33, z: 30 })
		world.step()
		world.issue({ type: 'smart', player: PLAYER, entities: [footman.id], point: leader.pos, target: leader.id })
		world.step()
		expect(footman.orders[0].type).toBe('follow')
		// a building is walked up to, and that is it
		world.issue({ type: 'smart', player: PLAYER, entities: [footman.id], point: hall.pos, target: hall.id })
		world.step()
		expect(footman.orders[0].type).toBe('move')
		run(world, 10, () => footman.orders.length === 0)
		expect(footman.orders).toHaveLength(0)
	})

	it('is not for buildings, and nobody follows itself', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 24, z: 24 })
		const footman = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		world.step()
		order(world, [footman], { type: 'follow', target: hall.id })
		order(world, [footman], { type: 'follow', target: footman.id })
		world.step()
		expect(footman.orders).toHaveLength(0)
	})
})

describe('repair', () => {
	const setup = async () => {
		const world = await testWorld()
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 30, z: 24 })
		world.step()
		return { world, barracks, worker }
	}
	const BARRACKS = baseStats(
		game.units.find((def) => def.id === 'barracks')!,
		createRegistry(game)
	)

	it('mends a damaged building, for a part of what it cost', async () => {
		const { world, barracks, worker } = await setup()
		barracks.health = BARRACKS.health / 2
		order(world, [worker], { type: 'repair', target: barracks.id })
		run(world, 5)
		expect(barracks.health).toBeGreaterThan(BARRACKS.health / 2)
		expect(barracks.health).toBeLessThan(BARRACKS.health)
		expect(edgeDistance(worker, barracks)).toBeLessThan(1)

		run(world, 60, () => worker.orders.length === 0)
		expect(barracks.health).toBe(BARRACKS.health)
		expect(worker.orders).toHaveLength(0)
		const { gold, lumber } = barracks.def.cost!
		// half of it was gone
		expect(1000 - world.player(PLAYER).resources.gold).toBe(Math.floor(gold * world.settings.economy.repairCost * 0.5))
		expect(1000 - world.player(PLAYER).resources.lumber).toBe(Math.floor(lumber! * world.settings.economy.repairCost * 0.5))
	})

	it('goes faster with more hands', async () => {
		const time = async (hands: number) => {
			const { world, barracks, worker } = await setup()
			const workers = [worker, ...Array.from({ length: hands - 1 }, (_, i) => world.spawn('worker', PLAYER, { x: 30, z: 22 + i * 4 }))]
			barracks.health = BARRACKS.health - 300
			world.step()
			order(world, workers, { type: 'repair', target: barracks.id })
			return run(world, 60, () => barracks.health >= BARRACKS.health)
		}
		const alone = await time(1)
		const together = await time(2)
		expect(together).toBeLessThan(alone * 0.7)
	})

	it('stops when there is nothing to pay with, and says so', async () => {
		const { world, barracks, worker } = await setup()
		const messages: unknown[] = []
		world.events.on(messageSent, (m) => messages.push(said(m)))
		world.player(PLAYER).resources.gold = 3
		barracks.health = 100
		order(world, [worker], { type: 'repair', target: barracks.id })
		run(world, 30, () => world.tick > 5 && worker.orders.length === 0)
		expect(worker.orders).toHaveLength(0)
		expect(world.player(PLAYER).resources.gold).toBe(0)
		expect(messages).toEqual([{ key: 'notEnough', params: { resource: 'gold' } }])
		expect(barracks.health).toBeLessThan(BARRACKS.health * 0.2)
	})

	it('is what a worker does when it is sent to a damaged building of its side', async () => {
		const { world, barracks, worker } = await setup()
		const theirs = world.spawn('supply', ENEMY, { x: 34, z: 30 })
		const footman = world.spawn('soldier', PLAYER, { x: 30, z: 28 })
		theirs.health = 100
		world.step()
		const smart = (unit: typeof worker, target: typeof barracks) => {
			world.issue({ type: 'stop', player: PLAYER, entities: [unit.id] })
			world.issue({ type: 'smart', player: PLAYER, entities: [unit.id], point: target.pos, target: target.id })
			world.step()
			return unit.orders[0]?.type
		}
		// nothing to mend
		expect(smart(worker, barracks)).toBe('move')
		barracks.health -= 200
		expect(smart(worker, barracks)).toBe('repair')
		expect(smart(footman, barracks)).toBe('move')
		// not for the enemy. Workers fight, if they have to
		expect(smart(worker, theirs)).toBe('attack')
		order(world, [worker], { type: 'repair', target: theirs.id })
		world.step()
		expect(worker.orders[0].type).toBe('attack')
	})

	it('shows to whoever is watching', async () => {
		const { world, barracks, worker } = await setup()
		const session = new LocalSession(world, PLAYER)
		barracks.health -= 400
		order(world, [worker], { type: 'repair', target: barracks.id })
		const events = []
		for (let i = 0; i < 6; i++) events.push(...session.update(1).flatMap((snapshot) => snapshot.events))
		const blows = events.filter((event) => event.type === 'work')
		expect(blows.length).toBeGreaterThanOrEqual(3)
		expect(blows.every((event) => event.id === worker.id)).toBe(true)
	})
})

describe('attack', () => {
	it('goes on with the swing it is in when it is told again and again to attack the same one', async () => {
		const world = await testWorld()
		const footman = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const creep = world.spawn('creep', ENEMY, { x: 21.6, z: 20 })
		creep.get(fighting)!.passive = true
		let swings = 0
		world.events.on(attackStarted, ({ attacker }) => {
			if (attacker === footman) swings++
		})
		order(world, [footman], { type: 'attack', target: creep.id })
		run(world, 0.2)
		// a click every tenth of a second, by an order and by a right click in turns
		for (let tick = 0; tick < 120; tick++) {
			if (tick % 6 === 0) order(world, [footman], { type: 'attack', target: creep.id })
			if (tick % 6 === 3) world.issue({ type: 'smart', player: PLAYER, entities: [footman.id], point: creep.pos, target: creep.id })
			world.step()
		}
		// four seconds at an attack a second: as many as with no clicking at all
		expect(swings).toBeGreaterThanOrEqual(4)
		expect(creep.health).toBeLessThan(creep.maxHealth - 30)
	})
})

describe('the training dummy', () => {
	it('is left alone until someone is told to hit it, cannot die, and is whole again a moment later', async () => {
		const world = await testWorld()
		const dummy = world.spawn('dummy', ENEMY, { x: 21.5, z: 20 })
		const footman = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		run(world, 2)
		expect(dummy.health).toBe(dummy.maxHealth)

		order(world, [footman], { type: 'attack', target: dummy.id })
		run(world, 2)
		expect(dummy.health).toBeLessThan(dummy.maxHealth)
		world.damage(dummy, 99999, footman)
		expect(dummy.alive).toBe(true)
		expect(dummy.health).toBe(1)

		world.issue({ type: 'stop', player: PLAYER, entities: [footman.id] })
		run(world, 3.5)
		expect(dummy.health).toBe(dummy.maxHealth)
		// and it stood where it was put all along
		expect(dist(dummy.pos, { x: 21.5, z: 20 })).toBeLessThan(0.5)
	})
})
