/** Whose heroes cast by themselves */
import { learn } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

it("waits for the player's word with what their heroes learn, until it is switched on; the enemy's cast by themselves", async () => {
	const world = await worldOf()
	const [mine, theirs] = [PLAYER, ENEMY].map((owner, i) => world.spawn('tidesworn', owner, { x: 12 + i * 40, z: 12 }))
	for (const hero of [mine, theirs]) learn(world, hero, 'breaker')
	play(world, 0.2)
	const casts = (hero: typeof mine) => hero.abilities.find(({ id }) => id === 'breaker')?.autocast
	expect([casts(mine), casts(theirs)]).toEqual([false, true])
	world.issue({ type: 'autocast', player: PLAYER, entities: [mine.id], ability: 'breaker', enabled: true })
	play(world, 0.5)
	expect(casts(mine)).toBe(true)
})
