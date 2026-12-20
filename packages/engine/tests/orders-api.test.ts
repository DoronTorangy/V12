/**
 * An order a game writes itself, on the public API alone: the shape of what a tower defense's creeps do,
 * walking a road from one point to the next.
 */
import { describe, expect, it } from 'vitest'
import { createWorld, dist, type Rules, moveTo, type OrderBehavior, Terrain, type Vec2, moving } from '@v12-engine/engine'

const ROAD: Vec2[] = [
	{ x: 6, z: 6 },
	{ x: 30, z: 6 },
	{ x: 30, z: 30 }
]

/** Walks the road, one point after the other, and is done at the end of it */
const walkRoad: OrderBehavior = {
	type: 'walkRoad',
	accepts: (_world, entity) => !!entity.get(moving),
	start(world, entity, order) {
		order.state.leg = 0
		moveTo(world, entity, ROAD[0])
	},
	update(world, entity, order) {
		const status = entity.get(moving)!.status
		if (status === 'failed') return 'failed'
		if (status === 'moving') return 'running'
		// there: on to the next point, or done
		order.state.leg++
		if (order.state.leg >= ROAD.length) return 'done'
		moveTo(world, entity, ROAD[order.state.leg])
		return 'running'
	}
}

const roadGame: Rules = {
	id: 'road',
	name: 'Road',
	units: [{ id: 'walker', name: 'Walker', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 6 }, sight: 4 }],
	orders: [walkRoad],
	victory: null
}

describe('an order a game writes itself', () => {
	it('walks a unit from point to point with the public movement API', async () => {
		const world = await createWorld({
			terrain: new Terrain(40, 40, new Float32Array(41 * 41)),
			rules: roadGame,
			players: [{ id: 1, name: 'One', team: 1, color: [0, 0, 1] }]
		})
		const walker = world.spawn('walker', 1, { x: 2, z: 2 })
		world.issue({ type: 'order', player: 1, entities: [walker.id], order: { type: 'walkRoad' } })
		let corner = false
		for (let i = 0; i < 30 * 20 && walker.orders.length + Number(world.tick < 2) > 0; i++) {
			world.step()
			if (dist(walker.pos, ROAD[1]) < 1) corner = true
		}
		expect(corner).toBe(true)
		expect(dist(walker.pos, ROAD[2])).toBeLessThan(0.5)
		expect(walker.orders).toEqual([])
	})
})
