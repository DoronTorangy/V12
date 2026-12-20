/**
 * Between trees (GF3): a unit keeps its speed through a gap between trees and round trees' corners, alone and in a
 * column, and its centre is never in a tree. Obstacle avoidance only while another walking unit is within reach, and
 * softer weights against walls where it steers (`RecastNavigationOptions.walls: 'soft'`, the default); `'detour'` is
 * how it was, measured here as what it was
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Entity, type Vec2, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, TEST_PLAYERS } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
/** The soldier's speed, in the fixture */
const SPEED = 4

/** A tree on the cell whose low corner is (x, z): the fixture's tree, 1 by 1 */
const tree = (world: World, x: number, z: number) => world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 })

/** A line of trees across the way, at x 40..41 from z 10 to 70, but for a gap of two cells from z 40 to 42 */
function treeLine(world: World): Entity[] {
	const trees: Entity[] = []
	for (let z = 10; z < 70; z++) if (z < 40 || z >= 42) trees.push(tree(world, 40, z))
	return trees
}

/** A grove: a tree every three cells, every other row shifted by one, from (34, 30) to (50, 52) */
function grove(world: World): Entity[] {
	const trees: Entity[] = []
	for (let x = 34; x < 50; x += 3) for (let z = 30; z < 52; z += 3) trees.push(tree(world, x + ((z / 3) % 2), z))
	return trees
}

interface Walk {
	/** Each walker's mean speed as a share of its speed: the length of its steps over the time it took them, from the
	 * second half second on, to three cells from where it was sent */
	speeds: number[]
	mean: number
	/** The seconds until every walker was within three cells of where it was sent */
	seconds: number
	/** The deepest any walker's centre went into a tree's cell, 0 for never */
	clipped: number
}

async function walk(walls: 'soft' | 'detour', forest: (world: World) => Entity[], from: Vec2[], to: Vec2): Promise<Walk> {
	const world = await createWorld({
		terrain: flatTerrain(80),
		rules: fixtureGame(),
		seed: 7,
		players: TEST_PLAYERS.map((player) => ({ ...player })),
		navigation: { walls }
	})
	const trees = forest(world)
	const walkers = from.map((at) => world.spawn('soldier', PLAYER, at))
	world.step()
	order(world, walkers, { type: 'move', point: to })
	const path = walkers.map(() => 0)
	const ticks = walkers.map(() => 0)
	let last = walkers.map((walker) => ({ ...walker.pos }))
	let clipped = 0
	let arrived = -1
	for (let tick = 0; tick < 30 * world.tickRate && arrived < 0; tick++) {
		world.step()
		walkers.forEach((walker, i) => {
			const { x, z } = walker.pos
			if (tick >= world.tickRate / 2 && Math.hypot(x - to.x, z - to.z) > 3) {
				path[i] += Math.hypot(x - last[i].x, z - last[i].z)
				ticks[i]++
			}
			for (const each of trees) {
				clipped = Math.max(clipped, Math.min(x - (each.pos.x - 0.5), each.pos.x + 0.5 - x, z - (each.pos.z - 0.5), each.pos.z + 0.5 - z))
			}
		})
		last = walkers.map((walker) => ({ ...walker.pos }))
		if (walkers.every((walker) => Math.hypot(walker.pos.x - to.x, walker.pos.z - to.z) < 3)) arrived = tick + 1
	}
	world.dispose()
	const speeds = walkers.map((_, i) => Math.round((path[i] / (ticks[i] / world.tickRate) / SPEED) * 1000) / 1000)
	return {
		speeds,
		mean: Math.round((speeds.reduce((a, b) => a + b, 0) / speeds.length) * 1000) / 1000,
		seconds: arrived / world.tickRate,
		clipped: Math.round(clipped * 1000) / 1000
	}
}

/** Eight soldiers one behind another, 1.2 apart, the first at (30, z) */
const column = (z: number) => Array.from({ length: 8 }, (_, i) => ({ x: 30 - i * 1.2, z }))

describe('between trees', () => {
	it('a unit keeps its speed through a two-cell gap, coming at it slantwise', async () => {
		const soft = await walk('soft', treeLine, [{ x: 34, z: 37 }], { x: 46, z: 45 })
		const detour = await walk('detour', treeLine, [{ x: 34, z: 37 }], { x: 46, z: 45 })
		// through the gap, not round the line's end 30 cells away
		expect(soft.seconds).toBeLessThan(5)
		expect(soft.clipped).toBe(0)
		expect(soft.mean).toBeGreaterThanOrEqual(0.95)
		// Detour's own steering: slower, touching the gap's sides (0.898 when measured)
		expect(detour.mean).toBeLessThan(0.95)
	})

	it('a unit keeps its speed round trees’ corners, through a grove', async () => {
		const soft = await walk('soft', grove, [{ x: 28, z: 32 }], { x: 56, z: 50 })
		const detour = await walk('detour', grove, [{ x: 28, z: 32 }], { x: 56, z: 50 })
		expect(soft.clipped).toBe(0)
		expect(soft.mean).toBeGreaterThanOrEqual(0.95)
		// 0.857 when measured
		expect(detour.mean).toBeLessThan(0.95)
	})

	it('a unit keeps its speed round the corner of a clump of trees', async () => {
		const clump = (world: World) => [0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => tree(world, 39 + x, 35 + z)))
		const soft = await walk('soft', clump, [{ x: 34, z: 33 }], { x: 46, z: 41 })
		expect(soft.clipped).toBe(0)
		expect(soft.mean).toBeGreaterThanOrEqual(0.95)
	})

	it('a column of eight keeps its speed through a two-cell gap', async () => {
		const soft = await walk('soft', treeLine, column(34), { x: 56, z: 48 })
		const detour = await walk('detour', treeLine, column(34), { x: 56, z: 48 })
		expect(soft.seconds).toBeLessThan(15)
		expect(soft.clipped).toBe(0)
		expect(soft.mean).toBeGreaterThanOrEqual(0.95)
		// 0.850 when measured, the slowest at 0.732
		expect(detour.mean).toBeLessThan(0.95)
	})
})
