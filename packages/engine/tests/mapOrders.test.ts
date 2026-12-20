/**
 * What the units of a map do as the game begins (campaign plan MS2): their own first orders, one after the other, a
 * guard walking a patrol route back and forth along a path, a caravan on its road, one sent to a point, one holding
 */
import { createMap, createWorldFromMap, type Entity, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const guard: UnitTypeDef = {
	id: 'guard',
	name: 'Guard',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, moveSpeed: 4, attackDamage: 5, attackRange: 1.5, attackSpeed: 1 },
	sight: 6,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 5 }]
}
const game: Rules = { id: 'orders', name: 'Orders', units: [guard] }

async function mapped() {
	const map = createMap({ name: 'Road', width: 64, depth: 64, players: 2, game: 'orders' })
	map.paths.push({
		id: 90,
		name: 'road',
		points: [
			{ x: 10, z: 10 },
			{ x: 30, z: 10 },
			{ x: 30, z: 30 }
		],
		width: 2
	})
	const place = (id: number, name: string, x: number, z: number, orders: NonNullable<(typeof map.objects)[number]['orders']>) =>
		map.objects.push({ id, type: 'guard', owner: map.players[0].id, x, z, facing: 0, scale: 1, name, orders })
	place(1, 'sentry', 10, 10, [{ kind: 'patrol', path: 'road' }])
	place(2, 'caravan', 10, 12, [{ kind: 'move', path: 'road' }])
	place(3, 'scout', 40, 40, [
		{ kind: 'move', point: { x: 50, z: 40 } },
		{ kind: 'move', point: { x: 50, z: 50 } }
	])
	place(4, 'post', 20, 40, [{ kind: 'hold' }])
	place(5, 'lost', 20, 50, [{ kind: 'patrol', path: 'nowhere' }])
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	return { world, unit: (name: string) => world.named(name) as Entity }
}

describe('the first orders of a map’s units', () => {
	it('are their own as the world is made: along a path, to points one after the other, holding', async () => {
		const { world, unit } = await mapped()
		expect(unit('sentry').orders[0]?.type).toBe('patrolPath')
		expect(unit('caravan').orders[0]?.type).toBe('followPath')
		expect(unit('scout').orders.map((order) => order.type)).toEqual(['move', 'move'])
		expect(unit('post').orders[0]?.type).toBe('hold')
		// a path the map has not: no order, nothing thrown
		expect(unit('lost').orders).toEqual([])
		run(world, 12)
		// the caravan at the road's far end, done; the scout at its second point
		expect(unit('caravan').pos).toMatchObject({ x: expect.closeTo(30, 0), z: expect.closeTo(30, 0) })
		expect(unit('caravan').orders).toEqual([])
		expect(unit('scout').pos.z).toBeGreaterThan(48)
		world.dispose()
	})

	it('walk a patrol route back and forth along its path, never done', async () => {
		const { world, unit } = await mapped()
		const sentry = unit('sentry')
		let farthest = 0
		let backAgain = false
		for (let second = 0; second < 40; second++) {
			run(world, 0.5)
			farthest = Math.max(farthest, sentry.pos.z)
			if (farthest > 28 && sentry.pos.z < 12 && sentry.pos.x < 25) backAgain = true
		}
		expect(farthest).toBeGreaterThan(28)
		expect(backAgain).toBe(true)
		expect(sentry.orders[0]?.type).toBe('patrolPath')
		world.dispose()
	})

	it('are kept in the map’s file as they are', async () => {
		const { parseMap, serializeMap } = await import('@v12-engine/engine')
		const map = createMap({ name: 'Road', width: 32, depth: 32, players: 1, game: 'orders' })
		map.objects.push({
			id: 1,
			type: 'guard',
			owner: 1,
			x: 4,
			z: 4,
			facing: 0,
			scale: 1,
			orders: [
				{ kind: 'patrol', path: 'road' },
				{ kind: 'guard', point: { x: 8, z: 8 } }
			]
		})
		expect(parseMap(JSON.parse(JSON.stringify(serializeMap(map)))).objects[0].orders).toEqual([
			{ kind: 'patrol', path: 'road' },
			{ kind: 'guard', point: { x: 8, z: 8 } }
		])
	})
})
