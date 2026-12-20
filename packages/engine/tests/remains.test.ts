/**
 * Remains that are things (master plan OH4, `remainsPack`): a fallen building leaves rubble where it stood, which
 * blocks its cells until it is cleared; a fallen unit drops a pile, picked up by the first unit that walks over it
 */
import { describe, expect, it } from 'vitest'
import { type Rules, pileOf, pileTaken, pileType, rubbleType, type UnitTypeDef, remainsPack, deposit } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 8 }
const barracks: UnitTypeDef = {
	id: 'barracks',
	name: 'Barracks',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 500 },
	sight: 4
}
const rubble = rubbleType({ id: 'rubble', footprint: { w: 3, d: 3 }, kind: 'stone', amount: 80 })
const pile = pileType({ id: 'gold-pile', kind: 'gold' })

const game: Rules = {
	id: 'remains',
	name: 'Remains',
	units: [scout, barracks, rubble, pile],
	resources: [
		{ id: 'gold', name: 'Gold' },
		{ id: 'stone', name: 'Stone' }
	],
	packs: [
		remainsPack({
			rubble: (_world, dead) => (dead.def.id === 'barracks' ? { type: 'rubble', amount: 120 } : null),
			piles: (_world, dead) => (dead.def.id === 'scout' ? { type: 'gold-pile', amount: 25 } : null)
		})
	]
}

describe('remains', () => {
	it('put rubble where a building stood once it is gone, blocking its cells until it is cleared', async () => {
		const world = await testWorld(game)
		const building = world.spawn('barracks', 2, { x: 20.5, z: 20.5 })
		world.kill(building)
		run(world, 5, () => [...world.units.values(), ...world.entities.values()].some((each) => each.def.id === 'rubble'))
		const found = [...world.entities.values()].find((each) => each.def.id === 'rubble')!
		expect(found).toBeTruthy()
		expect(found.pos).toMatchObject({ x: 20.5, z: 20.5 })
		expect(found.get(deposit)?.amount).toBe(120)
		expect(world.player(found.owner).neutral).toBe(true)
		expect(world.grid.isFree(20, 20)).toBe(false)
		// cleared: the cells are free again
		world.kill(found, undefined, false, 'depleted')
		run(world, 2, () => world.grid.isFree(20, 20))
		expect(world.grid.isFree(20, 20)).toBe(true)
		world.dispose()
	})

	it('drop a pile where a unit fell, given to the first unit of a player’s that walks over it, and told', async () => {
		const world = await testWorld(game)
		const taken: unknown[] = []
		world.events.on(pileTaken, (event) => taken.push({ ...event }))
		const victim = world.spawn('scout', 2, { x: 30, z: 10 })
		world.kill(victim)
		run(world, 0.2)
		const dropped = [...world.entities.values()].find((each) => each.def.id === 'gold-pile' && each.alive)!
		expect(dropped.get(pileOf)).toEqual({ kind: 'gold', amount: 25 })
		const finder = world.spawn('scout', 1, { x: 20, z: 10 })
		const before = world.player(1).resources.gold ?? 0
		order(world, [finder], { type: 'move', point: { x: 31, z: 10 } })
		run(world, 6, () => !dropped.alive)
		expect(dropped.alive).toBe(false)
		expect(world.player(1).resources.gold).toBe(before + 25)
		expect(taken).toEqual([{ pile: dropped.id, by: finder.id, player: 1, kind: 'gold', amount: 25 }])
		world.dispose()
	})
})
