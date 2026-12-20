/**
 * An attack that fires on the move (`AttackDef.onTheMove`): told to move, a horse archer shoots what it passes within
 * its range without stopping, and gets where it was going as soon as one that does not shoot; one without it rides by
 */
import { damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { type Rules, type UnitTypeDef, type World, type WorldEvents } from '@v12-engine/engine'
import { checkDeterminism, order, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const rider: UnitTypeDef = {
	id: 'rider',
	name: 'Horse archer',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 300, attackDamage: 12, attackSpeed: 1.5, attackRange: 5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 6, projectileSpeed: 30, onTheMove: true }]
}
/** The same, that stops to shoot */
const plain: UnitTypeDef = { ...rider, id: 'plain', attacks: [{ ...rider.attacks![0], onTheMove: undefined }] }
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 5000 }, sight: 4 }
const game: Rules = { id: 'onTheMove', name: 'On the move', units: [rider, plain, dummy] }

function hits(world: World): Map<number, number> {
	const taken = new Map<number, number>()
	world.events.on(damaged, (event: WorldEvents['damaged']) => taken.set(event.target.id, (taken.get(event.target.id) ?? 0) + 1))
	return taken
}

/** A unit of the type told to ride 30 cells past a dummy: how many times it hit it, and when it got there */
async function ride(type: string) {
	const world = await testWorld(game)
	const taken = hits(world)
	const unit = world.spawn(type, PLAYER, { x: 10, z: 20 })
	const target = world.spawn('dummy', ENEMY, { x: 25, z: 23 })
	world.step()
	order(world, [unit], { type: 'move', point: { x: 40, z: 20 } })
	let arrived = -1
	for (let t = 0; t < 15 * world.tickRate && arrived < 0; t++) {
		world.step()
		if (!unit.orders.length) arrived = world.tick
	}
	return { hits: taken.get(target.id) ?? 0, arrived, x: unit.pos.x }
}

describe('an attack that fires on the move', () => {
	it('shoots what it passes, and arrives when one that does not shoot does', async () => {
		const shooting = await ride('rider')
		const passing = await ride('plain')
		expect(shooting.hits).toBeGreaterThanOrEqual(2)
		expect(passing.hits).toBe(0)
		expect(shooting.arrived).toBeGreaterThan(0)
		expect(Math.abs(shooting.arrived - passing.arrived)).toBeLessThanOrEqual(2)
		expect(shooting.x).toBeCloseTo(40, 0)
	})

	it('plays the same from the same start', async () => {
		const fight = async () => {
			const world = await testWorld(game)
			const unit = world.spawn('rider', PLAYER, { x: 10, z: 20 })
			world.spawn('dummy', ENEMY, { x: 25, z: 23 })
			world.step()
			order(world, [unit], { type: 'move', point: { x: 40, z: 20 } })
			return world
		}
		expect(await checkDeterminism(fight, { ticks: 200, from: 20, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
