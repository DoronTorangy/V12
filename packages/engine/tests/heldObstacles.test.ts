/**
 * Obstacles held back and made into tiles together (RV42, `Navigation.holdObstacles`): a load puts back every structure
 * so, and a side's navigation (`SidePaths`) learns so. Each tile is made once however many obstacles are on it, and what
 * comes of it is the navmesh of putting them down one by one: the same triangles, the same paths
 */
import { describe, expect, it } from 'vitest'
import { flatTerrain } from '@v12-engine/engine/testing'
import { RecastNavigation } from '#engine/navigation/recast'

/** A wood over the whole map, a tree every few cells (more than a batch's 64 requests and more tiles than it makes) */
const trees = Array.from({ length: 400 }, (_, i) => ({
	key: i + 1,
	rect: { x: 3.5 + (i % 20) * 4.5, z: 3.5 + Math.floor(i / 20) * 4.5, hw: 0.5, hd: 0.5 }
}))

/** The wood put down, a building of 4 by 4 among it, and every seventh tree cut down again */
function plant(nav: RecastNavigation): void {
	for (const { key, rect } of trees) expect(nav.addObstacle(key, rect)).toBe(true)
	expect(nav.addObstacle(9999, { x: 48, z: 48, hw: 2, hd: 2 })).toBe(true)
	for (const { key } of trees) if (key % 7 === 0) nav.removeObstacle(key)
}

/** How many times a navigation's tile cache is asked to make tiles */
function counted(nav: RecastNavigation): { updates: number } {
	const tileCache = (nav as unknown as { tileCache: { update: (...args: unknown[]) => unknown } }).tileCache
	const count = { updates: 0 }
	const update = tileCache.update.bind(tileCache)
	tileCache.update = (...args) => {
		count.updates++
		return update(...args)
	}
	return count
}

describe('obstacles held back', () => {
	it('make the navmesh that putting them down one by one makes, with each tile made once', async () => {
		const one = await RecastNavigation.create(flatTerrain(96))
		const held = await RecastNavigation.create(flatTerrain(96))
		const oneByOne = counted(one)
		const together = counted(held)
		plant(one)
		held.holdObstacles(true)
		plant(held)
		held.holdObstacles(false)
		one.settle(one.version)
		held.settle(held.version)
		expect(held.version).toBe(one.version)
		expect(held.debugGeometry().triangles).toEqual(one.debugGeometry().triangles)
		for (const [from, to] of [
			[
				{ x: 1, z: 1 },
				{ x: 94, z: 94 }
			],
			[
				{ x: 48, z: 1 },
				{ x: 48, z: 94 }
			]
		])
			expect(held.findPath(from, to)).toEqual(one.findPath(from, to))
		// a tile in the wood is made again for every tree on it one by one; held, once a batch (32 columns of tiles at most)
		expect(together.updates * 2).toBeLessThan(oneByOne.updates)
		one.dispose()
		held.dispose()
	})

	it('are in the way of whatever is asked while they are held', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.holdObstacles(true)
		nav.addObstacle(1, { x: 32, z: 32, hw: 4, hd: 4 })
		const point = nav.closestPoint({ x: 32, z: 32 }, 8)!
		expect(Math.max(Math.abs(point.x - 32), Math.abs(point.z - 32))).toBeGreaterThan(4)
		nav.dispose()
	})
})
