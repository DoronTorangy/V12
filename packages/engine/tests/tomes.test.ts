/**
 * Tomes (review RV95, `tomesPack`): a book read gives stats for good (a point of a stat of the game's own),
 * a hero experience and levels; what was gained is kept in a save, and given from code with `gainStats`
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	createItem,
	gainedStats,
	gainStats,
	type Rules,
	giveItem,
	heroOf,
	type ItemDef,
	loadWorld,
	saveWorld,
	slotsOf,
	statsOf,
	type UnitTypeDef,
	heroesPack,
	tomesPack
} from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const paladin: UnitTypeDef = {
	id: 'paladin',
	name: 'Paladin',
	kind: 'unit',
	radius: 0.5,
	sight: 10,
	inventory: 6,
	stats: { health: 100, moveSpeed: 3, strength: 20 },
	hero: { growth: {}, learns: [] }
}
const readStrength: AbilityDef = {
	id: 'readStrength',
	name: 'Tome of Strength',
	target: 'none',
	effects: [{ type: 'tome', gain: { stats: { strength: 2 } } }]
}
const readPower: AbilityDef = { id: 'readPower', name: 'Tome of Power', target: 'none', effects: [{ type: 'tome', levels: 2, xp: 0 }] }
const tomes: ItemDef[] = [
	{ id: 'tomeOfStrength', name: 'Tome of Strength', cost: {}, charges: 1, ability: 'readStrength' },
	{ id: 'tomeOfPower', name: 'Tome of Power', cost: {}, charges: 1, ability: 'readPower' }
]
const game: Rules = {
	id: 'tomes',
	name: 'Tomes',
	units: [paladin],
	abilities: [readStrength, readPower],
	items: tomes,
	victory: null,
	stats: [{ id: 'strength', name: 'Strength' }],
	packs: [heroesPack(), tomesPack()]
}

describe('the tomes pack', () => {
	it('gives what a tome says for good, and the book is gone', async () => {
		const world = await testWorld(game)
		const hero = world.spawn('paladin', 1, { x: 10, z: 10 })
		const tome = createItem(world, 'tomeOfStrength')
		giveItem(world, hero, tome)
		order(world, [hero], { type: 'cast', item: tome.id })
		run(world, 0.5)
		expect(statsOf(world, hero).strength).toBe(22)
		expect(hero.health).toBe(hero.maxHealth)
		expect(hero.get(gainedStats)).toEqual({ stats: { strength: 2 }, percent: {}, times: 1 })
		expect(slotsOf(hero)?.some((slot) => slot?.item === 'tomeOfStrength')).toBe(false)
		world.dispose()
	})

	it('gives a hero levels, and what was gained in code is added to the rest and kept in a save', async () => {
		const world = await testWorld(game)
		const hero = world.spawn('paladin', 1, { x: 10, z: 10 })
		const tome = createItem(world, 'tomeOfPower')
		giveItem(world, hero, tome)
		order(world, [hero], { type: 'cast', item: tome.id })
		run(world, 0.5)
		expect(heroOf(hero)!.level).toBe(3)
		gainStats(world, hero, { stats: { strength: 1 }, percent: { moveSpeed: 0.1 } })
		gainStats(world, hero, { stats: { strength: 1 } })
		expect(statsOf(world, hero).strength).toBe(22)
		expect(statsOf(world, hero).moveSpeed).toBeCloseTo(3.3)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		const again = loaded.get(hero.id)!
		expect(again.get(gainedStats)).toEqual({ stats: { strength: 2 }, percent: { moveSpeed: 0.1 }, times: 2 })
		expect(statsOf(loaded, again).strength).toBe(22)
		loaded.dispose()
		world.dispose()
	})

	it('is not in a game without it: there is no tome effect there', async () => {
		const world = await testWorld({ ...game, packs: [heroesPack()] })
		expect(world.registry.effects.has('tome')).toBe(false)
		expect(world.registry.effects.has('teleport')).toBe(true)
		world.dispose()
	})
})
