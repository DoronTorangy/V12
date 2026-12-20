/**
 * What a save keeps of an entity is said field by field (design review E4): every field of an entity is either kept
 * (`ENTITY_SAVE`) or worked out again (`ENTITY_DERIVED`), and a save that has any other is refused, where it once set
 * whatever a file said on the entity
 */
import { describe, expect, it } from 'vitest'
import { ENTITY_DERIVED, ENTITY_SAVE, loadWorld, SaveError, saveWorld } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

describe('an entity in a save', () => {
	it('is every field it has, each kept or worked out again', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', 1, { x: 10, z: 10 })
		const listed = new Set<string>([...ENTITY_SAVE, ...ENTITY_DERIVED])
		expect(Object.keys(soldier).filter((key) => !listed.has(key))).toEqual([])
		const saved = saveWorld(world).entities.find((entity) => entity.id === soldier.id)!
		const kept = new Set<string>(['id', 'type', 'owner', 'agent', ...ENTITY_SAVE])
		expect(Object.keys(saved).filter((key) => !kept.has(key))).toEqual([])
		world.dispose()
	})

	it('refuses a save with a field an entity does not keep', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', 1, { x: 10, z: 10 })
		const save = saveWorld(world)
		const saved = save.entities.find((entity) => entity.id === soldier.id)!
		saved.statsCache = { stats: {} }
		await expect(loadWorld(save, { rules: fixtureGame() })).rejects.toThrow(`soldier#${soldier.id} has "statsCache"`)
		world.dispose()
	})
	it('is refused all at once for the ids its components name that the game has not got (Component.refs)', async () => {
		const world = await testWorld(fixtureGame())
		const hero = world.spawn('hero', 1, { x: 10, z: 10 })
		const save = saveWorld(world)
		const saved = save.entities.find((entity) => entity.id === hero.id)!
		const components = saved.components as Record<string, unknown>
		components['core.inventory'] = [{ item: 'gone-sword', charges: null, cooldown: 0 }]
		components['core.dashing'] = { x: 1, z: 1, from: { x: 0, z: 0 }, speed: 1, ability: 'gone-leap', level: 1, effects: { path: [0] } }
		const error = await loadWorld(save, { rules: fixtureGame() }).catch((caught: unknown) => caught)
		expect(error).toBeInstanceOf(SaveError)
		expect((error as SaveError).missing).toMatchObject({ item: ['gone-sword'], ability: ['gone-leap'] })
		world.dispose()
	})
})
