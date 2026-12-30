/**
 * A region of the map that plays a cinematic (ED4): for everyone, once, the first time a unit of a player walks in;
 * not for the neutral's units, nor where the game plays it its own way (`play: 'code'`); played once still after the
 * world is saved and loaded
 */
import { describe, expect, it } from 'vitest'
import { createMap, createWorldFromMap, loadWorld, type MapRegionCinematic, saveWorld, type World } from '#engine/index'
import { cinematicPlayed } from '#engine/engineEvents'
import { fixtureGame } from '#engine/testing'

const game = fixtureGame()
const PLAYER = 1
const NEUTRAL = 0

/** A world of a map with a region at (40, 40) that plays the cinematic given, and what was cued */
async function withRegion(cinematic: MapRegionCinematic) {
	const map = createMap({ width: 64, depth: 64 })
	map.regions.push({ id: 1, name: 'ford', shape: { kind: 'rect', x: 40, z: 40, width: 10, depth: 10 }, cinematic })
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	return { world, cued: heard(world) }
}

const heard = (world: World) => {
	const cued: string[] = []
	world.events.on(cinematicPlayed, ({ id }) => void cued.push(id))
	return cued
}

/** A unit put down outside the region, then moved into it, and the world stepped */
const walkIn = (world: World, owner: number) => {
	const unit = world.spawn('soldier', owner, { x: 10, z: 10 })
	world.step()
	world.place(unit, { x: 40, z: 40 })
	world.step()
	return unit
}

describe('a region that plays a cinematic', () => {
	it('plays it for everyone the first time a unit of a player walks in, and not again', async () => {
		const { world, cued } = await withRegion({ id: 'td.ford' })
		walkIn(world, PLAYER)
		expect(cued).toEqual(['td.ford'])
		walkIn(world, PLAYER)
		expect(cued).toEqual(['td.ford'])
	})

	it('plays nothing for the neutral’s units, nor where the game plays it its own way', async () => {
		const neutral = await withRegion({ id: 'td.ford' })
		walkIn(neutral.world, NEUTRAL)
		expect(neutral.cued).toEqual([])
		const own = await withRegion({ id: 'td.ford', play: 'code' })
		walkIn(own.world, PLAYER)
		expect(own.cued).toEqual([])
		expect(own.world.map.regions[0].cinematic).toEqual({ id: 'td.ford', play: 'code' })
	})

	it('is played once still after the world is saved and loaded', async () => {
		const { world } = await withRegion({ id: 'td.ford' })
		walkIn(world, PLAYER)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		const cued = heard(loaded)
		walkIn(loaded, PLAYER)
		expect(cued).toEqual([])
	})
})
