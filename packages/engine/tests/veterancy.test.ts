/**
 * Veterancy (master plan OH1, `veterancyPack`): units earn experience from what they kill, reach ranks at thresholds,
 * and a rank adds to their stats; kept in a save, told as an event
 */
import { describe, expect, it } from 'vitest'
import {
	grantVeterancy,
	type Rules,
	loadWorld,
	rankedUp,
	rankOf,
	saveWorld,
	statsOf,
	type UnitTypeDef,
	veterancy,
	veterancyPack
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 480, attackDamage: 40, attackSpeed: 2, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	xp: 30,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 8 }]
}
const peon: UnitTypeDef = { ...footman, id: 'peon', name: 'Peon', stats: { health: 40, moveSpeed: 3 }, attacks: undefined, xp: 60 }

const ranks = [
	{ name: 'Veteran', xp: 50, stats: { stats: { attackDamage: 5 } } },
	{ name: 'Elite', xp: 100, stats: { stats: { attackDamage: 10 } } }
]
const game: Rules = { id: 'vets', name: 'Vets', units: [footman, peon], packs: [veterancyPack({ ranks })] }

describe('veterancy', () => {
	it('is earned by the killer of an enemy, as much as it was worth, and ranks it up with more damage', async () => {
		const world = await testWorld(game)
		const heard: { rank: number; name: string }[] = []
		world.events.on(rankedUp, (event) => heard.push({ rank: event.rank, name: event.name }))
		const vet = world.spawn('footman', 1, { x: 10, z: 10 })
		const victim = world.spawn('peon', 2, { x: 10.8, z: 10 })
		run(world, 5, () => !victim.alive)
		expect(victim.alive).toBe(false)
		run(world, 0.1)
		expect(vet.get(veterancy)).toEqual({ xp: 60, rank: 1 })
		expect(rankOf(vet, ranks)?.name).toBe('Veteran')
		expect(statsOf(world, vet).attackDamage).toBe(45)
		expect(heard).toEqual([{ rank: 1, name: 'Veteran' }])
		world.dispose()
	})

	it('goes up more than one rank at once where the experience is enough, and stops at the last', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		expect(grantVeterancy(world, unit, 120, ranks)).toBe(2)
		expect(statsOf(world, unit).attackDamage).toBe(50)
		expect(grantVeterancy(world, unit, 1000, ranks)).toBe(2)
		expect(unit.get(veterancy)).toEqual({ xp: 1120, rank: 2 })
		world.dispose()
	})

	it('is not earned for an ally, nor by what the game says does not earn it, and is kept in a save', async () => {
		const world = await testWorld({ id: 'vets', name: 'Vets', units: [footman, peon], packs: [veterancyPack({ ranks, earns: () => false })] })
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		const victim = world.spawn('peon', 2, { x: 10.8, z: 10 })
		run(world, 5, () => !victim.alive)
		expect(unit.get(veterancy)).toBeUndefined()
		world.dispose()

		const saved = await testWorld(game)
		const vet = saved.spawn('footman', 1, { x: 10, z: 10 })
		grantVeterancy(saved, vet, 70, ranks)
		const loaded = await loadWorld(saveWorld(saved), { rules: game })
		expect(loaded.get(vet.id)!.get(veterancy)).toEqual({ xp: 70, rank: 1 })
		expect(statsOf(loaded, loaded.get(vet.id)!).attackDamage).toBe(45)
		loaded.dispose()
		saved.dispose()
	})
})
