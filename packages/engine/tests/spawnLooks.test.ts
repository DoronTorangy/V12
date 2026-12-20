/**
 * A unit spawned with components of its own and the looks of another entity (LB8): `SpawnOptions.data` and `looksLike`,
 * the `spawn` effect's `owner`, `looksLike` and `data`, `world.neutral`, and what the screen is told
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, checkRules, defineComponent, loadWorld, LocalSession, saveWorld, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const mark = defineComponent<{ of: number }>({ id: 'test.mark', default: () => ({ of: 0 }) })
const soul: UnitTypeDef = { id: 'soul', name: 'Soul', kind: 'unit', radius: 0.4, stats: { health: 10 }, sight: 0 }
const summon: AbilityDef = {
	id: 'summon',
	name: 'Summon',
	target: 'unit',
	targets: { enemies: true },
	range: 8,
	effects: [{ type: 'spawn', unit: 'soul', owner: 'neutral', looksLike: 'target', duration: 8, data: { 'test.mark': { of: 5 } } }]
}
const game = () => {
	const base = fixtureGame()
	return { ...base, units: [...base.units, soul], abilities: [...(base.abilities ?? []), summon], components: [mark] }
}

describe('a unit spawned with data and another’s looks (LB8)', () => {
	it('starts with the components it is given, by id, and is refused an id the game has not', async () => {
		const world = await testWorld(game())
		const made = world.spawn('soul', world.neutral, { x: 10, z: 10 }, { data: { 'test.mark': { of: 3 } } })
		expect(made.get(mark)).toEqual({ of: 3 })
		expect(() => world.spawn('soul', world.neutral, { x: 10, z: 10 }, { data: { 'test.nothing': {} } })).toThrow(/no component of that id/)
	})

	it('has the neutral player, and throws in a world that has none', async () => {
		const world = await testWorld(game())
		expect(world.player(world.neutral).neutral).toBe(true)
		const bare = await testWorld(game(), { players: [{ id: 1, name: 'A', team: 1, color: [0, 0, 1] }] })
		expect(() => bare.neutral).toThrow(/no neutral player/)
	})

	it('wears the looks of an entity: its type and owner for the picture, its size and look, and stays its own', async () => {
		const world = await testWorld(game())
		const fallen = world.spawn('soldier', ENEMY, { x: 12, z: 10 }, { scale: 1.5, look: 'b' })
		const made = world.spawn('soul', world.neutral, { x: 12, z: 10 }, { looksLike: fallen })
		expect(made.def.id).toBe('soul')
		expect(made.owner).toBe(world.neutral)
		expect(made.likeness).toEqual({ type: 'soldier', owner: ENEMY })
		expect(made.scale).toBe(1.5)
		expect(made.look).toBe('b')
		// its own size over the other's; a copy of a copy keeps the original
		const own = world.spawn('soul', world.neutral, { x: 12, z: 10 }, { looksLike: made, scale: 2 })
		expect(own.scale).toBe(2)
		expect(own.likeness).toEqual({ type: 'soldier', owner: ENEMY })
		expect(world.spawn('soul', world.neutral, { x: 12, z: 10 }).likeness).toBeUndefined()
	})

	it('is told to the screen, and kept by a save', async () => {
		const world = await testWorld(game())
		const fallen = world.spawn('soldier', ENEMY, { x: 12, z: 10 }, { scale: 1.5 })
		const made = world.spawn('soul', world.neutral, { x: 12, z: 10 }, { looksLike: fallen, data: { 'test.mark': { of: 9 } } })
		run(world, 0.5)
		const state = new LocalSession(world, ENEMY).snapshot().entities.find((entity) => entity.id === made.id)
		expect(state).toMatchObject({ type: 'soul', owner: world.neutral, scale: 1.5, likeness: { type: 'soldier', owner: ENEMY } })
		const loaded = await loadWorld(saveWorld(world), { rules: game() })
		const again = loaded.entities.get(made.id)!
		expect(again.likeness).toEqual({ type: 'soldier', owner: ENEMY })
		expect(again.get(mark)).toEqual({ of: 9 })
	})

	it('is what the spawn effect does with owner, looksLike and data', async () => {
		const world = await testWorld(game())
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const target = world.spawn('soldier', ENEMY, { x: 12, z: 10 }, { scale: 1.25 })
		const ability = world.registry.ability('summon')
		world.registry.effect('spawn')({ world, caster, ability, level: 1, target, point: { x: 12, z: 10 } }, ability.effects![0])
		const made = [...world.entities.values()].find((entity) => entity.def.id === 'soul')!
		expect(made.owner).toBe(world.neutral)
		expect(made.likeness).toEqual({ type: 'soldier', owner: ENEMY })
		expect(made.scale).toBe(1.25)
		expect(made.expires).toBe(8)
		expect(made.get(mark)).toEqual({ of: 5 })
	})

	it('is checked: a component that is not the game’s is named', () => {
		const rules = game()
		expect(checkRules(rules).filter((problem) => problem.level === 'error')).toEqual([])
		const bad = { ...rules, abilities: [...rules.abilities, { ...summon, id: 'bad', effects: [{ type: 'spawn', unit: 'soul', data: { 'test.marc': {} } }] }] }
		expect(checkRules(bad as never).filter((problem) => problem.level === 'error')).toEqual([expect.objectContaining({ level: 'error', id: 'test.marc', message: expect.stringContaining('test.mark') })])
	})
})
