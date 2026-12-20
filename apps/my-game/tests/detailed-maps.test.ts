/**
 * The detailed maps (`book-two.md` §11): II.2's woods and II.6's mountain stand in nobody's way. From where the player's
 * party starts, every place the mission sends them is walked to on the ground as it is, round the trees and the rocks
 * and up the Tor's road and tracks; and they are as dense as they were made
 */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { mission } from './mission'

let world: World
afterEach(() => world?.dispose())

/** Where a region's middle is, or a point */
function placeOf(name: string): { x: number; z: number } {
	const region = world.map.regions.find((each) => each.name === name)
	if (region) return { x: (region.shape as { x: number }).x, z: (region.shape as { z: number }).z }
	return world.map.point(name)
}

/**
 * How far short of a place the path from Edrin to it ends: of a region, how far outside it (a kraal's middle is behind
 * its fence, and walking into the region is what the mission waits for); of a point, how far from it. Never, when there
 * is no path
 */
function shortOf(name: string): number {
	const from = world.named('edrin')!.pos
	const to = placeOf(name)
	const path = world.nav.findPath({ x: from.x, z: from.z }, to)
	if (!path?.length) return Number.POSITIVE_INFINITY
	const end = path[path.length - 1]
	const region = world.map.regions.find((each) => each.name === name)?.shape as { radius?: number } | undefined
	return Math.max(0, Math.hypot(end.x - to.x, end.z - to.z) - (region?.radius ?? 0))
}

describe('the detailed maps', () => {
	it('II.6: the Tor, the ring and every camp are walked to from the road on the mountain', async () => {
		world = await mission('b2-06-moot')
		for (const name of ['tor', 'ring', 'ysoltTent', 'campHarrow', 'campMoss', 'campTallow', 'campVesk', 'campRedhand', 'torFoot', 'tomasCamp'])
			expect(shortOf(name), name).toBeLessThan(4)
		// the Tor stands on the mountain: its top well over the camps
		const height = (name: string) => world.terrain.heightAt(placeOf(name).x, placeOf(name).z)
		expect(height('tor') - height('campHarrow')).toBeGreaterThan(8)
		expect(world.map.doodads.filter((each) => each.model.startsWith('nature/fir')).length).toBeGreaterThan(2000)
	})

	it('II.2: the leads, the Cross and the kraal are walked to through the woods', async () => {
		world = await mission('b2-02-well')
		for (const name of ['wagons', 'barrels', 'riderLead', 'farms', 'kraal', 'cross', 'northRoad']) expect(shortOf(name), name).toBeLessThan(4)
		const trees = world.map.doodads.filter((each) => /nature\/(broadleaf|birch|fir)/.test(each.model))
		expect(trees.length).toBeGreaterThan(1200)
	})
})
