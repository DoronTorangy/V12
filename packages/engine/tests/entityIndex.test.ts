/**
 * Entities filed by what they are asked for by (`EntityIndex`): by owner, heroes by owner, by component and by owner for
 * a component that asks; in the order of their ids, the sets kept up as entities come, go, and get or lose a component;
 * and the check that says when the index is not what the world holds
 */
import { decodeSave, defineComponent, encodeSave, heroState, loadWorld, saveWorld, type Rules, type UnitTypeDef, heroesPack } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const knight: UnitTypeDef = { id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 3 }, sight: 8 }
const champion: UnitTypeDef = {
	...knight,
	id: 'champion',
	name: 'Champion',
	hero: { growth: { stats: { health: 10 } }, learns: [] }
}
const marked = defineComponent<{ n: number }>({ id: 'index-test.marked', default: () => ({ n: 0 }), index: true })
const owned = defineComponent<{ n: number }>({ id: 'index-test.owned', default: () => ({ n: 0 }), index: 'owner' })
const plain = defineComponent<{ n: number }>({ id: 'index-test.plain', default: () => ({ n: 0 }) })
const game: Rules = { id: 'index', name: 'Index', units: [knight, champion], packs: [heroesPack()], components: [marked, owned, plain] }

describe('the entity index', () => {
	it('files what a player owns, in the order it came, and says none for a player with nothing', async () => {
		const world = await testWorld(game)
		const a = world.spawn('knight', 1, { x: 10, z: 10 })
		const b = world.spawn('knight', 2, { x: 12, z: 10 })
		const c = world.spawn('knight', 1, { x: 14, z: 10 })
		expect([...world.index.ownedBy(1)]).toEqual([a, c])
		expect([...world.index.ownedBy(2)]).toEqual([b])
		expect(world.index.ownedBy(7).size).toBe(0)
		world.dispose()
	})

	it('files the heroes of a player apart, fallen ones included', async () => {
		const world = await testWorld(game)
		world.spawn('knight', 1, { x: 10, z: 10 })
		const hero = world.spawn('champion', 1, { x: 12, z: 10 })
		expect([...world.index.with(heroState, 1)]).toEqual([hero])
		expect(world.index.with(heroState, 2).size).toBe(0)
		world.kill(hero)
		world.step()
		expect([...world.index.with(heroState, 1)]).toEqual([hero])
		world.dispose()
	})

	it('files by component as one is given or taken away, and by owner for a component that asks', async () => {
		const world = await testWorld(game)
		const a = world.spawn('knight', 1, { x: 10, z: 10 })
		const b = world.spawn('knight', 2, { x: 12, z: 10 })
		expect(world.index.with(marked).size).toBe(0)
		b.set(marked, { n: 1 })
		a.set(marked, { n: 2 })
		// in the order of their ids, whenever each was given it: as a world loaded from a save files them
		expect([...world.index.with(marked)]).toEqual([a, b])
		a.set(owned, { n: 1 })
		b.set(owned, { n: 1 })
		expect([...world.index.with(owned, 1)]).toEqual([a])
		expect([...world.index.with(owned, 2)]).toEqual([b])
		expect(world.index.with(owned, 3).size).toBe(0)
		a.remove(marked)
		expect([...world.index.with(marked)]).toEqual([b])
		world.dispose()
	})

	it('keeps the order of the ids for what is filed again (a new owner, a new type), as a world loaded from a save has it', async () => {
		const world = await testWorld(game)
		const [a, b, c] = [10, 12, 14].map((x) => world.spawn('knight', 1, { x, z: 10 }))
		const d = world.spawn('knight', 2, { x: 16, z: 10 })
		for (const each of [a, b, c, d]) each.set(owned, { n: 1 })
		world.setOwner(a, 2)
		world.setOwner(a, 1)
		world.setOwner(c, 2)
		expect([...world.index.ownedBy(1)]).toEqual([a, b])
		expect([...world.index.ownedBy(2)]).toEqual([c, d])
		expect([...world.index.with(owned, 2)]).toEqual([c, d])
		expect([...world.index.with(owned)]).toEqual([a, b, c, d])
		world.retype()
		const order = (w: typeof world) => [1, 2].map((player) => [...w.index.ownedBy(player)].map((e) => e.id))
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(order(loaded)).toEqual(order(world))
		expect([...loaded.index.with(owned)].map((e) => e.id)).toEqual([...world.index.with(owned)].map((e) => e.id))
		loaded.dispose()
		world.dispose()
	})

	it('throws when asked for a player’s of a component that is not filed by owner, saying how to', async () => {
		const world = await testWorld(game)
		const a = world.spawn('knight', 1, { x: 10, z: 10 })
		a.set(plain, { n: 1 })
		expect(() => world.index.with(plain, 1)).toThrow(/not filed by owner/)
		// a component nothing has yet is none, as it is not known to be anything else
		expect(world.index.with(owned, 1).size).toBe(0)
		world.dispose()
	})

	it('lets go of an entity that is removed: of its owner’s, its heroes and its components', async () => {
		const world = await testWorld(game)
		const hero = world.spawn('champion', 1, { x: 10, z: 10 })
		hero.set(owned, { n: 1 })
		world.index.remove(hero)
		expect(world.index.ownedBy(1).has(hero)).toBe(false)
		expect(world.index.with(heroState, 1).has(hero)).toBe(false)
		expect(world.index.with(owned, 1).has(hero)).toBe(false)
		expect(hero.index).toBeNull()
		world.index.add(hero)
		expect(world.index.ownedBy(1).has(hero)).toBe(true)
		world.dispose()
	})

	it('checks against the world’s entities: fine as it is, and says what is wrong where it is not', async () => {
		const world = await testWorld(game)
		const a = world.spawn('knight', 1, { x: 10, z: 10 })
		a.set(marked, { n: 1 })
		expect(() => world.index.check(world.entities.values())).not.toThrow()
		;(world.index.ownedBy(1) as Set<unknown>).delete(a)
		expect(() => world.index.check(world.entities.values())).toThrow(/not filed under its owner 1/)
		;(world.index.ownedBy(1) as Set<unknown>).add(a)
		;(world.index.with(marked) as Set<unknown>).delete(a)
		expect(() => world.index.check(world.entities.values())).toThrow(/not filed under its component index-test.marked/)
		world.dispose()
	})
})
