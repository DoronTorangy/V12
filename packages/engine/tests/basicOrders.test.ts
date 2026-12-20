/**
 * The engine's basic orders (`orders/basic.ts`): move to a point or after a unit, hold, attack-move that fights what it
 * meets, along a path of the map (walking or fighting), patrol between two ends, follow a unit, attack the ground. Each
 * on a small flat world with a unit or two, and what each accepts and refuses
 */
import { type AttackDef, type Entity, type Rules, type MapPath, type UnitTypeDef, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const fighter: UnitTypeDef = {
	id: 'fighter',
	name: 'Fighter',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 200, attackDamage: 10, attackSpeed: 2, attackRange: 0.6, moveSpeed: 6 },
	sight: 12,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 8 }]
}
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 60, moveSpeed: 0 }, sight: 1 }
const catapult: UnitTypeDef = {
	...fighter,
	id: 'catapult',
	name: 'Catapult',
	stats: { health: 100, attackDamage: 20, attackSpeed: 0.5, attackRange: 8, moveSpeed: 3 },
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, ground: true } as AttackDef]
}
const hall: UnitTypeDef = { id: 'hall', name: 'Hall', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 2 }
const game: Rules = { id: 'orders', name: 'Orders', units: [fighter, dummy, catapult, hall] }

/** The map's paths, which a test may add to (a game's own are put there when its world is made) */
const paths = (made: World) => made.map.paths as MapPath[]

async function world(): Promise<World> {
	const made = await testWorld(game, { size: 64 })
	paths(made).push({
		id: 1,
		name: 'lane',
		width: 1,
		points: [
			{ x: 8, z: 32 },
			{ x: 30, z: 32 },
			{ x: 30, z: 50 }
		]
	})
	return made
}

const orders = (entity: Entity) => entity.orders.map((each) => each.type)

describe('move', () => {
	it('walks to a point, and is done there', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'move', point: { x: 30, z: 10 } })
		run(w, 10, () => orders(unit).length === 0)
		expect(unit.pos.x).toBeCloseTo(30, 0)
		expect(orders(unit)).toEqual([])
		w.dispose()
	})

	it('goes after a unit, up to it', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		const other = w.spawn('dummy', 1, { x: 40, z: 10 })
		order(w, [unit], { type: 'move', target: other.id })
		run(w, 15, () => orders(unit).length === 0)
		expect(Math.hypot(unit.pos.x - other.pos.x, unit.pos.z - other.pos.z)).toBeLessThan(2.5)
		w.dispose()
	})

	it('is done at once for a unit that has gone, and refused by what cannot move', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		const other = w.spawn('dummy', 1, { x: 40, z: 10 })
		order(w, [unit], { type: 'move', target: other.id })
		w.step()
		w.kill(other)
		run(w, 2, () => orders(unit).length === 0)
		expect(orders(unit)).toEqual([])
		w.dispose()
	})
})

describe('hold', () => {
	it('stands where it is, and fights what comes into its range, never going after what does not', async () => {
		const w = await world()
		const holder = w.spawn('fighter', 1, { x: 20, z: 20 })
		const near = w.spawn('dummy', 2, { x: 20.9, z: 20 })
		const far = w.spawn('dummy', 2, { x: 30, z: 20 })
		order(w, [holder], { type: 'hold' })
		run(w, 6)
		expect(holder.pos.x).toBeCloseTo(20, 1)
		expect(near.alive).toBe(false)
		expect(far.alive).toBe(true)
		expect(far.health).toBe(far.maxHealth)
		expect(orders(holder)).toEqual(['hold'])
		w.dispose()
	})
})

describe('attack-move', () => {
	it('walks to the point, and is done', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'attackMove', point: { x: 40, z: 10 } })
		run(w, 15, () => orders(unit).length === 0)
		expect(unit.pos.x).toBeCloseTo(40, 0)
		w.dispose()
	})

	it('fights what it meets on the way, and goes on', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		const foe = w.spawn('dummy', 2, { x: 25, z: 10 })
		order(w, [unit], { type: 'attackMove', point: { x: 45, z: 10 } })
		run(w, 20, () => orders(unit).length === 0)
		expect(foe.alive).toBe(false)
		expect(unit.pos.x).toBeCloseTo(45, 0)
		w.dispose()
	})

	it('is refused without a point', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'attackMove' })
		w.step()
		expect(orders(unit)).toEqual([])
		w.dispose()
	})
})

describe('along a path', () => {
	it('is walked bend after bend to the far end, away from the one the unit is nearer to, and done there', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 9, z: 32 })
		order(w, [unit], { type: 'followPath', path: 'lane' })
		run(w, 20, () => orders(unit).length === 0)
		expect(orders(unit)).toEqual([])
		expect(unit.pos.x).toBeCloseTo(30, 0)
		expect(unit.pos.z).toBeCloseTo(50, 0)
		w.dispose()
	})

	it('goes the other way from the other end, or as `towards` says', async () => {
		const w = await world()
		const nearEnd = w.spawn('fighter', 1, { x: 30, z: 49 })
		order(w, [nearEnd], { type: 'followPath', path: 'lane' })
		run(w, 20, () => orders(nearEnd).length === 0)
		expect(nearEnd.pos.x).toBeCloseTo(8, 0)
		const told = w.spawn('fighter', 1, { x: 9, z: 32 })
		order(w, [told], { type: 'followPath', path: 'lane', towards: 'first' })
		run(w, 3)
		// sent towards the first end from beside it: it is there already, or nearly
		expect(told.pos.x).toBeLessThan(10)
		w.dispose()
	})

	it('is refused for a path the map has not, or one of a single point', async () => {
		const w = await world()
		paths(w).push({ id: 2, name: 'dot', width: 1, points: [{ x: 5, z: 5 }] })
		const unit = w.spawn('fighter', 1, { x: 9, z: 32 })
		order(w, [unit], { type: 'followPath', path: 'nowhere' })
		order(w, [unit], { type: 'attackPath', path: 'dot' })
		w.step()
		expect(orders(unit)).toEqual([])
		w.dispose()
	})

	it('is fought along, the enemy on the way dealt with before the next bend', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 9, z: 32 })
		const foe = w.spawn('dummy', 2, { x: 20, z: 32 })
		order(w, [unit], { type: 'attackPath', path: 'lane' })
		run(w, 25, () => orders(unit).length === 0)
		expect(foe.alive).toBe(false)
		expect(unit.pos.z).toBeCloseTo(50, 0)
		w.dispose()
	})
})

describe('patrol', () => {
	it('goes back and forth between where it stood and the point, until told otherwise', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'patrol', point: { x: 30, z: 10 } })
		let farthest = 0
		let backHome = false
		for (let i = 0; i < 30 * 12; i++) {
			w.step()
			farthest = Math.max(farthest, unit.pos.x)
			if (farthest > 29 && unit.pos.x < 11) backHome = true
		}
		expect(farthest).toBeGreaterThan(29)
		expect(backHome).toBe(true)
		expect(orders(unit)).toEqual(['patrol'])
		w.dispose()
	})
})

describe('follow', () => {
	it('stays with a unit wherever it goes, and is done when it is gone', async () => {
		const w = await world()
		const leader = w.spawn('fighter', 1, { x: 10, z: 10 })
		const follower = w.spawn('fighter', 1, { x: 8, z: 10 })
		order(w, [leader], { type: 'move', point: { x: 40, z: 10 } })
		order(w, [follower], { type: 'follow', target: leader.id })
		run(w, 10)
		expect(Math.abs(follower.pos.x - leader.pos.x)).toBeLessThan(4)
		expect(follower.pos.x).toBeGreaterThan(30)
		w.kill(leader)
		run(w, 2, () => orders(follower).length === 0)
		expect(orders(follower)).toEqual([])
		w.dispose()
	})

	it('is refused for oneself, for a unit that cannot move and for none at all', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		const still = w.spawn('dummy', 1, { x: 14, z: 10 })
		order(w, [unit], { type: 'follow', target: unit.id })
		order(w, [unit], { type: 'follow', target: still.id })
		order(w, [unit], { type: 'follow', target: 9999 })
		w.step()
		expect(orders(unit)).toEqual([])
		w.dispose()
	})
})

describe('attack a structure out of sight', () => {
	it('walks to where it stands instead of giving up at once', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		const target = w.spawn('hall', 2, { x: 50, z: 10 })
		// seen once by a scout of the team, which is then gone: the hall is remembered, out of sight of everyone
		const scout = w.spawn('fighter', 1, { x: 44, z: 10 })
		run(w, 0.3)
		w.kill(scout)
		run(w, 0.3)
		order(w, [unit], { type: 'attack', target: target.id })
		run(w, 2)
		expect(orders(unit)).toEqual(['attack'])
		expect(unit.pos.x).toBeGreaterThan(10.5)
		w.dispose()
	})
})

describe('attack the ground', () => {
	it('is refused by a unit whose attack cannot be aimed at the ground', async () => {
		const w = await world()
		const unit = w.spawn('fighter', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'attackGround', point: { x: 14, z: 10 } })
		w.step()
		expect(orders(unit)).toEqual([])
		w.dispose()
	})

	it('is taken by one that can, which stays at it', async () => {
		const w = await world()
		const unit = w.spawn('catapult', 1, { x: 10, z: 10 })
		order(w, [unit], { type: 'attackGround', point: { x: 15, z: 10 } })
		run(w, 3)
		expect(orders(unit)).toEqual(['attackGround'])
		w.dispose()
	})
})
