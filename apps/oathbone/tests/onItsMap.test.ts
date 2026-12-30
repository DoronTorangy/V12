/** No mission meddles with another's: what one of them hears (`mission.on`, `mission.before`) is heard on its own map alone */
import type { World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { MissionId } from '../src/game/missions'
import { ENEMY, PLAYER } from '../src/ids'
import { beginMission } from './lib/mission'
import { play } from './lib/world'

/** A building of the enemy's on a map, put beside the player's first unit where the map has none */
function building(world: World) {
	const [there] = world.query({ owner: ENEMY, kinds: ['building'] }).filter((one) => one.alive && !one.def.invulnerable)
	const [{ pos }] = world.query({ owner: PLAYER })
	return there ?? world.spawn('silkhollow', ENEMY, { x: pos.x + 6, z: pos.z })
}

describe('the moth wood is quiet on the other maps', () => {
	it.each(['drowned', 'harbor', 'windsteads', 'coldmountain'] satisfies MissionId[])(
		'%s: a building of the enemy is struck, and falls',
		async (id) => {
			const { world } = await beginMission(id)
			play(world, 1)
			const house = building(world)
			const before = house.health
			world.damage(house, 40)
			expect(house.health).toBeLessThan(before)
			world.kill(house)
			play(world, 1)
			expect(house.alive).toBe(false)
		},
		60_000
	)

	it('and on its own the court cannot be burnt down before it is taken', async () => {
		const { world } = await beginMission('mothwood')
		play(world, 1)
		const lamp = world.named('moonlamp')!
		world.damage(lamp, 40)
		expect(lamp.health).toBe(lamp.maxHealth)
	}, 60_000)
})
