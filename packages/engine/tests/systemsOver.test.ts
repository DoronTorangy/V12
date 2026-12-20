/**
 * Systems that run over a component (OB5, `System.over`): what has it, in the order of the entities' ids, as a walk
 * through every actor meets it, whenever each was given it. A game plays the same whether the production system looks
 * at every actor or only at what trains: the same world, hash for hash, with a hall turned keep (filed again, last)
 * among the ones that train
 */
import { describe, expect, it } from 'vitest'
import { coreSystems, type Rules, productionQueue, type System, type UnitTypeDef } from '@v12-engine/engine'
import { run, testWorld, worldHash } from '@v12-engine/engine/testing'

const building = (id: string, more: Partial<UnitTypeDef>): UnitTypeDef =>
	({
		id,
		name: id,
		kind: 'building',
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 500 },
		sight: 6,
		buildTime: 1,
		...more
	}) as UnitTypeDef
const worker: UnitTypeDef = { id: 'worker', name: 'Worker', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 4 }, sight: 6, buildTime: 2 }
const soldier: UnitTypeDef = {
	id: 'soldier',
	name: 'Soldier',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 200, moveSpeed: 4 },
	sight: 6,
	buildTime: 3
}
const productionSystem = coreSystems.find((system) => system.name === 'production')!
const units = [
	building('hall', { trains: ['worker'], upgradesTo: 'keep' }),
	building('keep', { trains: ['worker', 'soldier'], buildTime: 2 }),
	worker,
	soldier
]
const game = (production?: System): Rules => ({ id: 'halls', name: 'Halls', units, ...(production && { systems: [production] }) })

/** Four halls, the first turned keep while the others train: then each trains a worker and a soldier as it can */
async function played(production?: System) {
	const world = await testWorld(game(production))
	const halls = [0, 1, 2, 3].map((i) => world.spawn('hall', 1, { x: 6 + i * 8, z: 10 }))
	world.issue({ type: 'upgradeBuilding', player: 1, building: halls[0].id })
	for (const hall of halls.slice(1)) world.issue({ type: 'train', player: 1, building: hall.id, unitType: 'worker' })
	run(world, 2.5)
	for (const hall of halls) {
		world.issue({ type: 'train', player: 1, building: hall.id, unitType: 'soldier' })
		world.issue({ type: 'train', player: 1, building: hall.id, unitType: 'worker' })
	}
	run(world, 8)
	return { world, halls }
}

describe('systems over a component', () => {
	it('go through what has it in the order of its ids, also after one was filed again', async () => {
		const { world, halls } = await played()
		expect(halls[0].def.id).toBe('keep')
		// the keep was filed again as it changed type: in its place among the others, by its id
		expect([...world.index.with(productionQueue)][0]).toBe(halls[0])
		expect(world.index.ordered(productionQueue).map((entity) => entity.id)).toEqual(halls.map((hall) => hall.id))
		world.dispose()
	})

	it('play the game as a system over every actor does, hash for hash', async () => {
		const over = await played()
		const every = await played({ ...productionSystem, over: 'units' })
		const workers = (world: typeof over.world) => [...world.entities.values()].filter((entity) => entity.def.id !== 'hall' && entity.isUnit).length
		expect(workers(over.world)).toBeGreaterThan(4)
		expect(worldHash(over.world)).toBe(worldHash(every.world))
		over.world.dispose()
		every.world.dispose()
	})

	it('run each for the actors a test says yes to, and refuse a system with nothing to run', async () => {
		const seen: number[] = []
		const looking: System = { name: 'looking', over: (entity) => entity.def.id === 'worker', each: (_, entity) => void seen.push(entity.id) }
		const world = await testWorld({ ...game(), systems: [looking] })
		const a = world.spawn('worker', 1, { x: 10, z: 10 })
		world.spawn('hall', 1, { x: 20, z: 10 })
		const b = world.spawn('worker', 2, { x: 30, z: 10 })
		world.step()
		expect(seen).toEqual([a.id, b.id])
		world.dispose()
		await expect(testWorld({ ...game(), systems: [{ name: 'empty' }] })).rejects.toThrow(/neither update nor each/)
	})
})
