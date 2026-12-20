/**
 * The fixture game (`fixtureGame`, `fixtureMap`), which the engine's tests are written on: what it is made of is kept
 * in a snapshot so that a change to it shows, and a game on its map starts as one should
 */
import { createWorldFromMap, gameHash, type Entity } from '@v12-engine/engine'
import { fixtureGame, fixtureMap, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const types = (entities: Iterable<Entity>) => [...entities].map((entity) => `${entity.owner}:${entity.def.id}`).sort()

describe('the fixture game', () => {
	it('stays what the tests were written on', () => {
		expect(gameHash(fixtureGame())).toMatchSnapshot()
		expect(fixtureGame().units.map((def) => def.id)).toEqual([
			'worker',
			'soldier',
			'archer',
			'hero',
			'creep',
			'hall',
			'keep',
			'supply',
			'barracks',
			'tower',
			'altar',
			'mine',
			'tree'
		])
	})

	it('is a new one each time, for a test to change', () => {
		const one = fixtureGame()
		one.units[0].stats.health = 1
		expect(fixtureGame().units[0].stats.health).toBe(100)
	})

	it('starts each player of its map with a hall and five workers by a mine, and a camp in the middle', async () => {
		const world = await createWorldFromMap({ map: fixtureMap(), rules: fixtureGame(), seed: 1 })
		const of = (player: number) => types(world.index.ownedBy(player))
		expect(of(1)).toEqual(['1:hall', ...Array(5).fill('1:worker')])
		expect(of(2)).toEqual(['2:hall', ...Array(5).fill('2:worker')])
		expect(types([...world.entities.values()].filter((entity) => entity.def.id === 'creep'))).toHaveLength(3)
		expect(world.player(1).resources).toMatchObject({ gold: 1000, lumber: 1000 })
		// and the workers go to work when told
		const workers = [...world.index.ownedBy(1)].filter((entity) => entity.def.id === 'worker')
		world.step()
		const mine = [...world.entities.values()].find((entity) => entity.def.id === 'mine' && entity.pos.z < 32)!
		world.issue({ type: 'order', player: 1, entities: workers.map((each) => each.id), order: { type: 'harvest', target: mine.id } })
		run(world, 30)
		expect(world.player(1).resources.gold).toBeGreaterThan(1000)
		world.dispose()
	})
})
