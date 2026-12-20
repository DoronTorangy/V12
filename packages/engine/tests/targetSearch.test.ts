/**
 * An idle unit's look for a target in a crowd (EN1): the grid leaves out the cells of the unit's own side alone, and the
 * search passes over its own side before anything is asked of them. What it finds is what it found before, in a crowd
 * of its own or with an enemy among it, and a unit that changed sides this tick is found all the same
 */
import { describe, expect, it } from 'vitest'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { acquireTarget } from '#engine/systems/combat'

const PLAYER = 1
const ENEMY = 2

describe('a look for a target in a crowd', () => {
	it('leaves out the cells of one side alone, in the order the whole answer had, until an owner changes', async () => {
		const world = await testWorld(fixtureGame())
		const mine = [0, 1, 2].map((i) => world.spawn('soldier', PLAYER, { x: 9 + i * 0.5, z: 9 }))
		const theirs = world.spawn('soldier', ENEMY, { x: 14, z: 9 })
		world.spatial.rebuild(world.units.values())
		const all = [...world.spatial.query(10, 9, 6)]
		const mineSkipped = (owner: number) => owner === PLAYER
		const some = [...world.spatial.query(10, 9, 6, [], mineSkipped)]
		expect(some).toEqual(all.filter((entity) => !mine.includes(entity)))
		expect(some).toContain(theirs)
		// one of them now another's: nothing is left out until the grid is filed again
		world.setOwner(mine[0], ENEMY)
		expect([...world.spatial.query(10, 9, 6, [], mineSkipped)]).toEqual(all)
		// filed again, its cell has two owners: nothing of it is left out
		world.spatial.rebuild(world.units.values())
		expect([...world.spatial.query(10, 9, 6, [], mineSkipped)]).toEqual(all)
	})

	it('finds the enemy among its own, and one who went over to the enemy this tick', async () => {
		const world = await testWorld(fixtureGame())
		const crowd = Array.from({ length: 12 }, (_, i) => world.spawn('soldier', PLAYER, { x: 8 + (i % 4), z: 8 + Math.floor(i / 4) }))
		// a tick, for what the side sees
		world.step()
		const [looking, ...rest] = crowd
		expect(acquireTarget(world, looking)).toBeUndefined()
		world.setOwner(rest[3], ENEMY)
		expect(acquireTarget(world, looking)).toBe(rest[3])
	})
})
